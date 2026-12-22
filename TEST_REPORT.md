# Test report, 4 December 2026

## Automated: 20 of 20 passed

`npm test` in `web/` runs the production build against a real, temporary PostgreSQL.

| Requested test | What was checked | Result |
|---|---|---|
| 1. Excel import | The supplied workbook gives 24 students (19 + 5) from both sheets, 21 with Excel serial dates and 3 with `#` dates. All 24 then claimed their own coupon by name and date of birth. Blank, duplicate and malformed rows are reported. Uploading again keeps redemptions and never lists anyone twice, even if their Student ID changed. | Passed |
| 2. Coupon generation | Right student, one coupon however often they return, random code with no personal data | Passed |
| 3. Invalid details | Wrong date or name is refused. Repeated guessing is blocked without blocking classmates on the same Wi-Fi. | Passed |
| 4. Single use | First scan succeeds, second is rejected. Also invalid, cancelled, expired, inactive and wrong-event coupons. | Passed |
| Make QR work again | A used or cancelled code works again, once, and only an administrator can do it | Passed |
| Extra QR codes | Created from a name alone, scan once, appear in the attendance export | Passed |
| Renaming an event | The student link changes with the name, and the old link stops working | Passed |
| 5. Concurrent redemption | 20 simultaneous scans of one coupon, for 3 students: exactly 1 success and 19 rejections each time | Passed |
| 6. Admin operations | Create, upload, turn on and off, link, statistics, history, CSV and Excel export, delete | Passed |
| Hidden master admin | A backup admin signs in and works, but is absent from the Team list and the user API, and cannot be changed from the dashboard | Passed |
| Remove admins | Only the master account can delete team members; a normal admin is refused. Past scans stay in the records | Passed |
| Access control | Signed-out, scanner-only and switched-off accounts are refused where they should be, including requests for a dashboard page without its layout | Passed |

## Checked by hand in a browser, on the local server

Student form, error message, QR screen and used-coupon screen at phone size. Dashboard sign-in, statistics, attendance table, upload preview, extra QR codes and making a used code work again.

## Live site

Home page, sign-in page, API and database respond over HTTPS without a Vercel login. **Not yet tested live:** a full upload, claim and redemption, which needs a signed-in administrator.

## Android app

The code type-checks, all 20 Expo project checks pass, and the APK builds, is signed and contains the live website address.

**Not yet tested:** running it on a phone. That covers the camera permission, scanning, torch, sounds and sign-in to the live site. No phone or emulator was available.

## Docker

The Compose file is valid, but the containers were **not run** because Docker was not running on this PC.
