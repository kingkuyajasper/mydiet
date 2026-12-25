import SwiftUI

struct ActivityView: View {
    @EnvironmentObject private var store: MealStore
    private var today: [SavedMeal] { store.meals.filter { Calendar.current.isDateInToday($0.date) } }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text(Date.now.formatted(date: .abbreviated, time: .omitted).uppercased()).font(.caption2.weight(.semibold)).tracking(1.4).foregroundStyle(.secondary)
                Text("Today, in focus.").font(.largeTitle.weight(.semibold)).tracking(-1.5)
                MacroSummary(nutrients: today.reduce(.zero) { $0 + $1.totals })
                Text("MEAL HISTORY").font(.caption2.weight(.semibold)).tracking(1.4).foregroundStyle(.secondary)
                if store.meals.isEmpty {
                    ContentUnavailableView("No meals logged", systemImage: "fork.knife", description: Text("Scan a meal in Intelligence to get started."))
                }
                ForEach(store.meals) { meal in
                    NavigationLink {
                        MealDetail(meal: meal)
                    } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "fork.knife").font(.title2).frame(width: 47,height: 47)
                                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 15))
                            VStack(alignment: .leading, spacing: 4) {
                                Text(meal.name).font(.headline).foregroundStyle(.primary)
                                Text(meal.date.formatted(date: .abbreviated,time: .shortened)).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text("\(meal.totals.calories.formatted(.number.precision(.fractionLength(0)))) kcal").font(.subheadline.weight(.medium)).monospacedDigit()
                            Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                        }.padding(14).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 22))
                    }.buttonStyle(.plain)
                }
            }.padding(20)
        }.background(Color.black.ignoresSafeArea()).navigationTitle("Activity").navigationBarTitleDisplayMode(.inline)
    }
}

struct MealDetail: View {
    let meal: SavedMeal
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                MacroSummary(nutrients: meal.totals)
                ForEach(meal.items) { food in
                    VStack(alignment: .leading, spacing: 5) {
                        Text(food.visibleName).font(.headline)
                        Text("Estimated \(food.grams.formatted()) g · \(food.nutrition.calories.formatted()) kcal").font(.subheadline)
                        Text(food.reference.name + " · FDC \(food.reference.id)").font(.caption).foregroundStyle(.secondary)
                    }.frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 20))
                }
            }.padding(20)
        }.background(Color.black.ignoresSafeArea()).navigationTitle(meal.name).navigationBarTitleDisplayMode(.inline)
    }
}

struct AccountView: View {
    @EnvironmentObject private var store: MealStore
    @State private var available = false
    @Environment(\.scenePhase) private var phase
    var body: some View {
        List {
            Section("Intelligence") {
                LabeledContent("Apple Intelligence") { Text(available ? "Ready" : "Not ready").foregroundStyle(available ? Color.spartanLime : .secondary) }
                LabeledContent("Inference", value: "On-device only")
                LabeledContent("Cloud providers", value: "None")
            }
            Section("Nutrition & privacy") {
                LabeledContent("Offline catalog", value: "\(store.catalog.records.count.formatted()) foods")
                LabeledContent("Source", value: "USDA SR Legacy")
                LabeledContent("Meal history", value: "This iPhone")
                Text("Photos are processed on device. This demo stores only confirmed meal records, not the source photograph.").font(.footnote).foregroundStyle(.secondary)
            }
            Section("Demo") {
                Text("Requires iOS 27 and an Apple Intelligence compatible device. If its model is unavailable, manually select foods from the offline catalog.").font(.footnote).foregroundStyle(.secondary)
            }
        }.scrollContentBackground(.hidden).background(Color.black.ignoresSafeArea()).navigationTitle("Account").navigationBarTitleDisplayMode(.large)
            .task { available = LocalIntelligence().available }
            .onChange(of: phase) { _, state in if state == .active { available = LocalIntelligence().available } }
    }
}
