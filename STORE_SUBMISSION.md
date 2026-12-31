# Publishing UPI Hisab — Apple App Store & Google Play Store

This project is built with **React Native + Expo SDK 58** and preconfigured with `app.json` (including Apple's required `privacyManifests` / `PrivacyInfo.xcprivacy`) and `eas.json` for cloud builds via **EAS Build**.

---

## 1. Prerequisites
- **Expo account:** https://expo.dev (free tier works for builds).
- **Apple Developer Program:** \$99/year (for App Store & TestFlight).
- **Google Play Developer account:** \$25 one-time (for Play Store).
- **Public Privacy Policy URL:** Host [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) on GitHub Pages or your website and paste the URL into App Store Connect and Google Play Console.

---

## 2. Build & Submit to Apple App Store (iOS)

```bash
npm install -g eas-cli
eas login
eas init

# 1. Build production .ipa in the cloud (no Mac required!)
eas build --profile production --platform ios

# 2. Submit directly to App Store Connect / TestFlight
eas submit --platform ios
```

### App Store Connect Checklist
- **Bundle ID:** `com.upihisab.expensetracker`
- **App Name:** `UPI Hisab`
- **Subtitle:** `Scan GPay & PhonePe Expenses` (under 30 chars)
- **Category:** Finance (Primary) • Utilities (Secondary)
- **Age Rating:** 4+
- **Export Compliance:** Already configured (`ITSAppUsesNonExemptEncryption: false` in `app.json`).
- **Privacy Manifest (`PrivacyInfo.xcprivacy`):** Already configured in `app.json` (`ios.privacyManifests`) covering `UserDefaults`, `FileTimestamp`, and `DiskSpace` with `NSPrivacyTracking: false`.
- **App Privacy Questionnaire (App Store Connect):**
  - Data Used to Track You: **None**
  - Data Collected: **None** (all default processing & storage is strictly on-device!)
- **Screenshots Required:**
  - iPhone 6.9" (1320 × 2868) or 6.7" (1290 × 2796) — capture Home, Scan Review, Expenses, and Settings (Light & Dark mode).
- **App Review Notes (recommended):**
  > UPI Hisab helps users track daily expenses by scanning payment history screenshots they pick from their photo library (GPay/PhonePe). All OCR runs locally on-device using bundled ML Kit, and all data stays on the device. No login or account is required. You can also test by tapping "Or paste transaction history text" inside the Scan tab or adding a manual transaction from Home.

---

## 3. Build & Submit to Google Play Store (Android)

```bash
# Production Android App Bundle (.aab)
eas build --profile production --platform android

# Submit to Play Console internal testing track
eas submit --platform android
```

### Google Play Console Checklist
- **Package Name:** `com.upihisab.expensetracker`
- **App Name:** `UPI Hisab`
- **Short Description (≤ 80 chars):** `Track GPay & PhonePe expenses offline from payment history screenshots.`
- **Full Description highlights:** On-device ML Kit OCR, zero cloud uploads by default, smart `₹` symbol detection, duplicate & failed payment filtering, Dark/Light/System mode, CSV & JSON export.
- **Category:** Finance • **Ads:** No • **Content Rating:** Everyone
- **Graphics Required:**
  - App icon: `512 × 512` PNG (use `assets/icon.png`)
  - Feature graphic: `1024 × 500` PNG
  - Phone screenshots: 2–8 screenshots (Home, Scan Review, Expenses, Settings in Light & Dark mode)
- **Data Safety Questionnaire:**
  - Does your app collect or share any required user data types? **No** (default on-device OCR stores all data strictly on the user's phone).
  - Is data encrypted in transit? **Yes** (if user voluntarily enables optional HTTPS OCR modes).
  - Can users request data deletion? **Yes** (in-app **Settings → Clear All Local Data** or uninstall).
- **Photo & Video Permissions Policy:**
  - `expo-image-picker` uses Android's **system Photo Picker** on Android 13+. If Play Console asks you to justify `READ_MEDIA_IMAGES`, select one-time photo selection or remove it from `android.permissions` in `app.json` (Android 13+ Photo Picker works without it).
- **New Personal Developer Accounts:** Google requires **12 testers opted in for 14 consecutive days** on Closed Testing before unlocking Production access.
- **Privacy Policy URL:** Link to your hosted `PRIVACY_POLICY.md`.

---

## 4. Security Notes for Public Release
- Never bundle hardcoded API keys in client code. If offering cloud OCR to all users in a future update, use **Custom Backend OCR Proxy** in `Settings`.
- Keep `react-native-mlkit-ocr` patched cleanly via `scripts/patch-mlkit-ocr.js` (runs automatically on `postinstall`).
