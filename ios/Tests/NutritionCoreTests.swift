import Foundation
import XCTest
@testable import MyDietNutritionCore

final class NutritionCoreTests: XCTestCase {
    private let reference = FoodReference(id: 1, name: "Test reference", category: "Test", per100g: .init(calories: 130, proteinGrams: 2.5, carbohydrateGrams: 28, fatGrams: 0.8))
    func testScaleAndSum() {
        XCTAssertEqual(reference.per100g.scaled(toGrams: 150)?.calories, 195)
        XCTAssertNil(reference.per100g.scaled(toGrams: .infinity))
        XCTAssertNil(reference.per100g.scaled(toGrams: 0))
        let one = FoodDraft(name: "Food", preparation: "Unknown", uncertainty: "Test", gramsText: "100", reference: reference)
        XCTAssertEqual(NutritionEngine.totals(for: [one, one])?.calories, 260)
        XCTAssertNil(NutritionEngine.resolvedFoods([one]))
        var approved = one; approved.confirmed = true
        XCTAssertEqual(NutritionEngine.resolvedFoods([approved])?.first?.reference.id, reference.id)
    }
    func testNoUnmatchedTotalsOrSave() {
        let missing = FoodDraft(name: "Unknown", preparation: "Unknown", uncertainty: "Unknown", gramsText: "100", reference: nil)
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
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("MyDietNative/Resources", isDirectory: true)
        let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
        let catalog = try OfflineCatalog.loadCatalog(from: files)
        XCTAssertEqual(catalog.records.count, 7793)
        XCTAssertFalse(catalog.search("rice").isEmpty)
        XCTAssertFalse(catalog.search("chicken").isEmpty)
        XCTAssertThrowsError(try OfflineCatalog.loadCatalog(from: []))
        XCTAssertThrowsError(try OfflineCatalog.loadCatalog(from: files + files))
    }
    func testMacroReviewPreservesCalories() {
        let data = Nutrients(calories: 800, proteinGrams: 0, carbohydrateGrams: 5, fatGrams: 0)
        XCTAssertTrue(data.needsMacroReview)
        XCTAssertEqual(data.calories, 800)
    }
}
