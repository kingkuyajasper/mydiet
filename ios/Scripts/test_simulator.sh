#!/bin/bash
# Run the same simulator acceptance check locally and in GitHub Actions.
set -euo pipefail
cd "$(dirname "$0")/.."
device="${IPHONE_SIMULATOR_ID:-}"
if [[ -z "$device" ]]; then
    device=$(xcrun simctl list devices available --json | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
for runtime in sorted(devices, reverse=True):
    if ".iOS-27-" not in runtime:
        continue
    for device in devices[runtime]:
        if device["name"].startswith("iPhone"):
            print(device["udid"])
            sys.exit(0)
sys.exit("Install the iOS 27 Simulator and create an iPhone in Xcode first.")
')
fi
xcodebuild -project MyDietNative.xcodeproj -scheme myDiet -configuration Debug \
    -destination "platform=iOS Simulator,id=$device" -parallel-testing-enabled NO \
    -derivedDataPath "${RUNNER_TEMP:-$PWD/DerivedData}/myDietSimulator" test
