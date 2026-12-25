# myDiet for iPhone

Open **MyDietNative.xcodeproj** in **Xcode 27** and select the **myDiet** scheme. The app targets iPhone on iOS 27 and has no third-party packages or API keys. The iPhone Simulator supports manual meal entry. Use a compatible physical iPhone with Apple Intelligence enabled and its model downloaded for photo analysis.

## Run on your iPhone

1. Connect the phone to your Mac. In the myDiet target’s Signing & Capabilities tab, select your Apple development team. If needed, use a unique bundle identifier. Keep the same identifier and signing team across installations to keep the app’s data container.
2. Choose your phone as the run destination. Enable Developer Mode on the phone if Xcode prompts you. Press **Run**.
3. In **Intelligence**, tap **Camera** or **Photos**, then **Analyze meal**. Camera access is requested only after you choose it. When recognition is unavailable, tap **Add foods manually**.
4. Tap **Choose matching food** for each item. Search by food name or USDA FoodData Central ID. Check the preparation, enter 1–3,000 g, and confirm the item. Add missed foods or remove incorrect suggestions. Edit the meal name and time if needed, then tap **Save meal**.
5. **Activity** opens on the logged day. Use the arrows or calendar to change days. Open **History** to search across days. Open any meal to edit, log it again with fresh confirmations, or delete it.
6. **Settings** shows model readiness, the loaded catalog count, and a shortcut to iPhone permissions.

For a quick manual check, search for FDC ID `173944` (Bananas, raw). At 100 g, expect 89 kcal. The save button stays disabled until you confirm the food and portion.

## Privacy and nutrition

Photo analysis uses the on-device system model. myDiet does not send photos to a server. Photos selected from iCloud may need to download through the system picker. The app saves confirmed meal details, including the reference, estimates and uncertainty, without storing the original photo. The log is local to the app, independent of browser history. Deleting the app can remove the log.

Weights are estimates. Energy and macros are scaled from the chosen USDA values per 100 g, rounded to tenths per item, then summed. A substantial difference from the 4/4/9 macro calculation triggers a warning. Old meals keep their saved values unless their portion or reference changes. These estimates are unsuitable for medical dosing.

The offline catalog includes 7,793 complete public-domain USDA FoodData Central SR Legacy records in 23 JSON files. Rebuild only from the [April 2018 SR Legacy CSV archive](https://fdc.nal.usda.gov/download-datasets/). From this directory run:

```sh
python3 Scripts/import_usda.py FoodData_Central_sr_legacy_food_csv_2018-04.zip MyDietNative/Resources
python3 Scripts/generate_xcodeproj.py
```

The generator owns the checked-in project and scheme. It resets local signing overrides. A different catalog release requires updating the expected record and resource counts.

## Verification

- Run `swift test` and `swift test -c release` from this directory using Swift 6. They cover the portable calculation, catalog, confirmation and persistence code.
- On a Mac with Xcode 27 and an iOS 27 simulator, run `Scripts/test_simulator.sh` or use Product → Test in the myDiet scheme. The UI test uses a separate temporary log in debug simulator builds. Set `IPHONE_SIMULATOR_ID` to choose a specific simulator.
- The repository workflow builds for the iPhone simulator and for a device. Its unsigned IPA requires signing before installation. No provisioning profile or signing key is included.

Before release, verify the simulator test and device build in Xcode. On a physical iPhone, check camera permission allowed and denied, photo rotation and large HEIC import, cancellation and retry, backgrounding, mixed meals, empty results, manual fallback, edits, repeated meals, deletion and relaunch. Test airplane mode with a downloaded model and a local photo. Check VoiceOver, large text, keyboard dismissal and a small screen. No simulator result verifies physical camera or on-device recognition.

[Apple multimodal prompting](https://developer.apple.com/documentation/foundationmodels/analyzing-images-with-multimodal-prompting) · [Model availability](https://developer.apple.com/documentation/foundationmodels/detecting-available-apple-foundation-models)
