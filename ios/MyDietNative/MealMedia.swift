import AVFoundation
import CoreTransferable
import ImageIO
import SwiftUI
import UniformTypeIdentifiers

enum MealMedia {
    case photo(CGImage)
    case video(MealVideo)

    var title: String {
        switch self {
        case .photo: return "Review photo"
        case .video: return "Review video"
        }
    }

    var guidance: String {
        switch self {
        case .photo: return "Check that your whole meal is in view."
        case .video(let video):
            return video.plan.truncated
                ? "Using three frames from the first five seconds. Swipe to review."
                : "Swipe to review the three frames used for this meal."
        }
    }
}

struct MediaPreview: View {
    let media: MealMedia
    var body: some View {
        switch media {
        case .photo(let image):
            preview(image, label: "Meal photo")
        case .video(let video):
            TabView {
                preview(video.first, label: "Meal video, first frame")
                preview(video.middle, label: "Meal video, middle frame")
                preview(video.last, label: "Meal video, last frame")
            }.tabViewStyle(.page(indexDisplayMode: .always))
                .indexViewStyle(.page(backgroundDisplayMode: .always))
                .accessibilityIdentifier("sampledFrames")
        }
    }

    private func preview(_ image: CGImage, label: String) -> some View {
        Image(decorative: image, scale: 1).resizable().scaledToFit()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .accessibilityHidden(false).accessibilityLabel(Text(label))
    }
}

// Decode from the Photos picker URL while its transfer is valid. Neither the
// original nor the thumbnail is copied into the user's meal history.
struct MealPhoto: Transferable {
    let image: CGImage

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .image) { file in
            try Task.checkCancellation()
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: 1024,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceShouldCacheImmediately: true,
            ]
            guard let source = CGImageSourceCreateWithURL(file.file as CFURL, nil),
                let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
            else { throw CocoaError(.fileReadCorruptFile) }
            return MealPhoto(image: image)
        }
    }
}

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
