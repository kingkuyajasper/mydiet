#if canImport(AVFoundation)
    import AVFoundation
    import CoreTransferable
    import UniformTypeIdentifiers

    struct MealVideo: Transferable {
        let plan: VideoSampling
        let first: CGImage
        let middle: CGImage
        let last: CGImage

        static var transferRepresentation: some TransferRepresentation {
            FileRepresentation(importedContentType: .movie) { file in
                try await sample(file.file)
            }
        }

        // AVFoundation reads only visual frames and applies the track's orientation.
        // No audio is passed to the model. Use one generator and limit decoded pixels.
        static func sample(_ url: URL) async throws -> MealVideo {
            try Task.checkCancellation()
            let asset = AVURLAsset(url: url)
            let duration = try await asset.load(.duration)
            guard let plan = VideoSampling(duration: duration.seconds) else {
                throw CocoaError(.fileReadCorruptFile)
            }
            let generator = AVAssetImageGenerator(asset: asset)
            generator.appliesPreferredTrackTransform = true
            let edge = CGFloat(VideoSampling.maximumEdge)
            generator.maximumSize = CGSize(width: edge, height: edge)
            let tolerance = CMTime(seconds: plan.tolerance, preferredTimescale: 60_000)
            generator.requestedTimeToleranceBefore = tolerance
            generator.requestedTimeToleranceAfter = tolerance

            func frame(_ seconds: Double) async throws -> CGImage {
                try Task.checkCancellation()
                let result = try await generator.image(at: CMTime(seconds: seconds, preferredTimescale: 60_000))
                try Task.checkCancellation()
                return result.image
            }
            let first = try await frame(plan.start)
            let middle = try await frame(plan.middle)
            let last = try await frame(plan.end)
            return MealVideo(plan: plan, first: first, middle: middle, last: last)
        }
    }
#endif
