#!/bin/bash
# Build and validate the device package without signing or publishing anything.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v xcodebuild >/dev/null; then
    echo "An Apple Mac with Xcode 27 or 26 and the iPhoneOS SDK is required." >&2
    exit 1
fi
out="${MYDIET_OUTPUT_DIR:-$PWD/DerivedData/Testing}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
work="$(mktemp -d "$out/.build.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
xcodebuild -version
swift test -c release
xcodebuild -project MyDietNative.xcodeproj -scheme myDiet -configuration Release \
    -destination 'generic/platform=iOS' -derivedDataPath "$work/device" \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY='' build
app="$work/device/Build/Products/Release-iphoneos/myDiet.app"
test -f "$app/myDiet"
test "$(find "$app" -name 'food-catalog-*.json' | wc -l | tr -d ' ')" = 23
lipo "$app/myDiet" -verify_arch arm64
for key in NSCameraUsageDescription NSMicrophoneUsageDescription NSPhotoLibraryUsageDescription; do
    test -n "$(plutil -extract "$key" raw "$app/Info.plist")"
done
sdk=$(xcrun --sdk iphoneos --show-sdk-version)
name="myDiet-iOS${sdk%%.*}-UNSIGNED.ipa"
mkdir -p "$work/Payload"
ditto "$app" "$work/Payload/myDiet.app"
(cd "$work" && ditto -c -k --keepParent --norsrc Payload "$work/$name")
unzip -tq "$work/$name"
unzip -Z1 "$work/$name" | grep -Fx "Payload/myDiet.app/myDiet"
mv "$work/$name" "$out/$name"
(cd "$out" && shasum -a 256 "$name" > SHA256.txt && shasum -a 256 -c SHA256.txt)
echo "Unsigned iPhone IPA ready for local signing at $out/$name"
