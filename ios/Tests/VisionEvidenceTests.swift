import XCTest

@testable import MyDietNutritionCore

final class VisionEvidenceTests: XCTestCase {
    func testNoDuplicateFramesOrUnrecognizedNames() {
        var evidence = VisionEvidence()
        evidence.include("green_apple", confidence: 0.8)
        evidence.include("Green Apple", confidence: 0.7)
        evidence.include("toast", confidence: 0.6)
        XCTAssertEqual(evidence.choices, "0 = green apple\n1 = toast")
        XCTAssertEqual(evidence.selected([0, 0, -1, 700, 1]), ["green apple", "toast"])
    }

    func testUnsupportedEvidenceDoesNotProduceSuggestions() {
        var evidence = VisionEvidence()
        evidence.include(" food ", confidence: 1)
        evidence.include("banana", confidence: 0.01)
        evidence.include("meal", confidence: .nan)
        XCTAssertTrue(evidence.labels.isEmpty)
        XCTAssertTrue(evidence.selected([0, 1]).isEmpty)
    }
}
