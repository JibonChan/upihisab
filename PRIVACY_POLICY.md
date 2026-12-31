# Privacy Policy — UPI Hisab

**Effective Date:** December 31, 2026

UPI Hisab ("the App") is committed to protecting your privacy. This Privacy Policy explains how the App handles your information.

## 1. Data Stored Locally on Your Device
All expense records, categories, budgets, scan history, and settings are stored **locally on your device** using on-device storage (`AsyncStorage`). UPI Hisab does **not** operate any backend server that collects or stores your financial data.

## 2. Photos & Camera Access
- You explicitly choose which screenshots to scan or photograph using the system photo picker or camera.
- In the default **On-Device OCR (ML Kit)** mode, screenshots are processed **locally on your device** and are never uploaded anywhere.
- Images are never accessed in the background.

## 3. Optional Third-Party OCR Modes
If you voluntarily switch OCR Engine in **Settings** to:
- **Gemini Vision AI (BYO Key):** Selected screenshots are sent directly from your device to Google's Gemini API using **your own API key**. Refer to Google's Privacy Policy for how Google processes API requests.
- **Custom Backend OCR Proxy:** Selected screenshots are sent only to the HTTPS URL you configure.

## 4. Tracking, Analytics & Advertising
- UPI Hisab does **not** track you across apps or websites.
- UPI Hisab does **not** display ads or sell your data to third parties.

## 5. Data Export & Deletion
You can export your data as CSV or JSON anytime from **Settings → Data & Backup**, or permanently erase all stored expenses and scan history with **Settings → Clear All Local Data**. Uninstalling the App also deletes all local data.

## 6. Contact
For privacy questions or support, open an issue at https://github.com/JibonChan/upihisab/issues.
