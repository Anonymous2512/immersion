# BITS WILP Immersion

Lunch coupons for campus immersions, by the Penetration Testing Centre (PTC), BITS Pilani Work Integrated Learning Programmes.

Students open a link, enter their name and date of birth, and get a QR code. Staff scan it at lunch with an Android app. Each code works once, and attendance downloads as an Excel file.

| Get a coupon | Show it at lunch | Run the event |
|---|---|---|
| <img src="docs/student-form.jpg" width="200" alt="Student form"> | <img src="docs/student-coupon.jpg" width="200" alt="Student QR code"> | <img src="docs/dashboard.jpg" width="420" alt="Dashboard"> |

| | |
|---|---|
| Admin dashboard | https://immersion-lunch.vercel.app/admin |
| Student page | `https://immersion-lunch.vercel.app/immersion/<event>` (each event shows its own link) |
| Android app | [bits-wilp-immersion.apk](bits-wilp-immersion.apk) |
| Test results | [TEST_REPORT.md](TEST_REPORT.md) |

## Running an event

1. Sign in to the dashboard and choose **Create an event**. Coupons can be scanned between the two times you set.
2. Under **Student list**, choose the Excel workbook, check the preview, then choose **Save changes**.
3. Share the **Student link** on WhatsApp, or show its QR code on a screen.
4. At lunch, open the BITS WILP Immersion app on a phone, pick the event and point it at each student's QR code.
5. Afterwards, choose **Download Excel** for the attendance list.

Uploading a newer workbook only adds people who are not on the list yet, and applies corrections to those who are. Someone counts as already listed if their Student ID, or their name and date of birth, match. It never removes anyone or resets a used coupon.

**Renaming an event** gives it a new student link, and the previous link stops working. Share the new one.

**Scanned by mistake, or while testing?** Under **Attendance**, choose **Make QR work again** next to the person. Their same QR code can then be scanned once more.

**Camera crew, staff or guests?** Under **Extra QR codes**, type a name and send them the picture that downloads.

To let others scan, add them under **Team**. "Scan coupons in the app" accounts cannot open the dashboard. Only the master account (above) can remove team members; sign in as it to do so.

## Admin login

Run this in `web/`. It asks for your email, name and a password, and also resets a forgotten password:

```powershell
npx vercel@latest env run -e production -- node scripts/create-admin.mjs
```

### Backup "master" admin

A hidden break-glass account for if the normal admin is lost. It signs in and does everything, but never
appears in the Team list or the user API, and the dashboard cannot change or turn it off. Add `--hidden`:

```powershell
npx vercel@latest env run -e production -- node scripts/create-admin.mjs --hidden
```

Store its details in a password manager. To change or remove it, run the same script again (resetting it
keeps it hidden), or delete its row from the `admin_users` table.

## Installing the Android app

1. Send `bits-wilp-immersion.apk` to the phone (USB, Drive or WhatsApp) and open it. It needs Android 7 or newer.
2. If Android asks, allow installing from that source. Play Protect may warn because the app is not from the Play Store.
3. Sign in with your dashboard email and password, and allow the camera.

## How it works

```text
web/      Next.js: student page, dashboard and API     (Vercel, Singapore)
          PostgreSQL                                   (Neon, Singapore)
mobile/   Expo / React Native scanner app, uses the same API
```

- **One lunch each.** A redemption is inserted in a transaction that locks the student's row, and the database has unique constraints on both coupon and student. Two phones scanning together cannot both succeed.
- **Lost connections.** Each scan carries its own ID. If the reply is lost, "Try again" reports how that scan really ended.
- **Matching names.** The date of birth must match exactly. The name may be in any order or case, and may leave out a surname or use initials.
- **Privacy.** Only Student ID, name and a keyed hash of the date of birth are stored. The workbook is never saved. QR codes hold a random code and nothing else. Deleting an event deletes everything about it.
- **`APP_SECRET`** keys those hashes. If it is ever changed, upload the rosters again.

The main code is in `web/src/lib`: `roster.ts` (Excel), `identity.ts` (names and dates), `coupons.ts` (issue and redeem).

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

## Deploying changes

Website, from `web/` (new database migrations are applied first):

```powershell
npx vercel@latest deploy --prod
```

Android app, from `mobile/`, with `JAVA_HOME` (JDK 17) and `ANDROID_HOME` set. Raise `versionCode` in `app.json` first:

```powershell
node build-apk.mjs https://immersion-lunch.vercel.app
```

If Gradle reports "Unable to establish loopback connection", set `JAVA_TOOL_OPTIONS` to `-Djdk.net.unixdomain.tmpdir=` followed by any existing folder.

Back up `mobile/release.keystore` and `mobile/keystore.properties`. They are not in Git, and without them phones must uninstall the app before updating.

## Settings

See [web/.env.example](web/.env.example). On Vercel they are under Project, Settings, Environment Variables. `ORG_NAME` changes the name shown. The logo and centre name are in `web/src/app/brand.tsx` and `web/public`.

## Student data

Rosters are never committed: `.gitignore` excludes all Excel and CSV files, along with passwords and signing keys. The people in the screenshots are invented.

The BITS Pilani name, seal and WILP logo belong to BITS Pilani.
