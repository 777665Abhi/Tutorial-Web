---
title: "Module 6: Animations & UI Polish"
description: "Start with one-line implicit animations, move to AnimationController and Hero transitions, then draw custom graphics with CustomPainter."
---

Animation is what separates an app that works from an app that feels good. Flutter makes the easy cases genuinely easy — often a single widget — and gives you full control when you need it.

**How this module is organised:**

- **Part 1 is for beginners.** Implicit animations, which need no setup at all.
- **Part 2 is intermediate.** `AnimationController` for animations you drive yourself, and `Hero` transitions.
- **Part 3 is advanced.** Staggered sequences and custom painting.

---

## Part 1 — Beginner: Implicit Animations

### 6.1 The Animated Widgets

An **implicit animation** is one you get for free: change a value, and the widget animates to the new one. There is no controller and nothing to dispose.

```dart
class ExpandingCard extends StatefulWidget {
  const ExpandingCard({super.key});

  @override
  State<ExpandingCard> createState() => _ExpandingCardState();
}

class _ExpandingCardState extends State<ExpandingCard> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => setState(() => _expanded = !_expanded),
      child: AnimatedContainer(
        // Change any of these values and the widget glides to the new one.
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
        height: _expanded ? 300 : 120,
        decoration: BoxDecoration(
          color: _expanded ? Colors.blue.shade50 : Colors.white,
          borderRadius: BorderRadius.circular(_expanded ? 24 : 12),
        ),
        child: const Text('Tap me'),
      ),
    );
  }
}
```

That is the whole pattern. The family includes:

- **`AnimatedContainer`** — size, colour, padding, decoration
- **`AnimatedOpacity`** — fading in and out
- **`AnimatedPositioned`** — moving within a `Stack`
- **`AnimatedAlign`** — changing alignment
- **`AnimatedSwitcher`** — swapping one child for another
- **`AnimatedDefaultTextStyle`** — animating text appearance
- **`TweenAnimationBuilder`** — animating any value you like

```dart
// Fade between two widgets whenever the child changes.
AnimatedSwitcher(
  duration: const Duration(milliseconds: 250),
  child: isLoading
      // The key is what tells AnimatedSwitcher the child CHANGED.
      // Without distinct keys it sees the same widget type and does nothing.
      ? const CircularProgressIndicator(key: ValueKey('loading'))
      : OrderList(key: const ValueKey('list'), orders: orders),
)
```

`TweenAnimationBuilder` animates anything, including values with no dedicated widget:

```dart
TweenAnimationBuilder<double>(
  tween: Tween(begin: 0, end: progress),
  duration: const Duration(milliseconds: 400),
  builder: (context, value, child) => LinearProgressIndicator(value: value),
)
```

### 6.2 Curves

A curve controls how the animation accelerates. The default, `Curves.linear`, looks mechanical. Use something else:

- `Curves.easeInOut` — the sensible default for most things
- `Curves.easeOut` — good for things entering the screen
- `Curves.easeIn` — good for things leaving
- `Curves.elasticOut` — a bouncy overshoot, for playful UI
- `Curves.fastOutSlowIn` — Material's standard motion curve

#### Common mistakes

- **Animating too slowly.** 200–300ms covers most UI transitions. Anything past 500ms feels sluggish once the novelty wears off.
- **Animating everything.** Motion should direct attention. If everything moves, nothing stands out and the app feels unsettled.
- **Forgetting keys in `AnimatedSwitcher`.** Without distinct keys it cannot tell the children apart, and no transition happens.

---

## Part 2 — Intermediate: Explicit Animations

### 6.3 AnimationController

When you need to start, stop, reverse or repeat an animation yourself, you own the timeline with an `AnimationController`.

```dart
class PulsingIcon extends StatefulWidget {
  const PulsingIcon({super.key});

  @override
  State<PulsingIcon> createState() => _PulsingIconState();
}

// SingleTickerProviderStateMixin supplies the "vsync", which ties the
// animation to the screen refresh and pauses it when off screen.
class _PulsingIconState extends State<PulsingIcon>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    duration: const Duration(milliseconds: 800),
    vsync: this,
  )..repeat(reverse: true);

  // A Tween maps the controller's 0-to-1 progress onto real values.
  late final Animation<double> _scale = Tween<double>(
    begin: 1.0,
    end: 1.2,
  ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));

  @override
  void dispose() {
    _controller.dispose();   // ALWAYS: a live controller leaks the screen
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ScaleTransition(
      scale: _scale,
      child: const Icon(Icons.favorite, color: Colors.red),
    );
  }
}
```

The controller runs from 0.0 to 1.0. A `Tween` maps that onto whatever you actually want — a size, a colour, an offset.

Driving it:

```dart
_controller.forward();      // play to the end
_controller.reverse();      // play backwards
_controller.repeat();       // loop
_controller.stop();
_controller.value = 0.5;    // jump to a position, for drag-driven animation
```

Use multiple controllers with `TickerProviderStateMixin` instead of the `Single` version.

#### Common mistakes

- **Not disposing the controller.** It keeps ticking forever and holds the whole `State` in memory. This is the most common Flutter memory leak after stream subscriptions.
- **Using `setState` to animate.** That rebuilds the entire widget 60 times a second. Use a transition widget or `AnimatedBuilder`, which rebuild only what moves.

