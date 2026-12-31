# UPI Hisab — GPay & PhonePe Screenshot Expense Tracker

A React Native (Expo + TypeScript) mobile app designed for shipping to both the **Google Play Store** and **Apple App Store**.

## Features
- **Upload Daily Screenshots**: Select single or multiple payment history screenshots from **Google Pay (GPay)** or **PhonePe** (or take a photo).
- **Smart Parsing & Verification**: Extracts merchant, amount (`₹`), date, time, debit/credit direction, transaction status, and UTR/UPI reference numbers.
- **Duplicate & Failed Payment Detection**: Automatically flags and unchecks duplicate entries across overlapping screenshots and excludes `Failed` / `Pending` transactions from spend totals.
- **Auto-Categorization**: Indian UPI-aware merchant rules (Food & Dining, Groceries, Transport & Fuel, Shopping, Bills & Recharge, Entertainment, Health & Pharmacy, Transfer, Income & Refund).
- **Review Before Saving**: Edit merchants, amounts, and categories before importing into your ledger.
- **Dashboard & Analytics**: Today's spend, daily budget progress bar, monthly totals, and top spending categories.
- **Search, Filter & Export**: Filter by debit/credit or app (GPay/PhonePe), search by merchant or UTR, and export to **CSV** or **JSON**.
- **Pluggable OCR Pipeline**: Supports on-device ML Kit OCR (EAS Dev/Production builds), Gemini Vision API (BYO key), Custom Backend OCR Proxy, pasted text, and built-in sample receipts.

## Quick Start
```bash
cd snapspend
npm install
npx expo start
```
Scan the QR code with Expo Go (iOS/Android) to test immediately using the built-in sample GPay/PhonePe screenshots or your Gemini Vision key.

## Run Unit Tests & Type Check
```bash
npm test
npx tsc --noEmit
```

## Shipping to Stores
See [STORE_SUBMISSION.md](./STORE_SUBMISSION.md) for EAS Build commands and store review checklist.
