import Foundation

struct Nutrients: Codable, Equatable, Hashable {
    var calories: Double
    var proteinGrams: Double
    var carbohydrateGrams: Double
    var fatGrams: Double
    static let zero = Nutrients(calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0)

    private static func rounded(_ n: Double) -> Double { (n * 10).rounded() / 10 }
    var isValidReference: Bool {
        (0...1000).contains(calories)
            && [proteinGrams, carbohydrateGrams, fatGrams].allSatisfy { (0...100).contains($0) }
    }
    func scaled(toGrams grams: Double) -> Nutrients? {
        guard grams.isFinite, (1...3000).contains(grams), isValidReference else { return nil }
        // Keep decimal half-tenths exact, e.g. 130 kcal × 150.5 g / 100 = 195.65.
        let portion = Decimal(string: String(grams)) ?? Decimal(grams)
        func scale(_ value: Double) -> Double {
            let reference = Decimal(string: String(value)) ?? Decimal(value)
            var amount = reference * portion / 100
            var rounded = Decimal()
            NSDecimalRound(&rounded, &amount, 1, .plain)
            return NSDecimalNumber(decimal: rounded).doubleValue
        }
        return .init(
            calories: scale(calories), proteinGrams: scale(proteinGrams),
            carbohydrateGrams: scale(carbohydrateGrams), fatGrams: scale(fatGrams))
    }
    static func + (lhs: Self, rhs: Self) -> Self {
        .init(
            calories: rounded(lhs.calories + rhs.calories),
            proteinGrams: rounded(lhs.proteinGrams + rhs.proteinGrams),
            carbohydrateGrams: rounded(lhs.carbohydrateGrams + rhs.carbohydrateGrams),
            fatGrams: rounded(lhs.fatGrams + rhs.fatGrams))
    }
    var macroEnergyKcal: Double { Self.rounded(4 * proteinGrams + 4 * carbohydrateGrams + 9 * fatGrams) }
    var needsMacroReview: Bool { abs(calories - macroEnergyKcal) > max(25, Self.rounded(calories * 0.12)) }
}

struct FoodReference: Codable, Identifiable, Hashable {
    let id: Int  // USDA FoodData Central ID
    let name: String
    let category: String
    let per100g: Nutrients
}

struct FoodDraft: Identifiable {
    var id = UUID()
    var name: String { didSet { if name != oldValue { confirmed = false } } }
    var preparation: String
    var uncertainty: String
    var gramsText: String { didSet { if gramsText != oldValue { confirmed = false } } }
    var reference: FoodReference? { didSet { if reference != oldValue { confirmed = false } } }
    var confirmed = false
    var original: SavedFood? = nil
    var grams: Double? {
        let text = gramsText.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        guard text.allSatisfy({ $0.isNumber || $0 == "." }), let n = Double(text),
            (1...3000).contains(n)
        else { return nil }
        return n
    }
    var nutrition: Nutrients? {
        guard let grams, let reference else { return nil }
        if let original, original.grams == grams, original.reference == reference {
            return original.nutrition
        }
        return reference.per100g.scaled(toGrams: grams)
    }
    static var manual: Self {
        FoodDraft(name: "", preparation: "", uncertainty: "", gramsText: "", reference: nil)
    }

    static func suggestion(name: String, preparation: String, uncertainty: String, grams: Double) -> Self? {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return nil }
        let portion = grams.isFinite && (1...3000).contains(grams) ? String(Int(grams.rounded())) : ""
        return FoodDraft(
            name: clean, preparation: preparation, uncertainty: uncertainty,
            gramsText: portion, reference: nil)
    }

    mutating func choose(_ food: FoodReference) {
        if name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || name == reference?.name {
            name = food.name
        }
        reference = food
        confirmed = false
    }

    var displayName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    var canConfirm: Bool { nutrition != nil && !displayName.isEmpty }
    var resolved: SavedFood? {
        guard confirmed, !displayName.isEmpty, let reference, let grams, let nutrition else { return nil }
        return SavedFood(
            id: id, visibleName: displayName, preparation: preparation, uncertainty: uncertainty,
            reference: reference, grams: grams, nutrition: nutrition)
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
        let values = drafts.compactMap(\.nutrition)
        guard !values.isEmpty, values.count == drafts.count else { return nil }
        return values.reduce(.zero, +)
    }
    static func resolvedFoods(_ drafts: [FoodDraft]) -> [SavedFood]? {
        let foods = drafts.compactMap(\.resolved)
        return !foods.isEmpty && foods.count == drafts.count ? foods : nil
    }
}

struct OfflineCatalog {
    let records: [FoodReference]
    private let index: [[String]]
    private let candidates: [String: [Int]]

