---
title: "Module 7: Testing, Optimization & Deployment"
description: "Unit, widget, golden and integration tests, rebuild and raster performance tuning with DevTools, and build flavors for the App Store and Play Store."
---

This module closes the loop: proving the app works, making it fast enough that users do not notice it working, and getting it onto two stores with the right configuration for each environment.

---

## Part 1: Testing

Flutter's test pyramid has four tiers, and the cost difference between them is large enough that where you spend effort matters.

- **Unit tests** — plain Dart, milliseconds each. Business logic, notifiers, repositories, parsers. This is where most of your tests should live.
- **Widget tests** — a single widget or screen in a headless test environment. Fast (no device), and they cover the rendering and interaction that unit tests cannot.
- **Golden tests** — widget tests that assert against a reference image. They catch visual regressions nothing else will.
- **Integration tests** — the real app on a real device or emulator. Slow and flaky by nature, so reserve them for a handful of critical user journeys.

### 7.1 Unit Testing

```dart
// test/order_notifier_test.dart
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:riverpod/riverpod.dart';

class MockOrderService extends Mock implements OrderService {}

void main() {
  late MockOrderService service;
  late ProviderContainer container;

  setUp(() {
    service = MockOrderService();

    // ProviderContainer tests Riverpod providers WITHOUT a widget tree —
    // this is the main reason Riverpod logic is pleasant to test.
    container = ProviderContainer(
      overrides: [orderServiceProvider.overrideWithValue(service)],
    );
    // Always dispose the container, or providers leak between tests.
    addTearDown(container.dispose);
  });

  group('OrdersNotifier', () {
    test('emits data when the service succeeds', () async {
      final orders = [_anOrder(id: 'ord_1')];
      when(() => service.fetchOrders(any())).thenAnswer((_) async => orders);

      // `.future` awaits the AsyncNotifier's first build.
      final result = await container.read(ordersProvider.future);

      expect(result, orders);
      verify(() => service.fetchOrders(any())).called(1);
    });

    test('emits AsyncError when the service throws', () async {
      when(() => service.fetchOrders(any()))
          .thenThrow(const NetworkFailure());

      await expectLater(
        container.read(ordersProvider.future),
        throwsA(isA<NetworkFailure>()),
      );
      expect(container.read(ordersProvider), isA<AsyncError<List<Order>>>());
    });

    test('rolls back an optimistic cancel when the request fails', () async {
      final order = _anOrder(id: 'ord_1', status: OrderStatus.pending);
      when(() => service.fetchOrders(any())).thenAnswer((_) async => [order]);
      when(() => service.cancelOrder(any())).thenThrow(const NetworkFailure());

      await container.read(ordersProvider.future);
      final notifier = container.read(ordersProvider.notifier);

      await expectLater(notifier.cancel('ord_1'), throwsA(isA<NetworkFailure>()));

      // The point of the test: state must be exactly what it was before.
      expect(
        container.read(ordersProvider).requireValue.single.status,
        OrderStatus.pending,
      );
    });
  });
}
```

### 7.2 Widget Testing

