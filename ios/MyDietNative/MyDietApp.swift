import SwiftUI

@main
struct MyDietApp: App {
    @StateObject private var store = MealStore()
    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .preferredColorScheme(.dark)
                .task { await store.load() }
        }
    }
}

extension Color {
    static let spartanLime = Color(red: 183 / 255, green: 240 / 255, blue: 0)
    static let spartanSurface = Color(white: 0.075)
}

enum AppTab: Hashable { case activity, intelligence, settings }

struct RootView: View {
    @State private var tab: AppTab = .intelligence
    @State private var activityPath: [ActivityRoute] = []
    @State private var selectedDay: Date?
    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $activityPath) {
                ActivityView(selectedDay: $selectedDay) { tab = .intelligence }
                    .navigationDestination(for: ActivityRoute.self) { route in
                        switch route {
                        case .history: MealHistoryList()
                        case .meal(let id):
                            MealDetail(id: id) { date in
                                selectedDay = date
                                activityPath = []
                            }
                        }
                    }
            }
            .tabItem { Label("Activity", systemImage: "chart.bar.xaxis") }
            .tag(AppTab.activity)
            NavigationStack {
                ScanView { date in
                    selectedDay = date
                    activityPath = []
                    tab = .activity
                }
            }
            .tabItem { Label("Intelligence", systemImage: "viewfinder") }
            .tag(AppTab.intelligence)
            NavigationStack { SettingsView() }
                .tabItem { Label("Settings", systemImage: "gearshape") }
                .tag(AppTab.settings)
        }
        .tint(.spartanLime)
        .preferredColorScheme(.dark)
        .background(.black)
    }
}

struct BrandTitle: View {
    var body: some View {
        HStack(spacing: 0) {
            Text("my").foregroundStyle(Color.spartanLime)
            Text("Diet").foregroundStyle(.primary)
        }
        .font(.system(size: 23, weight: .semibold)).tracking(-1)
        .accessibilityLabel("myDiet")
    }
}

struct LocalBadge: View {
    var ready: Bool
    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: ready ? "checkmark.shield.fill" : "exclamationmark.shield")
                .foregroundStyle(ready ? Color.spartanLime : .secondary)
            Text(ready ? "On-device" : "Manual mode")
                .font(.caption.weight(.medium))
        }
        .padding(.horizontal, 13).padding(.vertical, 8)
        .glassEffect(.regular)
        .accessibilityLabel(ready ? "Apple Intelligence available on-device" : "Apple Intelligence not ready")
    }
}

struct MacroSummary: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let nutrients: Nutrients
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("ESTIMATED ENERGY").font(.caption2.weight(.semibold)).tracking(1.4).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(nutrients.calories.formatted(.number.precision(.fractionLength(0)))).font(
                    .system(size: 52, weight: .semibold, design: .rounded)
                )
                .accessibilityIdentifier("energyTotal").monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                .foregroundStyle(Color.spartanLime)
                Text("kcal").font(.title3).foregroundStyle(.secondary)
            }
            Divider()
            let layout =
                typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(spacing: 8))
            layout {
                macro("Protein", nutrients.proteinGrams)
                macro("Carbs", nutrients.carbohydrateGrams)
                macro("Fat", nutrients.fatGrams)
            }
            if nutrients.needsMacroReview {
                Label(
                    "Calories calculated from macros differ from the USDA total. Check your food choices.",
                    systemImage: "info.circle"
                )
                .font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 26))
    }
    private func macro(_ name: String, _ grams: Double) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(name).font(.caption).foregroundStyle(.secondary)
            Text(grams.formatted(.number.precision(.fractionLength(0...1))) + " g").font(.title3.weight(.semibold))
                .monospacedDigit()
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
