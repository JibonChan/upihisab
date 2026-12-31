# UPI Hisab — GPay & PhonePe Screenshot Expense Tracker

A privacy-first **React Native (Expo SDK 58 + TypeScript)** mobile app that turns daily **Google Pay (GPay)** and **PhonePe** payment history screenshots into a clean, categorized expense ledger — built for both the **Google Play Store** and **Apple App Store**.

> **Latest Release:** Download `UPIHisab-v1.0.0.apk` from [GitHub Releases](https://github.com/JibonChan/upihisab/releases/latest).

---

## Features

### Smart Screenshot Scanning (100% Offline)
- **GPay & PhonePe Support** — Upload single or multiple daily payment history screenshots (or capture via camera), including dark-mode scrolling screenshots.
- **Bundled On-Device ML Kit OCR** — Runs locally on your phone with zero internet or API key required.
- **Row Reconstruction** — Groups ML Kit text lines by vertical position so left-column merchant names and right-column `₹` amounts stay paired accurately.
- **Smart `₹` Symbol Detection** — Fixes common Latin OCR misreads of `₹` (such as `75,000` for `₹5,000`) with two configurable offline modes in **Settings**:
  - **First-Char Shape Check (Default)** — Crops the first glyph of any `7`-prefixed right-side amount and checks for `₹`'s double horizontal bar before converting.
  - **Assume First Char is `₹`** — Directly strips a leading `7` on right-side amounts when your screenshots always begin amounts with `₹`.
- **Optional Cloud OCR Modes** — Supports bring-your-own-key **Gemini Vision AI** or a **Custom Backend OCR Proxy** in Settings.
- **Handles Real-World Formats** — Skips monthly summary headers (`December ₹65,748.51`, `DEC 2026 + ₹33,353 >`), parses wrapped multi-line merchant names, supports PhonePe labels (`Paid to`, `Payment to`, `Received from`, `AUTOPAY`), and resolves relative dates (`1 day ago`, `Today`, `Yesterday`).

### Accurate Expense Checking
- **Count-Aware Duplicate Protection** — Flags already-saved transactions (preferring UTR/UPI Ref ID when available) while still allowing legitimate same-day repeat payments to the same merchant.
- **Failed & Pending Filtering** — Automatically detects and excludes `Failed` and `Pending` attempts from spend totals.
- **Live Checking Rules** — Toggle **Auto-skip duplicate payments** and **Auto-skip failed & pending** in Settings; extracted review items update immediately.
- **Review Before Saving** — Edit any merchant, amount, or category inline before importing into your ledger.
- **Indian UPI Auto-Categorization** — Automatically sorts merchants into Food & Dining, Groceries, Transport & Fuel (including Indian vehicle plate numbers), Shopping, Bills & Recharge, Entertainment, Health & Pharmacy, Transfer, and Income & Refund.

### Dashboard, Ledger & Design
- **Daily & Monthly Dashboard** — Today's spend, daily budget progress bar, monthly totals, received credits, top spending categories, and recent activity.
- **Search & Filter Ledger** — Search by merchant name or UTR, filter by Paid/Received or GPay/PhonePe, grouped by date with daily spend subtotals.
- **Add & Edit Transactions** — Full modal editor for manual entries, notes, categories, and deletions.
- **Dark / Light / System Mode** — Full theme support across every screen, modal, dialog, tab bar, and status bar.
- **Lively UI & Animations** — Animated startup logo splash screen, 2-cycle scanning laser overlay during OCR extraction, smooth screen transitions, haptic feedback, and custom in-app popup dialogs & floating toast notifications.
- **Currency Picker** — Choose `₹`, `$`, `€`, or `£` in Settings.

### Privacy & Data Portability
- **Local-First Storage** — All expenses, scan history, and settings live on your device (`AsyncStorage`). No account, no login, no ads, and no tracking.
- **CSV & JSON Export** — Share your expense ledger as CSV or a full JSON backup anytime from **Settings → Data & Backup**.
- **One-Tap Data Reset** — Permanently erase local expenses and scan history with **Settings → Clear All Local Data**.
- See [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) for full details.

---

## Quick Start

```bash
git clone https://github.com/JibonChan/upihisab.git
cd upihisab
npm install
npx expo start
```

> **Note:** On-device ML Kit OCR requires a native APK / EAS Development Build (it does not run inside Expo Go).

### Verify Locally

```bash
npm run typecheck   # TypeScript strict check
npm test            # Unit tests (parser, categorizer, deduplicator, OCR layout)
```

### Build Android APK Locally

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# Output: android/app/build/outputs/apk/release/app-release.apk
```

---

## Publishing to App Store & Play Store

UPI Hisab is preconfigured with `app.json` (including Apple's `ios.privacyManifests` / `PrivacyInfo.xcprivacy`) and `eas.json` for cloud builds via **EAS Build**.

See [STORE_SUBMISSION.md](./STORE_SUBMISSION.md) for the complete **Apple App Store Connect** and **Google Play Console** checklists and build commands.

---

## Project Structure

```text
upihisab/
├── App.tsx                       # Root navigation, theme provider & animated splash
├── app.json                      # Expo config, permissions & iOS privacy manifest
├── eas.json                      # EAS Build & Submit profiles (iOS / Android)
├── PRIVACY_POLICY.md             # Store-ready privacy policy
├── STORE_SUBMISSION.md           # App Store & Play Store release guide
├── scripts/
│   └── patch-mlkit-ocr.js        # Native Android ML Kit + ₹ shape check patch (postinstall)
├── src/
│   ├── components/               # AnimatedSplash, ScanningOverlay, ExpenseRow, ExpenseModal, ScreenFadeIn
│   ├── constants/                # Categories & keywords
│   ├── context/                  # AppContext (state/theme) & FeedbackContext (dialogs/toasts)
│   ├── screens/                  # HomeScreen, ScanScreen, ExpensesScreen, SettingsScreen
│   ├── services/                 # upiParser, ocrService, ocrLayout, categorizer, deduplicator, exportService
│   ├── storage/                  # AsyncStorage persistence layer
│   ├── utils/                    # Currency, date & formatting helpers
│   ├── theme.ts                  # Light & Dark color palettes and spacing tokens
│   └── types.ts                  # Core TypeScript domain types
└── tests/
    └── parser.test.ts            # Unit tests covering real GPay & PhonePe screenshot formats
```

---

## License

Licensed under the [MIT License](./LICENSE).
