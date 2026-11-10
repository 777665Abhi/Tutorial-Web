---
title: "Module 4: Routing & Navigation"
description: "Navigator 1.0 imperative routing, Navigator 2.0 concepts, and production GoRouter with deep links, query parameters, auth redirects and stateful shell routes."
---

Navigation is where Flutter apps usually accumulate their worst technical debt. The imperative API (`Navigator.push`) is easy to start with and impossible to deep link into; the declarative API (Navigator 2.0) is deep-linkable and notoriously verbose. `GoRouter` exists to give you the second with the ergonomics of the first.

---

## Part 1: Imperative Navigation (Navigator 1.0)

### 4.1 Push, Pop and Returning Results

**What.** `Navigator` is a stack of `Route` objects. You push to go forward, pop to go back. The stack is managed imperatively from wherever you happen to be.

**When.** Still the right tool for **local, non-addressable flows**: dialogs, bottom sheets, image pickers, a confirmation step. Anything that has no business appearing in a URL.

```dart
/// Pushing and awaiting a result. The route's type argument is the
/// type that `pop` will return — getting it right gives you type safety.
Future<void> _editAddress(BuildContext context, Address current) async {
  final updated = await Navigator.of(context).push<Address>(
    MaterialPageRoute<Address>(
      builder: (_) => AddressEditScreen(address: current),
      // Stops the route being rebuilt as a full page in some transitions
      // and tells Flutter this is a modal surface.
      fullscreenDialog: true,
    ),
  );

  // The user may have dismissed it by swiping back — then `updated` is null.
  if (updated == null) return;

  // ALWAYS re-check mounted after an await before using context.
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('Saved ${updated.city}')),
  );
}

/// Popping with a value from the pushed screen.
void _save(BuildContext context, Address address) {
  Navigator.of(context).pop(address);
}
```

**The stack manipulation methods worth knowing:**

```dart
// Replace the current route — e.g. splash → home, so back does not return.
Navigator.of(context).pushReplacement(route);

// Clear the whole stack and start fresh — e.g. after logout.
// The predicate decides what to keep; `(route) => false` keeps nothing.
Navigator.of(context).pushAndRemoveUntil(loginRoute, (route) => false);

// Pop repeatedly until a condition is met — e.g. back to the first screen.
Navigator.of(context).popUntil((route) => route.isFirst);

// `maybePop` respects PopScope and route-level interception; `pop` does not.
await Navigator.of(context).maybePop();
```

### 4.2 Intercepting Back with `PopScope`

**What.** `PopScope` lets you block or react to a pop — the standard "you have unsaved changes" guard. It replaces the deprecated `WillPopScope`.

```dart
class AddressEditScreen extends StatefulWidget {
  const AddressEditScreen({super.key, required this.address});

  final Address address;

  @override
  State<AddressEditScreen> createState() => _AddressEditScreenState();
}

class _AddressEditScreenState extends State<AddressEditScreen> {
  bool _isDirty = false;

  @override
  Widget build(BuildContext context) {
    return PopScope<Address>(
      // When false, the system back gesture is BLOCKED and the callback
      // below fires instead. When true, the pop proceeds normally.
      canPop: !_isDirty,

      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;          // it already popped; nothing to do

        final shouldDiscard = await _confirmDiscard(context);
        if (shouldDiscard && context.mounted) {
          Navigator.of(context).pop();
        }
      },

      child: Scaffold(/* ... */),
    );
  }

  Future<bool> _confirmDiscard(BuildContext context) async {
    final result = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Discard changes?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Keep editing'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Discard'),
          ),
        ],
      ),
    );
    return result ?? false;
  }
}
```

#### Pitfalls and best practices

- **`BuildContext` across an `await` is the number-one navigation crash.** After any `await`, the widget may be gone. Guard with `if (!context.mounted) return;` — the `use_build_context_synchronously` lint catches these, so turn it on.
- **Capture `Navigator.of(context)` *before* an await** if you need it afterwards. Holding the `NavigatorState` is safe; holding the `context` is not.
- **Named routes (`routes: {...}` with `pushNamed`) do not scale.** They cannot express path parameters, nested navigation or type-safe arguments, and `onGenerateRoute` with manual `settings.arguments` casting throws at runtime when you get it wrong. For anything beyond a toy app, use a router.

---

## Part 2: Declarative Navigation

