---
title: "Module 4: Routing & Navigation"
description: "Move between screens with Navigator, then scale up to GoRouter with typed routes, auth redirects, nested navigation and deep links."
---

Most apps have more than one screen. Navigation is how you move between them, and how the back button knows where to go.

Flutter has two approaches. The simple one is built in and fine for small apps. The declarative one handles deep links and the web properly, and is what production apps use.

**How this module is organised:**

- **Part 1 is for beginners.** `Navigator` — push, pop and passing data.
- **Part 2 is intermediate.** GoRouter — setting it up and defining routes.
- **Part 3 is advanced.** Auth redirects, nested navigation and deep links.

---

## Part 1 — Beginner: Navigator

### 4.1 Push and Pop

Flutter keeps a **stack** of screens. Pushing adds one on top; popping removes it. The back button pops.

```dart
// Go to a new screen.
Navigator.of(context).push(
  MaterialPageRoute(builder: (context) => const OrderDetailScreen()),
);

// Go back.
Navigator.of(context).pop();
```

Passing data forward is just a constructor argument:

```dart
Navigator.of(context).push(
  MaterialPageRoute(
    builder: (context) => OrderDetailScreen(orderId: order.id),
  ),
);
```

### 4.2 Getting a Result Back

`push` returns a `Future` that completes when the screen pops, carrying whatever was passed to `pop`:

```dart
Future<void> _editOrder(BuildContext context, Order order) async {
  // The type argument says what we expect back.
  final updated = await Navigator.of(context).push<Order>(
    MaterialPageRoute(builder: (_) => EditOrderScreen(order: order)),
  );

  // Null means the user pressed back without saving — always handle it.
  if (updated == null) return;

  if (!context.mounted) return;    // the screen may be gone after the await
  setState(() => _order = updated);
}
```

And on the other screen:

```dart
ElevatedButton(
  onPressed: () => Navigator.of(context).pop(editedOrder),
  child: const Text('Save'),
)
```

### 4.3 Other Useful Navigator Calls

```dart
// Replace the current screen, so back does not return to it.
// Typical after a splash screen or login.
Navigator.of(context).pushReplacement(
  MaterialPageRoute(builder: (_) => const HomeScreen()),
);

// Clear the whole stack. The predicate decides what to keep;
// (route) => false removes everything.
Navigator.of(context).pushAndRemoveUntil(
  MaterialPageRoute(builder: (_) => const LoginScreen()),
  (route) => false,
);

// Show a modal and get a result.
final confirmed = await showDialog<bool>(
  context: context,
  builder: (_) => const ConfirmDialog(),
);
```

#### Common mistakes

- **Using `context` after an `await` without checking `mounted`.** The screen may have been disposed while the next one was open. Guard every time.
- **Assuming a result is non-null.** The user can always press back. Handle null explicitly rather than with `!`.

### 4.4 Intercepting the Back Button

To warn about unsaved changes, use `PopScope`:

```dart
PopScope(
  // false means "do not pop automatically — ask me first".
  canPop: !hasUnsavedChanges,
  onPopInvokedWithResult: (didPop, result) async {
    if (didPop) return;        // it already popped; nothing to do

    final shouldLeave = await showDialog<bool>(
      context: context,
      builder: (_) => const DiscardChangesDialog(),
    );

    if (shouldLeave == true && context.mounted) {
      Navigator.of(context).pop();
    }
  },
  child: const EditOrderForm(),
)
```

Setting `canPop: false` permanently traps the user, so always derive it from real state.

---

## Part 2 — Intermediate: GoRouter

### 4.5 Why Not Just Navigator

`Navigator` works well until you need:

- **Deep links** — opening a specific screen from a URL, with the right screens behind it.
- **Web URLs** — the browser address bar reflecting where the user is.
- **Auth redirects** — sending a signed-out user to login from anywhere.

