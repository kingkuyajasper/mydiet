import Foundation
import FoundationModels
import UIKit

@Generable
struct VisibleFood {
    @Guide(description: "Common name of a distinct food visibly present. Never invent hidden ingredients.") var name: String
    @Guide(description: "Visible preparation, or unknown.") var preparation: String
    @Guide(description: "Rough grams if visually supportable. Use 0 if uncertain; never assert a measured weight.") var suggestedGrams: Double
    @Guide(description: "Brief qualitative uncertainty about identification and portion, not a probability.") var uncertainty: String
}

@Generable
struct FoodRecognition {
    @Guide(description: "Brief descriptive meal title.") var mealName: String
    @Guide(description: "All distinct visibly supported foods; empty if no food. Do not guess hidden ingredients or nutrition.") var items: [VisibleFood]
}

@MainActor
struct LocalIntelligence {
    enum Failure: LocalizedError {
        case unavailable, invalidImage, noFoods
        var errorDescription: String? {
            switch self {
            case .unavailable: return "Apple Intelligence is not ready on this device. Check compatibility and model availability, or add foods manually."
            case .invalidImage: return "This photo could not be prepared. Choose another photo."
            case .noFoods: return "No clearly recognizable food was returned. Try another angle or add foods manually."
            }
        }
    }
    var available: Bool {
        if case .available = SystemLanguageModel.default.availability { return true }
        return false
    }
    func recognize(_ image: UIImage) async throws -> FoodRecognition {
        guard available else { throw Failure.unavailable }
        // Normalize orientation and limit memory/context use. This renderer is entirely local.
        let maxEdge = max(image.size.width, image.size.height)
        guard maxEdge > 0 else { throw Failure.invalidImage }
        let ratio = min(1, 768/maxEdge)
        let size = CGSize(width: max(1,image.size.width*ratio), height: max(1,image.size.height*ratio))
        let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
        let normalized = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let cgImage = normalized.cgImage else { throw Failure.invalidImage }
        // Explicit system model. No PrivateCloudComputeLanguageModel, network provider or API key.
        let session = LanguageModelSession(model: SystemLanguageModel.default)
        let response = try await session.respond(generating: FoodRecognition.self, options: GenerationOptions(samplingMode: .greedy)) {
            "Identify ALL distinct, visibly supported food items in this meal. Separate clearly visible ingredients. Never invent hidden ingredients or compute nutrition. Suggest rough rounded gram estimates only when visual cues support them; otherwise use zero. Include uncertainty. Return no items if none are identifiable."
            Attachment(cgImage)
        }
        let output = response.content
        guard !output.items.isEmpty else { throw Failure.noFoods }
        return output
    }
}