```dart
// test/orders_screen_test.dart
void main() {
  // Helper that wraps the widget under test in everything it needs.
  // Factoring this out is what keeps widget tests readable.
  Widget harness(Widget child, {List<Override> overrides = const []}) {
    return ProviderScope(
      overrides: overrides,
      child: MaterialApp(home: child),
    );
  }

  testWidgets('shows a spinner, then the order list', (tester) async {
    final completer = Completer<List<Order>>();
    final service = MockOrderService();
    when(() => service.fetchOrders(any())).thenAnswer((_) => completer.future);

    await tester.pumpWidget(harness(
      const OrdersScreen(),
      overrides: [orderServiceProvider.overrideWithValue(service)],
    ));

    // `pump` advances ONE frame. The future has not completed, so we
    // are still in the loading state.
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    completer.complete([_anOrder(id: 'ord_1')]);

    // `pumpAndSettle` pumps repeatedly until no frames are scheduled.
    // It will TIME OUT on an infinite animation (a spinner that never
    // goes away), so use plain `pump(duration)` in those cases.
    await tester.pumpAndSettle();

    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(find.text('ord_1'), findsOneWidget);
  });

  testWidgets('tapping a tile navigates to the detail screen', (tester) async {
    await tester.pumpWidget(harness(const OrdersScreen()));
    await tester.pumpAndSettle();

    await tester.tap(find.byType(OrderTile).first);
    await tester.pumpAndSettle();

    expect(find.byType(OrderDetailScreen), findsOneWidget);
  });

  testWidgets('scrolls to a far-off item', (tester) async {
    await tester.pumpWidget(harness(const OrdersScreen()));
    await tester.pumpAndSettle();

    // `scrollUntilVisible` is required for lazily-built list items —
    // offscreen items genuinely do not exist in the tree, so
    // `find.text('ord_99')` would fail without scrolling first.
    await tester.scrollUntilVisible(find.text('ord_99'), 200);
    expect(find.text('ord_99'), findsOneWidget);
  });
}
```

**Golden tests** lock the rendered pixels:

```dart
testWidgets('order tile matches its golden', (tester) async {
  await tester.pumpWidget(harness(OrderTile(order: _anOrder(id: 'ord_1'))));
  await expectLater(
    find.byType(OrderTile),
    matchesGoldenFile('goldens/order_tile.png'),
  );
});
// Regenerate after an intentional change:  flutter test --update-goldens
```

### 7.3 Integration Testing

```dart
// integration_test/checkout_flow_test.dart
import 'package:integration_test/integration_test.dart';

void main() {
  // This binding is what makes the test drive the REAL app on a device.
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('a user can complete checkout end to end', (tester) async {
    app.main();
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('product_ord_1')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('add_to_cart')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('checkout')));
    await tester.pumpAndSettle();

    expect(find.text('Order confirmed'), findsOneWidget);
  });
}
// Run on a connected device:  flutter test integration_test/
```

#### Pitfalls and best practices

- **Add `Key`s to the widgets your integration tests drive.** `find.text('Submit')` breaks the moment someone changes the copy or you add localisation; `find.byKey(const Key('checkout'))` does not.
- **`pumpAndSettle` hangs on infinite animations.** A looping loader or a repeating `AnimationController` never settles. Use `await tester.pump(const Duration(milliseconds: 300))` instead.
- **Goldens are font- and platform-sensitive.** Generate them in CI on a single fixed platform, or they will fail on every machine but the one that made them.
- **Test behaviour, not implementation.** Asserting that `setState` was called couples the test to the code; asserting that the list shows three rows after a successful fetch does not.
- **Aim your effort at the bottom of the pyramid.** One integration test per critical journey, dozens of widget tests, hundreds of unit tests.

---

## Part 2: Performance Optimization

### 7.4 Understanding Where Time Goes

Flutter runs two threads you care about, and jank on each has a different cause and a different fix:

- **The UI thread** runs your Dart: `build`, `layout`, `paint` setup. Jank here means too much work in `build` — expensive computation, oversized rebuild scope, or synchronous JSON parsing.
- **The raster thread** turns the resulting display list into pixels on the GPU. Jank here means expensive *rendering*: save layers from `Opacity` and clips, large blurs, overdraw, or shader compilation on first use.

**Always profile in profile mode.** Debug mode has assertions, no AOT compilation and no tree shaking; its numbers are meaningless.

```bash
flutter run --profile
```

### 7.5 The Optimizations That Actually Matter, In Order

**1. `const` everywhere it is allowed.** A `const` widget is canonicalised, so `canUpdate` sees the identical instance and the entire subtree is skipped. Turn on the lints and let the analyser find them:

