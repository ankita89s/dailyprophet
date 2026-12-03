# Daily Prophet for Android

A native Android shell around the shared web app in `../web`. There's one codebase: every screen
and feature is the same as the website. The native side adds:

- **Google sign-in for Drive sync.** Google blocks its sign-in pages inside app web views, so
  Android signs in natively and hands the web app a Drive access token.
- **Real notifications** with ✓ Done / Snooze 15m / 1h. They arrive with the app closed, come
  back after a reboot, and fire once each. Number habits (water, protein) get **Log it** instead,
  which opens the Habits page.
- **File picking** for imports (Keep Takeout, .ics, backups) and saving exports to **Downloads/DailyProphet**.
- **Light/dark** follows the phone.

## One-time setup

1. **Android OAuth client** (Google Cloud console → project `lyrical-amulet-516518-n8` →
   APIs & Services → Credentials → Create credentials → OAuth client ID → **Android**):
   - Package name: `com.ankita.dailyprophet`
   - SHA-1 (this Mac's debug key): `EB:34:98:16:ED:C0:A5:9B:AF:10:DE:CE:81:AA:1B:5C:74:7A:A5:E0`

   There's no client ID to copy into the app. Google matches the package name and SHA-1. The Drive
   API and consent screen you already set up for the website are shared.
2. Install **Android Studio** from developer.android.com/studio. It brings the Android SDK and Gradle.

## Build and install on your phone

1. Android Studio → **Open** → choose this `android` folder. Let it finish "Gradle sync". It
   downloads the SDK and libraries the first time.
2. On the phone: Settings → About phone → tap **Build number** 7 times, then
   Developer options → **USB debugging** on. Plug the phone in and allow the computer.
3. Choose your phone in the device menu and press **Run ▶**.
4. In the app: Settings → **Google Drive sync** → **Sign in with Google** → pick your account and
   allow Drive. Pick **Use Drive's data**, because the phone starts empty.
5. Allow notifications when asked. For exact reminder times on Android 12+, also allow
   Settings → Apps → Daily Prophet → **Alarms & reminders**.

To get an `.apk` file instead: Build → Build App Bundle(s)/APK(s) → **Build APK(s)**.

## Notes
- The web app is bundled from `../web` at build time. After changing the website, press Run again
  to update the phone.
- Data lives in the app's own storage. It syncs with the website and your other devices through
  My Drive/DailyProphet, using your Google email as the profile.
- A release build signed with a different key needs its SHA-1 added as another Android OAuth client.
