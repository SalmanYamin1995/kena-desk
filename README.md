# Kena Desk POS

An offline-safe point of sale for a supershop. The till keeps selling when the
network or the server is down, and uploads everything to your own PostgreSQL
database when the connection returns.

Built with Next.js, React, TypeScript, Tailwind CSS, Zustand, IndexedDB and
PostgreSQL.

![Point of sale screen with a cart of six items](docs/images/point-of-sale.png)

## What it does

- Sell by barcode scanner, search or tapping a product, with line discounts, VAT, held carts and split payments (cash, card, mobile)
- Print 80 mm receipts with a barcode, reprint and refund
- Manage products and stock, with low-stock warnings
- Daily figures and cash drawer reconciliation per shift
- Attach a customer's phone number to a sale (optional) and see how often and how much they have bought
- Keep working offline, and show what has and has not reached the server

| Checkout with customer history | Receipt |
|---|---|
| ![Payment window showing two earlier purchases for a phone number](docs/images/checkout.png) | ![Receipt after a completed sale](docs/images/receipt.png) |

| Selling offline | Reports |
|---|---|
| ![Sales history with two sales marked not synced](docs/images/offline-history.png) | ![Daily revenue, payment methods and top sellers](docs/images/reports.png) |

![Inventory screen](docs/images/inventory.png)

## How offline works

![The till saves to IndexedDB and a queue, uploads queued changes to the Next.js API and PostgreSQL on your server, and receives the product catalogue back](docs/images/how-offline-works.svg)

- Every change is saved on the till first, together with a queue entry, then uploaded at once if possible.
- While the server or database is unreachable, the queue waits. It is sent in order when the connection returns.
- Each entry has a unique id, so a retried upload never records a sale twice or moves stock twice.
- Tills send stock movements ("sold 2"), not totals. If two offline tills sell the last item, both sales are kept and stock shows below zero.
- The app itself is cached on the till, so it opens and reloads with no connection.

The side menu shows `Synced`, `Offline · N waiting` or `N need attention`, and each sale is marked in the history.

## Set up

You need Node.js 20.9 or later and a PostgreSQL server.

**1. Get the code and install**

```
git clone https://github.com/SalmanYamin1995/kena-desk.git
cd kena-desk
npm install
```

**2. Create a database**

In `psql` or any PostgreSQL client:

```sql
create database kena_desk;
```

**3. Add the environment variable**

Create a file named `.env.local` in the project folder. Git ignores it; never commit it.

| Variable | Required | What it is |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string, as `postgres://USER:PASSWORD@HOST:5432/kena_desk` |

Encode special characters in the password (for example `@` as `%40`).

**4. Create the tables and a till**

```
npm run db:setup
npm run till:add T1
```

`db:setup` also loads a demo catalogue into an empty database. It is safe to run again, and you should after updating the code.

`till:add` prints the till's key **once**. The code (1 to 8 of `A-Z` and `0-9`) appears in that till's invoice numbers, such as `INV-T1-261219-0001`.

**5. Build and start**

```
npm run build
npm start
```

Open http://localhost:3000, paste the till key, and start selling. Setting up a till needs a connection; selling afterwards does not.

### More tills

Run `npm run till:add T2` (and so on), one per device. A key works on one device only. If a device is lost or its browser data cleared, run `till:add` with the same code to issue a new key.

Tills on other devices must open the app over **HTTPS**. Browsers allow offline caching only on HTTPS or `localhost`, so a plain `http://` address on your shop network will not work. Put the server behind a reverse proxy with a certificate.

## Try the offline mode

1. Start the app with `npm run build` and `npm start`, and set up a till.
2. Stop the server.
3. Reload the page and make a sale. The menu shows `Offline · 1 waiting`.
4. Start the server again. Within a minute it shows `Synced`.

Offline loading does not work under `npm run dev`.

## Development

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Tests (no PostgreSQL needed; they use an in-memory one) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build and service worker |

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
- There are no staff logins. Anyone at a set-up till can use it.
- History, reports and refunds cover the till you are on, not the whole shop.
- Card and mobile payments are recorded, not processed: no terminal or gateway is connected.
- Refunds are for a whole sale.
- If a till's browser data is wiped or the device is lost during an outage, sales not yet uploaded are gone.
- Phone numbers are personal data. Collect them only with the customer's knowledge, and protect your database.
- Back up the database yourself.

