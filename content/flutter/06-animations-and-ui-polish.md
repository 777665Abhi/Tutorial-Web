---
title: "Module 6: Animations & UI Polish"
description: "Implicit animations, AnimationController and explicit animations, staggered sequences, Hero transitions, and CustomPainter with the Canvas API."
---

Animation in Flutter is not a special subsystem bolted on the side. An animation is just a value that changes every frame, and a widget that rebuilds with it. Once you see it that way, the API stops looking like a grab bag and starts looking like a hierarchy: implicit animations for the common 90%, explicit controllers when you need to own the timeline, and `CustomPainter` when no widget will do.

---

## Part 1: Implicit Animations

### 6.1 The `Animated*` Family

**What.** Implicitly animated widgets take a target value and a duration. When the value changes, they interpolate from the old one to the new one automatically. No controller, no `dispose`, no `setState` per frame.

**When.** Whenever a property changes in response to state and you want it to move rather than jump. This should be your default — reaching for an `AnimationController` to fade a widget is over-engineering.

```dart
class ExpandableCard extends StatefulWidget {
  const ExpandableCard({super.key, required this.order});

  final Order order;

  @override
  State<ExpandableCard> createState() => _ExpandableCardState();
}

class _ExpandableCardState extends State<ExpandableCard> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return GestureDetector(
      onTap: () => setState(() => _expanded = !_expanded),
      child: AnimatedContainer(
        // Every property below animates when it changes. No controller needed.
        duration: const Duration(milliseconds: 250),
        // The curve is what separates "animated" from "well animated".
        // easeOutCubic decelerates into place and feels natural for expansion.
        curve: Curves.easeOutCubic,
        padding: EdgeInsets.all(_expanded ? 24 : 16),
        decoration: BoxDecoration(
          color: _expanded ? theme.colorScheme.surfaceContainerHigh
                           : theme.colorScheme.surface,
          borderRadius: BorderRadius.circular(_expanded ? 20 : 12),
          boxShadow: [
            BoxShadow(
              blurRadius: _expanded ? 16 : 4,
              color: Colors.black.withValues(alpha: _expanded ? 0.15 : 0.05),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.order.id, style: theme.textTheme.titleMedium),

            // AnimatedSize smoothly animates the SIZE CHANGE caused by
            // a child appearing or disappearing.
            AnimatedSize(
              duration: const Duration(milliseconds: 250),
              curve: Curves.easeOutCubic,
              alignment: Alignment.topCenter,
              child: _expanded
                  ? OrderBreakdown(order: widget.order)
                  : const SizedBox(width: double.infinity),
            ),
          ],
        ),
      ),
    );
  }
}
```

**The rest of the family, and what each is for:**

- `AnimatedOpacity` — fade in or out. Note it keeps the child in the tree and laid out at opacity 0; use `Visibility` or a conditional if you need it gone.
- `AnimatedAlign`, `AnimatedPadding`, `AnimatedPositioned` — single-property versions, cheaper than `AnimatedContainer` when you only need one.
- `AnimatedSwitcher` — cross-fades between two *different* children.
- `AnimatedDefaultTextStyle` — animates text style changes.
- `TweenAnimationBuilder` — the escape hatch: animate **any** value, including your own types, without a controller.

```dart
/// AnimatedSwitcher: the child must have a DIFFERENT KEY for the switch
/// to be detected. Same key means "same widget, updated" — no transition.
AnimatedSwitcher(
  duration: const Duration(milliseconds: 300),
  transitionBuilder: (child, animation) => FadeTransition(
    opacity: animation,
    child: ScaleTransition(scale: animation, child: child),
  ),
  child: isLoading
      ? const CircularProgressIndicator(key: ValueKey('loading'))
      : Text('Done', key: const ValueKey('done')),
)

/// TweenAnimationBuilder: animate a count-up, a colour, anything.
/// Changing the `end` value animates from the CURRENT value to the new one.
TweenAnimationBuilder<double>(
  tween: Tween(begin: 0, end: order.total.asDouble),
  duration: const Duration(milliseconds: 600),
  curve: Curves.easeOut,
  builder: (context, value, _) => Text('₹${value.toStringAsFixed(2)}'),
)
```