    init(records: [FoodReference] = []) {
        self.records = records
        var lookup: [String: [Int]] = [:]
        index = records.enumerated().map { offset, record in
            // Exclude the USDA distribution-program footnote from search ranking.
            let label = record.name.components(separatedBy: " (Includes foods for USDA").first ?? record.name
            let words = Self.tokens(label)
            for prefix in Set(words.map({ String($0.prefix(4)) })) {
                lookup[prefix, default: []].append(offset)
            }
            return words
        }
        candidates = lookup
    }
    static func bundled(in bundle: Bundle = .main) throws -> Self {
        // Foundation returns NSURL on Linux and URL on Apple platforms. Normalize
        // before accessing path fields, so the same core compiles in both environments.
        let urls = (bundle.urls(forResourcesWithExtension: "json", subdirectory: nil) ?? []).map { $0 as URL }
        return try loadCatalog(from: urls)
    }
    static func loadCatalog(from resources: [URL]) throws -> Self {
        let urls = resources.filter {
            $0.lastPathComponent.hasPrefix("food-catalog-") && $0.pathExtension == "json"
        }.sorted { $0.lastPathComponent < $1.lastPathComponent }
        let expected = (0..<23).map { String(format: "food-catalog-%03d.json", $0) }
        guard urls.map({ $0.lastPathComponent }) == expected else { throw CocoaError(.fileNoSuchFile) }
        let decoder = JSONDecoder()
        let data = try urls.flatMap { try decoder.decode([FoodReference].self, from: Data(contentsOf: $0)) }
        guard data.count == 7793, Set(data.map(\.id)).count == data.count,
            data.allSatisfy({ food in
                food.id > 0 && !food.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                    && food.per100g.isValidReference
            })
        else { throw CocoaError(.fileReadCorruptFile) }
        return .init(records: data)
    }
    private static func tokens(_ input: String) -> [String] {
        input.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US"))
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber })
            .map(String.init)
            .filter { $0.count > 1 && !["and", "with", "the", "of", "unknown"].contains($0) }
    }

    func search(_ query: String, limit: Int = 30) -> [FoodReference] {
        guard limit > 0 else { return [] }
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if let id = Int(text) { return records.filter { $0.id == id } }
        let terms = Array(Self.tokens(text).prefix(12))
        guard !terms.isEmpty else { return [] }
        var offsets = Set<Int>()
        let preparations: Set<String> = [
            "raw", "cooked", "skinless", "grill", "grilled", "baked", "fried", "roasted", "steamed", "boiled",
            "fresh",
        ]
        let ingredients = terms.filter { !preparations.contains($0) }
        for term in ingredients.isEmpty ? terms : ingredients {
            let prefix = String(term.prefix(4))
            if prefix.count < 4 {
                for (key, values) in candidates where key.hasPrefix(prefix) { offsets.formUnion(values) }
            } else {
                offsets.formUnion(candidates[prefix] ?? [])
            }
            if term.hasSuffix("s"), term.count <= 4 {
                offsets.formUnion(candidates[String(term.dropLast())] ?? [])
            }
        }
        var hits: [(offset: Int, score: Int)] = []
        let processed = ["oil", "juice", "dried", "noodles", "sauce", "soup", "mix", "powder", "flour", "candy"]
            .filter { !terms.contains($0) }
        for offset in offsets {
            if Task.isCancelled { return [] }
            let words = index[offset]
            var score = 0
            var foundIngredient = ingredients.isEmpty
            for term in terms {
                let exact = words.firstIndex(where: { $0 == term || $0 == term + "s" || term == $0 + "s" })
                let position = exact ?? words.firstIndex(where: { $0.hasPrefix(term) })
                if let i = position {
                    if ingredients.contains(term) { foundIngredient = true }
                    if i == 0 && term == terms.first { score += 5 }
                    // "Oil, olive" outranks a blended oil that only mentions olive late in its name.
                    score += (exact == nil ? 15 : 20) + max(0, 5 - i)
                } else if term == "skinless", words.contains("meat"), words.contains("only") {
                    score += 16
                } else if term.hasPrefix("grill"), words.contains("cooked"), words.contains("heat") {
                    score += 12
                }
            }
            guard foundIngredient, score > 0 else { continue }
            if words.contains(where: { processed.contains($0) }) { score -= 12 }
            if words.contains("raw") && !terms.contains("cooked") { score += 2 }
            if words.contains("fresh") { score += 1 }
            hits.append((offset, score))
        }
        hits.sort { a, b in
            if a.score != b.score { return a.score > b.score }
            let left = index[a.offset].count
            let right = index[b.offset].count
            if left != right { return left < right }
            return records[a.offset].id < records[b.offset].id
        }
        return hits.prefix(limit).map { records[$0.offset] }
    }
}
