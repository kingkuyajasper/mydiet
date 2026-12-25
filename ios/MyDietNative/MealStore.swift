import Foundation
import SwiftUI

@MainActor
final class MealStore: ObservableObject {
    @Published private(set) var meals: [SavedMeal] = []
    @Published private(set) var catalog = OfflineCatalog()
    @Published private(set) var error: String?
    private var storageReady = false
    private var url: URL? {
        guard let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        return dir.appendingPathComponent("mydiet-meals-v1.json")
    }
    func load() {
        do { catalog = try .bundled() } catch { self.error = "The bundled food database could not be loaded." }
        guard let url else { error = "Storage is unavailable."; return }
        if FileManager.default.fileExists(atPath: url.path) {
            do { meals = try JSONDecoder().decode([SavedMeal].self, from: Data(contentsOf: url)) }
            catch { error = "Meal history could not be read. It has not been overwritten."; return }
        }
        storageReady = true
    }
    func save(_ meal: SavedMeal) throws {
        guard storageReady, let url, !meal.items.isEmpty else { throw CocoaError(.fileWriteUnknown) }
        let next = [meal] + meals
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(next).write(to: url, options: [.atomic, .completeFileProtection])
        meals = next
    }
}
