// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "MyDietNutritionCore",
    platforms: [.macOS(.v13), .iOS(.v16)],
    products: [.library(name: "MyDietNutritionCore", targets: ["MyDietNutritionCore"])],
    targets: [
        .target(
            name: "MyDietNutritionCore", path: "MyDietNative",
            exclude: [
                "Assets.xcassets", "Resources", "ActivityView.swift", "LocalIntelligence.swift", "MealStore.swift",
                "MyDietApp.swift", "ReviewView.swift", "ScanView.swift", "MealMedia.swift",
            ],
            sources: [
                "NutritionCore.swift", "MealHistory.swift", "VideoSampling.swift", "VisionEvidence.swift",
                "MealVideo.swift",
            ]
        ),
        .testTarget(
            name: "MyDietNutritionCoreTests", dependencies: ["MyDietNutritionCore"], path: "Tests",
            resources: [.copy("Fixtures")]),
    ]
)
