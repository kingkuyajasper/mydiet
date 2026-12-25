import Foundation
import XCTest

@testable import MyDietNutritionCore

@MainActor
final class MealHistoryTests: XCTestCase {
    private func makeURL() -> URL {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        addTeardownBlock { try? FileManager.default.removeItem(at: directory) }
        return directory.appendingPathComponent("mydiet-meals-v1.json")
    }

    private func meal(grams: String = "150", date: Date = .now) -> MealDraft {
        var food = FoodDraft.manual
        food.choose(
            FoodReference(
                id: 7, name: "Rice", category: "Test",
                per100g: Nutrients(calories: 130, proteinGrams: 2.5, carbohydrateGrams: 28, fatGrams: 0.8)))
        food.gramsText = grams
        food.confirmed = true
        return MealDraft(date: date, foods: [food])
    }

    func testSaveEditRepeatDeleteAndRelaunch() async throws {
        let url = makeURL()
        let history = MealHistory(url: url)
        let initial = try await history.load()
        XCTAssertTrue(initial.isEmpty)
        let first = meal(date: Date(timeIntervalSince1970: 100))
        let saved = try await history.save(first)
        XCTAssertEqual(saved.first?.name, "Rice")
        let reopened = MealHistory(url: url)
        let restored = try await reopened.load()
        let original = try XCTUnwrap(restored.first)
        XCTAssertEqual(original.totals.calories, 195)
        XCTAssertEqual(original.date, first.date)
        var edit = MealDraft(original)
        edit.name = "Lunch"
        edit.foods[0].gramsText = "200"
        XCTAssertNil(edit.resolved)
        edit.foods[0].confirmed = true
        let edited = try await reopened.save(edit)
        XCTAssertEqual(edited.count, 1)
        XCTAssertEqual(edited.first?.totals.calories, 260)
        XCTAssertEqual(edited.first?.id, first.id)
        XCTAssertEqual(edited.first?.items.first?.id, original.items.first?.id)
        var copy = MealDraft(try XCTUnwrap(edited.first), repeating: true)
        XCTAssertNil(copy.resolved)
        XCTAssertNotEqual(copy.id, first.id)
        XCTAssertNotEqual(copy.foods.first?.id, first.foods.first?.id)
        copy.foods[0].confirmed = true
        let both = try await reopened.save(copy)
        XCTAssertEqual(both.map(\.id), [copy.id, first.id])
        XCTAssertEqual(both.recentFoods.map(\.id), [7])
        _ = try await reopened.delete(id: first.id)
        let after = try await MealHistory(url: url).load()
        XCTAssertEqual(after.map(\.id), [copy.id])
        XCTAssertEqual(after.first?.name, "Lunch")
    }

    func testCorruptHistoryIsNeverOverwritten() async throws {
        let url = makeURL()
        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let invalid = Data("truncated".utf8)
        try invalid.write(to: url)
        let history = MealHistory(url: url)
        do {
            _ = try await history.load()
            XCTFail("Damaged file accepted")
        } catch {}
        do {
            _ = try await history.save(meal())
            XCTFail("Saved over damaged file")
        } catch {}
        XCTAssertEqual(try Data(contentsOf: url), invalid)
        // A subsequent retry can recover once the original file is available.
        try Data("[]".utf8).write(to: url)
        _ = try await history.load()
        _ = try await history.save(meal())
    }

    func testWriteFailurePreservesStateForRetry() async throws {
        let url = makeURL()
        let history = MealHistory(url: url)
        _ = try await history.load()
        let original = meal()
        _ = try await history.save(original)
        let moved = url.appendingPathExtension("backup")
        try FileManager.default.moveItem(at: url, to: moved)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: false)
        do {
            _ = try await history.delete(id: original.id)
            XCTFail("Write should fail")
        } catch {}
        let retained = try await history.load()
        XCTAssertEqual(retained.map(\.id), [original.id])
        try FileManager.default.removeItem(at: url)
        try FileManager.default.moveItem(at: moved, to: url)
        let deleted = try await history.delete(id: original.id)
        XCTAssertTrue(deleted.isEmpty)
    }

    func testRejectUnconfirmedDuplicateAndStaleWrites() async throws {
        let history = MealHistory(url: makeURL())
        _ = try await history.load()
        let draft = meal()
        var unfinished = meal()
        unfinished.foods.append(.manual)
        do {
            _ = try await history.save(unfinished)
            XCTFail("Incomplete meal saved")
        } catch {}
        let saved = try await history.save(draft)
        XCTAssertEqual(saved.count, 1)
        do {
            _ = try await history.save(draft)
            XCTFail("Duplicate submission saved")
        } catch {}
        let stale = MealDraft(try XCTUnwrap(saved.first))
        _ = try await history.delete(id: draft.id)
        do {
            _ = try await history.save(stale)
            XCTFail("Deleted meal revived")
        } catch {}
        let result = try await history.load()
        XCTAssertTrue(result.isEmpty)
    }

    func testLocalDayBoundaryAndBackdatedMeal() async throws {
        let history = MealHistory(url: makeURL())
        _ = try await history.load()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try XCTUnwrap(TimeZone(identifier: "America/New_York"))
        let midnight = try XCTUnwrap(calendar.date(from: DateComponents(year: 2026, month: 3, day: 8)))
        let morning = meal(date: midnight)
        let evening = meal(date: midnight.addingTimeInterval(22 * 3600))
        let previous = meal(date: midnight.addingTimeInterval(-1))
        _ = try await history.save(evening)
        _ = try await history.save(morning)
        let records = try await history.save(previous)
        XCTAssertEqual(records.map(\.id), [evening.id, morning.id, previous.id])
        let day = records.onDay(midnight, calendar: calendar)
        XCTAssertEqual(day.map(\.id), [evening.id, morning.id])
        XCTAssertEqual(day.reduce(Nutrients.zero) { $0 + $1.totals }.calories, 390)
    }
    func testRenamingLegacyMealPreservesSavedNutrition() async throws {
        let url = makeURL()
        let draft = meal(grams: "150.5")
        let original = try XCTUnwrap(draft.resolved?.items.first)
        var legacy = original.nutrition
        legacy.calories = 195.6
        let item = SavedFood(
            id: original.id, visibleName: "Rice", preparation: "", uncertainty: "",
            reference: original.reference, grams: original.grams, nutrition: legacy)
        let entry = SavedMeal(id: draft.id, date: draft.date, name: "Old meal", items: [item])
        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode([entry]).write(to: url)
        let history = MealHistory(url: url)
        let loaded = try await history.load()
        var edit = MealDraft(try XCTUnwrap(loaded.first))
        edit.name = "Dinner"
        let saved = try await history.save(edit)
        XCTAssertEqual(saved.first?.totals.calories, 195.6)
        edit.foods[0].gramsText = "200"
        XCTAssertEqual(edit.foods[0].nutrition?.calories, 260)
    }
}