All three need the router to *derive* the stack from a location, rather than having screens push each other imperatively. That is what GoRouter does.

```yaml
dependencies:
  go_router: ^14.0.0
```

### 4.6 A Basic Router

```dart
final router = GoRouter(
  initialLocation: '/orders',
  routes: [
    GoRoute(
      path: '/orders',
      name: 'orders',
      builder: (context, state) => const OrdersScreen(),
      routes: [
        // A CHILD route. Its full path is /orders/:orderId, and it stacks
        // on top of the parent, so back returns to the list.
        GoRoute(
          path: ':orderId',
          name: 'orderDetail',
          builder: (context, state) {
            // Path parameters arrive as strings.
            final id = state.pathParameters['orderId']!;
            return OrderDetailScreen(orderId: id);
          },
        ),
      ],
    ),
    GoRoute(
      path: '/login',
      name: 'login',
      builder: (context, state) => const LoginScreen(),
    ),
  ],
  errorBuilder: (context, state) => NotFoundScreen(location: state.uri.path),
);
```

Hand it to `MaterialApp.router`:

```dart
class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      routerConfig: router,
      title: 'Orders',
    );
  }
}
```

### 4.7 Navigating

```dart
// go: REPLACE the current location. Use for tabs and top-level moves.
context.go('/orders');

// push: ADD to the stack. Use when back should return here.
context.push('/orders/order-123');

// Named routes avoid hard-coded strings and typos.
context.goNamed('orderDetail', pathParameters: {'orderId': 'order-123'});

// Query parameters for optional values.
context.go('/orders?status=shipped');
// read with: state.uri.queryParameters['status']
```

**`go` versus `push` is the distinction to get right.** `go` sets where you are; `push` adds a layer on top. Using `push` for bottom navigation tabs builds an ever-growing stack, so back goes through every tab the user ever tapped.

#### Common mistakes

- **Path parameters are always strings.** Parse and validate them, and handle a bad value rather than letting `int.parse` throw:

```dart
builder: (context, state) {
  final id = state.pathParameters['orderId'];
  if (id == null || id.isEmpty) return const NotFoundScreen();
  return OrderDetailScreen(orderId: id);
}
```

- **Passing objects through `extra`.** It is not preserved across a deep link or a browser refresh, because a URL carries only strings. Pass an id and load the object on the destination screen.

---

## Part 3 — Advanced: Redirects, Shells and Deep Links

### 4.8 Auth Redirects

`redirect` runs before every navigation. It is the correct place for an auth guard, because it catches *every* route into the app, including deep links.

```dart
final router = GoRouter(
  initialLocation: '/orders',

  // refreshListenable re-runs redirect when auth state changes, so
  // signing out immediately kicks the user to login from any screen.
  refreshListenable: authNotifier,

  redirect: (context, state) {
    final loggedIn = authNotifier.isLoggedIn;
    final goingToLogin = state.matchedLocation == '/login';

    // Not logged in and heading somewhere else: go to login, remembering
    // where they wanted to be.
    if (!loggedIn && !goingToLogin) {
      return '/login?from=${state.matchedLocation}';
    }

    // Logged in but sitting on login: send them on.
    if (loggedIn && goingToLogin) {
      return state.uri.queryParameters['from'] ?? '/orders';
    }

    // Returning null means "no redirect, proceed".
    return null;
  },

  routes: [/* ... */],
);
```

**Guard in `redirect`, not inside screens.** A screen that checks auth in `initState` will build, flash on screen and then navigate away — and any request it started runs unauthenticated.

#### Common mistakes

- **Writing a redirect that redirects to itself.** GoRouter detects the loop and throws. Always exclude the destination you are redirecting to, as `goingToLogin` does above.
- **Doing async work in `redirect`.** It must be synchronous. Read a value that is already loaded, and have your auth notifier do the async work separately.

### 4.9 Bottom Navigation with StatefulShellRoute

