import Foundation

struct MealDraft: Identifiable {
    let id: UUID
    let editing: Bool
    var name: String
    var date: Date
    var foods: [FoodDraft]

    init(name: String = "", date: Date = .now, foods: [FoodDraft] = [.manual]) {
        id = UUID()
        editing = false
        self.name = name
        self.date = date
        self.foods = foods
    }

    init(_ meal: SavedMeal, repeating: Bool = false) {
        id = repeating ? UUID() : meal.id
        editing = !repeating
        name = meal.name
        date = repeating ? .now : meal.date
        foods = meal.items.map { item in
            FoodDraft(
                id: repeating ? UUID() : item.id, name: item.visibleName,
                preparation: item.preparation, uncertainty: item.uncertainty,
                gramsText: String(item.grams), reference: item.reference, confirmed: !repeating,
                original: repeating ? nil : item)
        }
    }

    var resolved: SavedMeal? {
        guard let items = NutritionEngine.resolvedFoods(foods) else { return nil }
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let fallback = items.map(\.visibleName).joined(separator: ", ")
        return SavedMeal(id: id, date: date, name: trimmed.isEmpty ? fallback : trimmed, items: items)
    }
}

extension Array where Element == SavedMeal {
    func onDay(_ date: Date, calendar: Calendar = .current) -> Self {
        filter { calendar.isDate($0.date, inSameDayAs: date) }
    }

    var recentFoods: [FoodReference] {
        var seen = Set<Int>()
        var results: [FoodReference] = []
        for meal in self {
            for food in meal.items where seen.insert(food.reference.id).inserted {
                results.append(food.reference)
                if results.count == 12 { return results }
            }
        }
        return results
    }
}

// The actor owns the entire read-modify-write operation. A failed read never
// becomes an empty history, and a failed write never changes the visible state.
actor MealHistory {
    private let url: URL
    private var records: [SavedMeal]?

    init(url: URL) { self.url = url }

    func load() throws -> [SavedMeal] {
        if let records { return records }
        let data: Data
        do { data = try Data(contentsOf: url) } catch CocoaError.fileReadNoSuchFile {
            records = []
            return []
        }
        let decoded = try JSONDecoder().decode([SavedMeal].self, from: data)
        guard Set(decoded.map(\.id)).count == decoded.count,
            decoded.allSatisfy({ meal in
                !meal.items.isEmpty && Set(meal.items.map(\.id)).count == meal.items.count
                    && meal.items.allSatisfy { item in
                        // Retain the original rounded snapshot, including pre-update rounding.
                        let n = item.nutrition
                        return item.reference.id > 0 && item.reference.per100g.isValidReference
                            && (1...3000).contains(item.grams) && (0...30000).contains(n.calories)
                            && [n.proteinGrams, n.fatGrams, n.carbohydrateGrams].allSatisfy {
                                (0...3000).contains($0)
                            }
                    }
            })
        else { throw CocoaError(.fileReadCorruptFile) }
        let sorted = decoded.sorted { $0.date > $1.date }
        records = sorted
        return sorted
    }

    func save(_ draft: MealDraft) throws -> [SavedMeal] {
        guard var next = records, let meal = draft.resolved,
            Set(meal.items.map(\.id)).count == meal.items.count
        else { throw CocoaError(.fileWriteUnknown) }
        if let index = next.firstIndex(where: { $0.id == meal.id }) {
            guard draft.editing else { throw CocoaError(.fileWriteFileExists) }
            next[index] = meal
        } else {
            guard !draft.editing else { throw CocoaError(.fileNoSuchFile) }
            next.insert(meal, at: 0)
        }
        return try persist(next.sorted { $0.date > $1.date })
    }

    func delete(id: UUID) throws -> [SavedMeal] {
        guard var next = records, let index = next.firstIndex(where: { $0.id == id }) else {
            throw CocoaError(.fileNoSuchFile)
        }
        next.remove(at: index)
        return try persist(next)
    }

    private func persist(_ next: [SavedMeal]) throws -> [SavedMeal] {
        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
            options.insert(.completeFileProtection)
        #endif
        try JSONEncoder().encode(next).write(to: url, options: options)
        records = next
        return next
    }
}
