import Foundation
import XCTest

@testable import MyDietNutritionCore

final class NutritionCoreTests: XCTestCase {
    private let reference = FoodReference(
        id: 1, name: "Test reference", category: "Test",
        per100g: .init(calories: 130, proteinGrams: 2.5, carbohydrateGrams: 28, fatGrams: 0.8))
    func testScaleAndSum() {
        XCTAssertEqual(reference.per100g.scaled(toGrams: 150)?.calories, 195)
        XCTAssertNil(reference.per100g.scaled(toGrams: .infinity))
        XCTAssertNil(reference.per100g.scaled(toGrams: 0))
        let one = FoodDraft(
            name: "Food", preparation: "Unknown", uncertainty: "Test", gramsText: "100", reference: reference)
        XCTAssertEqual(NutritionEngine.totals(for: [one, one])?.calories, 260)
        XCTAssertNil(NutritionEngine.resolvedFoods([one]))
        var approved = one
        approved.confirmed = true
        XCTAssertEqual(NutritionEngine.resolvedFoods([approved])?.first?.reference.id, reference.id)
    }
    func testNoUnmatchedTotalsOrSave() {
        let missing = FoodDraft(
            name: "Unknown", preparation: "Unknown", uncertainty: "Unknown", gramsText: "100", reference: nil)
        XCTAssertNil(NutritionEngine.totals(for: [missing]))
        XCTAssertNil(NutritionEngine.resolvedFoods([missing]))
        XCTAssertNil(NutritionEngine.totals(for: []))
    }
    func testSearchNoFabrication() {
        let db = OfflineCatalog(records: [reference])
        XCTAssertEqual(db.search("test reference").first?.id, reference.id)
        XCTAssertTrue(db.search("salmon").isEmpty)
    }
    func testRealBundledCatalogLoadsAndSearches() throws {
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("MyDietNative/Resources", isDirectory: true)
        let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
        let catalog = try OfflineCatalog.loadCatalog(from: files)
        XCTAssertEqual(catalog.records.count, 7793)
        XCTAssertFalse(catalog.search("rice").isEmpty)
        XCTAssertFalse(catalog.search("chicken").isEmpty)
        XCTAssertFalse(catalog.search("banan").isEmpty)
        XCTAssertFalse(catalog.search("avocado").isEmpty)
        XCTAssertTrue(catalog.search("apple").first?.name.hasPrefix("Apples, raw") == true)
        XCTAssertTrue(catalog.search("apple juice").first?.name.lowercased().contains("apple juice") == true)
        XCTAssertTrue(catalog.search("grilled salmon").first?.name.hasPrefix("Fish, salmon") == true)
        XCTAssertTrue(catalog.search("olive oil").first?.name.hasPrefix("Oil, olive") == true)
        XCTAssertTrue(catalog.search("chicken breast roasted skinless").first?.name.contains("meat only") == true)
        XCTAssertTrue(catalog.search("rice cooked").first?.name.hasPrefix("Rice,") == true)
        XCTAssertTrue(catalog.search("imaginaryfood cooked").isEmpty)
        XCTAssertEqual(catalog.search("eggs").first?.id, catalog.search("egg").first?.id)
        XCTAssertThrowsError(
            try OfflineCatalog.loadCatalog(from: files.filter { $0.lastPathComponent != "food-catalog-012.json" }))
        XCTAssertThrowsError(try OfflineCatalog.loadCatalog(from: []))
        XCTAssertThrowsError(try OfflineCatalog.loadCatalog(from: files + files))
    }
    func testMacroReviewPreservesCalories() {
        let data = Nutrients(calories: 800, proteinGrams: 0, carbohydrateGrams: 5, fatGrams: 0)
        XCTAssertTrue(data.needsMacroReview)
        XCTAssertEqual(data.calories, 800)
    }

    func testInvalidNumbersAndLocaleAwareGrams() {
        var food = FoodDraft.manual
        food.choose(reference)
        for input in ["", "-3", "0", "0.99", "3000.01", "nan", "inf", "1e2", "0x10", "2,.5"] {
            food.gramsText = input
            XCTAssertNil(food.grams, input)
            XCTAssertFalse(food.canConfirm)
        }
        food.gramsText = " 150,5 "
        XCTAssertEqual(food.grams, 150.5)
        XCTAssertEqual(food.nutrition?.calories, 195.7)
        food.gramsText = "3000"
        XCTAssertTrue(food.canConfirm)
    }

    func testChangesRequireConfirmationAgain() {
        var food = FoodDraft.manual
        food.choose(reference)
        food.gramsText = "100"
        food.confirmed = true
        XCTAssertEqual(food.resolved?.visibleName, reference.name)
        food.name = "Edited"
        XCTAssertFalse(food.confirmed)
        food.confirmed = true
        food.choose(reference)
        XCTAssertFalse(food.confirmed)
        XCTAssertEqual(food.name, "Edited")
        food.confirmed = true
        food.gramsText = "120"
        XCTAssertFalse(food.confirmed)
        food.name = "   "
        XCTAssertFalse(food.canConfirm)
        food.confirmed = true
        XCTAssertNil(food.resolved)
    }

    func testSearchPrefixesAccentsAndFDCIdentifier() {
        let other = FoodReference(id: 2, name: "Jalapeños, roasted", category: "Test", per100g: reference.per100g)
        let catalog = OfflineCatalog(records: [reference, other])
        XCTAssertEqual(catalog.search("jalapeno").first?.id, 2)
        XCTAssertEqual(catalog.search("JAL rost").first?.id, 2)
        XCTAssertEqual(catalog.search("2").first?.id, 2)
        XCTAssertEqual(catalog.search("test", limit: -1), [])
        XCTAssertTrue(catalog.search("unknown").isEmpty)
    }
    func testPhotoSuggestionsStartUnmatchedAndDiscardUnsafePortions() throws {
        XCTAssertNil(FoodDraft.suggestion(name: "   ", preparation: "", uncertainty: "", grams: 100))
        for grams in [0, -1, 3001, .infinity, .nan] as [Double] {
            let food = try XCTUnwrap(
                FoodDraft.suggestion(
                    name: " Rice ", preparation: "Steamed", uncertainty: "Portion unclear", grams: grams))
            XCTAssertEqual(food.name, "Rice")
            XCTAssertEqual(food.gramsText, "")
            XCTAssertNil(food.reference)
            XCTAssertNil(food.resolved)
        }
        let food = try XCTUnwrap(FoodDraft.suggestion(name: "Rice", preparation: "", uncertainty: "", grams: 99.8))
        XCTAssertEqual(food.grams, 100)
        XCTAssertFalse(food.confirmed)
        XCTAssertNil(NutritionEngine.totals(for: [food]))
    }
}
