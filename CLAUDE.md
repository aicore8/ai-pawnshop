# ai-pawnshop

Pawnshops that buy items at panel prices, and scrapyards that take unregistered vehicles apart for materials. Depends on ai-core (money, menu, input, prompts, progress); uses the active inventory through ai-core's inventory layer (lib `inventory`) and ai-vehicles (owned check).

## Decisions

- The sell menu takes one snapshot of the shop's offers per open (`offers`), sales return `{ ok }` and the menu asks again.
- Scrapping is the two-step timed action (lib `PendingActions`: token, 80% time check); the vehicle is deleted on the server. Only world vehicles are taken: a server-created vehicle (population type 7 "mission": rentals, job and service cars, owned cars, the armored truck) or one registered in ai-vehicles is refused (`PAWN_ERR_OWNED`).
- The scrap cooldown is a lib `KeyedCooldowns` by character id, so a reconnect does not reset it.
- Each shop and yard has its blip look in the panel (`blipStyle`, `blip` widget) next to its on / off switch.
- Opening hours per shop (`openFrom` / `openTo`, in-game clock through lib `world.getTime()`, both included, past midnight wraps, equal = always; lib `inHours`; kora_pawnshop): offers, sales and melting are refused while closed (`PAWN_ERR_CLOSED`); without a clock script the shop is always open.
- Melting (`server/melt.ts`, kora_pawnshop GPL-3.0): a shop's `melts` rows (item, minutes per piece, one or two results per piece). A shop with rows opens a counter menu (sell / melt / collect). Items handed in become a batch in the character's metadata `pawnMelts` (at most 5 at existing shops, 20 stored, epoch `readyAt`, crash order: ai-inventory writes within 30 s, metadata only every 5 min, so melt saves the batch through `SavePlayer` 35 s later (once the inventory wrote the taken items; skipped while a newer batch settles) and collect saves at once through ai-core `SavePlayer`, and collect is refused for 35 s after a melt (`PAWN_ERR_LOADING`) so that save cannot store a batch whose items come back: a crash may lose a melt or a collect, never duplicate one, except a regular metadata flush landing in the 30 s after a melt; melt and collect 1/s; an inventory save export would close it; the 35 s assume ai-inventory's 30 s write, a slower adapted inventory widens the window; a batch of a deleted shop is collected at any shop) and are collected at the same shop once ready; a batch is handed over whole or kept whole (`canCarryItems`). Defaults: goldchain, diamond_ring, rolex into goldbar (rolex also an electronickit).
- Settings (account, scrap time and cooldown) stay server-only; shops and yards are `sync: "all"` for the points and blips.

## Contracts

- Callbacks: `resource/common/pawn.ts`.

## Entry points

- Sales `resource/server/pawn.ts`, scrapping `resource/server/scrap.ts`, panel records `server/content.ts`; menus `resource/client/actions.ts`, interaction points (lib `Points` with blips, kept per record by `RecordObjects`) `resource/client/points.ts`.