A bottom bar needs each tab to keep its own scroll position and history. `StatefulShellRoute.indexedStack` does exactly that — each branch has an independent navigator, preserved while you switch.

```dart
StatefulShellRoute.indexedStack(
  builder: (context, state, navigationShell) {
    // The shell is the persistent scaffold around the branches.
    return ScaffoldWithNavBar(navigationShell: navigationShell);
  },
  branches: [
    StatefulShellBranch(
      routes: [
        GoRoute(
          path: '/orders',
          builder: (context, state) => const OrdersScreen(),
          routes: [
            GoRoute(
              path: ':orderId',
              builder: (context, state) => OrderDetailScreen(
                orderId: state.pathParameters['orderId']!,
              ),
            ),
          ],
        ),
      ],
    ),
    StatefulShellBranch(
      routes: [
        GoRoute(path: '/profile', builder: (_, __) => const ProfileScreen()),
      ],
    ),
  ],
)
```

And the shell itself:

```dart
class ScaffoldWithNavBar extends StatelessWidget {
  const ScaffoldWithNavBar({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: navigationShell.currentIndex,
        onDestinationSelected: (index) => navigationShell.goBranch(
          index,
          // Tapping the current tab again returns it to its root,
          // which is the behaviour users expect.
          initialLocation: index == navigationShell.currentIndex,
        ),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.list), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
```

To show a screen **above** the bottom bar — a full-screen detail or modal — give the route a `parentNavigatorKey` pointing at the root navigator:

```dart
final rootNavigatorKey = GlobalKey<NavigatorState>();

GoRoute(
  path: '/checkout',
  parentNavigatorKey: rootNavigatorKey,   // covers the bottom bar
  builder: (context, state) => const CheckoutScreen(),
)
```

### 4.10 Deep Links

With GoRouter, deep links mostly work already — a URL maps to a route, and child routes mean the back stack is built correctly.

The remaining work is platform configuration.

**Android** — in `AndroidManifest.xml`:

```xml
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="orders.example.com" />
</intent-filter>
```

Then serve `assetlinks.json` from your domain, containing your app's signing fingerprint. If you ship through Google Play, use the **Play app signing** fingerprint, not your local one — this is the most common reason verification works on your machine and fails for everyone else.

**iOS** — add the associated domain `applinks:orders.example.com` in Xcode, and serve `apple-app-site-association` from your domain.

Test without publishing:

```bash
# Android
adb shell am start -a android.intent.action.VIEW \
  -d "https://orders.example.com/orders/order-123" com.example.orders

# iOS simulator
xcrun simctl openurl booted "https://orders.example.com/orders/order-123"
```

#### Common mistakes

- **A deep link must work from a cold start.** The destination gets only what is in the URL — no in-memory state from a previous screen. If your detail screen expects an object the list passed it, every real deep-link user sees an empty screen.
- **Forgetting that child routes build the back stack.** Defining the detail route as a top-level `/orderDetail/:id` instead of a child of `/orders` means a deep link opens it with nothing behind it, and back exits the app.

---

## Module 4 Recap

**The basics:**

- `Navigator` keeps a stack: `push` to add, `pop` to remove.
- `push` returns a `Future` with the result; always handle null.
- Check `context.mounted` after every `await`.
- `PopScope` to intercept back, with `canPop` derived from real state.

**GoRouter:**

- Declarative routes derived from a location, which is what makes deep links work.
- `go` replaces the location, `push` stacks on top.
- Nest child routes so the back stack is correct.
- Path parameters are strings — validate them.

**Going deeper:**

- Guard auth in `redirect` with a `refreshListenable`, never inside screens.
- `StatefulShellRoute.indexedStack` for bottom navigation that preserves state.
- `parentNavigatorKey` to show a screen above the bottom bar.
- Deep links need platform config and the correct signing fingerprint.

**Next up — Module 5: Networking, APIs & Storage**, where screens get real data.