#### Pitfalls and best practices

- **`AnimatedContainer` does nothing on the first build.** It animates *changes*. If you want an entrance animation, either start from a different state and change it in a post-frame callback, or use `TweenAnimationBuilder`, which runs on mount.
- **Pass the non-animating subtree through the `child` parameter.** Builders like `TweenAnimationBuilder` and `AnimatedBuilder` give you a `child` argument built **once** and handed to every frame. Putting an expensive subtree inside the builder body rebuilds it 60 times a second instead.
- **Animating `Opacity` in a list is expensive.** It forces a save layer each frame. Prefer `FadeTransition` (which the framework optimises) or animate a colour's alpha instead.

---

## Part 2: Explicit Animations

### 6.2 `AnimationController` — Owning the Timeline

**What.** An `AnimationController` is a `ValueNotifier<double>` driven by the vsync ticker, producing values from 0.0 to 1.0 once per frame.

**When.** When you need control the implicit widgets cannot give you: looping, reversing, staggering several properties on one timeline, reacting to gesture velocity, or reading the animation value in logic rather than just passing it to a widget.

```dart
class PulsingBadge extends StatefulWidget {
  const PulsingBadge({super.key, required this.count});

  final int count;

  @override
  State<PulsingBadge> createState() => _PulsingBadgeState();
}

/// SingleTickerProviderStateMixin supplies the `vsync`, which ties the
/// controller to the screen's refresh and — critically — PAUSES it when
/// the widget is offscreen, so it burns no battery in a background route.
/// Use TickerProviderStateMixin (no "Single") for more than one controller.
class _PulsingBadgeState extends State<PulsingBadge>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 400),
  );

  // A Tween maps the controller's 0→1 into the range you actually want.
  // CurvedAnimation applies easing. Build these ONCE, in initState —
  // creating them in `build` allocates on every frame.
  late final Animation<double> _scale = Tween<double>(begin: 1.0, end: 1.3)
      .animate(CurvedAnimation(parent: _controller, curve: Curves.elasticOut));

  @override
  void didUpdateWidget(PulsingBadge oldWidget) {
    super.didUpdateWidget(oldWidget);
    // React to a prop change: pulse whenever the count increases.
    if (widget.count > oldWidget.count) {
      _controller.forward(from: 0).then((_) => _controller.reverse());
    }
  }

  @override
  void dispose() {
    _controller.dispose();   // NOT optional: an undisposed ticker leaks
    super.dispose();         // and throws in debug mode on hot reload
  }

  @override
  Widget build(BuildContext context) {
    // ScaleTransition is a pre-built, optimised AnimatedBuilder.
    // Prefer the *Transition widgets over hand-rolled builders where one exists.
    return ScaleTransition(
      scale: _scale,
      child: Badge(label: Text('${widget.count}')),
    );
  }
}
```

### 6.3 `AnimatedBuilder` and Staggered Sequences

`AnimatedBuilder` rebuilds only its builder closure when the animation ticks, leaving the rest of the tree untouched. **`Interval`** lets several animations share one controller but run during different slices of it — that is all a "staggered animation" is.

```dart
class StaggeredOrderCard extends StatefulWidget {
  const StaggeredOrderCard({super.key, required this.child});

  final Widget child;

  @override
  State<StaggeredOrderCard> createState() => _StaggeredOrderCardState();
}

class _StaggeredOrderCardState extends State<StaggeredOrderCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
  )..forward();                      // start immediately on mount

  // Fade runs over the first 50% of the timeline...
  late final Animation<double> _fade = CurvedAnimation(
    parent: _controller,
    curve: const Interval(0.0, 0.5, curve: Curves.easeOut),
  );

  // ...slide over the middle 60%, overlapping with the fade.
  late final Animation<Offset> _slide = Tween<Offset>(
    begin: const Offset(0, 0.15),    // fractions of the child's own size
    end: Offset.zero,
  ).animate(CurvedAnimation(
    parent: _controller,
    curve: const Interval(0.2, 0.8, curve: Curves.easeOutCubic),
  ));

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _fade,
      child: SlideTransition(
        position: _slide,
        // `child` is built ONCE and passed through every frame.
        child: widget.child,
      ),
    );
  }
}
```

