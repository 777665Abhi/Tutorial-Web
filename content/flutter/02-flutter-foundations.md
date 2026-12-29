---
title: "Module 2: Flutter Foundations & Architecture"
description: "Build your first screens with widgets and layout, then learn how Flutter actually renders them — the widget tree, BuildContext, keys and constraints."
---

In Flutter, everything you see is a widget. A button is a widget, so is padding, so is the whole screen. You build a UI by nesting widgets inside each other.

This module teaches you to build real layouts first, then explains the machinery underneath — because the machinery only makes sense once you have something to apply it to.

**How this module is organised:**

- **Part 1 is for beginners.** Widgets, your first screen, and arranging things.
- **Part 2 is intermediate.** Layout rules, lists, interaction and `setState`.
- **Part 3 is advanced.** The three trees, `BuildContext`, keys and slivers.

---

## Part 1 — Beginner: Your First Screens

### 2.1 What a Widget Is

A widget is a description of part of your UI. It is not the thing on screen — it is a **recipe** for it. Flutter reads your widgets and produces pixels.

Widgets are immutable. You never change a widget; you build a new one.

```dart
import 'package:flutter/material.dart';

void main() => runApp(const MyApp());

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Orders',
      theme: ThemeData(colorSchemeSeed: Colors.blue),
      home: const HomeScreen(),
    );
  }
}

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Orders')),
      body: const Center(child: Text('Hello, Flutter')),
    );
  }
}
```

That is a complete app. A few things to notice:

- `build()` returns a widget. It is called whenever Flutter needs to redraw this part of the UI.
- `Scaffold` gives you the standard screen structure — app bar, body, floating button.
- Constructors are `const` wherever possible, which lets Flutter skip rebuilding them.

### 2.2 Stateless vs Stateful

There are two kinds of widget you will write.

A **`StatelessWidget`** has no changing data. Give it the same inputs and it always looks the same:

```dart
class OrderTile extends StatelessWidget {
  const OrderTile({super.key, required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      title: Text(title),
      subtitle: Text(subtitle),
    );
  }
}
```

A **`StatefulWidget`** holds data that changes over time. It comes in two pieces: the widget itself, and a `State` object that survives rebuilds.

```dart
class Counter extends StatefulWidget {
  const Counter({super.key});

  @override
  State<Counter> createState() => _CounterState();
}

class _CounterState extends State<Counter> {
  int _count = 0;      // this survives rebuilds

  void _increment() {
    // setState tells Flutter the data changed, so rebuild this widget.
    setState(() {
      _count++;
    });
  }

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: _increment,
      child: Text('Tapped $_count times'),
    );
  }
}
```

**The rule:** if the widget needs to remember something that changes, it is stateful. Otherwise keep it stateless — stateless widgets are cheaper and easier to reason about.

### 2.3 Arranging Things

Three widgets handle most layouts:

- **`Column`** stacks children vertically.
- **`Row`** places children horizontally.
- **`Stack`** layers children on top of each other.

```dart
Column(
  // How children are spread along the main axis (vertical here).
  mainAxisAlignment: MainAxisAlignment.center,
  // How they line up on the cross axis (horizontal here).
  crossAxisAlignment: CrossAxisAlignment.start,
  children: const [
    Text('Order #1234'),
    Text('Shipped'),
  ],
)
```

For a `Row`, the axes swap: main is horizontal, cross is vertical. That one fact removes most early layout confusion.

`Expanded` and `Flexible` share leftover space:

```dart
Row(
  children: [
    // Takes two thirds of the remaining width.
    Expanded(flex: 2, child: Text(order.title)),
    Expanded(flex: 1, child: Text(order.status)),
  ],
)
```

Spacing and decoration:

```dart
Padding(
  padding: const EdgeInsets.all(16),
  child: Container(
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      boxShadow: const [BoxShadow(blurRadius: 4, color: Colors.black12)],
    ),
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    child: const Text('Order details'),
  ),
)
```

`SizedBox` is the cheapest way to add a gap:

```dart
Column(
  children: const [
    Text('Title'),
    SizedBox(height: 8),      // a gap, with no decoration overhead
    Text('Subtitle'),
  ],
)
```

#### Common mistakes

- **Reaching for `Container` by default.** If you only need padding, use `Padding`. If you only need a size, use `SizedBox`. `Container` is a convenience wrapper around several widgets, and naming the one you need makes the intent obvious.
- **Forgetting `const`.** Every widget that can be `const` should be. Turn on the `prefer_const_constructors` lint so the analyser catches the ones you miss.

### 2.4 Lists

For a handful of items, a `Column` inside a `SingleChildScrollView` is fine. For a real list, use `ListView.builder` — it only builds the items currently on screen.

```dart
ListView.builder(
  itemCount: orders.length,
  itemBuilder: (context, index) {
    final order = orders[index];
    return OrderTile(
      title: order.id,
      subtitle: order.status.label,
    );
  },
)
```

With separators between items:

