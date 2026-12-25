import XCTest

@testable import MyDietNutritionCore

final class VideoSamplingTests: XCTestCase {
    func testFiveSecondsOneMeal() throws {
        let plan = try XCTUnwrap(VideoSampling(duration: 5))
        XCTAssertFalse(plan.truncated)
        XCTAssertEqual([plan.start, plan.middle, plan.end], [0.5, 2.5, 4.5])
        XCTAssertEqual(VideoSampling.maximumSeconds, 5)
        XCTAssertEqual(VideoSampling.maximumEdge, 512)
    }

    func testLongLibraryImportsNeverReadBeyondFiveSeconds() throws {
        let plan = try XCTUnwrap(VideoSampling(duration: 3600))
        XCTAssertTrue(plan.truncated)
        XCTAssertEqual(plan.seconds, 5)
        XCTAssertEqual(plan.end, 4.5)
        XCTAssertLessThan(plan.end + plan.tolerance, 5)
    }

    func testShortAndVariableDurationFramesAreOrderedWithinClip() throws {
        for duration in [0.04, 0.5, 1.333, 2.5, 4.999, 5.001, 600] {
            let plan = try XCTUnwrap(VideoSampling(duration: duration))
            XCTAssertGreaterThan(plan.start - plan.tolerance, 0)
            XCTAssertLessThan(plan.start + plan.tolerance, plan.middle - plan.tolerance)
            XCTAssertLessThan(plan.middle + plan.tolerance, plan.end - plan.tolerance)
            XCTAssertLessThan(plan.end + plan.tolerance, min(5, duration))
        }
    }

    func testRejectInvalidDuration() {
        for duration in [Double.nan, .infinity, -.infinity, 0, -1] {
            XCTAssertNil(VideoSampling(duration: duration))
        }
    }
}
