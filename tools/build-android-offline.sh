#!/usr/bin/env bash
# Android SDK 34 / build tools, ECJ and JRE must already be installed.
# No production signing keys are read; sign the aligned formal build externally.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
SDK="$ANDROID_BUILD_TOOLS"
JAR="$ANDROID_JAR"
ECJ="$ECJ_JAR"
OUT="$ROOT/dist/android"
if [ "$#" -gt 0 ]; then OUT="$1"; fi
mkdir -p "$OUT"; OUT="$(realpath "$OUT")"
for kind in test; do
  work="$(mktemp -d)"
  mkdir -p "$work/assets/www" "$work/classes" "$work/dex" "$work/java"
  cp -R index.html assets css js "$work/assets/www/"
  cp -R android-shell/src/. "$work/java/"
  cp android-shell/AndroidManifest.xml "$work/AndroidManifest.xml"
  if [ "$kind" = test ]; then
    sed -i 's/package="com.annluo.pentphone"/package="com.annluo.pentphone.test"/;s/android:name="\.MainActivity"/android:name="com.annluo.pentphone.MainActivity"/;s/android:name="\.CameraFileProvider"/android:name="com.annluo.pentphone.CameraFileProvider"/;s/android:authorities="com.annluo.pentphone.camera"/android:authorities="com.annluo.pentphone.test.camera"/;s/android:authorities="com.annluo.pentphone.fileprovider"/android:authorities="com.annluo.pentphone.test.fileprovider"/;s/android:label="p-ent-phone"/android:label="p-ent-phone TEST"/' "$work/AndroidManifest.xml"
    grep -q 'test' "$work/AndroidManifest.xml"
  fi
  "$SDK/aapt" package -f -M "$work/AndroidManifest.xml" -S android-shell/res -A "$work/assets" -I "$JAR" -F "$work/unsigned.apk"
  java -jar "$ECJ" -source 1.8 -target 1.8 -encoding UTF-8 -classpath "$JAR" -d "$work/classes" $(find "$work/java" -name '*.java')
  "$SDK/d8" --min-api 24 --lib "$JAR" --output "$work/dex" $(find "$work/classes" -name '*.class')
  (cd "$work/dex"; "$SDK/aapt" add "$work/unsigned.apk" classes.dex)
  "$SDK/zipalign" -f -p 4 "$work/unsigned.apk" "$OUT/p-ent-phone-4.7.5-$kind-unsigned.apk"
  "$SDK/zipalign" -c -p 4 "$OUT/p-ent-phone-4.7.5-$kind-unsigned.apk"
  rm -rf "$work"
done
