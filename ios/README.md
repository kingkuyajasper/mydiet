# myDiet · Apple Intelligence Demo

**Native iPhone demo candidate.** Separate from the existing `src/` Next.js application; no existing web files or deployment configurations are changed. No hosted inference, API keys, cloud providers, accounts, or network calls are required by the native app at runtime. Apple Intelligence must already be ready on the compatible device.

## Build and run on iPhone

- Use Xcode 27 with the iOS 27 SDK, a compatible iPhone running iOS 27, and a downloaded/ready on-device Apple Intelligence model. Simulator tests are useful for layout, but are not proof of on-device inference.
- Open `ios/MyDietNative.xcodeproj`, select scheme **myDiet**, choose your connected physical iPhone, set your own Signing Team and unique bundle identifier if needed, and Run. The project has no package dependencies. Camera permission is requested only when you choose Camera.
- Scan a real meal using the native camera or Photos. Tap **Analyze meal**. The system Foundation Model uses the photo locally to suggest distinct visible food names, preparation, approximate portions and uncertainties. No demo answer is substituted if the model is unavailable.
- For each visible item, select a matching offline USDA reference and verify/adjust the rough portion in grams. Confirm every item before saving. Add omitted visible foods or remove incorrectly detected foods explicitly. Use manual entry when Apple Intelligence is not ready; this is not AI inference.
- Totals are derived from each resolved item, not estimated by the language model. Unmatched foods cannot silently enter a completed total. Macro-energy mismatch is surfaced without overwriting USDA values. Saved meals remain in device-local protected application storage.

## Design system

- Black canvas (`#000000`) with neutral almost-black content surfaces, legible high-contrast system San Francisco type, system SF Symbols and a restrained `#B7F000` accent.
- Standard SwiftUI `TabView`, `NavigationStack`, native PhotosPicker and system camera. Start on **Intelligence**; Activity and Account are neighboring tabs.
- Actual Apple Liquid Glass via `.glassEffect`, `GlassEffectContainer`, `.glass` and `.glassProminent`. Use glass for controls and status, not every card. Content and typography remain opaque and readable. No CSS imitation, custom webview, or fabricated camera feed.
- Progressive loading indicator with real model call state, cancel/retry, Apple Intelligence availability, explicit manual mode, accessible control labels, and native system permission chrome. Layout should be checked with larger Dynamic Type, Reduce Transparency, VoiceOver and both small and large iPhone screens.

## Offline catalog and verification

Public-domain USDA FoodData Central SR Legacy (April 2018 release), downloaded from https://fdc.nal.usda.gov/download-datasets/ . The bundled catalog retains only foods with four finite, nonnegative nutrient values in their original units per 100 g (energy kcal, protein g, carbohydrates g, fat g) and excludes conflicting or missing rows. Each reference keeps the original FDC ID, name, category, and nutrient values. 7,793 entries, 23 chunks; no runtime USDA lookup.

To reproduce from the official archive: `python3 ios/Scripts/import_usda.py FoodData_Central_sr_legacy_food_csv_2018-04.zip ios/MyDietNative/Resources` then `python3 ios/Scripts/generate_xcodeproj.py`.

## Tests and release gate

- `cd ios && swift test` exercises the portable nutrition logic and local reference search (requires Swift 6). `xcodebuild -project MyDietNative.xcodeproj -scheme myDiet -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build` checks the native target on macOS/Xcode 27. Use the physical device to verify Apple Intelligence and camera.
- Physical device acceptance: permissions allowed/denied, pick real photo, verify live inference in airplane mode with model ready, correct reference matching, unresolved item blocks totals/save, portion edits recalculate, cancel preserves photo, empty/failed model never creates meal, successful history survives relaunch, no outbound requests, and visual check of black/Liquid Glass with large text and accessibility. Use multiple single and mixed meals and assess ingredient coverage and portion estimates; never mark these as measured weights.
- Apple documentation for [multimodal prompting](https://developer.apple.com/documentation/foundationmodels/analyzing-images-with-multimodal-prompting), [model availability](https://developer.apple.com/documentation/foundationmodels/detecting-available-apple-foundation-models), and [native Liquid Glass](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views).

Portable Swift 6.4.4 tests on Linux passed (5 tests), including loading all 7,793 references from the real catalog, detecting duplicate and missing resources, search, portion scaling, reconciled totals, and confirmation gating. This source candidate has not been signed, run on iOS, submitted to TestFlight, or deployed. Do not release it before the physical device acceptance gate succeeds. Existing web app remains the rollback baseline.
