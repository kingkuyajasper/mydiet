import Foundation

/// Only the system classifier's actual labels can be selected on iOS 26.
/// Repeated detections in later frames describe the same serving.
struct VisionEvidence: Sendable {
    private(set) var labels: [String] = []

    mutating func include(_ label: String, confidence: Float) {
        let cleaned = label.replacingOccurrences(of: "_", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard confidence >= 0.1, confidence <= 1, !cleaned.isEmpty,
            !["food", "meal", "dish", "cuisine", "ingredient", "plate", "bowl"].contains(cleaned),
            !labels.contains(cleaned), labels.count < 24
        else { return }
        labels.append(cleaned)
    }

    func selected(_ indices: [Int]) -> [String] {
        var seen: Set<Int> = []
        return indices.compactMap { index in
            guard labels.indices.contains(index), seen.insert(index).inserted else { return nil }
            return labels[index]
        }
    }

    var choices: String {
        labels.enumerated().map { "\($0.offset) = \($0.element)" }.joined(separator: "\n")
    }
}
