# ai-pawnshop

Pawnshops that buy items at panel prices, and scrapyards that take unregistered vehicles apart for materials. Depends on ai-core (money) and ai-lib's UI (menu, input, prompts and progress); uses the active inventory through ai-core's inventory layer (lib `inventory`) and ai-vehicles (owned check).

## Decisions

- The sell menu takes one snapshot of the shop's offers per open (`offers`), sales return `{ ok }` and the menu asks again.
- Scrapping is a lib `progressFor` started by the `scrapStart` callback, which answers `{ ok }` at once; the yard, the distance and the empty driver seat are checked again after the bar, then the server deletes the vehicle. Only world vehicles are taken: a server-created vehicle (population type 7 "mission": rentals, job and service cars, owned cars, the armored truck) or one registered in ai-vehicles is refused (`PAWN_ERR_OWNED`).
- The scrap cooldown is a lib `KeyedCooldowns` by character id, so a reconnect does not reset it.
- Each shop and yard has its blip look in the panel (`blipStyle`, `blip` widget) next to its on / off switch.
- Opening hours per shop (`openFrom` / `openTo`, in-game clock through lib `world.getTime()`, both included, past midnight wraps, equal = always; lib `inHours`; kora_pawnshop): offers, sales and melting are refused while closed (`PAWN_ERR_CLOSED`); without a clock script the shop is always open.
- Melting (`server/melt.ts`, kora_pawnshop GPL-3.0): a shop's `melts` rows (item, minutes per piece, one or two results per piece). A shop with rows opens a counter menu (sell / melt / collect). Items handed in become a batch in the character's metadata `pawnMelts` (at most 5 at existing shops, 20 stored, epoch `readyAt`, crash order (a crash may lose, never duplicate): melt takes the items, writes the inventory at once through lib `inventory.save` (ai-core `SaveInventory`), and only after that puts the batch in the metadata and saves it (ai-core `SavePlayer`); collect saves the batches' removal (`SavePlayer`, 15 s at most) and only then gives the outputs (a failed save puts the batches back and refuses). An inventory without a save export falls back to its own timer: the batch is saved 35 s later and collect is refused until then (`PAWN_ERR_LOADING`, in-memory `unsettled`); melt and collect 1/s; a batch of a deleted shop is collected at any shop) and are collected at the same shop once ready; a batch is handed over whole or kept whole (`canCarryItems`). Defaults: goldchain, diamond_ring, rolex into goldbar (rolex also an electronickit).
- Settings (account, scrap time and cooldown) stay server-only; shops and yards are `sync: "all"` for the points and blips.

## Contracts

- Callbacks: `resource/common/pawn.ts`.

## Entry points

- Sales `resource/server/pawn.ts`, scrapping `resource/server/scrap.ts`, panel records `server/content.ts`; menus `resource/client/actions.ts`, interaction points (lib `Points` with blips, kept per record by `RecordObjects`) `resource/client/points.ts`.
