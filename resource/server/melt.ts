import {
  aiLog,
  inventory,
  isNear,
  isOnline,
  notify,
  onClientCallback,
  world,
} from "@aicore8/lib/server";
import {
  fail,
  inHours,
  oneArg,
  readInt,
  readText,
  record,
} from "@aicore8/lib/shared";
import { Locale } from "common";
import {
  EVENTS,
  type Meltable,
  type MeltBatchView,
  type Shop,
} from "common/pawn";
import { core, shops } from "./content";

/**
 * Melting (kora_pawnshop, GPL-3.0): items handed in at a shop melt for their minutes per piece and are collected there
 * later. The batches live in the character's metadata `pawnMelts`, so they survive a logout or a restart; the clock
 * is the server's epoch, so a restart does not reset it.
 */
const META = "pawnMelts";
const MAX_BATCHES = 5;
/** Kept at most, batches of deleted shops included (never cut on read: that would lose them on the next save). */
const MAX_STORED = 20;

interface Batch {
  shop: string;
  item: string;
  count: number;
  readyAt: number;
  out: Array<{ item: string; count: number }>;
  /** When it was started (ms); missing on batches stored before this field. */
  at?: number;
}

/**
 * ai-inventory writes a changed inventory within 30 s, ai-core's metadata only every 5 min unless asked. So a crash
 * should lose a melt or a collect rather than duplicate one: melt saves the batch once its items are on disk (`settle`; a crash
 * before loses the batch, the items are taken), collect saves at once (a crash before the inventory write loses the
 * outputs, the batch is gone), and collect waits until the newest batch's items are on disk (`SETTLE_MS`) so its
 * save cannot store a batch whose items come back. Open: ai-core's periodic save (or another script's `SavePlayer`)
 * landing in the 30 s after a melt still stores the batch early, so a crash then duplicates; an inventory save export
 * would close it.
 */
const SETTLE_MS = 35_000;

/** The shop is open by the game clock (no clock script: always). */
export function isOpen(shop: Shop): boolean {
  const time = world.getTime();
  return !time || inHours(time.hour, shop.openFrom, shop.openTo);
}

/** The shop the player stands at, open; or the failure to answer. */
export function shopAt(source: number, id: string) {
  const shop = shops.get(id);
  if (!shop || !isNear(source, shop.coords, 3))
    return { error: fail("PAWN_ERR_FAR") };
  if (!isOpen(shop)) return { error: fail("PAWN_ERR_CLOSED") };
  return { shop };
}

function batchesOf(source: number): Batch[] {
  const raw: unknown = core.GetMeta(source, META);
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_STORED).flatMap((v) => {
    const b = record(v);
    const out = Array.isArray(b.out)
      ? b.out.flatMap((o) => {
          const r = record(o);
          return typeof r.item === "string" && typeof r.count === "number"
            ? [{ item: r.item, count: r.count }]
            : [];
        })
      : [];
    return typeof b.shop === "string" &&
      typeof b.item === "string" &&
      typeof b.count === "number" &&
      typeof b.readyAt === "number"
      ? [
          {
            shop: b.shop,
            item: b.item,
            count: b.count,
            readyAt: b.readyAt,
            out,
          },
        ]
      : [];
  });
}

/**
 * Written and saved at once: metadata alone is flushed every few minutes, the inventory every 30 s, so without the
 * save a crash could bring a collected batch back next to its items.
 */
/**
 * The batch is saved once the inventory has written the taken items (a crash before loses it, about 35 s at most);
 * skipped while a newer batch is still settling, whose own timer saves both.
 */
function settle(source: number): void {
  if (!isOnline(source)) return;
  const now = Date.now();
  if (
    batchesOf(source).some((b) => b.at !== undefined && now - b.at < SETTLE_MS)
  )
    return;
  core.SavePlayer(source);
}

function store(source: number, list: Batch[], now: boolean): void {
  core.SetMeta(source, META, list.length ? list : null);
  if (now) core.SavePlayer(source);
}

/** A batch counts and waits at its shop; one of a shop that no longer exists is collected at any shop. */
const atShop = (batch: Batch, id: string) =>
  batch.shop === id || !shops.get(batch.shop);

const labelOf = (item: string) =>
  inventory.getItemDefinition(item)?.label ?? item;

