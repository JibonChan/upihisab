import * as FileSystem from 'expo-file-system';
import type { AppSettings, OcrResult, PaymentApp } from '../types';

import { reconstructOcrRows, type MlkitBlock } from './ocrLayout';
export { reconstructOcrRows, type MlkitBlock, type MlkitLine, type MlkitBounding } from './ocrLayout';

/**
 * Dynamically attempts to invoke an on-device ML Kit OCR module if installed
 * in an EAS Development Build / production APK binary.
 */
async function tryNativeOnDeviceOcr(imageUri: string): Promise<string | null> {
  try {
    // Optional native module: react-native-mlkit-ocr (included in standalone APK / EAS build)
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-mlkit-ocr');
    const detector = mod?.default ?? mod;
    if (detector && typeof detector.detectFromUri === 'function') {
      const blocks: MlkitBlock[] = await detector.detectFromUri(imageUri);
      const text = reconstructOcrRows(blocks);
      return text.trim().length > 0 ? text : null;
    }
    return null;
  } catch {
    return null;
  }
}

async function readImageAsBase64(imageUri: string): Promise<string> {
  const file = new FileSystem.File(imageUri);
  return await file.base64();
}

/**
 * Calls Google Gemini Vision API with a user-supplied key to extract structured
 * transactions directly from a GPay or PhonePe screenshot.
 */
async function runGeminiVisionOcr(imageUri: string, apiKey: string): Promise<OcrResult> {
  if (!apiKey.trim()) {
    throw new Error('Add your Gemini API key in Settings to use AI Vision OCR.');
  }

  const base64 = await readImageAsBase64(imageUri);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const prompt = `Extract every individual UPI payment transaction from this GPay or PhonePe screenshot (it may be a dark-mode scrolling screenshot).
Important rules:
- IGNORE the monthly summary total row at the top (e.g. "2026 December ₹65,748.51").
- Read the year from the month header (e.g. 2026) and combine it with each row's date (e.g. "31 December" -> "2026-12-31").
- Combine multi-line merchant names into one clean string (e.g. "autope payment" + "solutions private lim..." -> "autope payment solutions private lim...").
- Preserve ALL visible complete rows in order, even if the same merchant and amount repeat on the same day.
- Ignore circular single-letter avatar icons.
- If a row at the very bottom edge is cut off / unreadable, skip it.
- Amounts without a "+" sign in GPay outgoing history should be "debit"; green "+" amounts are "credit".

Return ONLY valid JSON matching this schema:
{
  "app": "gpay" | "phonepe" | "other",
  "rawText": "plain text summary",
  "transactions": [
    {
      "merchant": "string",
      "amount": 123.45,
      "type": "debit" | "credit",
      "date": "YYYY-MM-DD",
      "time": "10:42 AM",
      "status": "completed" | "failed" | "pending" | "refunded",
      "utr": "optional digits"
    }
  ]
}
If year is missing, assume ${new Date().getFullYear()}.`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: base64 } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini Vision error (${response.status}): ${errText.slice(0, 120)}`);
  }

  const data = await response.json();
  const contentText: string =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
  const parsed = JSON.parse(contentText) as {
    app?: PaymentApp;
    rawText?: string;
    transactions?: OcrResult['structuredTransactions'];
  };

  return {
    rawText: parsed.rawText ?? '',
    detectedApp: parsed.app ?? 'other',
    engineUsed: 'gemini_vision',
    structuredTransactions: parsed.transactions ?? [],
  };
}

/**
 * Calls a custom backend OCR proxy endpoint (recommended for Play Store / App Store
 * production builds so no API keys are stored on client devices).
 */
async function runCustomEndpointOcr(imageUri: string, endpoint: string): Promise<OcrResult> {
  if (!endpoint.trim()) {
    throw new Error('Add your OCR backend URL in Settings to use Custom API OCR.');
  }

  const base64 = await readImageAsBase64(imageUri);
  const response = await fetch(endpoint.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: base64 }),
  });

  if (!response.ok) {
    throw new Error(`OCR endpoint returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    rawText?: string;
    app?: PaymentApp;
    transactions?: OcrResult['structuredTransactions'];
  };

  return {
    rawText: data.rawText ?? '',
    detectedApp: data.app ?? 'other',
    engineUsed: 'custom_api',
    structuredTransactions: data.transactions,
  };
}

/**
 * Runs the configured OCR pipeline on a screenshot URI.
 * Falls back gracefully with an actionable message if native ML Kit isn't linked (e.g., Expo Go).
 */
export async function extractTextFromScreenshot(
  imageUri: string,
  settings: AppSettings
): Promise<OcrResult> {
  if (settings.ocrMode === 'gemini_vision') {
    return runGeminiVisionOcr(imageUri, settings.geminiApiKey);
  }

  if (settings.ocrMode === 'custom_api') {
    return runCustomEndpointOcr(imageUri, settings.customOcrEndpoint);
  }

  // Default: On-device ML Kit OCR (works offline in EAS Dev/Production builds)
  const nativeText = await tryNativeOnDeviceOcr(imageUri);
  if (nativeText) {
    return {
      rawText: nativeText,
      engineUsed: 'on_device',
    };
  }

  return {
    rawText: '',
    engineUsed: 'on_device',
    warning:
      'On-device ML Kit OCR requires an EAS Development/Store build (not Expo Go). You can paste screenshot text below, try a sample GPay/PhonePe receipt, or configure Vision AI OCR in Settings.',
  };
}
