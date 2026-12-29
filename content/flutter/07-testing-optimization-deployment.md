---
title: "Module 7: Testing, Optimization & Deployment"
description: "Write unit, widget and integration tests, find and fix performance problems with DevTools, set up flavors, and ship to both stores."
---

The app works on your device. This module covers everything between that and a release users trust.

**How this module is organised:**

- **Part 1 is for beginners.** What to test, and writing unit and widget tests.
- **Part 2 is intermediate.** Finding and fixing real performance problems.
- **Part 3 is advanced.** Flavors, build configuration and shipping.

---

## Part 1 — Beginner: Testing

### 7.1 The Three Kinds of Test

Flutter gives you three levels, and they trade speed against realism:

- **Unit tests** — plain Dart, no UI. Milliseconds each. Test logic, parsing, notifiers and repositories.
- **Widget tests** — render widgets in a test environment, no device needed. Tens of milliseconds. Test that a screen shows the right thing and responds to taps.
- **Integration tests** — the real app on a real device or emulator. Seconds or minutes. Test complete journeys.

Write mostly unit tests, a solid layer of widget tests, and a handful of integration tests for the critical paths. That shape keeps the suite fast enough that you actually run it.

### 7.2 Unit Tests

```dart
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Order.fromJson', () {
    test('parses a well-formed payload', () {
      final order = Order.fromJson({
        'id': 'A1',
        'total': 19.99,
        'created_at': '2024-01-15T10:00:00Z',
      });

      expect(order.id, 'A1');
      expect(order.total, 19.99);
    });

    test('falls back when total arrives as a string', () {
      // The behaviour that stops a real crash — worth its own test.
      final order = Order.fromJson({
        'id': 'A1',
        'total': '19.99',
        'created_at': '2024-01-15T10:00:00Z',
      });

      expect(order.total, 19.99);
    });
  });
}
```

Testing a notifier needs no widgets at all, which is the payoff of keeping logic out of the UI:

```dart
test('adding a product updates the total', () {
  final container = ProviderContainer();
  addTearDown(container.dispose);      // always clean up

  container.read(cartProvider.notifier).add(
        const Product(id: 'p1', price: 10.0),
      );

  expect(container.read(cartProvider).total, 10.0);
});
```

Use a **fake** — a small real class implementing your interface — rather than a mock where you can. Fakes are easier to read and break loudly when the interface changes.

```dart
class FakeOrderRepository implements OrderRepository {
  FakeOrderRepository(this.orders);

  final List<Order> orders;

  @override
  Future<List<Order>> getOrders({bool forceRefresh = false}) async => orders;
}
```

### 7.3 Widget Tests

```dart
testWidgets('shows orders and reports taps', (tester) async {
  String? tappedId;

  // pumpWidget builds the widget tree.
  await tester.pumpWidget(
    MaterialApp(
      home: OrderList(
        orders: const [Order(id: 'A1', total: 10)],
        onTap: (id) => tappedId = id,
      ),
    ),
  );

  expect(find.text('A1'), findsOneWidget);

  await tester.tap(find.text('A1'));
  await tester.pump();                 // process the tap and rebuild

  expect(tappedId, 'A1');
});
```

The two pump methods, and the difference that causes most confusion:

- **`pump()`** advances one frame.
- **`pumpAndSettle()`** keeps pumping until no animation is running.

```dart
// Needed after navigation or any animated transition.
await tester.tap(find.byIcon(Icons.add));
await tester.pumpAndSettle();
```

Testing a screen that uses Riverpod means overriding its providers:

```dart
await tester.pumpWidget(
  ProviderScope(
    overrides: [
      repositoryProvider.overrideWithValue(FakeOrderRepository(testOrders)),
    ],
    child: const MaterialApp(home: OrdersScreen()),
  ),
);
```

#### Common mistakes

- **`pumpAndSettle` on an infinite animation.** A looping spinner never settles, so the test hangs until it times out. Use `pump(Duration(...))` instead.
- **Finding widgets by type when text would do.** `find.text('Save')` fails when the button's label changes, which is what you want. `find.byType(ElevatedButton)` passes even when the screen is wrong.
- **Forgetting `await`.** Every `tester` call returns a `Future`. A missing `await` produces a test that passes for the wrong reason.

### 7.4 Integration Tests

```dart
// integration_test/app_test.dart
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('user can view an order', (tester) async {
    app.main();
    await tester.pumpAndSettle();

    await tester.tap(find.text('A1'));
    await tester.pumpAndSettle();

    expect(find.text('Order A1'), findsOneWidget);
  });
}
```

```bash
flutter test integration_test/app_test.dart
```

Keep these few and focused on the journeys that would cost you money if they broke: sign in, checkout, the main flow.

---

## Part 2 — Intermediate: Performance

### 7.5 Measure First

Never optimise from a hunch. Two rules before you change anything:

- **Profile in profile mode**, never debug mode. Debug builds are unoptimised and can be ten times slower, so debug timings tell you nothing.

```bash
flutter run --profile
```

- **Find the actual slow frame** before guessing. DevTools shows you which frames exceeded the budget and why.

A frame has about 16ms at 60fps, or 8ms at 120fps. Exceed it and the user sees jank.

### 7.6 The Fixes That Actually Matter

In rough order of how often they are the problem:

**1. Use `const` constructors.** A `const` widget is created once and skipped during diffing. This is free and applies everywhere. Turn on the lint:

```yaml
# analysis_options.yaml
linter:
  rules:
    - prefer_const_constructors
    - prefer_const_literals_to_create_immutables
```

**2. Use `ListView.builder`, not `ListView(children: ...)`.** The second builds every item up front, including thousands off screen.

