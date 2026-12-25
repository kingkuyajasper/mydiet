import Combine
import Foundation
import SwiftUI

@MainActor
final class MealStore: ObservableObject {
    @Published private(set) var meals: [SavedMeal] = []
    @Published private(set) var catalog = OfflineCatalog()
    @Published private(set) var historyError: String?
    @Published private(set) var catalogError: String?
    @Published private(set) var loading = true
    @Published private(set) var writing = false

    private let history: MealHistory

    init() {
        #if DEBUG && targetEnvironment(simulator)
            if let key = ProcessInfo.processInfo.environment["MYDIET_TEST_LOG"], let id = UUID(uuidString: key) {
                history = MealHistory(url: URL.temporaryDirectory.appendingPathComponent(id.uuidString))
                return
            }
        #endif
        history = MealHistory(url: URL.applicationSupportDirectory.appendingPathComponent("mydiet-meals-v1.json"))
    }

    private var started = false

    func load() async {
        guard !started || (!loading && (historyError != nil || catalogError != nil)) else { return }
        started = true
        loading = true
        defer { loading = false }
        do {
            meals = try await history.load()
            historyError = nil
        } catch {
            historyError = "Couldn’t open meal history. Unlock your iPhone and retry. No meals were overwritten."
        }
        if catalog.records.isEmpty {
            do {
                catalog = try await Task.detached(priority: .userInitiated) { try OfflineCatalog.bundled() }.value
                catalogError = nil
            } catch {
                catalogError = "The USDA catalog couldn’t be opened. You can still view saved meals."
            }
        }
    }

    func save(_ draft: MealDraft) async throws {
        guard !writing, historyError == nil, !loading else { throw CocoaError(.fileWriteUnknown) }
        writing = true
        defer { writing = false }
        meals = try await history.save(draft)
    }

    func delete(id: UUID) async throws {
        guard !writing, historyError == nil, !loading else { throw CocoaError(.fileWriteUnknown) }
        writing = true
        defer { writing = false }
        meals = try await history.delete(id: id)
    }
}

struct StorageStatus: View {
    @EnvironmentObject private var store: MealStore

    var body: some View {
        if store.loading {
            ProgressView("Opening your log…").frame(maxWidth: .infinity)
        } else if let message = store.historyError ?? store.catalogError {
            VStack(alignment: .leading) {
                Label(message, systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                Button("Retry") { Task { await store.load() } }.buttonStyle(.glass)
            }.font(.subheadline)
        }
    }
}
