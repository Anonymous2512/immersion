# Immersion: single-use QR lunch coupons

**Students claim a QR lunch coupon on their phone, staff scan it with an Android app, and each coupon
works exactly once, even when two phones scan it at the same moment.**

Built for the campus immersion events of the Penetration Testing Centre (PTC), BITS Pilani Work
Integrated Learning Programmes. Students open the event link, enter their name and date of birth and
get a QR code. Organisers upload the student list as an Excel workbook, run the event from a dashboard
and download attendance as Excel or CSV.

| Get a coupon | Show it at lunch | Run the event |
|---|---|---|
| <img src="docs/student-form.jpg" width="200" alt="Student form"> | <img src="docs/student-coupon.jpg" width="200" alt="Student QR code"> | <img src="docs/dashboard.jpg" width="420" alt="Dashboard"> |

**Stack:** Next.js 16 and React 19 (TypeScript), PostgreSQL, Expo / React Native, ExcelJS, Docker.
Deployed on Vercel with Neon PostgreSQL.

## How it works

```mermaid
flowchart LR
  S[Student phone<br/>web page] -->|name + date of birth| API
  D[Admin dashboard] -->|events, Excel rosters, exports| API
  M[Android scanner app<br/>Expo / React Native] -->|redeem scan| API
  API[Next.js API<br/>Vercel] --> PG[(PostgreSQL<br/>Neon)]
```

- **One lunch each.** A redemption is inserted in a transaction that locks the student's row, and the database has unique constraints on both coupon and student. Two phones scanning together cannot both succeed.
- **Lost connections.** Each scan carries its own ID. If the reply is lost, "Try again" reports how that scan really ended.
- **Matching names.** The date of birth must match exactly. The name may be in any order or case, and may leave out a surname or use initials.
- **Privacy.** Only Student ID, name and a keyed hash of the date of birth are stored. The workbook is never saved. QR codes hold a random code and nothing else. Deleting an event deletes everything about it.
- **`APP_SECRET`** keys those hashes. If it is ever changed, upload the rosters again.

The main code is in [`web/src/lib`](web/src/lib): [`coupons.ts`](web/src/lib/coupons.ts) (issue and redeem), [`identity.ts`](web/src/lib/identity.ts) (names and dates), [`roster.ts`](web/src/lib/roster.ts) (Excel). The single-use rule is in [`001_init.sql`](web/db/migrations/001_init.sql).


## Tests

`npm test` in `web/` runs the production build against a real, temporary PostgreSQL: 20 of 20
automated tests pass. They cover Excel import, coupon issue, wrong details and guessing limits,
single use, admin operations and access control. One test sends 20 simultaneous scans of the same
coupon and expects exactly one success. The full results, including what has **not** been tested
yet (the Android app on a real phone), are in [TEST_REPORT.md](TEST_REPORT.md).

## Local development

Needs Node 22.18 or newer. In `web/`:

```powershell
npm install
```
```powershell
Copy-Item .env.example .env.dev
```

Fill in `APP_SECRET`, then run `npm run db:local` in one terminal and, in another, `npm run db:migrate`, `npm run admin:create` and `npm run dev`. The local database is a real PostgreSQL kept in `web/.pgdata`.

Run the tests with `npm run build` and then `npm test`. They use their own temporary database.

With Docker instead, from this folder:

```powershell
docker compose --env-file web/.env.dev up -d --build
```
```powershell
docker compose exec web node scripts/create-admin.mjs
```


## Running events and deploying

The step-by-step guide for organisers and maintainers (creating events, admin accounts, installing
the scanner app, deploying) is in [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Student data

Rosters are never committed: `.gitignore` excludes all Excel and CSV files, along with passwords and signing keys. The people in the screenshots are invented.

The BITS Pilani name, seal and WILP logo belong to BITS Pilani.
