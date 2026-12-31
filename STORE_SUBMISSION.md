# Shipping AutoHisab to Google Play Store & Apple App Store

This project is built with **React Native + Expo** and preconfigured with `app.json` and `eas.json` for cloud builds via **EAS Build**.

## 1. Prerequisites
- An [Expo](https://expo.dev) account (free tier works for builds).
- A **Google Play Developer** account (\$25 one-time) for Android.
- An **Apple Developer Program** membership (\$99/year) for iOS.
- Replace `com.autohisab.expensetracker` in `app.json` with your own unique reverse-domain identifier.

## 2. Enable On-Device Offline OCR (Optional Native Module)
Expo Go cannot load custom native ML Kit modules, so the app gracefully runs with:
- Built-in sample GPay / PhonePe receipts
- Pasted OCR text (from iOS Live Text / Google Lens)
- User-supplied **Gemini Vision API** or **Custom Backend OCR Proxy**

To enable **100% offline on-device ML Kit OCR** in your Play Store / App Store binaries:
```bash
npm install react-native-mlkit-ocr
npx eas build --profile development --platform android
```
`src/services/ocrService.ts` automatically detects and uses `react-native-mlkit-ocr` when present in the binary.

## 3. Build for Testing (Internal APK / TestFlight)
```bash
npm install -g eas-cli
eas login
eas init

# Android APK for direct phone install
eas build --profile preview --platform android

# iOS internal build (TestFlight / Ad Hoc)
eas build --profile production --platform ios
```

## 4. Build & Submit Production Store Releases
```bash
# Google Play Store (.aab)
eas build --profile production --platform android
eas submit --platform android

# Apple App Store (.ipa)
eas build --profile production --platform ios
eas submit --platform ios
```

## 5. Store Compliance Checklist
- **Privacy Policy URL**: Required by both Play Store and App Store because the app accesses user-selected photos and stores personal expense records. State clearly whether screenshots stay on-device or are sent to your OCR endpoint.
- **Google Play Photo Permissions**: We only request `READ_MEDIA_IMAGES` via the system photo picker; if your store review asks for reduced scope, keep using `expo-image-picker` (Android Photo Picker API).
- **Data Safety / App Privacy Labels**:
  - Financial Info → Purchase history (stored locally on device unless you add cloud sync).
  - Photos → User-selected screenshots for OCR extraction only.
- **Do NOT bundle hardcoded API keys**: For a public store launch using AI Vision OCR, configure **Custom Backend OCR Proxy** in `Settings` so your key stays on your server.