### 4.3 Why Navigator 2.0 Exists

Imperative navigation has one structural flaw: **the navigation stack is not derived from your app state — it *is* the state**, scattered across every `onPressed` in your codebase. Nothing can reconstruct it. So when the OS hands you a deep link, or the browser restores a URL, or a push notification needs to open a specific order, you have nowhere to put that information.

Navigator 2.0 inverts this: you declare `Navigator(pages: [...])` as a **function of your app state**, and the framework diffs the page list the way it diffs widgets. A `RouteInformationParser` turns URLs into state; a `RouterDelegate` turns state into pages.

It is correct, and it is painfully verbose — a realistic delegate is 200 lines of boilerplate. **`GoRouter` is the official package that implements that boilerplate for you**, which is why it is the recommendation for essentially every new app.

### 4.4 GoRouter: A Production Configuration

```dart
/// A navigator key lets you navigate from outside the widget tree —
/// push notification handlers, background isolate callbacks, services.
final _rootNavigatorKey = GlobalKey<NavigatorState>();
final _shellNavigatorKey = GlobalKey<NavigatorState>();

final routerProvider = Provider<GoRouter>((ref) {
  // Expose auth as a Listenable so the router re-evaluates `redirect`
  // the moment sign-in state changes — no manual navigation needed.
  final authState = ref.watch(authNotifierProvider.notifier);

  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/orders',
    debugLogDiagnostics: true,        // prints every match; turn off in release
    refreshListenable: authState,

    // The global guard. Runs on EVERY navigation, before the route builds.
    redirect: (context, state) {
      final isSignedIn = ref.read(authNotifierProvider).isSignedIn;
      final isOnLogin = state.matchedLocation == '/login';

      if (!isSignedIn && !isOnLogin) {
        // Preserve where they were going, so we can return them after login.
        return '/login?from=${Uri.encodeComponent(state.uri.toString())}';
      }
      if (isSignedIn && isOnLogin) {
        final from = state.uri.queryParameters['from'];
        return from != null ? Uri.decodeComponent(from) : '/orders';
      }
      return null;                     // null means "no redirect, proceed"
    },

    errorBuilder: (context, state) => NotFoundScreen(uri: state.uri),

    routes: [
      GoRoute(
        path: '/login',
        name: 'login',
        builder: (context, state) => const LoginScreen(),
      ),

      // --- StatefulShellRoute: a bottom nav bar whose tabs each keep
      //     their own independent navigation stack and scroll position. ---
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            ScaffoldWithNavBar(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            navigatorKey: _shellNavigatorKey,
            routes: [
              GoRoute(
                path: '/orders',
                name: 'orders',
                builder: (context, state) => const OrdersScreen(),
                routes: [
                  // Nested route → pushed ON TOP of /orders,
                  // so back returns to the list. Path is relative: no leading /.
                  GoRoute(
                    path: ':orderId',
                    name: 'orderDetail',
                    builder: (context, state) {
                      // Path parameter, always a String.
                      final orderId = state.pathParameters['orderId']!;
                      // Query parameter, nullable — ?highlight=refund
                      final highlight = state.uri.queryParameters['highlight'];
                      // `extra` carries a rich object. It survives in-app
                      // navigation but NOT a cold deep link or web refresh,
                      // so always be able to fall back to fetching by id.
                      final preloaded = state.extra as Order?;

                      return OrderDetailScreen(
                        orderId: orderId,
                        highlight: highlight,
                        preloaded: preloaded,
                      );
                    },
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                name: 'profile',
                builder: (context, state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),

      // --- A full-screen route OUTSIDE the shell: it covers the nav bar.
      //     `parentNavigatorKey: _rootNavigatorKey` is what achieves that. ---
      GoRoute(
        path: '/checkout',
        name: 'checkout',
        parentNavigatorKey: _rootNavigatorKey,
        // CustomTransitionPage gives you control over the animation.
        pageBuilder: (context, state) => CustomTransitionPage<void>(
          key: state.pageKey,
          child: const CheckoutScreen(),
          transitionsBuilder: (context, animation, secondary, child) =>
              FadeTransition(opacity: animation, child: child),
        ),
      ),
    ],
  );
});

/// Wiring the router into the app.
class MyApp extends ConsumerWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      routerConfig: ref.watch(routerProvider),
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
    );
  }
}
```