**3. Rebuild less.** A `setState` high in the tree rebuilds everything beneath it. Push state down to the smallest widget that needs it, or use `select` from Module 3 to narrow subscriptions.

**4. Keep `build` cheap.** It runs often. No parsing, sorting or formatting inside it — compute once and store the result.

```dart
// BAD: sorts on every rebuild, many times a second during animation.
Widget build(BuildContext context) {
  final sorted = orders..sort((a, b) => a.total.compareTo(b.total));
  return OrderList(sorted);
}

// GOOD: sort when the data changes, not when the UI redraws.
```

**5. Move heavy computation off the main thread.** Parsing a large JSON payload blocks rendering:

```dart
final orders = await compute(parseOrders, responseBody);
```

**6. Add `RepaintBoundary`** around constantly animating regions — but only after confirming with DevTools that they are the problem.

### 7.7 DevTools

```bash
flutter run --profile
# then open the DevTools URL printed in the console
```

What to use:

- **Performance view** — the frame chart. Tall bars are slow frames. Click one to see whether the cost was in build, layout or paint.
- **CPU profiler** — which functions consumed the time.
- **Memory view** — growth over time. A line that only ever rises is a leak.
- **Widget inspector** — the live tree, with "Highlight repaints" to see what is actually redrawing.

The most common leaks, all covered earlier in the course: an undisposed `AnimationController`, an uncancelled `StreamSubscription`, an undisposed `TextEditingController`, and a `ChangeNotifier` listener never removed.

---

## Part 3 — Advanced: Flavors and Shipping

### 7.8 Why Flavors

A flavor is a build variant — development, staging, production — each with its own API URL, app name, icon and bundle id. Having separate ids is what lets you install all three on one device at once.

**Android** — in `android/app/build.gradle`:

```groovy
android {
    flavorDimensions "env"
    productFlavors {
        dev {
            dimension "env"
            applicationIdSuffix ".dev"       // a distinct app id
            resValue "string", "app_name", "Orders Dev"
        }
        prod {
            dimension "env"
            resValue "string", "app_name", "Orders"
        }
    }
}
```

**iOS** uses Xcode schemes and configurations, one per flavor, each with its own bundle identifier.

Then:

```bash
flutter run --flavor dev
flutter build appbundle --flavor prod
```

### 7.9 Compile-Time Configuration

Never hard-code API keys or URLs in source. Pass them at build time:

```dart
class AppConfig {
  // Read at COMPILE time. The default keeps local runs working.
  static const apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'https://dev-api.example.com',
  );

  static const enableLogging = bool.fromEnvironment(
    'ENABLE_LOGGING',
    defaultValue: true,
  );
}
```

```bash
flutter build apk --dart-define=API_URL=https://api.example.com \
                  --dart-define=ENABLE_LOGGING=false
```

For many values, put them in a file and keep it out of version control:

```bash
flutter build apk --dart-define-from-file=config/prod.json
```

**`String.fromEnvironment` must be `const`.** Assigning it to a non-const variable silently gives you the default value instead — a bug that only shows up in release.

A warning worth stating plainly: `--dart-define` values are compiled into the binary and **can be extracted from it**. They are right for URLs and feature flags, and wrong for anything that must stay secret. Real secrets belong on a server.

### 7.10 Shipping

**Android:**

```bash
flutter build appbundle --release --flavor prod
```

Ship an App Bundle (`.aab`), not an APK. Google Play generates an optimised download per device, typically 15–20% smaller.

Use **Play App Signing**. Google holds the app signing key and you hold an upload key, which can be reset if lost. Lose a self-managed app signing key and you can never update that app again.

Keep signing credentials in `android/key.properties`, listed in `.gitignore`.

**iOS:**

```bash
flutter build ipa --release --flavor prod
```

Then upload through Xcode or Transporter. Note that iOS requires a Mac.

### 7.11 The Release Checklist

Before every release:

- Built in release mode and tested on a real device, not just the simulator.
- Version incremented in `pubspec.yaml` (`version: 1.2.0+15` — name plus build number).
- All `print` statements removed or behind `kDebugMode`.
- No logging of tokens or personal data.
- API URLs pointing at production, verified by actually checking.
- App icons and splash screens set for both platforms.
- Crash reporting wired up and confirmed to be receiving events.
- Tested on a small screen and a large one, and with the system font size turned up.
- Store listing data safety sections matching what the app actually collects.
- Rolled out in stages, watching the crash rate before widening.

---

## Module 7 Recap

**Testing:**

- Mostly unit tests, a layer of widget tests, a few integration tests.
- `pump()` for one frame, `pumpAndSettle()` for animations — never on an infinite one.
- Prefer fakes over mocks; override providers to inject them.

**Performance:**

- Profile in profile mode, and find the slow frame before changing anything.
- `const` constructors, `ListView.builder`, rebuild less, keep `build` cheap.
- `compute()` for heavy work; `RepaintBoundary` only where measured.
- Dispose controllers and cancel subscriptions — the leaks are always the same few.

**Shipping:**

- Flavors with distinct app ids so builds coexist on one device.
- `--dart-define` for configuration, never for secrets, and always `const`.
- App Bundle with Play App Signing; stage the rollout.

---

## Where to Go Next

You now have the full picture: the language, the framework, state, navigation, data, polish and release.

Good next steps:

- **Build something small end to end.** One screen that fetches, stores and displays data will teach you more than any further reading.
- **Read a production open-source Flutter app** to see how these pieces fit together at scale.
- **Add what this course did not cover:** internationalisation with `intl`, accessibility with `Semantics`, and adaptive layouts for tablets, desktop and web.

Go back to Module 1 whenever a Dart detail feels shaky. Most Flutter problems turn out to be Dart problems wearing a widget costume.