```dart
ListView.separated(
  itemCount: orders.length,
  separatorBuilder: (context, index) => const Divider(height: 1),
  itemBuilder: (context, index) => OrderTile(/* ... */),
)
```

#### Common mistakes

- **Using `ListView(children: [...])` for long lists.** That constructor builds every child immediately, including the thousands off screen. `.builder` is lazy. Use it by default.
- **Nesting a `ListView` inside a `Column` without a height.** The list wants infinite height and the column refuses to give it, producing an unbounded-constraints error. Wrap the list in `Expanded`, or use the slivers described in Part 3.

---

## Part 2 — Intermediate: Layout, Input and State

### 2.5 How Layout Actually Works

Flutter's layout has one rule, and once you know it, "why is my widget the wrong size" stops being a mystery:

> **Constraints go down. Sizes go up. The parent sets the position.**

Each parent tells its child the minimum and maximum size it may be. The child picks a size within that range and reports back. The parent then places it.

The consequence that surprises everyone: **a child cannot decide its own size in isolation.** If you give a `Container` a width of 200 but its parent forces it to be exactly 100 wide, it will be 100 wide.

```dart
// The Center relaxes the constraints, so the Container gets its wish.
Center(
  child: Container(width: 200, height: 200, color: Colors.blue),
)

// Here the SizedBox forces an exact size, so width: 200 is ignored.
SizedBox(
  width: 100,
  child: Container(width: 200, height: 200, color: Colors.blue),
)
```

Two errors follow directly from this rule:

- **"Unbounded constraints"** — a widget that wants infinite space is inside something that offers infinite space, so no size can be chosen. Typical cause: a `ListView` inside a `Column`. Fix it with `Expanded`.
- **"RenderFlex overflowed"** — children asked for more space than the parent has. Fix it by making a child `Expanded`, wrapping in `Flexible`, or making the area scrollable.

`LayoutBuilder` lets you read the constraints and react to them, which is the basis of responsive layouts:

```dart
LayoutBuilder(
  builder: (context, constraints) {
    if (constraints.maxWidth > 600) {
      return const WideLayout();
    }
    return const NarrowLayout();
  },
)
```

### 2.6 Handling Input

For taps on arbitrary widgets, there are two choices:

```dart
// GestureDetector: detects gestures, draws nothing.
GestureDetector(
  onTap: () => print('tapped'),
  child: const Text('Tap me'),
)

// InkWell: same, plus the Material ripple animation.
InkWell(
  onTap: () => print('tapped'),
  child: const Padding(
    padding: EdgeInsets.all(12),
    child: Text('Tap me'),
  ),
)
```

Prefer `InkWell` inside a Material app, because users expect the visual feedback. If the ripple does not appear, the widget is not sitting on a `Material` surface — wrap it in one.

Text input needs a controller, and the controller needs disposing:

```dart
class _SearchFieldState extends State<SearchField> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();      // forgetting this leaks memory
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: _controller,
      decoration: const InputDecoration(labelText: 'Search orders'),
      onChanged: (value) => context.read<SearchModel>().query(value),
    );
  }
}
```

### 2.7 What setState Actually Does

`setState` does two things, and only two:

1. Runs the function you pass it, synchronously.
2. Marks this widget as needing a rebuild.

Flutter then rebuilds it on the next frame. It does **not** rebuild immediately, and it does **not** rebuild the whole app — only this widget's subtree.

```dart
// Fine: mutate, then rebuild.
setState(() {
  _count++;
});

// Also fine, and clearer: mutate outside, call setState with an empty body.
_count++;
setState(() {});
```

#### Common mistakes

- **Calling `setState` after the widget is disposed.** Common after an `await`. Guard it:

```dart
Future<void> _refresh() async {
  final orders = await repository.fetchOrders();
  if (!mounted) return;         // the user navigated away
  setState(() => _orders = orders);
}
```

- **Calling `setState` during `build`.** It throws. If you need to react to a change, do it in `initState`, `didUpdateWidget` or a callback — never in `build`.
- **Putting state too high in the tree.** Calling `setState` on a top-level widget rebuilds everything below it. Push state down to the smallest widget that needs it, or use the state management from Module 3.

### 2.8 Ephemeral State vs App State

Two kinds of state, and mixing them up causes most architecture problems:

- **Ephemeral (UI) state** belongs to one widget and nothing else cares — whether a checkbox is ticked, the current page of a `PageView`, whether a panel is expanded. `setState` is the correct tool. Do not reach for a state management library for this.
- **App state** is shared across screens and outlives any one widget — the signed-in user, the contents of a cart, cached orders. This needs something more, which is Module 3.

If you are unsure: ask whether another screen would ever need to read it. If yes, it is app state.

---

## Part 3 — Advanced: How Flutter Renders

Everything above will get you a working app. This part explains what is happening underneath, which is what you need when behaviour surprises you.

### 2.9 The Three Trees

Flutter maintains three parallel trees:

