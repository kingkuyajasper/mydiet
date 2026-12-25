import SwiftUI
import UIKit

struct ReviewView: View {
    @EnvironmentObject private var store: MealStore
    @Binding var mealName: String
    @Binding var drafts: [FoodDraft]
    let photo: UIImage?
    let onSaved: () -> Void
    @State private var error: String?
    @State private var saving = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let photo {
                    Image(uiImage: photo).resizable().scaledToFit().frame(maxWidth: .infinity).frame(maxHeight: 260)
                        .background(Color.spartanSurface).clipShape(RoundedRectangle(cornerRadius: 26))
                }
                TextField("Meal name", text: $mealName)
                    .font(.title2.weight(.semibold)).padding(16).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 18))
                if let totals = NutritionEngine.totals(for: drafts) {
                    MacroSummary(nutrients: totals)
                } else {
                    Label("Choose a food reference and portion for every item before calculating a complete total.", systemImage: "chart.bar.doc.horizontal")
                        .font(.subheadline).foregroundStyle(.secondary).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 22))
                }
                Text("VISIBLE FOODS").font(.caption2.weight(.semibold)).tracking(1.4).foregroundStyle(.secondary)
                ForEach($drafts) { $draft in
                    let itemID = draft.id
                    FoodReviewCard(draft: $draft) { drafts.removeAll { $0.id == itemID } }
                }
                Button { drafts.append(FoodDraft(name: "Food", preparation: "Unknown", uncertainty: "User-entered", gramsText: "", reference: nil)) } label: {
                    Label("Add visible food", systemImage: "plus").frame(maxWidth: .infinity).padding(.vertical, 4)
                }.buttonStyle(.glass)
                if let error { Text(error).font(.footnote).foregroundStyle(.orange) }
                Text("A photo cannot measure weight. Check each estimated portion and USDA reference. No unmatched items are assigned invented nutrition.")
                    .font(.footnote).foregroundStyle(.secondary)
                Button { save() } label: {
                    Label("Save meal", systemImage: "checkmark").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 6)
                }.buttonStyle(.glassProminent).tint(.spartanLime).foregroundStyle(.black)
                    .disabled(NutritionEngine.resolvedFoods(drafts) == nil || saving)
            }.padding(20).padding(.bottom, 15)
        }.background(Color.black.ignoresSafeArea()).navigationTitle("Review meal").navigationBarTitleDisplayMode(.inline)
    }
    private func save() {
        guard !saving, let items = NutritionEngine.resolvedFoods(drafts) else { return }
        saving = true; defer { saving = false }
        do {
            let title = mealName.trimmingCharacters(in: .whitespacesAndNewlines)
            try store.save(SavedMeal(id: UUID(), date: .now, name: title.isEmpty ? "Meal" : title, items: items))
            onSaved()
        } catch { self.error = "The meal could not be saved. Your review is still open." }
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
                TextField("Food name", text: $draft.name).font(.headline)
                Button(role: .destructive) { confirmRemoval = true } label: { Image(systemName: "minus.circle").foregroundStyle(.secondary) }
                    .buttonStyle(.plain).accessibilityLabel("Remove food")
            }
            if !draft.uncertainty.isEmpty { Text(draft.uncertainty).font(.caption).foregroundStyle(.secondary) }
            Button { showingPicker = true } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("USDA FOOD REFERENCE").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
                        Text(draft.reference?.name ?? "Choose matching food").font(.subheadline).foregroundStyle(.primary).multilineTextAlignment(.leading)
                    }
                    Spacer(); Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }.buttonStyle(.plain)
            Divider()
            HStack {
                Text("Portion (estimated)").font(.subheadline)
                Spacer()
                TextField("grams", text: $draft.gramsText).keyboardType(.decimalPad).multilineTextAlignment(.trailing).monospacedDigit().frame(maxWidth: 90)
                    .accessibilityLabel("Estimated portion in grams")
                Text("g").foregroundStyle(.secondary)
            }
            if let n = draft.nutrition {
                Text("\(n.calories.formatted(.number.precision(.fractionLength(0)))) kcal · P \(n.proteinGrams.formatted()) g · C \(n.carbohydrateGrams.formatted()) g · F \(n.fatGrams.formatted()) g")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Toggle("Confirm food and portion", isOn: $draft.confirmed).font(.subheadline).disabled(!draft.canConfirm).tint(.spartanLime)
        }.padding(17).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 23))
            .sheet(isPresented: $showingPicker) {
                ReferencePicker(catalog: store.catalog, search: draft.name + " " + draft.preparation) { ref in
                    draft.reference = ref; draft.confirmed = false; showingPicker = false
                }.preferredColorScheme(.dark)
            }
            .onChange(of: draft.gramsText) { _, _ in draft.confirmed = false }
            .onChange(of: draft.name) { _, _ in draft.confirmed = false }
            .confirmationDialog("Remove this item only if it was incorrectly identified.", isPresented: $confirmRemoval) {
                Button("Remove food", role: .destructive, action: remove)
                Button("Keep food", role: .cancel) {}
            }
    }
}

struct ReferencePicker: View {
    @Environment(\.dismiss) private var dismiss
    let catalog: OfflineCatalog
    @State var search: String
    let select: (FoodReference) -> Void
    var body: some View {
        NavigationStack {
            List {
                let matches = catalog.search(search)
                if matches.isEmpty { ContentUnavailableView("No matching foods", systemImage: "magnifyingglass", description: Text("Try a different food name or preparation.")) }
                ForEach(matches) { food in
                    Button {
                        select(food); dismiss()
                    } label: {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(food.name).font(.body).foregroundStyle(.primary)
                            Text("\(food.per100g.calories.formatted()) kcal / 100 g · FDC \(food.id)").font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.plain)
                }
            }.searchable(text: $search, prompt: "Search local USDA database")
                .navigationTitle("Food reference").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}
