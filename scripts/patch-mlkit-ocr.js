const fs = require('node:fs');
const path = require('node:path');

const mlkitDir = path.join(__dirname, '..', 'node_modules', 'react-native-mlkit-ocr', 'android');
if (!fs.existsSync(mlkitDir)) {
  process.exit(0);
}

const buildGradlePath = path.join(mlkitDir, 'build.gradle');
const manifestPath = path.join(mlkitDir, 'src', 'main', 'AndroidManifest.xml');
const consumerRulesPath = path.join(mlkitDir, 'consumer-rules.pro');
const moduleKtPath = path.join(
  mlkitDir,
  'src',
  'main',
  'java',
  'com',
  'reactnativemlkitocr',
  'MlkitOcrModule.kt'
);

const modernBuildGradle = `apply plugin: 'com.android.library'
apply plugin: 'kotlin-android'

def safeExtGet(prop, fallback) {
  rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
  namespace "com.reactnativemlkitocr"
  compileSdk safeExtGet('compileSdkVersion', 35)

  defaultConfig {
    minSdk safeExtGet('minSdkVersion', 24)
    targetSdk safeExtGet('targetSdkVersion', 35)
    versionCode 1
    versionName "1.0"
    consumerProguardFiles 'consumer-rules.pro'
  }

  buildTypes {
    release {
      minifyEnabled false
    }
  }

  lint {
    disable 'GradleCompatible'
  }

  compileOptions {
    sourceCompatibility JavaVersion.VERSION_17
    targetCompatibility JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = '17'
  }
}

repositories {
  mavenCentral()
  google()
}

dependencies {
  implementation 'com.facebook.react:react-android'
  implementation "org.jetbrains.kotlin:kotlin-stdlib:\${safeExtGet('kotlinVersion', '2.0.21')}"
  // Bundled offline ML Kit models: Latin + Devanagari (Devanagari reads ₹ natively offline!)
  implementation 'com.google.mlkit:text-recognition:16.0.1'
  implementation 'com.google.mlkit:text-recognition-devanagari:16.0.1'
}
`;

const modernManifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application>
    <meta-data
        android:name="com.google.mlkit.vision.DEPENDENCIES"
        android:value="ocr,ocr_devanagari" />
  </application>
</manifest>
`;

const consumerRules = `-keep class com.reactnativemlkitocr.** { *; }
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-dontwarn com.google.mlkit.**
`;

const modernModuleKt = `package com.reactnativemlkitocr

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Point
import android.graphics.Rect
import android.net.Uri
import com.facebook.react.bridge.*
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.InputStream
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

class MlkitOcrModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val worker = Executors.newSingleThreadExecutor()
  private val leadingSevenAmountRegex = Regex("^([+-]\\\\s*)?7([0-9][0-9,]*(?:\\\\.[0-9]{1,2})?)\\\\s*$")

  override fun getName(): String {
    return "MlkitOcr"
  }

  @ReactMethod
  fun detectFromUri(uri: String, promise: Promise) {
    detectFromUriWithMode(uri, "devanagari", promise)
  }

  @ReactMethod
  fun detectFromFile(path: String, promise: Promise) {
    val uri = if (path.startsWith("file://") || path.startsWith("content://")) path else "file://$path"
    detectFromUriWithMode(uri, "devanagari", promise)
  }

  /**
   * Runs 100% offline on-device OCR with configurable ₹ symbol detection:
   * - "devanagari": full Devanagari ML Kit model (reads ₹, English letters, and digits natively)
   * - "shape_check": Latin OCR + first-character double-horizontal-bar pixel check
   * - "both": Latin OCR + Devanagari crop check with pixel shape check fallback
   * - "always_strip_leading_seven": Latin OCR + treats leading 7 on right-side amounts as ₹
   */
  @ReactMethod
  fun detectFromUriWithMode(uriString: String, rupeeMode: String, promise: Promise) {
    worker.execute {
      try {
        val parsedUri = Uri.parse(uriString)
        val image = InputImage.fromFilePath(reactApplicationContext, parsedUri)

        when (rupeeMode) {
          "devanagari" -> {
            val devRecognizer = TextRecognition.getClient(
              DevanagariTextRecognizerOptions.Builder().build()
            )
            val visionText = Tasks.await(devRecognizer.process(image))
            promise.resolve(getDataAsArray(visionText, emptyMap()))
          }

          "shape_check", "both", "always_strip_leading_seven" -> {
            val latinRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            val visionText = Tasks.await(latinRecognizer.process(image))
            val overrides = mutableMapOf<Int, String>()

            val bitmap = if (rupeeMode == "shape_check" || rupeeMode == "both") {
              loadBitmapSafe(parsedUri)
            } else {
              null
            }
            val imgWidth = bitmap?.width ?: max(image.width, 1)
            val devRecognizer = if (rupeeMode == "both") {
              TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
            } else {
              null
            }

            try {
              for (block in visionText.textBlocks) {
                for (line in block.lines) {
                  val trimmed = line.text.trim()
                  val match = leadingSevenAmountRegex.matchEntire(trimmed) ?: continue
                  val box = line.boundingBox ?: continue
                  // Only inspect right-side amount column to avoid touching merchant names
                  if (box.left < imgWidth * 0.42) continue

                  val signPrefix = match.groupValues[1]
                  val numberPart = match.groupValues[2]
                  val cleanDigits = numberPart.replace(",", "")
                  // Never turn literal "70" or "700" into "₹0"
                  if (cleanDigits.isEmpty() || cleanDigits.all { it == '0' }) continue

                  val shouldReplace = when (rupeeMode) {
                    "always_strip_leading_seven" -> true

                    "shape_check" -> {
                      if (bitmap != null) {
                        val firstCharCrop = cropFirstChar(bitmap, box, trimmed.length)
                        val detected = firstCharCrop != null && hasRupeeDoubleBar(firstCharCrop)
                        firstCharCrop?.recycle()
                        detected
                      } else {
                        false
                      }
                    }

                    "both" -> {
                      var detected = false
                      if (bitmap != null && devRecognizer != null) {
                        val lineCrop = cropRectWithPadding(bitmap, box, 12)
                        if (lineCrop != null) {
                          try {
                            val cropText = Tasks.await(
                              devRecognizer.process(InputImage.fromBitmap(lineCrop, 0))
                            ).text
                            if (cropText.contains("₹") || cropText.contains("र")) {
                              detected = true
                            }
                          } catch (_: Exception) {
                            // Fall back to shape check below
                          } finally {
                            lineCrop.recycle()
                          }
                        }
                        if (!detected) {
                          val firstCharCrop = cropFirstChar(bitmap, box, trimmed.length)
                          detected = firstCharCrop != null && hasRupeeDoubleBar(firstCharCrop)
                          firstCharCrop?.recycle()
                        }
                      }
                      detected
                    }

                    else -> false
                  }

                  if (shouldReplace) {
                    val key = lineKey(line)
                    overrides[key] = "$signPrefix₹$numberPart"
                  }
                }
              }
            } finally {
              bitmap?.recycle()
            }

            promise.resolve(getDataAsArray(visionText, overrides))
          }

          else -> {
            val devRecognizer = TextRecognition.getClient(
              DevanagariTextRecognizerOptions.Builder().build()
            )
            val visionText = Tasks.await(devRecognizer.process(image))
            promise.resolve(getDataAsArray(visionText, emptyMap()))
          }
        }
      } catch (e: Exception) {
        promise.reject(e)
        e.printStackTrace()
      }
    }
  }

  private fun lineKey(line: Text.Line): Int {
    val b = line.boundingBox ?: return line.text.hashCode()
    return ((b.top * 31 + b.left) * 31 + b.width()) * 31 + b.height()
  }

  private fun loadBitmapSafe(uri: Uri): Bitmap? {
    return try {
      var stream: InputStream? = reactApplicationContext.contentResolver.openInputStream(uri)
      val bitmap = BitmapFactory.decodeStream(stream)
      stream?.close()
      bitmap
    } catch (_: Exception) {
      null
    }
  }

  private fun cropRectWithPadding(source: Bitmap, rect: Rect, pad: Int): Bitmap? {
    return try {
      val left = max(0, rect.left - pad)
      val top = max(0, rect.top - pad)
      val right = min(source.width, rect.right + pad)
      val bottom = min(source.height, rect.bottom + pad)
      val w = right - left
      val h = bottom - top
      if (w < 4 || h < 4) return null
      Bitmap.createBitmap(source, left, top, w, h)
    } catch (_: Exception) {
      null
    }
  }

  private fun cropFirstChar(source: Bitmap, lineRect: Rect, charCount: Int): Bitmap? {
    return try {
      val safeChars = max(charCount, 2)
      val approxCharW = max(8, (lineRect.width() * 1.15f / safeChars).toInt())
      val pad = 4
      val left = max(0, lineRect.left - pad)
      val top = max(0, lineRect.top - pad)
      val right = min(source.width, lineRect.left + approxCharW + pad)
      val bottom = min(source.height, lineRect.bottom + pad)
      val w = right - left
      val h = bottom - top
      if (w < 6 || h < 8) return null
      Bitmap.createBitmap(source, left, top, w, h)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * Detects the ₹ symbol vs digit '7' using horizontal ink-density projection.
   * Works on both light and dark backgrounds by measuring contrast against corner background.
   * - '₹' has TWO horizontal bars in the upper ~55% of the glyph.
   * - '7' has only ONE horizontal bar at the very top.
   */
  private fun hasRupeeDoubleBar(crop: Bitmap): Boolean {
    val w = crop.width
    val h = crop.height
    if (w < 6 || h < 10) return false

    fun luma(px: Int): Int {
      return (Color.red(px) * 299 + Color.green(px) * 587 + Color.blue(px) * 114) / 1000
    }

    // Estimate background luminance from the 4 corners
    val bg = (
      luma(crop.getPixel(0, 0)) +
        luma(crop.getPixel(w - 1, 0)) +
        luma(crop.getPixel(0, h - 1)) +
        luma(crop.getPixel(w - 1, h - 1))
      ) / 4

    val rowRatios = FloatArray(h)
    var maxRatio = 0f
    for (y in 0 until h) {
      var fgCount = 0
      for (x in 0 until w) {
        if (abs(luma(crop.getPixel(x, y)) - bg) > 45) {
          fgCount++
        }
      }
      val r = fgCount.toFloat() / w.toFloat()
      rowRatios[y] = r
      if (r > maxRatio) maxRatio = r
    }

    if (maxRatio < 0.35f) return false

    val highThresh = maxRatio * 0.62f
    val lowThresh = maxRatio * 0.42f
    val searchEnd = (h * 0.62f).toInt().coerceAtMost(h)

    var peaks = 0
    var inBar = false
    var sawValleyAfterBar = false

    for (y in 0 until searchEnd) {
      val r = rowRatios[y]
      if (!inBar && r >= highThresh) {
        if (peaks == 0 || sawValleyAfterBar) {
          peaks++
          inBar = true
          sawValleyAfterBar = false
        }
      } else if (inBar && r <= lowThresh) {
        inBar = false
        sawValleyAfterBar = true
      }
    }

    return peaks >= 2
  }

  private fun getCoordinates(boundingBox: Rect?): WritableMap {
    val coordinates: WritableMap = Arguments.createMap()
    if (boundingBox == null) {
      coordinates.putNull("top")
      coordinates.putNull("left")
      coordinates.putNull("width")
      coordinates.putNull("height")
    } else {
      coordinates.putInt("top", boundingBox.top)
      coordinates.putInt("left", boundingBox.left)
      coordinates.putInt("width", boundingBox.width())
      coordinates.putInt("height", boundingBox.height())
    }
    return coordinates
  }

  private fun getCornerPoints(pointsList: Array<Point>?): WritableArray {
    val p: WritableArray = Arguments.createArray()
    if (pointsList == null) {
      return p
    }
    pointsList.forEach { point ->
      val i: WritableMap = Arguments.createMap()
      i.putInt("x", point.x)
      i.putInt("y", point.y)
      p.pushMap(i)
    }
    return p
  }

  private fun getDataAsArray(visionText: Text, lineOverrides: Map<Int, String>): WritableArray {
    val data: WritableArray = Arguments.createArray()

    for (block in visionText.textBlocks) {
      val blockElements: WritableArray = Arguments.createArray()
      val updatedBlockLines = mutableListOf<String>()

      for (line in block.lines) {
        val overrideText = lineOverrides[lineKey(line)]
        val finalText = overrideText ?: line.text
        updatedBlockLines.add(finalText)

        val lineElements: WritableArray = Arguments.createArray()
        for (element in line.elements) {
          val e: WritableMap = Arguments.createMap()
          e.putString("text", element.text)
          e.putMap("bounding", getCoordinates(element.boundingBox))
          e.putArray("cornerPoints", getCornerPoints(element.cornerPoints))
          e.putString("confidence", element.confidence.toString())
          lineElements.pushMap(e)
        }
        val l: WritableMap = Arguments.createMap()
        l.putString("text", finalText)
        l.putMap("bounding", getCoordinates(line.boundingBox))
        l.putArray("elements", lineElements)
        l.putArray("cornerPoints", getCornerPoints(line.cornerPoints))
        l.putString("confidence", line.confidence.toString())
        blockElements.pushMap(l)
      }

      val info: WritableMap = Arguments.createMap()
      info.putMap("bounding", getCoordinates(block.boundingBox))
      info.putString("text", updatedBlockLines.joinToString("\\n"))
      info.putArray("lines", blockElements)
      info.putArray("cornerPoints", getCornerPoints(block.cornerPoints))
      data.pushMap(info)
    }
    return data
  }
}
`;

fs.writeFileSync(buildGradlePath, modernBuildGradle, 'utf8');
fs.writeFileSync(manifestPath, modernManifest, 'utf8');
fs.writeFileSync(consumerRulesPath, consumerRules, 'utf8');
fs.writeFileSync(moduleKtPath, modernModuleKt, 'utf8');
console.log('[patch-mlkit-ocr] Integrated Devanagari ML Kit + first-char ₹ shape check + always-strip mode');
