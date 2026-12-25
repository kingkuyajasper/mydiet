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
