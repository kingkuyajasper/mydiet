#if canImport(AVFoundation)
    import AVFoundation
    import XCTest
    @testable import MyDietNutritionCore

    @MainActor
    final class VideoDecodingTests: XCTestCase {
        // 7 s H.264 with a 90° display transform. Red until 1.5 s, green until 3.5 s,
        // blue until 5 s, then white. No audio, personal media or inferred content.
        func testAVFoundationReadsThreeOrientedFramesAndIgnoresTail() async throws {
            let fixture = try XCTUnwrap(
                Bundle.module.url(forResource: "FrameOrder", withExtension: "mp4", subdirectory: "Fixtures"))
            let start = ContinuousClock.now
            let video = try await MealVideo.sample(fixture)
            print("AVFoundation three-frame decode took", start.duration(to: .now))
            XCTAssertTrue(video.plan.truncated)
            for (index, image) in [video.first, video.middle, video.last].enumerated() {
                XCTAssertLessThanOrEqual(max(image.width, image.height), VideoSampling.maximumEdge)
                XCTAssertGreaterThan(image.height, image.width)
                let color = CGColorSpaceCreateDeviceRGB()
                let canvas = try XCTUnwrap(
                    CGContext(
                        data: nil, width: 1, height: 1, bitsPerComponent: 8,
                        bytesPerRow: 4, space: color, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
                canvas.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
                let bytes = try XCTUnwrap(canvas.data).assumingMemoryBound(to: UInt8.self)
                for channel in 0...2 {
                    if index == channel {
                        XCTAssertGreaterThan(bytes[channel], 190)
                    } else {
                        XCTAssertLessThan(bytes[channel], 50)
                    }
                }
            }
        }

        func testUnreadableVideoDoesNotReturnAPreview() async {
            do {
                _ = try await MealVideo.sample(URL.temporaryDirectory.appendingPathComponent(UUID().uuidString))
                XCTFail("A missing video should not return sample frames.")
            } catch {}
        }
    }
#endif
