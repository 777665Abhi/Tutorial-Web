---
title: "Routing & Navigation"
description: "Navigator 1.0 vs 2.0, GoRouter, deep linking, and passing data."
---

## 1. What is the Navigator in Flutter?
`Navigator` is a widget that manages a stack of screens (called `Route` objects).
- You **push** a new screen onto the top of the stack to open it.
- You **pop** the top screen off the stack to go back.

```dart
Navigator.push(
  context,
  MaterialPageRoute(builder: (context) => SecondScreen()),
);
```

## 2. What is `Navigator.push` vs `Navigator.pop`?
- **`push`**: Adds a new screen to the top of the navigation stack.
- **`pop`**: Removes the current screen from the top of the stack and returns to the previous one.

```dart
// Go back to the previous screen
Navigator.pop(context);
```

## 3. How do you pass data to a new screen?
Pass the data directly through the constructor of the destination widget.

```dart
Navigator.push(
  context,
  MaterialPageRoute(builder: (context) => DetailsScreen(userId: 123)),
);
```

## 4. How do you return data from a screen?
Pass the result as an argument to `Navigator.pop()`.
- `Navigator.push()` returns a `Future` that completes with that value when the screen closes.

```dart
// On Screen 1
final result = await Navigator.push(context, route);

// On Screen 2
Navigator.pop(context, "SuccessData");
```

## 5. What are Named Routes?
Instead of building `MaterialPageRoute` objects everywhere, you map string names (like `'/details'`) to screen builders in `MaterialApp`.

```dart
MaterialApp(
  initialRoute: '/',
  routes: {
    '/': (context) => HomeScreen(),
    '/details': (context) => DetailsScreen(),
  },
)
```

## 6. How do you navigate using Named Routes?
Call `Navigator.pushNamed()` with the route's string name.

```dart
Navigator.pushNamed(context, '/details');
```

## 7. How do you pass arguments to Named Routes?
Pass your data using the `arguments` parameter in `pushNamed()`.

```dart
Navigator.pushNamed(context, '/details', arguments: {'id': 123});
```

## 8. How do you retrieve arguments in a Named Route?
Read them from `ModalRoute.of(context)` inside the destination screen.

```dart
final args = ModalRoute.of(context)!.settings.arguments as Map;
print(args['id']);
```

## 9. What is `pushReplacement`?
It replaces the current screen with a new one so the user cannot press Back to return to the old screen.
- Common use case: Moving from a Login screen to the Home screen.

```dart
Navigator.pushReplacementNamed(context, '/home');
```

## 10. What is `pushAndRemoveUntil`?
It pushes a new screen and removes previous screens from the stack until a condition returns `true`.
- Returning `false` clears the entire stack, which is useful after login or logout.

```dart
// Clears the whole stack and opens /home
Navigator.pushNamedAndRemoveUntil(context, '/home', (route) => false);
```

## 11. What is Navigator 2.0 (Router API)?
Navigator 2.0 is Flutter's declarative routing system.
- Unlike Navigator 1.0 (which uses imperative `push`/`pop` calls), Navigator 2.0 builds the navigation stack directly from your app state.
- This makes it much better for web URLs and deep linking.

## 12. Why is Navigator 2.0 considered difficult?
Using it directly requires a lot of boilerplate code.
- You have to manage `RouterDelegate` and `RouteInformationParser` yourself to keep the OS URL, back button, and widget state in sync.

## 13. What is `go_router`?
`go_router` is the official routing package maintained by the Flutter team.
- It wraps Navigator 2.0 in a clean, URL-based API.
- It is the recommended choice for most modern Flutter apps.

```dart
final router = GoRouter(
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => HomeScreen(),
    ),
    GoRoute(
      path: '/details/:id',
      builder: (context, state) => DetailsScreen(id: state.pathParameters['id']),
    ),
  ],
);
```

## 14. How do you navigate with `go_router`?
- **`context.go()`**: Replaces the current route stack to match the new URL.
- **`context.push()`**: Pushes a new route on top of the current stack.

```dart
context.go('/details/123');
```

## 15. What is Deep Linking?
Deep linking lets a URL (such as `https://myapp.com/products/123`) open your app directly to a specific screen instead of the home screen.

## 16. How does Flutter handle Deep Links?
1. You configure **Universal Links** (iOS) and **App Links** (Android) in the native project files.
2. When a user taps a link, the OS hands the URL to Flutter.
3. Navigator 2.0 or `go_router` reads the URL and opens the matching screen.

## 17. What is a Hero Animation?
A transition where a shared widget (like a profile photo) smoothly flies and resizes from one screen to the next.
- Both screens wrap the widget in a `Hero` with the exact same `tag`.

```dart
// Screen 1
Hero(tag: 'avatar_1', child: Image.asset('avatar.png'))

// Screen 2
Hero(tag: 'avatar_1', child: Image.asset('avatar.png'))
```

## 18. What is `WillPopScope`?
`WillPopScope` lets you intercept the system back button (for example, to show an "Exit app?" dialog).
- *Note: In newer Flutter versions, `WillPopScope` is deprecated—use `PopScope` instead.*

```dart
PopScope(
  canPop: false,
  onPopInvoked: (didPop) {
    // Show confirmation dialog
  },
  child: Scaffold(...),
)
```

## 19. How do you implement Bottom Navigation?
- Add a `BottomNavigationBar` to `Scaffold.bottomNavigationBar`.
- Store the selected tab index in state (like `_currentIndex`).
- Update `_currentIndex` on tap and show the matching screen in `Scaffold.body`.

## 20. How do you maintain state in Bottom Navigation tabs?
By default, switching tabs disposes the old tab's state. To keep tab state alive:
- Wrap your tab bodies in an `IndexedStack` (keeps all tabs in the tree, shows only one), or
- Use `AutomaticKeepAliveClientMixin` on your tab widgets.
