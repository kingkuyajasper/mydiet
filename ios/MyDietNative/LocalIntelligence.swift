import Foundation
import FoundationModels
import UIKit

@Generable
struct VisibleFood {
    @Guide(description: "Common name of a distinct food visibly present. Never invent hidden ingredients.")
    var name: String
    @Guide(description: "Visible preparation, or unknown.") var preparation: String
    @Guide(description: "Rough grams if visually supportable. Use 0 if uncertain; never assert a measured weight.")
    var suggestedGrams: Double
    @Guide(description: "Brief qualitative uncertainty about identification and portion, not a probability.")
    var uncertainty: String
}

@Generable
struct FoodRecognition {
    @Guide(description: "Brief descriptive meal title.") var mealName: String
    @Guide(
        description:
            "All distinct visibly supported foods; empty if no food. Do not guess hidden ingredients or nutrition."
    ) var items: [VisibleFood]
}

@MainActor
struct LocalIntelligence {
    enum Failure: LocalizedError {
        case unavailable, invalidImage, noFoods, invalidResult
        var errorDescription: String? {
            switch self {
            case .unavailable:
                return
                    "Apple Intelligence is not ready on this device. Check compatibility and model availability, or add foods manually."
            case .invalidImage: return "This photo could not be prepared. Choose another photo."
            case .invalidResult:
                return "Some foods couldn’t be identified. Try another scan or add foods manually."
            case .noFoods:
                return "No clearly recognizable food was returned. Try another angle or add foods manually."
            }
        }
    }
    enum Status {
        case readyOnDevice, unsupported, disabled, preparing, unavailable

        var ready: Bool { self == .readyOnDevice }
        var title: String { ready ? "Ready on this iPhone" : "Manual entry available" }
        var detail: String {
            switch self {
            case .readyOnDevice: return "Apple Intelligence can suggest foods from your photo on this iPhone."
            case .unsupported:
                return "This iPhone doesn’t support Apple Intelligence. Choose foods from the offline catalog."
            case .disabled:
                return "Turn on Apple Intelligence in iPhone Settings for photo analysis, or add foods manually."
            case .preparing: return "The on-device model isn’t ready yet. Try again later or add foods manually."
            case .unavailable: return "Photo analysis is unavailable. You can still add foods manually."
            }
        }
    }

    var status: Status {
        switch SystemLanguageModel.default.availability {
        case .available: return .readyOnDevice
        case .unavailable(.deviceNotEligible): return .unsupported
        case .unavailable(.appleIntelligenceNotEnabled): return .disabled
        case .unavailable(.modelNotReady): return .preparing
        default: return .unavailable
        }
    }

    func recognize(_ image: UIImage) async throws -> FoodRecognition {
        guard status.ready else { throw Failure.unavailable }
        // Normalize orientation and limit memory/context use. This renderer is entirely local.
        let maxEdge = max(image.size.width, image.size.height)
        guard maxEdge > 0 else { throw Failure.invalidImage }
        let ratio = min(1, 768 / maxEdge)
        let size = CGSize(width: max(1, image.size.width * ratio), height: max(1, image.size.height * ratio))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let normalized = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        guard let cgImage = normalized.cgImage else { throw Failure.invalidImage }
        // Explicit system model. No PrivateCloudComputeLanguageModel, network provider or API key.
        let session = LanguageModelSession(model: SystemLanguageModel.default)
        let response = try await session.respond(
            generating: FoodRecognition.self, options: GenerationOptions(samplingMode: .greedy)
        ) {
            "Identify ALL distinct, visibly supported food items in this meal. Separate clearly visible ingredients. Never invent hidden ingredients or compute nutrition. Suggest rough rounded gram estimates only when visual cues support them; otherwise use zero. Include uncertainty. Return no items if none are identifiable."
            Attachment(cgImage)
        }
        try Task.checkCancellation()
        let output = response.content
        guard !output.items.isEmpty else { throw Failure.noFoods }
        return output
    }
}
