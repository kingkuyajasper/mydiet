import AVFoundation
import CoreTransferable
import ImageIO
import OSLog
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

private enum CaptureMode: String, Identifiable {
    case photo, video
    var id: String { rawValue }
}

private enum Capture {
    case photo(UIImage)
    case video(TemporaryMovie)
    case failure
    case cancelled
}

// The picker can discard its URL on dismissal. Keep a private temporary copy
// until extraction finishes, even if the user cancels before the task starts.
private final class TemporaryMovie {
    let url = URL.temporaryDirectory.appendingPathComponent("mydiet-\(UUID().uuidString).mov")

    init(copying source: URL) throws {
        try FileManager.default.copyItem(at: source, to: url)
    }

    deinit { try? FileManager.default.removeItem(at: url) }
}

struct ScanView: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.scenePhase) private var phase
    @Environment(\.openURL) private var openURL
    @Environment(\.dynamicTypeSize) private var typeSize
    let onSaved: (Date) -> Void

    @State private var picked: PhotosPickerItem?
    @State private var media: MealMedia?
    @State private var intelligence = LocalIntelligence()
    private static let timing = Logger(subsystem: "myDiet", category: "Scan timing")
    @State private var status = LocalIntelligence().status
    @State private var camera: CaptureMode?
    @State private var denied = false
    @State private var error: String?
    @State private var review: MealDraft?
    @State private var running: Task<Void, Never>?
    @State private var progress: String?

    private var canLog: Bool {
        !store.loading && store.historyError == nil && !store.catalog.records.isEmpty
    }

    var body: some View {
        GeometryReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack {
                        BrandTitle()
                        Spacer()
                        LocalBadge(ready: status.ready)
                    }.padding(.top, 8)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(media?.title ?? "Scan your meal")
                            .font(.largeTitle.weight(.semibold)).tracking(-1.5)
                        Text(
                            media?.guidance
                                ?? (status.ready
                                    ? "Take a photo or slowly move around the plate for up to five seconds."
                                    : status.detail)
                        )
                        .font(.subheadline).foregroundStyle(.secondary)
                    }
                    mediaStage(height: min(max(proxy.size.height * 0.42, 205), 420))
                    StorageStatus()
                    if let error {
                        Label(error, systemImage: "exclamationmark.circle")
                            .font(.footnote).foregroundStyle(.orange).fixedSize(horizontal: false, vertical: true)
                        if denied {
                            Button("Open Settings") {
                                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                            }.buttonStyle(.glass)
                        }
                    }
                    if let progress {
                        ProgressView(progress).frame(maxWidth: .infinity)
                        Button("Cancel", role: .cancel) { cancel() }.buttonStyle(.glass).frame(maxWidth: .infinity)
                    } else {
                        controls
                    }
                    Text("Portions are estimates. Verify each food and its weight before saving.")
                        .font(.footnote).foregroundStyle(.secondary)
                }.padding(.horizontal, 21).padding(.bottom, 26)
            }
        }
        .background(Color.black.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .onAppear { status = LocalIntelligence().status }
        .onChange(of: phase) { _, state in
            if state == .active { status = LocalIntelligence().status }
            if state == .background {
                cancel()
                intelligence.reset()
            }
        }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            importMedia(item)
        }
        .fullScreenCover(item: $camera) { mode in
            NativeCamera(mode: mode) { result in
                camera = nil
                switch result {
                case .photo(let image): prepareCameraPhoto(image)
                case .video(let clip): prepareVideo(clip)
                case .failure: error = "Couldn’t capture the meal. Try the camera again or use your library."
                case .cancelled: intelligence.reset()
                }
            }.ignoresSafeArea()
        }
        .sheet(item: $review) { draft in
            ReviewView(draft: draft, media: media) { date in
                media = nil
                intelligence.reset()
                error = nil
                onSaved(date)
            }
        }
    }

    @ViewBuilder private var controls: some View {
        if media != nil && status.ready {
            Button {
                analyze()
            } label: {
                Label("Analyze meal", systemImage: "sparkles").font(.headline).frame(
                    maxWidth: .infinity, minHeight: 38)
            }.buttonStyle(.glassProminent).tint(.spartanLime).foregroundStyle(.black).disabled(!canLog)
        }
        GlassEffectContainer(spacing: 10) {
            let layout =
                typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
            layout {
                Button {
                    openCamera(.photo)
                } label: {
                    Label("Photo", systemImage: "camera.fill").frame(
                        maxWidth: .infinity, minHeight: 36)
                }.buttonStyle(.glass)
                Button {
                    openCamera(.video)
                } label: {
                    Label("5s video", systemImage: "video.fill").frame(maxWidth: .infinity, minHeight: 36)
                }.buttonStyle(.glass).accessibilityLabel("Record up to five seconds of video")
                    .accessibilityIdentifier("recordVideo")
            }
        }
        PhotosPicker(
            selection: $picked, matching: .any(of: [.images, .videos]), preferredItemEncoding: .current,
            photoLibrary: .shared()
        ) {
            Label("Choose photo or video", systemImage: "photo.on.rectangle").frame(
                maxWidth: .infinity, minHeight: 36)
        }.buttonStyle(.glass).accessibilityIdentifier("libraryMedia")
        Button {
            error = nil
            intelligence.reset()
            review = MealDraft()
        } label: {
            Label("Add foods manually", systemImage: "plus.circle").font(.headline).frame(
                maxWidth: .infinity, minHeight: 44)
        }.buttonStyle(.plain).foregroundStyle(Color.spartanLime).disabled(!canLog).accessibilityIdentifier(
            "manualEntry")
        if !status.ready {
            Button("Check Apple Intelligence again") { status = LocalIntelligence().status }
                .font(.subheadline).frame(maxWidth: .infinity, minHeight: 44)
        }
    }

    private func mediaStage(height: CGFloat) -> some View {
        ZStack {
            if let media {
                MediaPreview(media: media)
                    .overlay(alignment: .topTrailing) {
                        Button {
                            self.media = nil
                            intelligence.reset()
                            error = nil
                        } label: {
                            Image(systemName: "xmark").frame(width: 36, height: 36)
                        }.buttonStyle(.glass).buttonBorderShape(.circle).padding(10)
                            .accessibilityLabel("Remove selection").disabled(progress != nil)
                    }
            } else {
                Button {
                    openCamera(.photo)
                } label: {
                    VStack(spacing: 14) {
                        Image(systemName: "camera.viewfinder").font(.system(size: 64, weight: .light))
                            .foregroundStyle(Color.spartanLime)
                        Text("Take a photo").font(.headline)
                    }.frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
                }.buttonStyle(.plain).disabled(progress != nil)
            }
        }
        .frame(maxWidth: .infinity).frame(height: height)
        .background(Color(white: 0.055), in: RoundedRectangle(cornerRadius: 30))
        .clipShape(RoundedRectangle(cornerRadius: 30))
        .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(.white.opacity(0.10), lineWidth: 1))
    }

    private func cancel() {
        if running != nil { intelligence.reset() }
        running?.cancel()
        running = nil
        progress = nil
    }

    // A canceled task may finish after the picker, model or permission dialog returns.
    // Only the active task may publish a result or end the current progress state.
    private func start(_ message: String, operation: @escaping @MainActor () async throws -> Void) {
        cancel()
        error = nil
        denied = false
        progress = message
        running = Task { @MainActor in
            defer {
                if !Task.isCancelled {
                    progress = nil
                    running = nil
                }
            }
            do {
                try Task.checkCancellation()
                try await operation()
            } catch {
                guard !Task.isCancelled else { return }
                if let failure = error as? LocalIntelligence.Failure {
                    self.error = failure.localizedDescription
                } else {
                    self.error = "Couldn’t open this media. Try another selection or add foods manually."
                }
            }
        }
    }

    private func openCamera(_ mode: CaptureMode) {
        guard UIImagePickerController.isSourceTypeAvailable(.camera),
            UIImagePickerController.isCameraDeviceAvailable(.rear)
        else {
            error = "Rear camera unavailable. Use your library or add foods manually."
            return
        }
        let requiredType = mode == .video ? UTType.movie.identifier : UTType.image.identifier
        guard UIImagePickerController.availableMediaTypes(for: .camera)?.contains(requiredType) == true else {
            error = "This capture mode is unavailable. Choose a photo or video from your library."
            return
        }
        start("Opening camera…") {
            let permission = AVCaptureDevice.authorizationStatus(for: .video)
            let allowed: Bool
            if permission == .notDetermined {
                allowed = await AVCaptureDevice.requestAccess(for: .video)
            } else {
                allowed = permission == .authorized
            }
            try Task.checkCancellation()
            if allowed {
                intelligence.prepare()
                camera = mode
            } else {
                denied = true
                error = "Allow camera access in Settings or use your library."
            }
        }
    }

    private func importMedia(_ item: PhotosPickerItem) {
        let video =
            item.supportedContentTypes.contains { $0.conforms(to: .movie) }
            && !item.supportedContentTypes.contains { $0.conforms(to: .image) }
        start(video ? "Sampling video…" : "Opening photo…") {
            let began = ContinuousClock.now
            intelligence.prepare()
            let selection: MealMedia
            if video {
                guard let clip = try await item.loadTransferable(type: MealVideo.self) else {
                    throw LocalIntelligence.Failure.invalidVideo
                }
                selection = .video(clip)
            } else {
                guard let photo = try await item.loadTransferable(type: MealPhoto.self) else {
                    throw LocalIntelligence.Failure.invalidImage
                }
                selection = .photo(photo.image)
            }
            try Task.checkCancellation()
            media = selection
            status = intelligence.status
            Self.timing.info(
                "Library preparation: \(String(describing: began.duration(to: .now)), privacy: .public)")
        }
    }

    private func prepareVideo(_ clip: TemporaryMovie) {
        start("Sampling video…") {
            let began = ContinuousClock.now
            guard let video = try? await MealVideo.sample(clip.url) else {
                throw LocalIntelligence.Failure.invalidVideo
            }
            try Task.checkCancellation()
            media = .video(video)
            status = intelligence.status
            Self.timing.info(
                "Camera video preparation: \(String(describing: began.duration(to: .now)), privacy: .public)")
        }
    }

    private func prepareCameraPhoto(_ original: UIImage) {
        start("Preparing photo…") {
            guard let thumbnail = await original.byPreparingThumbnail(ofSize: CGSize(width: 1024, height: 1024))
            else { throw LocalIntelligence.Failure.invalidImage }
            try Task.checkCancellation()
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            format.opaque = true
            let normalized = UIGraphicsImageRenderer(size: thumbnail.size, format: format).image { _ in
                thumbnail.draw(in: CGRect(origin: .zero, size: thumbnail.size))
            }
            guard let image = normalized.cgImage else { throw LocalIntelligence.Failure.invalidImage }
            media = .photo(image)
            status = intelligence.status
        }
    }

    private func analyze() {
        guard let media, progress == nil else { return }
        start("Analyzing with Apple Intelligence…") {
            let began = ContinuousClock.now
            let result: FoodRecognition
            do {
                result = try await intelligence.recognize(media)
            } catch let failure as LocalIntelligence.Failure {
                throw failure
            } catch {
                try Task.checkCancellation()
                status = LocalIntelligence().status
                self.error = "Analysis couldn’t finish. Your selection is still here. Retry or add foods manually."
                return
            }
            try Task.checkCancellation()
            let foods = try result.items.map { item -> FoodDraft in
                guard
                    let draft = FoodDraft.suggestion(
                        name: item.name, preparation: item.preparation,
                        uncertainty: item.uncertainty, grams: item.suggestedGrams)
                else { throw LocalIntelligence.Failure.invalidResult }
                return draft
            }
            guard !foods.isEmpty else { throw LocalIntelligence.Failure.noFoods }
            review = MealDraft(name: result.mealName, foods: foods)
            Self.timing.info(
                "Analysis to review: \(String(describing: began.duration(to: .now)), privacy: .public)")
        }
    }
}

private struct NativeCamera: UIViewControllerRepresentable {
    let mode: CaptureMode
    let completion: (Capture) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(completion) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let controller = UIImagePickerController()
        controller.sourceType = .camera
        controller.mediaTypes = [mode == .video ? UTType.movie.identifier : UTType.image.identifier]
        controller.cameraCaptureMode = mode == .video ? .video : .photo
        if mode == .video {
            controller.videoMaximumDuration = VideoSampling.maximumSeconds
            controller.videoQuality = .typeHigh
        }
        controller.cameraDevice = .rear
        controller.delegate = context.coordinator
        return controller
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let completion: (Capture) -> Void
        init(_ completion: @escaping (Capture) -> Void) { self.completion = completion }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { completion(.cancelled) }
        func imagePickerController(
            _ picker: UIImagePickerController,
            didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
        ) {
            if let url = info[.mediaURL] as? URL, let movie = try? TemporaryMovie(copying: url) {
                completion(.video(movie))
            } else if let image = info[.originalImage] as? UIImage {
                completion(.photo(image))
            } else {
                completion(.failure)
            }
        }
    }
}