### 6.4 `Hero` — Shared Element Transitions

```dart
// On the list screen:
Hero(
  tag: 'order-${order.id}',       // the tag must MATCH and be unique per screen
  child: OrderThumbnail(order: order),
)

// On the detail screen — same tag, different size and position.
// Flutter interpolates between the two automatically during the route change.
Hero(
  tag: 'order-${order.id}',
  // Text and Material widgets can flicker mid-flight because their
  // constraints change; flightShuttleBuilder lets you control what flies.
  flightShuttleBuilder: (_, animation, __, ___, ____) =>
      OrderThumbnail(order: order),
  child: OrderHeaderImage(order: order),
)
```

#### Pitfalls and best practices

- **Always `dispose` an `AnimationController`.** An undisposed ticker keeps firing, holds the whole `State` alive, and throws a loud "A TickerProvider was disposed with an active Ticker" in debug.
- **Build `Tween`s and `CurvedAnimation`s in `initState`, never in `build`.** In `build` you allocate a new object every frame and lose the animation's continuity.
- **Use the pre-built `*Transition` widgets** (`FadeTransition`, `SlideTransition`, `ScaleTransition`, `RotationTransition`) over `AnimatedBuilder` where one exists — they skip the rebuild entirely and only repaint.
- **Two `Hero`s with the same tag on one screen throws.** Interpolate the tag with a unique id, and remember that a tag present in a list *and* its detail route is exactly one per screen, which is correct.
- **Respect `MediaQuery.of(context).disableAnimations`.** Users who enable reduced motion are asking you not to move things; honour it by shortening durations to zero.

---

## Part 3: Custom Painting

### 6.5 `CustomPainter` and the Canvas API

**What.** `CustomPaint` hands you a `Canvas` and a `Size`. You draw directly — paths, arcs, gradients, text — below the widget layer entirely.

**When.** Charts, progress rings, signatures, waveforms, custom backgrounds, anything where composing widgets would mean hundreds of them or simply cannot express the shape.

```dart
/// A circular progress ring with a gradient sweep.
class ProgressRingPainter extends CustomPainter {
  ProgressRingPainter({
    required this.progress,
    required this.trackColor,
    required this.gradient,
    this.strokeWidth = 12,
  });

  final double progress;    // 0.0 to 1.0
  final Color trackColor;
  final Gradient gradient;
  final double strokeWidth;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    // Inset by half the stroke so the ring is not clipped at the edges —
    // strokes are drawn centred on the path.
    final radius = (size.shortestSide - strokeWidth) / 2;
    final rect = Rect.fromCircle(center: center, radius: radius);

    final trackPaint = Paint()
      ..color = trackColor
      ..style = PaintingStyle.stroke     // outline, not filled
      ..strokeWidth = strokeWidth;

    final progressPaint = Paint()
      // A shader is how you get a gradient on a stroke.
      ..shader = gradient.createShader(rect)
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;     // rounded ends read as "modern"

    canvas.drawCircle(center, radius, trackPaint);

    // Angles are in RADIANS and start at 3 o'clock, so rotate back
    // by a quarter turn to start the arc at the top.
    const startAngle = -math.pi / 2;
    final sweepAngle = 2 * math.pi * progress.clamp(0.0, 1.0);

    canvas.drawArc(rect, startAngle, sweepAngle, false, progressPaint);
  }

  /// Called on every rebuild. Return false and Flutter SKIPS repainting.
  /// Getting this wrong — returning `true` always — repaints every frame
  /// and is the most common CustomPainter performance bug.
  @override
  bool shouldRepaint(ProgressRingPainter oldDelegate) =>
      oldDelegate.progress != progress ||
      oldDelegate.trackColor != trackColor ||
      oldDelegate.strokeWidth != strokeWidth;
}

class ProgressRing extends StatelessWidget {
  const ProgressRing({super.key, required this.progress});

  final double progress;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return RepaintBoundary(
      // Isolates this painter onto its own compositor layer, so repainting
      // the ring does not repaint the rest of the screen — and vice versa.
      child: CustomPaint(
        size: const Size.square(120),
        painter: ProgressRingPainter(
          progress: progress,
          trackColor: scheme.surfaceContainerHighest,
          gradient: LinearGradient(colors: [scheme.primary, scheme.tertiary]),
        ),
      ),
    );
  }
}
```

