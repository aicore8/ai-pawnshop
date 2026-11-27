import {
  cache,
  callAction,
  input,
  menu,
  nearestVehicle,
  notify,
} from "@aicore8/lib/client";
import { Locale } from "common";
import { EVENTS, toBatches, toMeltables, toOffers } from "common/pawn";

const FAR = { fallback: "PAWN_ERR_FAR" };

/** Sell menu: one snapshot of what the shop buys from the player, then sell and ask again. */
export async function pawn(shopId: string, title: string): Promise<void> {
  for (;;) {
    const result = await callAction(EVENTS.offers, [shopId], FAR);
    if (!result) return;
    const offers = toOffers(result.offers);
    if (offers.length === 0) return notify(Locale("PAWN_NOTHING"), "info");
    const pick = await menu({
      title,
      items: offers.map((o) => ({
        id: o.name,
        label: o.label,
        description: Locale("PAWN_OFFER", o.price, o.count),
      })),
    });
    const offer = offers.find((o) => o.name === pick);
    if (!offer) return;
    const values = await input({
      title: offer.label,
      confirm: Locale("PAWN_SELL"),
      fields: [
        {
          name: "count",
          label: Locale("PAWN_COUNT"),
          type: "number",
          min: 1,
          max: offer.count,
          placeholder: String(offer.count),
        },
      ],
    });
    const count = Math.floor(Number(values?.count));
    if (!values || !(count >= 1 && count <= offer.count)) continue;
    await callAction(EVENTS.sell, [shopId, offer.name, count], FAR);
  }
}

/** A shop that also melts: sell, hand items in to melt, or collect what has melted (kora_pawnshop). */
export async function counter(shopId: string, title: string): Promise<void> {
  const pick = await menu({
    title,
    items: [
      { id: "sell", label: Locale("PAWN_MENU_SELL"), icon: "money-bill-wave" },
      { id: "melt", label: Locale("PAWN_MENU_MELT"), icon: "flask" },
      { id: "collect", label: Locale("PAWN_MENU_COLLECT"), icon: "box-open" },
    ],
  });
  if (pick === "sell") return pawn(shopId, title);
  if (pick === "collect")
    return void (await callAction(EVENTS.collect, [shopId], FAR));
  if (pick === "melt") return melt(shopId, title);
}

/** The furnace: what melts now (with the time left), then pick an item and how many to hand in. */
async function melt(shopId: string, title: string): Promise<void> {
  const state = await callAction(EVENTS.meltState, [shopId], FAR);
  if (!state) return;
  const meltable = toMeltables(state.meltable);
  const batches = toBatches(state.batches);
  const pick = await menu({
    title,
    items: [
      ...batches.map((b, i) => ({
        id: `batch:${i}`,
        label: `${b.count}x ${b.label}`,
        description:
          b.readyIn > 0
            ? Locale("PAWN_MELT_LEFT", Math.ceil(b.readyIn / 60))
            : Locale("PAWN_MELT_READY"),
        icon: "clock",
        disabled: true,
      })),
      ...meltable.map((m) => ({
        id: m.name,
        label: m.label,
        description: Locale("PAWN_MELT_OFFER", m.count, m.minutes),
        icon: "flask",
      })),
    ],
  });
  const item = meltable.find((m) => m.name === pick);
  if (!item) return;
  const values = await input({
    title: item.label,
    confirm: Locale("PAWN_MELT"),
    fields: [
      {
        name: "count",
        label: Locale("PAWN_COUNT"),
        type: "number",
        min: 1,
        max: item.count,
        placeholder: String(item.count),
      },
    ],
  });
  const count = Math.floor(Number(values?.count));
  if (!values || !(count >= 1 && count <= item.count)) return;
  await callAction(EVENTS.melt, [shopId, item.name, count], FAR);
}

/** The closest vehicle within 6 m of the player, on foot. */
function vehicleNearby(): number | null {
  if (cache.vehicle !== false) return null;
  return nearestVehicle(6) || null;
}

export async function scrap(yardId: string): Promise<void> {
  const vehicle = vehicleNearby();
  if (vehicle === null) return notify(Locale("PAWN_ERR_NO_VEHICLE"), "warning");
  // The server runs the progress bar and pays when it ran out.
  await callAction(EVENTS.scrapStart, [yardId, VehToNet(vehicle)], FAR);
}