```yaml
# analysis_options.yaml
linter:
  rules:
    - prefer_const_constructors
    - prefer_const_literals_to_create_immutables
    - prefer_const_declarations
    - use_build_context_synchronously
    - avoid_unnecessary_containers
```

**2. Shrink the rebuild scope.** This is the highest-leverage change in most apps — move state down, or wrap only the part that changes.

```dart
// BEFORE: the whole screen rebuilds when the cart changes.
class _BadState extends State<CartScreen> {
  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(cartProvider);
    return Scaffold(
      body: const ExpensiveProductGrid(),   // rebuilt for nothing
      bottomNavigationBar: CartSummary(total: cart.subtotal),
    );
  }
}

// AFTER: only the summary rebuilds. The grid is untouched.
class _GoodState extends State<CartScreen> {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: const ExpensiveProductGrid(),
      bottomNavigationBar: Consumer(
        builder: (context, ref, _) {
          // `select` narrows further: rebuild only when the SUBTOTAL changes,
          // not when a coupon code or any other cart field does.
          final subtotal = ref.watch(cartProvider.select((c) => c.subtotal));
          return CartSummary(total: subtotal);
        },
      ),
    );
  }
}
```

**3. `RepaintBoundary` around independently-animating subtrees.** It gives the subtree its own compositor layer so its repaints do not dirty the rest of the screen. Use it for animations, custom painters and video players — but not everywhere, since each layer costs memory.

**4. Keep `build` cheap.** It runs potentially 60–120 times a second. No sorting, no filtering, no `DateFormat` construction, no regex compilation inside `build`. Compute once and cache it in the notifier or in `initState`.

**5. Images.** The most common memory problem in Flutter apps is decoding a 4000×3000 photo to display it at 120×120 — that is 48 MB of RAM for a thumbnail.

```dart
Image.network(
  url,
  // Decode at the size you will actually display, in physical pixels.
  cacheWidth: (120 * MediaQuery.devicePixelRatioOf(context)).round(),
  // Fade in from cache rather than popping in.
  frameBuilder: (context, child, frame, wasSync) => wasSync
      ? child
      : AnimatedOpacity(
          opacity: frame == null ? 0 : 1,
          duration: const Duration(milliseconds: 200),
          child: child,
        ),
)
// In production use `cached_network_image`, which adds disk caching
// and placeholder/error handling on top of this.
```

**6. Long lists.** `.builder` constructors, `itemExtent` where heights are uniform, and `const` tiles wherever the data allows.

### 7.6 Profiling with DevTools

Launch DevTools from the `flutter run` output, or `dart devtools`.