onClientCallback(
  EVENTS.meltState,
  { args: oneArg((v) => readText(v, 64)) },
  (source, id) => {
    const at = shopAt(source, id);
    if (!at.shop) return at.error;
    const rows = new Map(at.shop.melts.map((m) => [m.item, m]));
    const meltable = new Map<string, Meltable>();
    for (const stack of inventory.getItems(source)) {
      const row = rows.get(stack.name);
      if (!row) continue;
      const entry = meltable.get(stack.name) ?? {
        name: stack.name,
        label: stack.label,
        count: 0,
        minutes: row.minutes,
      };
      entry.count += stack.count;
      meltable.set(stack.name, entry);
    }
    const now = Date.now();
    const batches: MeltBatchView[] = batchesOf(source)
      .filter((b) => atShop(b, id))
      .map((b) => ({
        label: labelOf(b.item),
        count: b.count,
        readyIn: Math.max(0, Math.ceil((b.readyAt - now) / 1000)),
      }));
    return { ok: true, meltable: [...meltable.values()], batches };
  },
);

onClientCallback(
  EVENTS.melt,
  {
    args: ([id, item, count]): [string, string, number] | null => {
      const shop = readText(id, 64);
      const name = readText(item, 64);
      const n = readInt(count, 1, 1000);
      return shop === null || name === null || n === null
        ? null
        : [shop, name, n];
    },
    lock: true,
    rate: { count: 1, windowMs: 1000 },
  },
  (source, id, item, count) => {
    const at = shopAt(source, id);
    if (!at.shop) return at.error;
    const row = at.shop.melts.find((m) => m.item === item);
    // A result the inventory does not know could never be collected: refuse before the items are taken.
    if (
      !row ||
      !inventory.getItemDefinition(row.result) ||
      (row.result2 !== "" &&
        row.amount2 > 0 &&
        !inventory.getItemDefinition(row.result2))
    )
      return fail("PAWN_ERR_NOT_MELTING");
    const list = batchesOf(source);
    if (
      list.length >= MAX_STORED ||
      list.filter((b) => shops.get(b.shop)).length >= MAX_BATCHES
    )
      return fail("PAWN_ERR_FURNACE_FULL");
    if (!inventory.removeItem(source, item, count))
      return fail("PAWN_ERR_COUNT");
    const out = [{ item: row.result, count: row.amount * count }];
    if (row.result2 && row.amount2 > 0)
      out.push({ item: row.result2, count: row.amount2 * count });
    const ms = Math.ceil(count * row.minutes * 60_000);
    const now = Date.now();
    list.push({ shop: id, item, count, readyAt: now + ms, out, at: now });
    store(source, list, false);
    setTimeout(() => settle(source), SETTLE_MS + 500);
    notify(
      source,
      Locale("PAWN_MELTING", Math.max(1, Math.ceil(ms / 60_000))),
      "info",
    );
    aiLog("pawn", `melting ${count} ${item}`, {
      source,
      metadata: { shop: id, ms },
    });
    return { ok: true };
  },
);

onClientCallback(
  EVENTS.collect,
  {
    args: oneArg((v) => readText(v, 64)),
    lock: true,
    rate: { count: 1, windowMs: 1000 },
  },
  (source, id) => {
    const at = shopAt(source, id);
    if (!at.shop) return at.error;
    const now = Date.now();
    if (
      batchesOf(source).some(
        (b) => b.at !== undefined && now - b.at < SETTLE_MS,
      )
    )
      return fail("PAWN_ERR_LOADING");
    const keep: Batch[] = [];
    let given = 0;
    let full = false;
    for (const batch of batchesOf(source)) {
      if (!atShop(batch, id) || batch.readyAt > now) {
        keep.push(batch);
        continue;
      }
      // A batch is handed over whole or kept whole: nothing is lost to a full inventory.
      if (
        !inventory.canCarryItems(
          source,
          batch.out.map((o) => ({ name: o.item, count: o.count })),
        )
      ) {
        full = true;
        keep.push(batch);
        continue;
      }
      // All outputs or none: one that fails takes back those already given and keeps the batch.
      const handed: typeof batch.out = [];
      for (const o of batch.out) {
        if (!inventory.addItem(source, o.item, o.count)) break;
        handed.push(o);
      }
      if (handed.length < batch.out.length) {
        for (const o of handed)
          if (!inventory.removeItem(source, o.item, o.count))
            aiLog(
              "pawn",
              `melt rollback could not take back ${o.count} ${o.item}`,
              {
                source,
                metadata: { shop: id },
              },
            );
        full = true;
        keep.push(batch);
        continue;
      }
      given++;
    }
    if (given === 0)
      return fail(full ? "PAWN_ERR_FULL" : "PAWN_ERR_NOTHING_READY");
    store(source, keep, true);
    notify(source, Locale("PAWN_COLLECTED"), "success");
    aiLog("pawn", `collected ${given} melted batches`, {
      source,
      metadata: { shop: id },
    });
    return { ok: true };
  },
);
