import { NativeModules } from 'react-native';
import * as FileSystem from 'expo-file-system';
import type { AppSettings, OcrResult, PaymentApp } from '../types';

import { reconstructOcrRows, type MlkitBlock } from './ocrLayout';
export { reconstructOcrRows, type MlkitBlock, type MlkitLine, type MlkitBounding } from './ocrLayout';

function normalizeImageUri(uri: string): string {
  if (!uri) return uri;
  if (uri.startsWith('file://') || uri.startsWith('content://')) {
    return uri;
  }
  if (uri.startsWith('/')) {
    return `file://${uri}`;
  }
  return uri;
}

/**
 * Attempts to run on-device ML Kit OCR.
 * Distinguishes clearly between "native module missing (e.g., Expo Go)"
 * and an actual runtime OCR error so failures are never silently masked.
 */
async function tryNativeOnDeviceOcr(
  imageUri: string,
  rupeeMode: AppSettings['rupeeDetectionMode']
): Promise<{ text: string | null; moduleMissing: boolean; error?: string }> {
  const nativeMlkit = NativeModules?.MlkitOcr;
  if (!nativeMlkit) {
    return { text: null, moduleMissing: true };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-mlkit-ocr');
    const detector = mod?.default ?? mod;
    if (!detector || typeof detector.detectFromUri !== 'function') {
      return {
        text: null,
        moduleMissing: false,
        error: 'ML Kit OCR native bridge loaded, but detectFromUri is unavailable.',
      };
    }

    const normalizedUri = normalizeImageUri(imageUri);
    let blocks: MlkitBlock[] = [];
    try {
      if (typeof nativeMlkit.detectFromUriWithMode === 'function') {
        blocks = await nativeMlkit.detectFromUriWithMode(normalizedUri, rupeeMode);
      } else {
        blocks = await detector.detectFromUri(normalizedUri);
      }
    } catch (uriErr) {
      // Fallback for plain file paths on some Android devices
      if (typeof detector.detectFromFile === 'function') {
        const plainPath = normalizedUri.replace(/^file:\/\//, '');
        blocks = await detector.detectFromFile(plainPath);
      } else {
        throw uriErr;
      }
    }

    const text = reconstructOcrRows(blocks);
    if (text.trim().length > 0) {
      return { text, moduleMissing: false };
    }
    return {
      text: null,
      moduleMissing: false,
      error: 'No readable text was detected in this screenshot. Try a sharper/cropped image or paste the text below.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      text: null,
      moduleMissing: false,
      error: `On-device OCR error: ${message}`,
    };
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
 * Surfaces exact runtime errors from ML Kit when linked, or an actionable message in Expo Go.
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

  const nativeResult = await tryNativeOnDeviceOcr(imageUri, settings.rupeeDetectionMode);
  if (nativeResult.text) {
    return {
      rawText: nativeResult.text,
      engineUsed: 'on_device',
    };
  }

  return {
    rawText: '',
    engineUsed: 'on_device',
    warning: nativeResult.moduleMissing
      ? 'On-device ML Kit OCR native module is not present in this build (e.g., Expo Go). Install the latest APK from GitHub Releases, paste text below, or configure Vision AI OCR in Settings.'
      : nativeResult.error ?? 'On-device OCR could not read this screenshot.',
  };
}
