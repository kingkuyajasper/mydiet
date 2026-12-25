import SwiftUI

@main
struct MyDietApp: App {
    @StateObject private var store = MealStore()
    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .preferredColorScheme(.dark)
                .task { store.load() }
        }
    }
}

extension Color {
    static let spartanLime = Color(red: 183/255, green: 240/255, blue: 0)
    static let spartanSurface = Color(white: 0.075)
}

enum DemoTab: Hashable { case activity, intelligence, account }

struct RootView: View {
    @State private var tab: DemoTab = .intelligence
    var body: some View {
        TabView(selection: $tab) {
            NavigationStack { ActivityView() }
                .tabItem { Label("Activity", systemImage: "chart.bar.xaxis") }
                .tag(DemoTab.activity)
            NavigationStack { ScanView(onSaved: { tab = .activity }) }
                .tabItem { Label("Intelligence", systemImage: "viewfinder") }
                .tag(DemoTab.intelligence)
            NavigationStack { AccountView() }
                .tabItem { Label("Account", systemImage: "person.crop.circle") }
                .tag(DemoTab.account)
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
            Text(ready ? "On-device" : "Not ready")
                .font(.caption.weight(.medium))
        }
        .padding(.horizontal, 13).padding(.vertical, 8)
        .glassEffect(.regular)
        .accessibilityLabel(ready ? "Apple Intelligence available on-device" : "Apple Intelligence not ready")
    }
}

struct MacroSummary: View {
    let nutrients: Nutrients
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("ESTIMATED ENERGY").font(.caption2.weight(.semibold)).tracking(1.4).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(nutrients.calories.formatted(.number.precision(.fractionLength(0)))).font(.system(size: 52, weight: .semibold, design: .default)).tracking(-3).monospacedDigit()
                Text("kcal").font(.title3).foregroundStyle(.secondary)
            }
            Divider()
            HStack(spacing: 8) {
                macro("Protein", nutrients.proteinGrams)
                macro("Carbs", nutrients.carbohydrateGrams)
                macro("Fat", nutrients.fatGrams)
            }
            if nutrients.needsMacroReview {
                Label("Macro-energy plausibility check needs review. USDA values retained.", systemImage: "info.circle")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.spartanSurface, in: RoundedRectangle(cornerRadius: 26))
    }
    private func macro(_ name: String, _ grams: Double) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(name).font(.caption).foregroundStyle(.secondary)
            Text(grams.formatted(.number.precision(.fractionLength(0...1)))+" g").font(.title3.weight(.semibold)).monospacedDigit()
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
