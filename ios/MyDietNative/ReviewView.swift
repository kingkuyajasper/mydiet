import SwiftUI
import UIKit

struct ReviewView: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.dismiss) private var dismiss
    @State private var meal: MealDraft
    @State private var error: String?
    @State private var saving = false
    @State private var discard = false
    let photo: UIImage?
    let onSaved: (Date) -> Void

    init(draft: MealDraft, photo: UIImage? = nil, onSaved: @escaping (Date) -> Void) {
        _meal = State(initialValue: draft)
        self.photo = photo
        self.onSaved = onSaved
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let photo {
                        Image(uiImage: photo).resizable().scaledToFit().frame(maxWidth: .infinity).frame(
                            maxHeight: 240
                        )
                        .background(Color.spartanSurface).clipShape(RoundedRectangle(cornerRadius: 26))
                        .accessibilityLabel("Meal photo")
                    }
                    VStack {
                        TextField("Meal name (optional)", text: $meal.name, axis: .vertical)
                            .font(.title2.weight(.semibold))
                        Divider()
                        DatePicker(
                            "Eaten", selection: $meal.date, in: ...Date.now,
                            displayedComponents: [.date, .hourAndMinute])
                    }.padding(16).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 18))
                    if let totals = NutritionEngine.totals(for: meal.foods) {
                        MacroSummary(nutrients: totals)
                    }
                    HStack {
                        Text("Foods").font(.title2.bold())
                        Spacer()
                        let confirmed = meal.foods.filter { $0.resolved != nil }.count
                        Text("\(confirmed) of \(meal.foods.count) confirmed").font(.subheadline).foregroundStyle(
                            .secondary)
                    }
                    ForEach($meal.foods) { $food in
                        let id = food.id
                        FoodReviewCard(draft: $food) { meal.foods.removeAll { $0.id == id } }
                    }
                    Button {
                        meal.foods.append(.manual)
                    } label: {
                        Label("Add food", systemImage: "plus").frame(maxWidth: .infinity, minHeight: 36)
                    }.buttonStyle(.glass)
                    Text(
                        "Check every USDA match and portion. A photo can’t measure weight or reveal hidden ingredients."
                    )
                    .font(.footnote).foregroundStyle(.secondary)
                }.padding(20)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color.black.ignoresSafeArea())
            .navigationTitle(meal.editing ? "Edit meal" : "Review meal")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { discard = true } }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") {
                        UIApplication.shared.sendAction(
                            #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                    }
                }
            }
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 8) {
                    if let error {
                        Label(error, systemImage: "exclamationmark.circle").font(.footnote).foregroundStyle(
                            .orange)
                    }
                    Button {
                        guard !saving else { return }
                        saving = true
                        Task { await save() }
                    } label: {
                        Label(meal.editing ? "Save changes" : "Save meal", systemImage: "checkmark")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 38)
                    }.buttonStyle(.glassProminent).tint(.spartanLime).foregroundStyle(.black)
                        .disabled(meal.resolved == nil || store.writing).accessibilityIdentifier("saveMeal")
                        .accessibilityHint("Choose a reference, enter grams and confirm each food first.")
                }.padding(.horizontal, 20).padding(.vertical, 8).background(.ultraThinMaterial)
            }
            .disabled(saving)
            .confirmationDialog("Discard this review?", isPresented: $discard, titleVisibility: .visible) {
                Button("Discard changes", role: .destructive) { dismiss() }
                Button("Keep editing", role: .cancel) {}
            }
        }.interactiveDismissDisabled().preferredColorScheme(.dark)
    }

    private func save() async {
        do {
            try await store.save(meal)
            dismiss()
            onSaved(meal.date)
        } catch {
            saving = false
            self.error = "Couldn’t save this meal. Your changes are still here. Please retry."
        }
    }
}