- **Widget tree** — your configuration. Immutable, thrown away and rebuilt constantly. Cheap.
- **Element tree** — the long-lived bookkeeping. One element per widget position, holding the state and the link between the other two trees.
- **Render tree** — the objects that actually measure, position and paint. Expensive.

When you call `setState`, Flutter rebuilds the **widget** tree for that subtree, then walks the element tree comparing old widget to new. For each position it asks `Widget.canUpdate(old, new)`, which returns true when the **runtime type and key both match**.

- If true, the element is **reused** and its render object is just updated. Fast.
- If false, the old element and its state are **destroyed** and a new one created. Slow, and the state is lost.

This single mechanism explains why rebuilding widgets constantly is cheap, and why state sometimes vanishes unexpectedly.

### 2.10 BuildContext

`BuildContext` is the element. That is the whole secret.

When you write `Theme.of(context)`, you are asking that element to walk **up** the tree looking for the nearest `Theme` ancestor.

Two consequences follow:

```dart
// BROKEN: this context is the build method's own context, which sits
// ABOVE the Scaffold. There is no Scaffold ancestor, so this throws.
@override
Widget build(BuildContext context) {
  return Scaffold(
    body: TextButton(
      onPressed: () => ScaffoldMessenger.of(context).showSnackBar(/* ... */),
      child: const Text('Show'),
    ),
  );
}
```

The fix is to get a context from *below* the `Scaffold`, usually by extracting a child widget — which is the cleaner solution anyway — or with a `Builder`:

```dart
Scaffold(
  body: Builder(
    builder: (innerContext) => TextButton(
      // innerContext sits below the Scaffold, so the lookup succeeds.
      onPressed: () =>
          ScaffoldMessenger.of(innerContext).showSnackBar(/* ... */),
      child: const Text('Show'),
    ),
  ),
)
```

**Do not use a context after an `await`** without checking `mounted`. The element may have been unmounted while you waited.

### 2.11 Keys

A key tells Flutter which widget is which when the list of children changes. Without one, Flutter matches children by position and type.

That matters in exactly one situation: **reordering or removing items from a list of stateful widgets.**

```dart
// BROKEN: removing the first item leaves the state attached to the
// wrong row, because matching is by position.
Column(children: orders.map((o) => OrderTile(order: o)).toList())

// CORRECT: the key follows the data, so state follows it too.
Column(
  children: orders
      .map((o) => OrderTile(key: ValueKey(o.id), order: o))
      .toList(),
)
```

The key types:

- **`ValueKey`** — identity from a value, usually an id. The common case.
- **`ObjectKey`** — identity from the object itself.
- **`UniqueKey`** — a fresh identity every build, which *forces* a rebuild. Use rarely and deliberately.
- **`GlobalKey`** — access state from anywhere in the app. Expensive; mostly for `Form` validation.

**If your widgets are stateless, you almost certainly do not need keys.** Adding them everywhere is cargo cult.

### 2.12 Slivers

A sliver is a scrollable area that knows how to lazily build itself. `ListView` is a convenience wrapper around one.

Use slivers directly when a single scroll view must contain several different sections — a collapsing header, then a grid, then a list:

```dart
CustomScrollView(
  slivers: [
    SliverAppBar(
      expandedHeight: 200,
      pinned: true,
      flexibleSpace: const FlexibleSpaceBar(title: Text('Orders')),
    ),
    SliverList(
      delegate: SliverChildBuilderDelegate(
        (context, index) => OrderTile(order: orders[index]),
        childCount: orders.length,
      ),
    ),
    const SliverToBoxAdapter(child: Divider()),
  ],
)
```

This is the correct fix for "a `ListView` inside a `Column`" — one `CustomScrollView` with several slivers, rather than nested scroll views fighting each other.

#### Common mistakes

- **Nesting scrollable widgets.** Two scroll views in the same direction confuses both the layout and the user. Use one `CustomScrollView`.
- **`shrinkWrap: true` as a fix.** It makes the inner list measure all its children immediately, defeating the laziness that made `ListView.builder` worth using. It is acceptable for a handful of items and a performance bug for a long list.

---

## Module 2 Recap

**The basics:**

- Widgets are immutable descriptions. You build new ones rather than mutating.
- `StatelessWidget` when nothing changes, `StatefulWidget` when it does.
- `Column`, `Row` and `Stack` for layout; `Expanded` to share space.
- `ListView.builder` for any list that is not trivially short.

**Layout and state:**

- Constraints go down, sizes go up, the parent positions.
- Overflow and unbounded errors both come from that rule.
- `setState` marks for rebuild on the next frame; guard it with `mounted`.
- Ephemeral state uses `setState`; app state needs Module 3.

**Under the hood:**

- Widget, element and render trees; `canUpdate` matches on type and key.
- `BuildContext` is the element, and lookups walk upward.
- Keys matter when reordering stateful children, and rarely otherwise.
- Slivers compose multiple scrolling sections into one scroll view.

**Next up — Module 3: Advanced State Management**, where app state gets a proper home.
