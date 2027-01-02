---
title: "Animations & Gestures"
description: "Implicit/Explicit animations, Hero, Lottie, and gesture detection."
---

## 1. What are the two types of Animations in Flutter?
1. **Implicit Animations**: Simple, "fire-and-forget" animations. You change a property (like size or opacity), and Flutter animates it automatically.
2. **Explicit Animations**: Give you full manual control (start, stop, reverse, repeat) using an `AnimationController`.

## 2. Name some Implicit Animation Widgets.
Common ones include `AnimatedContainer`, `AnimatedOpacity`, `AnimatedPadding`, `AnimatedPositioned`, and `AnimatedAlign`.

```dart
// Automatically animates when 'isVisible' changes
AnimatedOpacity(
  opacity: isVisible ? 1.0 : 0.0,
  duration: Duration(seconds: 1),
  child: Text("Fades in and out"),
)
```

## 3. What is an `AnimationController`?
`AnimationController` is the engine behind explicit animations.
- It generates values (usually from `0.0` to `1.0`) over a set duration.
- It gives you methods like `forward()`, `reverse()`, `repeat()`, and `stop()`.

```dart
final controller = AnimationController(
  duration: Duration(seconds: 2),
  vsync: this,
);
controller.forward();
```

## 4. What is the `TickerProvider` / `vsync`?
A `TickerProvider` sends a signal ("tick") on every screen frame (usually 60+ times per second).
- Passing `vsync: this` (via `SingleTickerProviderStateMixin`) pauses the animation when the widget is off-screen, saving battery and CPU.

## 5. What is a `Tween`?
An `AnimationController` only outputs numbers from `0.0` to `1.0`.
- A `Tween` (short for *in-between*) maps `0.0 -> 1.0` to any range you want, such as `10.0 -> 100.0` or `Colors.red -> Colors.blue`.

```dart
final sizeAnimation = Tween<double>(begin: 10.0, end: 100.0).animate(controller);
```

## 6. What is a `CurvedAnimation`?
By default, animations move at a constant (linear) speed.
- `CurvedAnimation` applies a curve (like `Curves.easeIn` or `Curves.bounceIn`) so motion speeds up or slows down naturally.

```dart
final curved = CurvedAnimation(
  parent: controller,
  curve: Curves.easeIn,
);
```

## 7. What is `AnimatedBuilder`?
`AnimatedBuilder` listens to an animation and rebuilds only the animated part of the widget.
- Passing a static `child` keeps that child from rebuilding on every frame, which improves performance.

```dart
AnimatedBuilder(
  animation: controller,
  builder: (context, child) {
    return Transform.scale(
      scale: controller.value,
      child: child,
    );
  },
  child: FlutterLogo(),
)
```

## 8. What is a Hero Animation?
A Hero animation makes a shared widget smoothly fly and resize from one screen to another during navigation.
- Wrap the widget in `Hero` on both screens using the exact same `tag`.

```dart
Hero(
  tag: 'profile_pic_123',
  child: Image.asset('profile.png'),
)
```

## 9. How do you implement drag and drop?
Use `Draggable` for the widget being dragged and `DragTarget` for the area where it can be dropped.

```dart
Draggable<String>(
  data: "Apple",
  child: Text("Apple"),
  feedback: Text("Apple", style: TextStyle(color: Colors.grey)),
)

DragTarget<String>(
  onAccept: (data) => print("Dropped: $data"),
  builder: (context, candidateData, rejectedData) => Container(),
)
```

## 10. What is `GestureDetector`?
`GestureDetector` is an invisible widget that detects user touch gestures (tap, double tap, long press, drag, scale) and runs callbacks.

```dart
GestureDetector(
  onTap: () => print("Tapped"),
  onDoubleTap: () => print("Double Tapped"),
  child: Container(color: Colors.blue, width: 50, height: 50),
)
```

## 11. What is the difference between `GestureDetector` and `InkWell`?
- **`GestureDetector`**: Detects gestures with no visual touch effect.
- **`InkWell`**: Detects gestures **and** shows a Material ripple effect when tapped (must be placed inside a `Material` widget).

## 12. What is `Dismissible`?
`Dismissible` lets users swipe a widget horizontally or vertically to remove it (commonly used for "Swipe to Delete" in lists).

```dart
Dismissible(
  key: Key(item.id),
  onDismissed: (direction) => deleteItem(item),
  background: Container(color: Colors.red),
  child: ListTile(title: Text(item.name)),
)
```

## 13. How does Flutter handle scrolling?
Flutter uses scrollable widgets like `ListView`, `GridView`, and `SingleChildScrollView`.
- You can attach a `ScrollController` to read the scroll position or scroll programmatically.

## 14. What is a `Sliver`?
A `Sliver` is a portion of a scrollable area used inside a `CustomScrollView`.
- Unlike `Column` (which builds everything at once), slivers build lazily as you scroll.
- They power advanced scroll effects like collapsing headers (`SliverAppBar`).

## 15. What is `Lottie`?
`Lottie` is a popular package that renders Adobe After Effects animations exported as JSON files natively in Flutter.

```dart
Lottie.asset('assets/animation.json')
```

## 16. What is `Rive` (formerly Flare)?
`Rive` is a real-time interactive animation tool built with great Flutter support.
- Unlike Lottie, Rive supports **State Machines**, so animations can react live to user input (like button presses or cursor tracking).

## 17. How do you create Staggered Animations?
Use one `AnimationController` with multiple `Tween`s that each use an `Interval` curve.
- Each `Interval` runs during a slice of the total time (for example, `0.0` to `0.5` for fade, `0.5` to `1.0` for slide).

## 18. What is `AnimatedList`?
`AnimatedList` is a list widget that automatically animates items when they are inserted or removed, instead of making them snap in or out.

## 19. How do you capture a screenshot of a Widget programmatically?
1. Wrap the widget in a `RepaintBoundary` with a `GlobalKey`.
2. Use the key to get its `RenderRepaintBoundary`.
3. Call `toImage()` and convert the result to PNG bytes.

## 20. What is `Transform`?
`Transform` applies visual 2D or 3D changes (like rotate, scale, or move) to its child right before painting it.

```dart
Transform.rotate(
  angle: 3.14 / 4, // 45 degrees
  child: Icon(Icons.arrow_upward),
)
```
