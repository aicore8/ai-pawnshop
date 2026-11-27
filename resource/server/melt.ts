import {
  aiLog,
  inventory,
  isNear,
  isOnline,
  notify,
  onClientCallback,
  PlayerMap,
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
}

/**
 * Crash order: a crash may lose a melt or a collect, never duplicate one. Melt takes the items, writes the inventory
 * at once (lib `inventory.save`), and only then puts the batch in the metadata and saves it (ai-core `SavePlayer`).
 * Collect saves the batches' removal and only then gives the outputs. An inventory without a save export falls back to its own timer (ai-inventory's 30 s): the batch
 * is saved `SETTLE_MS` later and collect is refused until then (`unsettled`), so its save cannot store a batch whose
 * items come back; a periodic metadata save inside that window is the one gap left on such inventories.
 */
const SETTLE_MS = 35_000;
/** Players whose last melt could not write the inventory at once: when it happened. */
const unsettled = new PlayerMap<number>();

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

const settling = (source: number) =>
  Date.now() - (unsettled.get(source) ?? 0) < SETTLE_MS;

/** Fallback: the batch is saved once the inventory's own timer wrote the taken items; a newer melt's timer saves both. */
function settle(source: number): void {
  if (!isOnline(source) || settling(source)) return;
  unsettled.delete(source);
  core.SavePlayer(source);
}

const writeMeta = (source: number, list: Batch[]) =>
  core.SetMeta(source, META, list.length ? list : null);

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
  async (source, id, item, count) => {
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
    const batch: Batch = {
      shop: id,
      item,
      count,
      readyAt: Date.now() + ms,
      out,
    };
    // The batch is written only after the taken items are on disk: a save of the metadata (ours or the periodic one)
    // can never store a batch next to items that come back.
    // The list is read again after the wait: a collect (its own lock) may have changed it meanwhile.
    if (await inventory.save(source)) {
      if (!isOnline(source)) return { ok: true };
      writeMeta(source, [...batchesOf(source), batch]);
      core.SavePlayer(source);
    } else {
      writeMeta(source, [...batchesOf(source), batch]);
      unsettled.set(source, Date.now());
      setTimeout(() => settle(source), SETTLE_MS + 500);
    }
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
  async (source, id) => {
    const at = shopAt(source, id);
    if (!at.shop) return at.error;
    if (settling(source)) return fail("PAWN_ERR_LOADING");
    const now = Date.now();
    const all = batchesOf(source);
    const keep: Batch[] = [];
    const ready: Batch[] = [];
    let full = false;
    for (const batch of all) {
      if (!atShop(batch, id) || batch.readyAt > now) keep.push(batch);
      // A batch is handed over whole or kept whole: nothing is lost to a full inventory.
      else if (
        !inventory.canCarryItems(
          source,
          batch.out.map((o) => ({ name: o.item, count: o.count })),
        )
      ) {
        full = true;
        keep.push(batch);
      } else ready.push(batch);
    }
    if (ready.length === 0)
      return fail(full ? "PAWN_ERR_FULL" : "PAWN_ERR_NOTHING_READY");
    // The batches' removal reaches the database before any output is given: a crash in between loses them, never
    // hands them out twice.
    writeMeta(source, keep);
    // 15 s at most: a restarting ai-core never answers, and the player's callbacks wait on this one.
    const saved = await new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(false), 15_000);
      core.SavePlayer(source, (ok) => resolve(ok === true));
    });
    if (!saved || !isOnline(source)) {
      if (isOnline(source)) writeMeta(source, [...batchesOf(source), ...ready]);
      return fail("PAWN_ERR_LOADING");
    }
    let given = 0;
    const back: Batch[] = [];
    for (const batch of ready) {
      // All outputs or none: one that fails takes back those already given and the batch returns.
      const handed: typeof batch.out = [];
      for (const o of batch.out) {
        if (!inventory.addItem(source, o.item, o.count)) break;
        handed.push(o);
      }
      if (handed.length === batch.out.length) {
        given++;
        continue;
      }
      for (const o of handed)
        if (!inventory.removeItem(source, o.item, o.count))
          aiLog(
            "pawn",
            `melt rollback could not take back ${o.count} ${o.item}`,
            { source, metadata: { shop: id } },
          );
      back.push(batch);
    }
    if (back.length > 0) {
      writeMeta(source, [...batchesOf(source), ...back]);
      core.SavePlayer(source);
    }
    void inventory.save(source);
    if (given === 0) return fail("PAWN_ERR_FULL");
    notify(source, Locale("PAWN_COLLECTED"), "success");
    aiLog("pawn", `collected ${given} melted batches`, {
      source,
      metadata: { shop: id },
    });
    return { ok: true };
  },
);
