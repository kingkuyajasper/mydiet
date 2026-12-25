import Combine
import SwiftUI
import UIKit

enum ActivityRoute: Hashable {
    case history
    case meal(UUID)
}

struct ActivityView: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.calendar) private var calendar
    @Environment(\.scenePhase) private var phase
    @Binding var selectedDay: Date?
    let startMeal: () -> Void
    @State private var today = Date.now

    private var date: Date { selectedDay ?? today }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                dayPicker
                StorageStatus()
                if !store.loading && store.historyError == nil {
                    let dayMeals = store.meals.onDay(date, calendar: calendar)
                    MacroSummary(nutrients: dayMeals.reduce(.zero) { $0 + $1.totals })
                    HStack {
                        Text("Meals").font(.title2.weight(.semibold))
                        Spacer()
                        NavigationLink(value: ActivityRoute.history) {
                            Label("History", systemImage: "clock.arrow.circlepath").frame(minHeight: 44)
                        }
                    }
                    if dayMeals.isEmpty {
                        ContentUnavailableView {
                            Label("No meals this day", systemImage: "fork.knife")
                        } description: {
                            Text("Scan a photo or short video, or choose foods from the offline catalog.")
                        } actions: {
                            Button("Log a meal", action: startMeal).buttonStyle(.glass)
                        }
                    } else {
                        ForEach(dayMeals) { meal in
                            NavigationLink(value: ActivityRoute.meal(meal.id)) {
                                MealRow(meal: meal, includeDate: false)
                                    .padding(16).background(
                                        Color.spartanSurface, in: RoundedRectangle(cornerRadius: 20))
                            }.buttonStyle(.plain)
                        }
                    }
                    Label("History is stored on this iPhone.", systemImage: "lock.fill")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }.padding(20)
        }
        .background(Color.black.ignoresSafeArea())
        .navigationTitle("Activity").navigationBarTitleDisplayMode(.inline)
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in updateDay() }
        .onChange(of: phase) { _, value in if value == .active { updateDay() } }
        .onAppear { updateDay() }
    }

    private func updateDay() {
        if let selectedDay, calendar.isDate(selectedDay, inSameDayAs: today) { self.selectedDay = nil }
        today = .now
    }

    private var dayPicker: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Button {
                    moveDay(-1)
                } label: {
                    Image(systemName: "chevron.left").frame(width: 44, height: 44)
                }.accessibilityLabel("Previous day")
                Spacer()
                DatePicker(
                    "Log date", selection: Binding(get: { date }, set: { selectedDay = $0 }),
                    in: ...Date.now, displayedComponents: .date
                ).labelsHidden()
                Spacer()
                Button {
                    moveDay(1)
                } label: {
                    Image(systemName: "chevron.right").frame(width: 44, height: 44)
                }.accessibilityLabel("Next day").disabled(calendar.isDateInToday(date))
            }
            HStack {
                Text(calendar.isDateInToday(date) ? "Today" : date.formatted(.dateTime.weekday(.wide)))
                    .font(.largeTitle.weight(.semibold)).tracking(-1)
                Spacer()
                if !calendar.isDateInToday(date) {
                    Button("Today") {
                        selectedDay = nil
                        today = .now
                    }.buttonStyle(.glass)
                }
            }
        }
    }

    private func moveDay(_ step: Int) {
        guard let next = calendar.date(byAdding: .day, value: step, to: date) else { return }
        selectedDay = min(next, .now)
    }
}

private struct MealRow: View {
    let meal: SavedMeal
    let includeDate: Bool
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout =
            typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 12))
        layout {
            VStack(alignment: .leading, spacing: 5) {
                Text(meal.name).font(.headline).lineLimit(3)
                Text(meal.date.formatted(date: includeDate ? .abbreviated : .omitted, time: .shortened))
                    .font(.subheadline).foregroundStyle(.secondary)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Text("\(meal.totals.calories.formatted(.number.precision(.fractionLength(0)))) kcal")
                .font(.subheadline.weight(.semibold)).monospacedDigit()
        }.accessibilityElement(children: .combine)
    }
}

struct MealHistoryList: View {
    @EnvironmentObject private var store: MealStore
    @State private var search = ""

