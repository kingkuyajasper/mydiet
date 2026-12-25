import Foundation

/// Fixed work per clip, regardless of the original file length or frame rate.
struct VideoSampling: Equatable, Sendable {
    static let maximumSeconds = 5.0
    static let maximumEdge = 512
    let seconds: Double
    let truncated: Bool

    init?(duration: Double) {
        guard duration.isFinite, duration > 0 else { return nil }
        seconds = min(duration, Self.maximumSeconds)
        truncated = duration > Self.maximumSeconds
    }

    // Avoid the transition at each end. Tolerance never crosses the 5 s boundary.
    var start: Double { seconds * 0.1 }
    var middle: Double { seconds * 0.5 }
    var end: Double { seconds * 0.9 }
    var tolerance: Double { min(seconds * 0.05, 0.12) }
}
