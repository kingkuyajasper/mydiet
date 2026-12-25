import SwiftUI
import PhotosUI
import AVFoundation
import UIKit

struct ScanView: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.scenePhase) private var phase
    var onSaved: () -> Void
    @State private var picked: PhotosPickerItem?
    @State private var image: UIImage?
    @State private var ready = false
    @State private var camera = false
    @State private var isWorking = false
    @State private var error: String?
    @State private var drafts: [FoodDraft] = []
    @State private var mealName = "Meal"
    @State private var reviewing = false
    @State private var running: Task<Void, Never>?
    @State private var generation = UUID()
    @State private var photoGeneration = UUID()
    private let intelligence = LocalIntelligence()

    var body: some View {
        GeometryReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(alignment: .center) {
                        BrandTitle()
                        Spacer()
                        LocalBadge(ready: ready)
                    }.padding(.top, 8)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(image == nil ? "Scan your meal." : "Review photo.")
                            .font(.largeTitle.weight(.semibold)).tracking(-1.5)
                        Text(image == nil ? "Identify visible foods with Apple Intelligence." : "Your photo stays on this device.")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    photoStage(height: min(max(proxy.size.height * 0.42, 220), 420))
                    if let error {
                        Label(error, systemImage: "exclamationmark.circle")
                            .font(.footnote).foregroundStyle(.orange).fixedSize(horizontal: false, vertical: true)
                    }
                    if let error = store.error {
                        Text(error).font(.footnote).foregroundStyle(.orange)
                    }
                    if image != nil {
                        if isWorking {
                            HStack(spacing: 10) { ProgressView(); Text("Analyzing with Apple Intelligence…").font(.subheadline.weight(.medium)) }
                                .frame(maxWidth: .infinity).padding(.vertical, 9)
                            Button("Cancel analysis", role: .cancel) { cancel() }
                                .buttonStyle(.glass).frame(maxWidth: .infinity)
                        } else {
                            Button { analyze() } label: {
                                Label("Analyze meal", systemImage: "sparkles").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 5)
                            }.buttonStyle(.glassProminent).tint(.spartanLime).foregroundStyle(.black)
                                .disabled(!ready || store.catalog.records.isEmpty)
                        }
                    }
                    GlassEffectContainer(spacing: 10) {
                        HStack(spacing: 10) {
                            Button { openCamera() } label: {
                                Label(image == nil ? "Camera" : "Retake", systemImage: "camera.fill").frame(maxWidth: .infinity).padding(.vertical, 4)
                            }.buttonStyle(.glass)
                            PhotosPicker(selection: $picked, matching: .images, photoLibrary: .shared()) {
                                Label("Photos", systemImage: "photo.on.rectangle").frame(maxWidth: .infinity).padding(.vertical, 4)
                            }.buttonStyle(.glass)
                        }
                        .disabled(isWorking)
                    }
                    Button { beginManual() } label: {
                        Label("Add foods manually", systemImage: "plus.circle").font(.subheadline.weight(.medium)).frame(maxWidth: .infinity)
                    }.buttonStyle(.plain).foregroundStyle(.secondary).disabled(isWorking || store.catalog.records.isEmpty)
                    Text("Portions are estimates, not measurements. Nutrition uses confirmed local USDA references.")
                        .font(.caption2).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                }.padding(.horizontal, 21).padding(.bottom, 26)
            }
        }
        .background(Color.black.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .task { ready = intelligence.available }
        .onChange(of: phase) { _, state in if state == .active { ready = intelligence.available } }
        .onChange(of: picked) { _, newItem in
            guard let newItem else { return }
            let token = UUID(); photoGeneration = token
            Task {
                do {
                    guard let data = try await newItem.loadTransferable(type: Data.self), let photo = UIImage(data: data) else {
                        if photoGeneration == token { error = "This image could not be opened." }; return
                    }
                    guard photoGeneration == token else { return }
                    accept(photo)
                } catch { if photoGeneration == token { self.error = "This photo could not be loaded." } }
                if photoGeneration == token { picked = nil }
            }
        }
        .fullScreenCover(isPresented: $camera) {
            NativeCamera { photo in camera = false; if let photo { accept(photo) } }.ignoresSafeArea()
        }
        .navigationDestination(isPresented: $reviewing) {
            ReviewView(mealName: $mealName, drafts: $drafts, photo: image) {
                reviewing = false; image = nil; drafts = []; onSaved()
            }
        }
    }

    private func photoStage(height: CGFloat) -> some View {
        ZStack {
            if let image {
                GeometryReader { p in
                    Image(uiImage: image).resizable().scaledToFit().frame(width: p.size.width, height: p.size.height)
                }
                .accessibilityLabel("Selected meal photo")
            } else {
                VStack(spacing: 18) {
                    Image(systemName: "viewfinder").font(.system(size: 59, weight: .ultraLight)).foregroundStyle(.secondary)
                    Text("Frame your food").font(.headline.weight(.medium))
                    Button { openCamera() } label: {
                        ZStack {
                            Circle().strokeBorder(.white.opacity(0.9), lineWidth: 3).frame(width: 76,height: 76)
                            Circle().fill(.white).frame(width: 61,height: 61)
                        }
                    }.buttonStyle(.plain).accessibilityLabel("Open camera")
                }
            }
        }
        .frame(maxWidth: .infinity).frame(height: height)
        .background(Color(white: 0.055), in: RoundedRectangle(cornerRadius: 30))
        .clipShape(RoundedRectangle(cornerRadius: 30))
        .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(.white.opacity(0.08), lineWidth: 1))
    }
    private func openCamera() {
        guard UIImagePickerController.isSourceTypeAvailable(.camera) else { error = "Camera unavailable. Choose a photo from your library."; return }
        Task {
            switch AVCaptureDevice.authorizationStatus(for: .video) {
            case .authorized: camera = true
            case .notDetermined:
                if await AVCaptureDevice.requestAccess(for: .video) { camera = true }
                else { error = "Camera access was declined. Use Photos or enable access in Settings." }
            default: error = "Camera access is unavailable. Use Photos or enable access in Settings."
            }
        }
    }
    private func accept(_ photo: UIImage) {
        cancel(); image = photo; error = nil; drafts = []; mealName = "Meal"
        ready = intelligence.available
    }
    private func cancel() {
        generation = UUID(); running?.cancel(); running = nil; isWorking = false
    }
    private func analyze() {
        guard let image, !isWorking else { return }
        ready = intelligence.available
        guard ready else { error = LocalIntelligence.Failure.unavailable.localizedDescription; return }
        let token = UUID(); generation = token; isWorking = true; error = nil
        running = Task { @MainActor in
            do {
                let result = try await intelligence.recognize(image)
                guard !Task.isCancelled, generation == token else { return }
                let mapped = result.items.compactMap { suggestion -> FoodDraft? in
                    let name = suggestion.name.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !name.isEmpty else { return nil }
                    let g = suggestion.suggestedGrams
                    let text = g.isFinite && (1...3000).contains(g) ? String(Int(g.rounded())) : ""
                    return FoodDraft(name: name, preparation: suggestion.preparation, uncertainty: suggestion.uncertainty, gramsText: text, reference: nil)
                }
                guard !mapped.isEmpty else { throw LocalIntelligence.Failure.noFoods }
                drafts = mapped; mealName = result.mealName.trimmingCharacters(in: .whitespacesAndNewlines)
                if mealName.isEmpty { mealName = "Meal" }
                reviewing = true
            } catch {
                guard !Task.isCancelled, generation == token else { return }
                if let failure = error as? LocalIntelligence.Failure { self.error = failure.localizedDescription }
                else { self.error = "Apple Intelligence could not complete the scan. Your photo is retained. Retry or add foods manually." }
            }
            if generation == token { isWorking = false; running = nil }
        }
    }
    private func beginManual() {
        mealName = "Meal"
        drafts = [FoodDraft(name: "Food", preparation: "Unknown", uncertainty: "User-entered", gramsText: "", reference: nil)]
        reviewing = true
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
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey : Any]) {
            completion(info[.originalImage] as? UIImage)
        }
    }
}