- **Performance view** — the frame chart. Any bar over the 16 ms line (at 60 Hz) is a dropped frame. The bar's colour tells you which thread to blame: blue for UI, green for raster.
- **"Track widget builds"** (the Performance view's rebuild indicator, and the Widget Rebuild Profiler) — shows build counts per widget per frame. A widget rebuilding dozens of times when nothing visible changed is your target.
- **CPU profiler** — flame chart of Dart execution. Record during the janky interaction, then look for the widest frames.
- **Memory view** — take two heap snapshots either side of a navigation. If the pushed screen's `State` is still in the second snapshot after popping, you have a leak; the retaining-path view will show you which closure or listener is holding it.
- **Flutter inspector** — select a widget and read its constraints, which is the fastest way to debug layout.

Two on-device overlays are worth knowing:

```dart
// In main(), for a quick visual check without DevTools:
debugPaintSizeEnabled = true;      // draws layout boxes
debugRepaintRainbowEnabled = true; // recolours layers on each repaint —
                                   // a constantly flashing area is repainting
                                   // every frame and probably wants a boundary
```

**Shader compilation jank** — a stutter the *first* time an animation or transition plays, then never again — is worth knowing about specifically. Flutter's Impeller renderer compiles shaders ahead of time and largely eliminates it; it is the default on iOS and Android in current Flutter versions.

#### Pitfalls and best practices

- **Measure before optimising.** `const` and rebuild scope are free wins worth applying by default; everything else should follow a profile. Optimising an unmeasured guess usually makes code worse and performance unchanged.
- **`Opacity`, `ClipRRect` and `BackdropFilter` force save layers.** In a scrolling list they are a reliable source of raster jank. Prefer alpha on a colour, `borderRadius` on a `BoxDecoration`, or a pre-blurred asset.
- **Watch memory on image-heavy screens.** `cacheWidth`/`cacheHeight` typically cuts image memory by an order of magnitude.

---

## Part 3: Flavors and Deployment

### 7.7 Why Flavors

A flavor is a build variant — dev, staging, production — each with its own **bundle identifier**, **app name**, **icon** and **configuration**. Separate identifiers matter because they let all three install side by side on one device, which is the difference between a tester reporting a bug clearly and reporting it against the wrong build.

### 7.8 Android Configuration

In `android/app/build.gradle` (or `build.gradle.kts`):

```groovy
android {
    flavorDimensions "env"

    productFlavors {
        dev {
            dimension "env"
            // Appended to the base id — so dev and prod coexist on a device.
            applicationIdSuffix ".dev"
            versionNameSuffix "-dev"
            resValue "string", "app_name", "Orders Dev"
        }
        staging {
            dimension "env"
            applicationIdSuffix ".staging"
            versionNameSuffix "-staging"
            resValue "string", "app_name", "Orders Staging"
        }
        prod {
            dimension "env"
            resValue "string", "app_name", "Orders"
        }
    }

    signingConfigs {
        release {
            // Loaded from android/key.properties, which is GITIGNORED.
            // Never commit a keystore or its passwords.
            keyAlias keystoreProperties['keyAlias']
            keyPassword keystoreProperties['keyPassword']
            storeFile file(keystoreProperties['storeFile'])
            storePassword keystoreProperties['storePassword']
        }
    }

    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true          // R8: strips and obfuscates code
            shrinkResources true        // removes unused resources
        }
    }
}
```

Then reference the flavor-provided name in `AndroidManifest.xml`:

```xml
<application android:label="@string/app_name" ... >
```

### 7.9 iOS Configuration

iOS flavors are **Xcode schemes plus build configurations**, which must be created in Xcode itself:

1. In Xcode, duplicate the Debug/Release/Profile configurations into `Debug-dev`, `Release-dev`, and so on for each flavor.
2. Create a scheme per flavor (`dev`, `staging`, `prod`) and point each at its configurations.
3. Set `PRODUCT_BUNDLE_IDENTIFIER` per configuration (`com.example.orders.dev`), and add a `User-Defined` setting such as `APP_DISPLAY_NAME`.
4. In `Info.plist`, set `CFBundleDisplayName` to `$(APP_DISPLAY_NAME)`.

Flutter then matches `--flavor dev` to the scheme named `dev`.

### 7.10 Compile-Time Configuration

Do **not** branch on flavor with `if` statements at runtime — ship configuration in at build time instead.

```dart
// lib/config/app_config.dart
class AppConfig {
  // String.fromEnvironment is a CONST constructor: the value is baked in
  // at compile time and the tree shaker removes the unused branches.
  static const environment =
      String.fromEnvironment('ENV', defaultValue: 'dev');
  static const apiBaseUrl = String.fromEnvironment('API_BASE_URL');
  static const enableAnalytics =
      bool.fromEnvironment('ENABLE_ANALYTICS', defaultValue: false);

  static bool get isProduction => environment == 'prod';
}
```

```json
// config/prod.json — one file per environment, and secrets stay out of git
{
  "ENV": "prod",
  "API_BASE_URL": "https://api.example.com",
  "ENABLE_ANALYTICS": true
}
```

```bash
# Run and build with that configuration
flutter run --flavor dev --dart-define-from-file=config/dev.json
flutter build appbundle --release \
  --flavor prod --dart-define-from-file=config/prod.json
```

Multiple entry points (`lib/main_dev.dart`, `lib/main_prod.dart`) are an alternative, each calling a shared `bootstrap()` with different arguments. Use them when flavors need genuinely different *initialisation* — a different Firebase project, say — rather than just different values.

### 7.11 Shipping

```bash
# --- Android ---
# App Bundle is what Play Store requires; APK is for direct distribution.
flutter build appbundle --release --flavor prod \
  --dart-define-from-file=config/prod.json

# Keep the obfuscation symbols — without them, crash reports are unreadable.
flutter build appbundle --release --obfuscate --split-debug-info=build/symbols

# --- iOS ---
flutter build ipa --release --flavor prod \
  --dart-define-from-file=config/prod.json
# Then upload build/ios/ipa/*.ipa via Xcode Organizer or `xcrun altool`.
```

**The pre-submission checklist worth actually running:**

- `flutter analyze` clean, and `flutter test` green.
- Version bumped in `pubspec.yaml` (`version: 1.4.0+42` — the `+42` is the build number, and the stores reject a duplicate).
- Release signing configured; the keystore and `key.properties` backed up somewhere other than the build machine. **Losing an Android keystore means you can never update that app listing again.**
- `--obfuscate --split-debug-info` used, and the symbol files archived alongside the build so crash reports can be symbolicated.
- Permissions in `AndroidManifest.xml` and `Info.plist` reduced to what you actually use, each with a clear usage description string — vague iOS permission strings are a common review rejection.
- Privacy manifest (`PrivacyInfo.xcprivacy`) present for iOS, and the Play Data Safety form completed for Android.
- App icons and splash screens generated for every flavor (`flutter_launcher_icons` and `flutter_native_splash` handle this per-flavor).
- Tested on a physical low-end Android device, not just the simulator.

#### Pitfalls and best practices

- **Never commit keystores, `key.properties`, service-account JSON or `.env` files.** Add them to `.gitignore` on day one, before the first one exists. Rotating a leaked signing key is not possible.
- **Obfuscate release builds, and keep the symbols.** `--obfuscate` without `--split-debug-info` gives you unreadable crash reports forever.
- **Automate the release in CI** (GitHub Actions, Codemagic, Bitrise) with signing material in encrypted secrets. A release built from one developer's laptop is a single point of failure and an audit problem.
- **Bump the build number every upload.** Both stores reject a build number they have already seen, usually after a twenty-minute upload.

---

## Module 7 Recap

- **Test in proportion:** many unit tests, plenty of widget tests, goldens for visual regressions, a few integration tests for critical journeys.
- **Key your test targets; `pumpAndSettle` hangs on infinite animations.**
- **Profile in profile mode.** UI-thread jank means expensive builds; raster-thread jank means expensive rendering.
- **`const` and rebuild scope first**, then `RepaintBoundary`, image decode sizes and list laziness — then measure again.
- **Flavors give each environment its own identifier, name and icon**, with configuration injected at compile time through `--dart-define-from-file`.
- **Guard the signing material, obfuscate with symbols, and automate the release.**

---

## Where to Go Next

You now have the complete path: Dart, the framework's three trees, state management, navigation, data, motion, and shipping. The natural next steps are the ones that compound on top:

- **Clean architecture at scale** — splitting features into `data`/`domain`/`presentation` layers once the app outgrows a single `lib/` folder.
- **Platform channels** — calling native Android and iOS code when no plugin exists.
- **Isolates and `compute`** — real parallelism for heavy work, following on from Module 1's event loop.
- **Accessibility and internationalisation** — `Semantics`, `flutter_localizations` and ARB files.
- **CI/CD and release automation** — fastlane, Codemagic, or GitHub Actions wired to the flavors from this module.