### 4.5 Navigating: `go` vs `push`

The distinction matters and is frequently got wrong:

```dart
// `go` REPLACES the current location — it rebuilds the stack to match
// the new URL. Use it for tab switches and top-level navigation.
context.go('/profile');

// `push` ADDS to the stack on top of the current location.
// Use it when back should return to where you were.
context.push('/orders/ord_123');

// Named routes avoid hard-coded URL strings scattered through your UI.
// A typo in a path string compiles; a typo in a name is caught at runtime
// immediately, and with `go_router_builder` it is caught at compile time.
context.pushNamed(
  'orderDetail',
  pathParameters: {'orderId': order.id},
  queryParameters: {'highlight': 'refund'},
  extra: order,                     // optional preloaded object
);

// Returning a result works the same as Navigator 1.0.
final result = await context.push<bool>('/checkout');

// Popping from a nested context.
context.pop(true);
```

### 4.6 Deep Linking

Deep linking is the whole reason to adopt a declarative router — but it requires **platform configuration**, which is the step most often skipped.

**Android** — in `android/app/src/main/AndroidManifest.xml`, inside the main `<activity>`:

```xml
<!-- Tells Flutter to hand incoming links to the framework. -->
<meta-data android:name="flutter_deeplinking_enabled" android:value="true" />

<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <!-- https://example.com/orders/ord_123 opens the app directly -->
    <data android:scheme="https" android:host="example.com" />
</intent-filter>
```

`autoVerify="true"` requires an `assetlinks.json` file served at `https://example.com/.well-known/assetlinks.json` containing your app's package name and signing certificate fingerprint. Without it, Android shows a disambiguation dialog instead of opening your app.

**iOS** — add Associated Domains (`applinks:example.com`) in Xcode, serve an `apple-app-site-association` file from `https://example.com/.well-known/`, and add to `Info.plist`:

```xml
<key>FlutterDeepLinkingEnabled</key>
<true/>
```

**Testing without a server:**

```bash
# Android
adb shell am start -a android.intent.action.VIEW \
  -c android.intent.category.BROWSABLE \
  -d "https://example.com/orders/ord_123"

# iOS Simulator
xcrun simctl openurl booted "https://example.com/orders/ord_123"
```

#### Pitfalls and best practices

- **`state.extra` does not survive a cold start or a web refresh.** It is an in-memory object, not part of the URL. Every route that accepts `extra` must be able to fetch the same data from its path parameters instead, or deep links will open an empty screen.
- **Put authorisation in `redirect`, never in the screen's `initState`.** A guard inside a screen means the screen builds, flashes, and then navigates away — and any data fetch in `initState` fires against an unauthorised session.
- **`refreshListenable` is what makes auth redirects automatic.** Without it, `redirect` only re-evaluates on the next navigation, so a user whose token expires keeps seeing protected screens until they tap something.
- **Keep path parameters to identifiers, not objects.** A URL must be meaningful to someone pasting it into a browser. `/orders/ord_123` is a resource; a base64-encoded blob is not.
- **Use `StatefulShellRoute.indexedStack` for bottom navigation**, not a `PageView` or a manually-indexed body. It is the only approach that preserves each tab's own navigation stack *and* its scroll position, which is what users expect from a tab bar.
- **Generate type-safe routes with `go_router_builder` on larger apps.** It turns `context.pushNamed('orderDetail', pathParameters: {'orderId': id})` into `OrderDetailRoute(orderId: id).push(context)`, moving an entire class of runtime errors to compile time.

---

## Module 4 Recap

- **`Navigator` is a stack; `push`/`pop` manipulate it imperatively.** Still correct for dialogs, sheets and local flows.
- **Guard `context` after every `await`** — `context.mounted` or a captured `NavigatorState`.
- **`PopScope` replaces `WillPopScope`** for intercepting back.
- **Declarative routing derives the stack from state,** which is what makes deep linking, browser URLs and notification routing possible.
- **GoRouter: `redirect` for guards, `refreshListenable` for reactivity, nested routes for push-on-top, `StatefulShellRoute` for tabs, `parentNavigatorKey` for full-screen escapes.**
- **Deep links need platform config**, and `extra` is never a substitute for a real path parameter.

**Next up — Module 5: Networking, APIs & Storage**, where those route parameters finally turn into real data.