**Animating a painter** is the natural combination of the two halves of this module — pass an `Animation` to the painter via `repaint`, and it repaints without any widget rebuilding at all:

```dart
class AnimatedRingPainter extends CustomPainter {
  AnimatedRingPainter({required this.animation})
      // Passing the animation as `repaint` means the painter listens to it
      // DIRECTLY. No AnimatedBuilder, no widget rebuild — just a repaint.
      : super(repaint: animation);

  final Animation<double> animation;

  @override
  void paint(Canvas canvas, Size size) {
    final progress = animation.value;
    // ...draw using `progress`
  }

  @override
  bool shouldRepaint(AnimatedRingPainter oldDelegate) => false;
}
```

**The Canvas primitives worth knowing:**

```dart
canvas.drawPath(path, paint);              // arbitrary shapes via Path
canvas.drawRRect(rrect, paint);            // rounded rectangles
canvas.save();                             // push the transform state
canvas.translate(dx, dy);
canvas.rotate(radians);
canvas.restore();                          // pop — ALWAYS pair with save
canvas.clipPath(path);                     // constrain subsequent drawing

// Text requires TextPainter — Canvas has no drawText.
final tp = TextPainter(
  text: const TextSpan(text: '72%', style: TextStyle(fontSize: 24)),
  textDirection: TextDirection.ltr,
)..layout();                               // layout() before painting
tp.paint(canvas, center - Offset(tp.width / 2, tp.height / 2));
```

#### Pitfalls and best practices

- **`shouldRepaint` returning `true` unconditionally repaints every frame.** Compare the fields that actually affect the drawing — this is the single biggest `CustomPainter` performance lever.
- **Wrap custom painters in a `RepaintBoundary`.** Without one, an animating painter dirties its parent's layer and forces unrelated widgets to repaint with it.
- **Create `Paint` objects outside the paint loop where you can.** They are cheap but not free, and in a painter running at 120 fps the allocations add up.
- **Every `save()` needs a `restore()`.** An unbalanced stack corrupts the transform for everything drawn afterwards, and the symptom (content drawn in the wrong place much later) is miserable to trace.
- **Angles are radians, and 0 is at 3 o'clock.** Almost every arc bug is one of those two facts.

---

## Module 6 Recap

- **Implicit animations are the default.** `AnimatedContainer`, `AnimatedSwitcher`, `TweenAnimationBuilder` — no controller, no lifecycle, no leak.
- **Reach for `AnimationController` when you need the timeline itself:** looping, reversing, staggering with `Interval`, or gesture-driven motion.
- **Build tweens in `initState`, dispose controllers, and pass static subtrees through `child`.**
- **Prefer `*Transition` widgets over `AnimatedBuilder`** — they repaint instead of rebuilding.
- **`CustomPainter` when widgets cannot express the shape** — and `shouldRepaint` plus `RepaintBoundary` are what keep it fast.

**Next up — Module 7: Testing, Optimization & Deployment**, where everything built so far gets proven and shipped.
