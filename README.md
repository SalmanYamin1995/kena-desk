# Kena Desk POS

Point of sale for a supershop: Next.js, TypeScript, Tailwind, Zustand.

```
npm install
npm run dev
```

Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Offline and sync

**Status: planned, not built yet.** Today all data stays in this browser and nothing is sent to a server.

The requirement is an offline-safe POS with our own Postgres server as the main store:

- While the remote database is reachable, changes sync to it.
- While it is unreachable, the till keeps working and saves everything to a local database on the device.
- When the connection returns, the saved changes are pushed to the remote database automatically.


## Keys

| Key | Action |
|-----|--------|
| F2 | Focus the scan / search field |
| F4 | Hold the current cart |
| F8 | Clear the cart (with undo) |
| F9 | Take payment |
| Enter | Add scanned item, or complete the sale |

## Before real use

- Shop details are placeholders in `src/lib/config.ts`.
- Products, prices and VAT rates in `src/lib/seed.ts` are demo data. Check the current VAT rates.
- Data is saved in this browser only (localStorage). There is no server, login or multi-till sync.
- Card and mobile payments are recorded, not processed: no terminal or gateway is connected.
- Refunds are for a whole sale.
