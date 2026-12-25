import XCTest

final class MealLoggingUITests: XCTestCase {
    @MainActor
    func testManualMealPersistsWithoutModelOrCamera() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["MYDIET_TEST_LOG"] = UUID().uuidString
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()

        func tap(_ control: XCUIElement) {
            XCTAssertTrue(control.waitForExistence(timeout: 12))
            if !control.isHittable { app.swipeUp() }
            control.tap()
        }

        XCTAssertTrue(app.buttons["recordVideo"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["libraryMedia"].exists)
        let manual = app.buttons["manualEntry"]
        XCTAssertTrue(manual.waitForExistence(timeout: 12))
        XCTAssertTrue(manual.wait(for: \.isEnabled, toEqual: true, timeout: 12))
        tap(manual)
        let save = app.buttons["saveMeal"]
        XCTAssertTrue(save.waitForExistence(timeout: 6))
        XCTAssertFalse(save.isEnabled)
        tap(app.buttons["chooseReference"])
        let search = app.searchFields.firstMatch
        tap(search)
        search.typeText("173944")
        tap(app.buttons["reference-173944"])
        let grams = app.textFields["grams"]
        tap(grams)
        grams.typeText("100")
        if app.buttons["Done"].exists, app.buttons["Done"].isHittable { app.buttons["Done"].tap() }
        XCTAssertFalse(save.isEnabled)
        let confirm = app.switches["confirmFood"]
        XCTAssertTrue(confirm.waitForExistence(timeout: 5))
        if !confirm.isHittable { app.swipeUp() }
        confirm.coordinate(withNormalizedOffset: CGVector(dx: 0.90, dy: 0.5)).tap()
        XCTAssertTrue(save.wait(for: \.isEnabled, toEqual: true, timeout: 5))
        tap(save)
        XCTAssertTrue(save.waitForNonExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["energyTotal"].waitForExistence(timeout: 8))
        XCTAssertEqual(app.staticTexts["energyTotal"].label, "89")

        app.terminate()
        app.launch()
        tap(app.tabBars.buttons["Activity"])
        XCTAssertTrue(app.staticTexts["energyTotal"].waitForExistence(timeout: 10))
        XCTAssertEqual(app.staticTexts["energyTotal"].label, "89")
        tap(app.buttons["History"])
        XCTAssertTrue(
            app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Bananas, raw"))
                .firstMatch.waitForExistence(timeout: 6))
    }
}
