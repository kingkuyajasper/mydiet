import AVFoundation
import CoreTransferable
import ImageIO
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

// Downsample from the temporary picker file before decoding the full image.
// The system removes the temporary file after the import closure returns.
private struct MealPhoto: Transferable {
    let image: CGImage

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .image) { file in
            try Task.checkCancellation()
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: 1280,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceShouldCacheImmediately: true,
            ]
            guard let source = CGImageSourceCreateWithURL(file.file as CFURL, nil),
                let thumb = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
            else { throw CocoaError(.fileReadCorruptFile) }
            return MealPhoto(image: thumb)
        }
    }
}

struct ScanView: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.scenePhase) private var phase
    @Environment(\.openURL) private var openURL
    @Environment(\.dynamicTypeSize) private var typeSize
    let onSaved: (Date) -> Void

    @State private var picked: PhotosPickerItem?
    @State private var image: UIImage?
    @State private var status = LocalIntelligence().status
    @State private var camera = false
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
                        Text(image == nil ? "Scan your meal" : "Review photo")
                            .font(.largeTitle.weight(.semibold)).tracking(-1.5)
                        Text(
                            status.ready
                                ? "Keep the whole plate in view. Your photo stays on this iPhone." : status.detail
                        )
                        .font(.subheadline).foregroundStyle(.secondary)
                    }
                    photoStage(height: min(max(proxy.size.height * 0.42, 205), 420))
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
            if state == .background { cancel() }
        }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            importPhoto(item)
        }
        .fullScreenCover(isPresented: $camera) {
            NativeCamera { photo in
                camera = false
                if let photo { prepareCameraPhoto(photo) }
            }.ignoresSafeArea()
        }
        .sheet(item: $review) { draft in
            ReviewView(draft: draft, photo: image) { date in
                image = nil
                error = nil
                onSaved(date)
            }
        }
    }

    @ViewBuilder private var controls: some View {
        if image != nil && status.ready {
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
                    openCamera()
                } label: {
                    Label(image == nil ? "Camera" : "Retake", systemImage: "camera.fill").frame(
                        maxWidth: .infinity, minHeight: 36)
                }.buttonStyle(.glass)
                PhotosPicker(selection: $picked, matching: .images, photoLibrary: .shared()) {
                    Label("Photos", systemImage: "photo.on.rectangle").frame(maxWidth: .infinity, minHeight: 36)
                }.buttonStyle(.glass)
            }
        }
        Button {
            error = nil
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

    private func photoStage(height: CGFloat) -> some View {
        ZStack {
            if let image {
                Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: .infinity)
                    .accessibilityLabel("Selected meal photo")
                    .overlay(alignment: .topTrailing) {
                        Button {
                            self.image = nil
                            error = nil
                        } label: {
                            Image(systemName: "xmark").frame(width: 36, height: 36)
                        }.buttonStyle(.glass).buttonBorderShape(.circle).padding(10)
                            .accessibilityLabel("Remove photo").disabled(progress != nil)
                    }
            } else {
                Button {
                    openCamera()
                } label: {
                    VStack(spacing: 14) {
                        Image(systemName: "camera.viewfinder").font(.system(size: 64, weight: .light))
                            .foregroundStyle(Color.spartanLime)
                        Text("Open camera").font(.headline)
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
                    self.error = "Couldn’t load this photo. Try another image or add foods manually."
                }
            }
        }
    }

    private func openCamera() {
        guard UIImagePickerController.isSourceTypeAvailable(.camera),
            UIImagePickerController.isCameraDeviceAvailable(.rear)
        else {
            error = "Rear camera unavailable. Choose a photo or add foods manually."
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
                camera = true
            } else {
                denied = true
                error = "Allow camera access in Settings or choose a photo."
            }
        }
    }

    private func importPhoto(_ item: PhotosPickerItem) {
        start("Opening photo…") {
            guard let photo = try await item.loadTransferable(type: MealPhoto.self) else {
                throw LocalIntelligence.Failure.invalidImage
            }
            try Task.checkCancellation()
            image = UIImage(cgImage: photo.image)
            status = LocalIntelligence().status
        }
    }

    private func prepareCameraPhoto(_ original: UIImage) {
        start("Preparing photo…") {
            guard let thumbnail = await original.byPreparingThumbnail(ofSize: CGSize(width: 1280, height: 1280))
            else {
                throw LocalIntelligence.Failure.invalidImage
            }
            try Task.checkCancellation()
            image = thumbnail
            status = LocalIntelligence().status
        }
    }

    private func analyze() {
        guard let image, progress == nil else { return }
        start("Analyzing with Apple Intelligence…") {
            let result: FoodRecognition
            do {
                result = try await LocalIntelligence().recognize(image)
            } catch let failure as LocalIntelligence.Failure {
                throw failure
            } catch {
                try Task.checkCancellation()
                status = LocalIntelligence().status
                self.error = "Analysis couldn’t finish. Your photo is still here. Retry or add foods manually."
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
        }
    }
}

struct NativeCamera: UIViewControllerRepresentable {
    let completion: (UIImage?) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(completion) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let controller = UIImagePickerController()
        controller.sourceType = .camera
        controller.cameraCaptureMode = .photo
        controller.cameraDevice = .rear
        controller.delegate = context.coordinator
        return controller
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let completion: (UIImage?) -> Void
        init(_ completion: @escaping (UIImage?) -> Void) { self.completion = completion }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { completion(nil) }
        func imagePickerController(
            _ picker: UIImagePickerController,
            didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
        ) {
            completion(info[.originalImage] as? UIImage)
        }
    }
}