    private var matches: [SavedMeal] {
        let query = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return store.meals }
        return store.meals.filter { meal in
            meal.name.localizedStandardContains(query)
                || meal.items.contains {
                    $0.visibleName.localizedStandardContains(query)
                        || $0.reference.name.localizedStandardContains(query)
                }
        }
    }

    var body: some View {
        let results = matches
        List(results) { meal in
            NavigationLink(value: ActivityRoute.meal(meal.id)) { MealRow(meal: meal, includeDate: true) }
        }
        .overlay {
            if store.meals.isEmpty {
                ContentUnavailableView("No saved meals", systemImage: "fork.knife")
            } else if results.isEmpty {
                ContentUnavailableView.search(text: search)
            }
        }
        .navigationTitle("History").searchable(text: $search, prompt: "Meal or food")
    }
}

struct MealDetail: View {
    @EnvironmentObject private var store: MealStore
    @Environment(\.dismiss) private var dismiss
    let id: UUID
    let onSaved: (Date) -> Void
    @State private var review: MealDraft?
    @State private var deleting = false
    @State private var deleteFailed = false

    var body: some View {
        if let meal = store.meals.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(meal.name).font(.title.bold())
                    Text(meal.date.formatted(date: .long, time: .shortened)).foregroundStyle(.secondary)
                    MacroSummary(nutrients: meal.totals)
                    ForEach(meal.items) { food in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(food.visibleName).font(.headline)
                            Text(
                                "Estimated \(food.grams.formatted()) g · \(food.nutrition.calories.formatted()) kcal"
                            )
                            .font(.subheadline).monospacedDigit()
                            Text("\(food.reference.name) · USDA FDC \(String(food.reference.id))")
                                .font(.footnote).foregroundStyle(.secondary)
                            if !food.uncertainty.isEmpty {
                                Text(food.uncertainty).font(.footnote).foregroundStyle(.secondary)
                            }
                        }.frame(maxWidth: .infinity, alignment: .leading)
                            .padding(16).background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 20))
                    }
                    Button {
                        review = MealDraft(meal, repeating: true)
                    } label: {
                        Label("Log again", systemImage: "arrow.clockwise").frame(
                            maxWidth: .infinity, minHeight: 36)
                    }.buttonStyle(.glass).disabled(store.catalog.records.isEmpty)
                    Button("Delete meal", role: .destructive) { deleting = true }
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .confirmationDialog(
                            "Delete this meal from your iPhone?", isPresented: $deleting, titleVisibility: .visible
                        ) {
                            Button("Delete meal", role: .destructive) {
                                Task {
                                    do {
                                        try await store.delete(id: id)
                                        dismiss()
                                    } catch { deleteFailed = true }
                                }
                            }
                        }
                        .alert("Couldn’t delete this meal. Please retry.", isPresented: $deleteFailed) {
                            Button("OK", role: .cancel) {}
                        }
                }.padding(20)
            }.background(Color.black.ignoresSafeArea()).navigationTitle("Meal details")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    Button("Edit") { review = MealDraft(meal) }.disabled(store.catalog.records.isEmpty)
                }
                .disabled(store.writing)
                .sheet(item: $review) { draft in ReviewView(draft: draft, onSaved: onSaved) }
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject private var store: MealStore
    @State private var intelligence = LocalIntelligence().status
    @Environment(\.scenePhase) private var phase
    @Environment(\.openURL) private var openURL

    var body: some View {
        List {
            Section("Apple Intelligence") {
                Label(
                    intelligence.title, systemImage: intelligence.ready ? "checkmark.shield.fill" : "info.circle")
                Text(intelligence.detail).font(.subheadline).foregroundStyle(.secondary)
                Text(LocalIntelligence.analysisMode).font(.footnote).foregroundStyle(.secondary)
                Button("Check again") { intelligence = LocalIntelligence().status }
            }
            Section("Nutrition") {
                LabeledContent("USDA SR Legacy", value: "\(store.catalog.records.count.formatted()) foods")
                Text(
                    "Values are scaled from a 100 g reference. Review ingredients, cooking methods and portion estimates before saving."
                )
                .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Privacy") {
                LabeledContent("Saved meals", value: store.meals.count.formatted())
                Text(
                    "myDiet analyzes photos and video frames on this iPhone and saves only your confirmed meal details. To remove a meal, open it in Activity and tap Delete meal."
                )
                .font(.footnote).foregroundStyle(.secondary)
                Button("Open iPhone app settings") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
            }
        }.scrollContentBackground(.hidden).background(Color.black.ignoresSafeArea()).navigationTitle("Settings")
            .onAppear { intelligence = LocalIntelligence().status }
            .onChange(of: phase) { _, state in if state == .active { intelligence = LocalIntelligence().status } }
    }
}
