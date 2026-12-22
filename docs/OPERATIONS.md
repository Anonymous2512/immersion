# Operating Immersion

Step-by-step guide for the people who run events and deploy the app. The project overview is in the [README](../README.md).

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

See [web/.env.example](../web/.env.example). On Vercel they are under Project, Settings, Environment Variables. `ORG_NAME` changes the name shown. The logo and centre name are in `web/src/app/brand.tsx` and `web/public`.

