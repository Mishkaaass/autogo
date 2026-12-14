#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v java >/dev/null && command -v curl >/dev/null && command -v unzip >/dev/null && command -v python3 >/dev/null
: "${ANDROID_HOME:?Set ANDROID_HOME to your installed Android SDK}"
test -f "$ANDROID_HOME/platforms/android-36/android.jar" || { echo 'Install Android SDK platform 36 first'; exit 1; }
test -d "$ANDROID_HOME/build-tools/35.0.0" || { echo 'Install Android SDK build-tools 35.0.0 first'; exit 1; }
umask 077
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --max-time 300 https://services.gradle.org/distributions/gradle-8.13-bin.zip -o "$work/gradle.zip"
python3 - "$work/gradle.zip" <<'PY'
import hashlib,sys
h=hashlib.sha256()
with open(sys.argv[1],'rb') as f:
    for chunk in iter(lambda:f.read(1024*1024),b''):
        h.update(chunk)
digest=h.hexdigest()
if digest != '20f1b1176237254a6fc204d8434196fa11a4cfb387567519c61556e8710aed78':
    raise SystemExit('Gradle distribution checksum mismatch')
PY
unzip -q "$work/gradle.zip" -d "$work"
"$work/gradle-8.13/bin/gradle" --no-daemon :app:assembleCustomerDebug :app:assemblePartnerDebug
echo 'Local debug APK candidates (not store releases):'
printf '%s\n' app/build/outputs/apk/customer/debug/*.apk app/build/outputs/apk/partner/debug/*.apk
