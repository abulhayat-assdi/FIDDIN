#!/bin/sh
# Signs what build.sh made: android/sign.sh IN.apk OUT.apk KEYSTORE PASSWORD_FILE
# Every later version must be signed with the same key, or phones refuse to update. The key never goes into this repository.
set -e
apksigner sign --ks "$3" --ks-key-alias fiddin --ks-pass "file:$4" --out "$2" "$1"
apksigner verify --print-certs "$2" | grep SHA-256
