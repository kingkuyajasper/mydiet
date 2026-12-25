import Foundation

struct Nutrients: Codable, Equatable, Hashable {
    var calories: Double
    var proteinGrams: Double
    var carbohydrateGrams: Double
    var fatGrams: Double
    static let zero = Nutrients(calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0)

    private static func rounded(_ n: Double) -> Double { (n * 10).rounded() / 10 }
    func scaled(toGrams grams: Double) -> Nutrients? {
        guard grams.isFinite, (1...3000).contains(grams), [calories, proteinGrams, carbohydrateGrams, fatGrams].allSatisfy({ $0.isFinite && $0 >= 0 }) else { return nil }
        let r = grams / 100
        return .init(calories: Self.rounded(calories*r), proteinGrams: Self.rounded(proteinGrams*r), carbohydrateGrams: Self.rounded(carbohydrateGrams*r), fatGrams: Self.rounded(fatGrams*r))
    }
    static func + (lhs: Self, rhs: Self) -> Self {
        .init(calories: rounded(lhs.calories+rhs.calories), proteinGrams: rounded(lhs.proteinGrams+rhs.proteinGrams), carbohydrateGrams: rounded(lhs.carbohydrateGrams+rhs.carbohydrateGrams), fatGrams: rounded(lhs.fatGrams+rhs.fatGrams))
    }
    var macroEnergyKcal: Double { Self.rounded(4*proteinGrams + 4*carbohydrateGrams + 9*fatGrams) }
    var needsMacroReview: Bool { abs(calories-macroEnergyKcal) > max(25, Self.rounded(calories*0.12)) }
}

struct FoodReference: Codable, Identifiable, Hashable {
    let id: Int // USDA FoodData Central ID
    let name: String
    let category: String
    let per100g: Nutrients
}

struct FoodDraft: Identifiable {
    let id = UUID()
    var name: String
    var preparation: String
    var uncertainty: String
    var gramsText: String
    var reference: FoodReference?
    var confirmed = false
    var grams: Double? {
        guard let n = Double(gramsText.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")), n.isFinite, (1...3000).contains(n) else { return nil }
        return n
    }
    var nutrition: Nutrients? {
        guard let grams, let reference else { return nil }
        return reference.per100g.scaled(toGrams: grams)
    }
    var canConfirm: Bool { nutrition != nil }
    var resolved: SavedFood? {
        guard confirmed, let reference, let grams, let nutrition else { return nil }
        return SavedFood(id: id, visibleName: name, preparation: preparation, uncertainty: uncertainty, reference: reference, grams: grams, nutrition: nutrition)
    }
}
struct SavedFood: Codable, Identifiable {
    let id: UUID
    let visibleName: String
    let preparation: String
    let uncertainty: String
    let reference: FoodReference
    let grams: Double
    let nutrition: Nutrients
}
struct SavedMeal: Codable, Identifiable {
    let id: UUID
    let date: Date
    let name: String
    let items: [SavedFood]
    var totals: Nutrients { items.reduce(.zero) { $0 + $1.nutrition } }
}

enum NutritionEngine {
    static func totals(for drafts: [FoodDraft]) -> Nutrients? {
        guard !drafts.isEmpty, drafts.allSatisfy({ $0.nutrition != nil }) else { return nil }
        return drafts.compactMap(\.nutrition).reduce(.zero, +)
    }
    static func resolvedFoods(_ drafts: [FoodDraft]) -> [SavedFood]? {
        guard !drafts.isEmpty, drafts.allSatisfy({ $0.resolved != nil }) else { return nil }
        return drafts.compactMap(\.resolved)
    }
}

struct OfflineCatalog {
    private(set) var records: [FoodReference] = []
    init(records: [FoodReference] = []) { self.records = records }
    static func bundled(in bundle: Bundle = .main) throws -> Self {
        // Foundation returns NSURL on Linux and URL on Apple platforms. Normalize
        // before accessing path fields, so the same core compiles in both environments.
        let urls = (bundle.urls(forResourcesWithExtension: "json", subdirectory: nil) ?? []).map { $0 as URL }
        return try loadCatalog(from: urls)
    }
    static func loadCatalog(from resources: [URL]) throws -> Self {
        let urls = resources.filter { $0.lastPathComponent.hasPrefix("food-catalog-") && $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
        guard !urls.isEmpty else { throw CocoaError(.fileNoSuchFile) }
        let decoder = JSONDecoder()
        let data = try urls.flatMap { try decoder.decode([FoodReference].self, from: Data(contentsOf: $0)) }
        guard !data.isEmpty, Set(data.map(\.id)).count == data.count,
              data.allSatisfy({ food in
                  food.id > 0 && !food.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
                  [food.per100g.calories, food.per100g.proteinGrams, food.per100g.carbohydrateGrams, food.per100g.fatGrams].allSatisfy { $0.isFinite && $0 >= 0 }
              }) else { throw CocoaError(.fileReadCorruptFile) }
        return .init(records: data)
    }
    private func tokens(_ s: String) -> Set<String> {
        Set(s.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init).filter { $0.count > 1 && !["and","with","the","of"].contains($0) })
    }
    func search(_ query: String, limit: Int = 30) -> [FoodReference] {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), q = tokens(text)
        guard !q.isEmpty else { return [] }
        return records.compactMap { food -> (FoodReference, Double)? in
            let words = tokens(food.name), overlap = q.intersection(words).count
            guard overlap > 0 else { return nil }
            let coverage = Double(overlap)/Double(q.count), precision = Double(overlap)/Double(max(words.count, 1))
            let phrase = food.name.lowercased().hasPrefix(text) ? 0.4 : 0
            return (food, 2*coverage + precision + phrase)
        }.sorted { $0.1 == $1.1 ? $0.0.id < $1.0.id : $0.1 > $1.1 }.prefix(limit).map(\.0)
    }
}
