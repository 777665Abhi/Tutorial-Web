---
title: "Testing & Deployment"
description: "Unit, Widget, and Integration testing, CI/CD, and publishing."
---

## 1. What are the three types of tests in Flutter?
1. **Unit Tests:** Test a single function, method, or class in isolation. Very fast.
2. **Widget Tests:** Test a single widget's UI and interactions without an emulator.
3. **Integration Tests:** Test the full app on a real device or emulator. Slowest, but tests everything together.

## 2. How do you write a Unit Test in Flutter?
Use the `test` (or `flutter_test`) package. Write a `test()` block with three steps: Arrange, Act, and Assert.

```dart
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Counter value should be incremented', () {
    final counter = Counter();
    counter.increment();
    expect(counter.value, 1);
  });
}
```

## 3. What is Mockito / Mocktail?
They are packages used in unit tests to create "mock" (fake) versions of dependencies like API clients or databases. This lets you test your class in isolation.

```dart
class MockClient extends Mock implements http.Client {}

void main() {
  final client = MockClient();
  when(() => client.get(any())).thenAnswer((_) async => http.Response('OK', 200));
}
```

## 4. How do you write a Widget Test?
Use the `testWidgets()` function. It gives you a `WidgetTester` to render widgets, tap buttons, and check the UI.

```dart
testWidgets('MyWidget has a title', (WidgetTester tester) async {
  await tester.pumpWidget(MaterialApp(home: MyWidget()));

  final titleFinder = find.text('Title');
  expect(titleFinder, findsOneWidget);
});
```

## 5. What does `tester.pump()` do?
`tester.pump()` triggers a single new frame in a widget test. If an action calls `setState()`, you must call `tester.pump()` so the UI rebuilds before you check the new state.

```dart
await tester.tap(find.byType(FloatingActionButton));
await tester.pump(); // Rebuild UI to show the updated counter
```

## 6. What is `tester.pumpAndSettle()`?
It calls `pump()` repeatedly until all scheduled frames and animations finish.

## 7. How do you write an Integration Test?
Use the `integration_test` package. The code looks like a widget test, but it runs on a physical device or emulator to test complete end-to-end user flows.

```dart
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('End to end test', (tester) async {
    app.main();
    await tester.pumpAndSettle();
    // Test logic here
  });
}
```

## 8. What is CI/CD?
CI/CD stands for **Continuous Integration / Continuous Deployment**. Every time you push code, it automatically runs your tests, builds the app (APK, IPA, or Web), and deploys it to testers or app stores.

## 9. Name some CI/CD tools used for Flutter.
- **GitHub Actions**
- **Codemagic** (built specifically for Flutter)
- **Bitrise** (strong Flutter support out of the box)
- **GitLab CI**
- **Fastlane** (often used inside CI pipelines)

## 10. What is Fastlane?
Fastlane is an open-source tool that automates beta builds and store releases for iOS and Android. It can take screenshots, bump version numbers, and upload apps to Google Play and the App Store.

## 11. How do you manage app versions in Flutter?
In `pubspec.yaml`, set the `version` field (for example, `1.0.0+1`):
- `1.0.0` is the **version name** shown to users.
- `+1` is the **build number** used by app stores (you must increase it on every upload).

## 12. What are the primary build commands for release?
- **Android:** `flutter build apk --release` or `flutter build appbundle` (preferred for Google Play).
- **iOS:** `flutter build ios --release` (creates an Xcode build/archive).
- **Web:** `flutter build web`.

## 13. What is code shrinking and obfuscation?
It removes unused code and renames classes and variables to random short names during a release build. This shrinks app size and makes reverse-engineering harder.

In Flutter, AOT compilation already optimizes code, and you can add `--obfuscate --split-debug-info=/<dir>` for extra protection.

## 14. How do you handle different environments (Dev, Staging, Prod)?
Use **Flutter Flavors** (mapped to Android Product Flavors and iOS Schemes). They let you build separate apps with different icons, names, and bundle IDs from one codebase using `flutter run --flavor dev`.

## 15. What is Firebase App Distribution?
A Firebase service for sending pre-release (beta) builds to testers for QA before you publish to Google Play or the App Store.

## 16. What is the significance of the `ios/Runner.xcworkspace` file?
Most Flutter apps use plugins that rely on CocoaPods on iOS. You must open `Runner.xcworkspace` in Xcode—not `Runner.xcodeproj`—so all iOS plugins link properly.

## 17. How do you handle app signing?
- **Android:** Create a Keystore (`.jks` file), set up `key.properties`, and link it in `build.gradle`.
- **iOS:** Create Certificates and Provisioning Profiles in the Apple Developer Portal and configure them in Xcode.

## 18. What is `golden` testing?
Golden testing is a widget test that compares a rendered widget pixel-by-pixel against a saved master "golden" image. It catches accidental visual changes.

```dart
await expectLater(find.byType(MyWidget), matchesGoldenFile('my_widget.png'));
```

## 19. What is Firebase Crashlytics?
A real-time crash reporting tool. When your live app crashes on a user's device, Crashlytics uploads the stack trace to the Firebase console so you can find and fix the bug.

## 20. What is AOT vs JIT compilation?
- **JIT (Just-In-Time):** Used in debug mode (`flutter run`). Compiles code while running, which enables **Hot Reload**, though execution is slower.
- **AOT (Ahead-Of-Time):** Used in release builds (`flutter build`). Compiles Dart into native ARM machine code beforehand, giving fast startup and smooth 60/120fps performance.