struct FoodReviewCard: View {
    @EnvironmentObject private var store: MealStore
    @Binding var draft: FoodDraft
    let remove: () -> Void
    @State private var showingPicker = false
    @State private var confirmRemoval = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                TextField("Food name", text: $draft.name, axis: .vertical).font(.headline)
                Button(role: .destructive) {
                    confirmRemoval = true
                } label: {
                    Image(systemName: "minus.circle").foregroundStyle(.secondary).frame(width: 44, height: 44)
                }.buttonStyle(.plain).accessibilityLabel("Remove food")
            }
            if !draft.preparation.isEmpty { Text(draft.preparation).font(.subheadline) }
            if !draft.uncertainty.isEmpty { Text(draft.uncertainty).font(.footnote).foregroundStyle(.secondary) }
            Button {
                showingPicker = true
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("USDA FOOD REFERENCE").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                        Text(draft.reference?.name ?? "Choose matching food")
                            .foregroundStyle(Color.spartanLime).multilineTextAlignment(.leading)
                        if let ref = draft.reference {
                            Text("FDC \(String(ref.id)) · \(ref.per100g.calories.formatted()) kcal per 100 g")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                    Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(Rectangle())
            }.buttonStyle(.plain).accessibilityIdentifier("chooseReference")
            Divider()
            HStack {
                Text("Estimated portion").font(.subheadline)
                Spacer()
                TextField("Grams", text: $draft.gramsText).keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing).monospacedDigit().frame(width: 92, height: 44)
                    .accessibilityLabel("Estimated portion in grams").accessibilityIdentifier("grams")
                Text("g").foregroundStyle(.secondary)
            }
            if draft.grams == nil {
                Text("Enter 1 to 3,000 grams.").font(.footnote)
                    .foregroundStyle(draft.gramsText.isEmpty ? Color.secondary : .orange)
            }
            if let n = draft.nutrition {
                Text(
                    "\(n.calories.formatted()) kcal · Protein \(n.proteinGrams.formatted()) g · Carbs \(n.carbohydrateGrams.formatted()) g · Fat \(n.fatGrams.formatted()) g"
                )
                .font(.footnote).foregroundStyle(.secondary).monospacedDigit()
            }
            Toggle("Confirm food and portion", isOn: $draft.confirmed)
                .font(.subheadline).disabled(!draft.canConfirm).tint(.spartanLime).accessibilityIdentifier(
                    "confirmFood")
        }.padding(17).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 23))
            .sheet(isPresented: $showingPicker) {
                ReferencePicker(
                    catalog: store.catalog, recent: store.meals.recentFoods,
                    search: [draft.name, draft.preparation].filter { !$0.isEmpty }.joined(separator: " ")
                ) { ref in
                    draft.choose(ref)
                }.preferredColorScheme(.dark)
            }
            .confirmationDialog("Remove this food?", isPresented: $confirmRemoval, titleVisibility: .visible) {
                Button("Remove food", role: .destructive, action: remove)
                Button("Keep food", role: .cancel) {}
            }
    }
}

struct ReferencePicker: View {
    @Environment(\.dismiss) private var dismiss
    let catalog: OfflineCatalog
    let recent: [FoodReference]
    @State var search: String
    let select: (FoodReference) -> Void
    @State private var matches: [FoodReference] = []
    @State private var completed: String?

    var body: some View {
        NavigationStack {
            List {
                if search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    if recent.isEmpty {
                        ContentUnavailableView(
                            "Find a food", systemImage: "magnifyingglass",
                            description: Text("Search by food name, preparation or USDA FDC ID."))
                    } else {
                        Section("Recently used") { rows(recent) }
                    }
                } else if completed != search {
                    ProgressView("Searching…")
                } else if matches.isEmpty {
                    ContentUnavailableView(
                        "No matching foods", systemImage: "magnifyingglass",
                        description: Text("Try a simpler name, like rice or egg."))
                } else {
                    rows(matches)
                }
            }
            .searchable(
                text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search USDA foods"
            )
            .navigationTitle("Food reference").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .task(id: search) {
                let query = search
                guard !query.isEmpty else { return }
                try? await Task.sleep(for: .milliseconds(140))
                guard !Task.isCancelled else { return }
                let job = Task.detached(priority: .userInitiated) { [catalog] in catalog.search(query) }
                let result = await withTaskCancellationHandler {
                    await job.value
                } onCancel: {
                    job.cancel()
                }
                guard !Task.isCancelled, query == search else { return }
                matches = result
                completed = query
            }
        }
    }

    private func rows(_ foods: [FoodReference]) -> some View {
        ForEach(foods) { food in
            Button {
                select(food)
                dismiss()
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    Text(food.name).font(.body).foregroundStyle(.primary)
                    Text("\(food.per100g.calories.formatted()) kcal per 100 g · FDC \(String(food.id))")
                        .font(.caption).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            }.buttonStyle(.plain).accessibilityIdentifier("reference-\(food.id)")
        }
    }
}
