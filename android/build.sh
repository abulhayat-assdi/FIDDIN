#!/bin/sh
# Builds the Android app without Android Studio: android/build.sh OUT.apk   (unsigned, aligned; android/sign.sh signs it)
# Needs a JDK, and on Ubuntu: apt-get install aapt aidl apksigner zipalign dalvik-exchange
# ANDROID_JAR is an android.jar, or org.robolectric:android-all from Maven Central.
set -e
cd "$(dirname "$0")"; out=${1:?where to put the apk}; jar=${ANDROID_JAR:?path of an android.jar}; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT; mkdir "$tmp/gen" "$tmp/classes"
for f in aidl/android/support/customtabs/*.aidl; do aidl -Iaidl -o"$tmp/gen" "$f"; done
aapt2 compile --dir res -o "$tmp/res.zip"
aapt2 link -o "$tmp/app.apk" -I "$jar" --manifest AndroidManifest.xml --java "$tmp/gen" --min-sdk-version 24 --target-sdk-version 35 "$tmp/res.zip"
javac -nowarn -Xlint:-options --release 8 -classpath "$jar" -d "$tmp/classes" $(find java "$tmp/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$tmp/classes.dex" "$tmp/classes"
(cd "$tmp" && zip -q -X app.apk classes.dex)
zipalign -f -p 4 "$tmp/app.apk" "$out"