### 6.4 AnimatedBuilder

The transition widgets — `ScaleTransition`, `FadeTransition`, `SlideTransition` — cover the common cases. For anything else, `AnimatedBuilder` rebuilds only its builder:

```dart
AnimatedBuilder(
  animation: _controller,
  // The child is built ONCE and passed in, so expensive subtrees are
  // not rebuilt on every frame. This is the key optimisation.
  child: const ExpensiveOrderCard(),
  builder: (context, child) {
    return Transform.rotate(
      angle: _controller.value * 2 * math.pi,
      child: child,
    );
  },
)
```

Passing the static part as `child` is what makes this cheap. Build it inside the builder instead and you rebuild it every frame.

### 6.5 Hero Transitions

A `Hero` animates a widget between two screens, so an item appears to fly into its detail view.

```dart
// On the list screen:
Hero(
  tag: 'order-${order.id}',      // must match on both screens
  child: Image.network(order.imageUrl),
)

// On the detail screen:
Hero(
  tag: 'order-${order.id}',      // same tag
  child: Image.network(order.imageUrl),
)
```

Flutter handles the rest. Two rules:

- **Tags must be unique on a screen** and identical across the two. A duplicate tag throws.
- **Wrap text heroes in `Material`.** Text in flight loses its default style otherwise, and flickers.

---

## Part 3 — Advanced: Sequences and Custom Painting

### 6.6 Staggered Animations

To animate several things in sequence from one controller, give each an `Interval` covering part of the timeline:

```dart
class _StaggeredMenuState extends State<StaggeredMenu>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    duration: const Duration(milliseconds: 900),
    vsync: this,
  )..forward();

  // Interval(start, end) maps a SLICE of the controller's 0-1 range.
  // This one runs during the first third.
  late final Animation<double> _first = CurvedAnimation(
    parent: _controller,
    curve: const Interval(0.0, 0.33, curve: Curves.easeOut),
  );

  // The middle third.
  late final Animation<double> _second = CurvedAnimation(
    parent: _controller,
    curve: const Interval(0.33, 0.66, curve: Curves.easeOut),
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        FadeTransition(opacity: _first, child: const MenuItem('Orders')),
        FadeTransition(opacity: _second, child: const MenuItem('Profile')),
      ],
    );
  }
}
```

One controller, several intervals. That keeps the whole sequence in sync and cancellable as a unit.

### 6.7 CustomPainter

When no widget draws what you need — a chart, a progress ring, a signature pad — drop to the canvas.

```dart
class ProgressRingPainter extends CustomPainter {
  ProgressRingPainter({required this.progress, required this.color});

  final double progress;      // 0.0 to 1.0
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = math.min(size.width, size.height) / 2 - 8;

    final track = Paint()
      ..color = color.withValues(alpha: 0.2)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8;

    final fill = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round;

    canvas.drawCircle(center, radius, track);

    // Angles are in radians, and 0 points right — so subtract a quarter
    // turn to start from the top.
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -math.pi / 2,
      progress * 2 * math.pi,
      false,
      fill,
    );
  }

  @override
  bool shouldRepaint(ProgressRingPainter oldDelegate) {
    // Returning true unconditionally repaints every frame, wasting work.
    // Compare only what actually affects the drawing.
    return oldDelegate.progress != progress || oldDelegate.color != color;
  }
}
```

Using it:

```dart
CustomPaint(
  size: const Size(120, 120),
  painter: ProgressRingPainter(progress: 0.7, color: Colors.blue),
)
```

#### Common mistakes

- **`shouldRepaint` returning `true` always.** The painter then redraws on every frame regardless of whether anything changed. Compare the fields that matter.
- **Creating `Paint` objects inside `paint`.** It runs on every frame. Build them once as fields where the values are fixed.
- **Forgetting that canvas angles are radians starting from the right.** Almost every arc bug is a missing `-math.pi / 2`.

### 6.8 RepaintBoundary

When a small part of the screen animates constantly, wrap it in a `RepaintBoundary` so Flutter repaints only that region rather than the layer around it:

```dart
RepaintBoundary(
  child: CustomPaint(painter: ProgressRingPainter(progress: value)),
)
```

Use it deliberately — each boundary costs memory for its own layer. Turn on "Highlight repaints" in DevTools to see which areas are actually redrawing before adding them.

---

## Module 6 Recap

**The basics:**

- Implicit animations need no setup: change a value, the widget glides.
- `AnimatedContainer`, `AnimatedOpacity`, `AnimatedSwitcher`, `TweenAnimationBuilder`.
- 200–300ms and a real curve. Animate to direct attention, not everywhere.

**Taking control:**

- `AnimationController` plus a `vsync` mixin, and always `dispose()` it.
- `Tween` maps 0-to-1 onto real values; transition widgets apply it cheaply.
- `AnimatedBuilder` with a prebuilt `child` keeps expensive subtrees off the frame path.
- `Hero` needs matching unique tags, and `Material` around text.

**Going deeper:**

- `Interval` slices one controller into a staggered sequence.
- `CustomPainter` for custom graphics, with a real `shouldRepaint`.
- `RepaintBoundary` around constantly animating regions, measured first.

**Next up — Module 7: Testing, Optimization & Deployment**, which covers shipping this to real users.
