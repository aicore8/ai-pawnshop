import {
  bool,
  int,
  num,
  type PlacePed,
  readBlipStyle,
  readPlacePed,
  record,
  str,
} from "@aicore8/lib/shared";

/** ai-pawnshop's contracts and panel content. No natives. */

export const EVENTS = {
  /** Callback: (shopId) -> { ok, offers: Offer[] } what this shop buys that the player carries. */
  offers: "ai-pawnshop:offers",
  /** Callback: (shopId, item, count) -> { ok } sells items. */
  sell: "ai-pawnshop:sell",
  /** Callback: (yardId, netId) -> { ok } starts taking a vehicle apart (the server runs the progress bar and pays). */
  scrapStart: "ai-pawnshop:scrapStart",
  /** Callback: (shopId) -> { ok, meltable: Meltable[], batches: MeltBatchView[] } what can be melted here, what melts. */
  meltState: "ai-pawnshop:meltState",
  /** Callback: (shopId, item, count) -> { ok } hands items in to melt (ready after their minutes). */
  melt: "ai-pawnshop:melt",
  /** Callback: (shopId) -> { ok } takes what has melted at this shop. */
  collect: "ai-pawnshop:collect",
} as const;

type Point = { x: number; y: number; z: number };
const point = (v: unknown): Point => {
  const p = record(v);
  return { x: num(p.x, 0), y: num(p.y, 0), z: num(p.z, 0) };
};
const list = (v: unknown) => (Array.isArray(v) ? v.map(record) : []);

export interface BlipStyle {
  sprite: number;
  color: number;
  scale: number;
}
export const SHOP_BLIP: BlipStyle = { sprite: 431, color: 5, scale: 0.7 };
export const YARD_BLIP: BlipStyle = { sprite: 380, color: 9, scale: 0.7 };
const blipStyle = (v: unknown, d: BlipStyle): BlipStyle => {
  const b = record(v);
  return readBlipStyle(b, { sprite: d.sprite, color: d.color, scale: d.scale });
};

export interface Settings {
  account: string;
  /** Minutes between two vehicles one player scraps. */
  scrapCooldown: number;
  scrapSeconds: number;
}

export function readSettings(raw: unknown): Settings {
  const v = record(raw);
  return {
    account: str(v.account, "cash", 32),
    scrapCooldown: int(v.scrapCooldown, 15, 0, 1440),
    scrapSeconds: int(v.scrapSeconds, 30, 1, 600),
  };
}

export interface Shop {
  /** NPC standing at the place (panel), null for none. */
  ped: PlacePed | null;
  id: string;
  label: string;
  coords: Point;
  blip: boolean;
  blipStyle: BlipStyle;
  /** Item -> dollars paid per piece. */
  prices: Map<string, number>;
  /** Game clock hours (0-23, both included) the shop is open; equal = always (kora_pawnshop). */
  openFrom: number;
  openTo: number;
  /** Items this shop melts (kora_pawnshop): minutes per piece, what each piece gives. */
  melts: MeltRow[];
}

export interface MeltRow {
  item: string;
  minutes: number;
  result: string;
  amount: number;
  result2: string;
  amount2: number;
}

const readMelts = (v: unknown): MeltRow[] =>
  list(v).flatMap((r) => {
    const item = str(r.item, "", 48);
    const result = str(r.result, "", 48);
    return item && result
      ? [
          {
            item,
            minutes: num(r.minutes, 0.15, 0.05, 60),
            result,
            amount: int(r.amount, 1, 1, 100),
            result2: str(r.result2, "", 48),
            amount2: int(r.amount2, 0, 0, 100),
          },
        ]
      : [];
  });

/** One shop record (`panel.records` / `RecordObjects` reader). */
export function readShop(id: string, v: Record<string, unknown>): Shop {
  const prices = new Map<string, number>();
  for (const row of list(v.items))
    if (typeof row.name === "string")
      prices.set(row.name, int(row.price, 0, 0));
  return {
    ped: readPlacePed(v.ped),
    id,
    label: str(v.label, id, 48),
    coords: point(v.coords),
    blip: bool(v.blip, true),
    blipStyle: blipStyle(v.blipStyle, SHOP_BLIP),
    prices,
    openFrom: int(v.openFrom, 0, 0, 23),
    openTo: int(v.openTo, 0, 0, 23),
    melts: readMelts(v.melts),
  };
}

export interface Yard {
  id: string;
  label: string;
  coords: Point;
  blip: boolean;
  blipStyle: BlipStyle;
  rewards: Array<{ name: string; min: number; max: number }>;
}

/** One scrapyard record (`panel.records` / `RecordObjects` reader). */
export function readYard(id: string, v: Record<string, unknown>): Yard {
  const rewards = list(v.rewards).flatMap((r) => {
    if (typeof r.name !== "string") return [];
    const min = int(r.min, 1, 0, 100);
    return [{ name: r.name, min, max: Math.max(min, int(r.max, min, 0, 100)) }];
  });
  return {
    id,
    label: str(v.label, id, 48),
    coords: point(v.coords),
    blip: bool(v.blip, true),
    blipStyle: blipStyle(v.blipStyle, YARD_BLIP),
    rewards,
  };
}

export interface Offer {
  name: string;
  label: string;
  count: number;
  price: number;
}

/** A meltable item the player carries. */
export interface Meltable {
  name: string;
  label: string;
  count: number;
  minutes: number;
}
/** One batch in the furnace; `readyIn` seconds (0 = ready). */
export interface MeltBatchView {
  label: string;
  count: number;
  readyIn: number;
}

export function toMeltables(v: unknown): Meltable[] {
  return list(v).flatMap((o) =>
    typeof o.name === "string" &&
    typeof o.label === "string" &&
    typeof o.count === "number" &&
    typeof o.minutes === "number"
      ? [{ name: o.name, label: o.label, count: o.count, minutes: o.minutes }]
      : [],
  );
}

export function toBatches(v: unknown): MeltBatchView[] {
  return list(v).flatMap((o) =>
    typeof o.label === "string" &&
    typeof o.count === "number" &&
    typeof o.readyIn === "number"
      ? [{ label: o.label, count: o.count, readyIn: o.readyIn }]
      : [],
  );
}

export function toOffers(v: unknown): Offer[] {
  return list(v).flatMap((o) =>
    typeof o.name === "string" &&
    typeof o.label === "string" &&
    typeof o.count === "number" &&
    typeof o.price === "number"
      ? [{ name: o.name, label: o.label, count: o.count, price: o.price }]
      : [],
  );
}
