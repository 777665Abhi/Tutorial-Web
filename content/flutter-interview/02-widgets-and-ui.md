---
title: "Widgets & UI"
description: "Stateless vs Stateful, BuildContext, Layouts, and the Widget tree."
---

## 1. What is a Widget in Flutter?
In Flutter, almost everything is a widget. A widget is an immutable description of part of the UI. Widgets nest inside each other to form a tree.

**A widget is a blueprint, not the actual pixels on screen.** It is a lightweight, immutable configuration object. Flutter reads it, compares it to the previous one, and updates the real rendering objects only when needed.

- **Rebuilding widgets is cheap:** Creating widgets just allocates small Dart objects, which Dart's garbage collector handles very fast. The expensive part is **layout and paint**, and Flutter skips those if nothing meaningful changed.
- **Composition over inheritance:** Instead of one giant class with dozens of options, Flutter gives you small, single-purpose widgets to combine:

```dart
Padding(
  padding: const EdgeInsets.all(16),
  child: Center(
    child: DecoratedBox(
      decoration: BoxDecoration(color: Colors.blue),
      child: const Text('Hello'),
    ),
  ),
)
```

Each widget does one job. (`Container` is just a helper that combines several of these.)

**Main widget categories:**
- **Structural:** `Row`, `Column`, `Stack`, `Scaffold`
- **Styling:** `Padding`, `DecoratedBox`, `Opacity`, `Theme`
- **Layout-affecting:** `Expanded`, `Flexible`, `Align`, `SizedBox`
- **Rendering:** `Text`, `Image`, `Icon`, `CustomPaint`
- **Behavioural / invisible:** `GestureDetector`, `InheritedWidget`, `FutureBuilder`

**Why Flutter draws everything itself:** Unlike frameworks that wrap native OS views, Flutter uses its own rendering engine (Skia/Impeller) to paint every pixel. That means the UI looks identical across platforms and avoids native bridge overhead.

## 2. What is the difference between `StatelessWidget` and `StatefulWidget`?
- **`StatelessWidget`:** Has no mutable state. It only depends on its constructor inputs or inherited data (like `Theme`). Ideal for static UI such as icons or labels.
- **`StatefulWidget`:** Has a companion `State` object that holds mutable data. It can rebuild multiple times when that data changes (e.g., checkboxes, counters, text fields).

```dart
class MyStaticText extends StatelessWidget {
  const MyStaticText({super.key});

  @override
  Widget build(BuildContext context) => const Text('Hello');
}
```

**Important detail:** Both `StatelessWidget` and `StatefulWidget` classes are **immutable**. The difference is that `StatefulWidget` creates a separate `State` object that **is** mutable and survives across rebuilds.

```dart
class Counter extends StatefulWidget {
  const Counter({super.key, required this.step});
  final int step; // Immutable config

  @override
  State<Counter> createState() => _CounterState();
}

class _CounterState extends State<Counter> {
  int _count = 0; // Mutable state that persists

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: () => setState(() => _count += widget.step),
    child: Text('$_count'),
  );
}
```

- **Why the split exists:** Widgets are thrown away and recreated on every rebuild, while `Element`s persist. The `State` object lives on the `Element`, keeping your data safe while `widget.step` gives access to the latest widget config.
- **When to use which:**
  - Use **`StatelessWidget`** when everything comes from constructor parameters or `InheritedWidget`s (`Theme.of`, `MediaQuery.of`).
  - Use **`StatefulWidget`** for local UI state (like an open/closed dropdown) or lifecycle resources (`AnimationController`, `TextEditingController`, `StreamSubscription`).
- **Modern note:** With state management like Riverpod or BLoC, most screens become `StatelessWidget`s (or `ConsumerWidget`s), and `StatefulWidget` is mainly used for local UI state and controllers.

## 3. Explain the Lifecycle of a StatefulWidget.
The main lifecycle methods in order are:
1. `createState()` — creates the `State` object.
2. `initState()` — called once when the widget is inserted into the tree.
3. `didChangeDependencies()` — called right after `initState()` and whenever an `InheritedWidget` dependency changes.
4. `build()` — called to render the UI (runs many times).
5. `didUpdateWidget()` — called when the parent rebuilds and passes a new widget config.
6. `deactivate()` — called when removed from the tree (may be reinserted if moved with a `GlobalKey`).
7. `dispose()` — called once when permanently removed.

**What belongs in each method:**

- **`initState()`:** One-time setup for controllers, listeners, or initial fetches. Call `super.initState()` **first**.
  - *Trap:* Do **not** call `Theme.of(context)` or `MediaQuery.of(context)` here—dependencies aren't ready yet.
- **`didChangeDependencies()`:** Safe place to read `Theme.of(context)` or `MediaQuery.of(context)` and react when they change.
- **`didUpdateWidget(oldWidget)`:** Compare `widget` and `oldWidget` when the parent passes new parameters:

```dart
@override
void didUpdateWidget(MyWidget oldWidget) {
  super.didUpdateWidget(oldWidget);
  if (widget.url != oldWidget.url) {
    _subscription.cancel();
    _subscribe(widget.url);
  }
}
```

- **`build()`:** Must be fast and pure. Never call `setState()` or start network requests here.
- **`dispose()`:** Clean up controllers, focus nodes, and stream subscriptions to prevent memory leaks. Call `super.dispose()` **last**:

```dart
@override
void dispose() {
  _controller.dispose();
  _subscription.cancel();
  _textController.dispose();
  super.dispose(); // super goes LAST in dispose
}
```

- **Async `mounted` guard:** After an `await`, always check `mounted` before calling `setState`:

```dart
final data = await fetch();
if (!mounted) return;
setState(() => _data = data);
```

## 4. What does `setState()` do?
`setState()` tells Flutter that the internal state of a `StatefulWidget` changed, so the framework schedules a `build()` call for the next frame.

```dart
setState(() {
  _counter++;
});
```

- **It is not instant:** It marks the element as "dirty" and schedules a rebuild on the next frame. Calling `setState()` five times in a row still triggers only one rebuild.
- **Keep the callback synchronous and small:** Update your variables inside the callback so it is clear what changed. Never make the callback `async`—if you `await` inside `setState`, it returns immediately and rebuilds with old data.

```dart
// WRONG: rebuilds before fetch() finishes
setState(() async { _data = await fetch(); });

// RIGHT: await first, then call setState synchronously
final data = await fetch();
if (!mounted) return;
setState(() => _data = data);
```

**Common `setState()` errors:**
- **`setState() called after dispose()`:** An async operation finished after the widget left the tree. Fix with `if (!mounted) return;`.
- **`setState() called during build`:** Calling `setState` directly inside `build()`. Defer it with `WidgetsBinding.instance.addPostFrameCallback(...)`.

**Performance tip:** `setState()` rebuilds the **entire** `State` subtree. To keep rebuilds fast:
- Mark unchanging widgets as `const`.
- Push `setState()` down into the smallest possible child widget.
- Use `ValueListenableBuilder`, `AnimatedBuilder`, or a state management package for targeted rebuilds.

## 5. What is `BuildContext`?
`BuildContext` is a handle to a widget's exact location in the widget tree. In fact, **`BuildContext` is the `Element` itself** (exposed through a safe interface).

It is used to look up ancestor widgets (like themes, media info, or navigators) by walking **up** the tree:

```dart
Theme.of(context)        // Nearest Theme ancestor
MediaQuery.of(context)   // Nearest MediaQuery
Navigator.of(context)    // Nearest Navigator
Provider.of<T>(context)  // Nearest Provider<T>
```

Calling `.of(context)` also registers a dependency so your widget automatically rebuilds when that ancestor changes.

**Common mistakes and fixes:**
- **"No Scaffold / Provider found" error:** You used a `context` that sits **above** the `Scaffold` or `Provider` in the tree. Fix it by wrapping the child in a `Builder` (which gives a new inner `context`) or extracting it into its own widget:

```dart
Scaffold(
  body: Builder(
    builder: (innerContext) => ElevatedButton(
      onPressed: () => ScaffoldMessenger.of(innerContext).showSnackBar(
        const SnackBar(content: Text('Hello')),
      ),
      child: const Text('Show'),
    ),
  ),
)
```

- **Using `context` after an `await`:** The widget might be unmounted while waiting. Always check `context.mounted`:

```dart
await Future.delayed(const Duration(seconds: 2));
if (!context.mounted) return;
Navigator.of(context).pop();
```

- **Performance tip:** Prefer granular accessors like `MediaQuery.sizeOf(context)` instead of `MediaQuery.of(context).size` so your widget only rebuilds when the size changes, not when the keyboard opens.

## 6. What is the difference between `mainAxisAlignment` and `crossAxisAlignment`?
In a `Row` or `Column`:
- **Main Axis:** The direction children are laid out (Horizontal for `Row`, Vertical for `Column`).
- **Cross Axis:** The perpendicular direction (Vertical for `Row`, Horizontal for `Column`).

```dart
Row(
  mainAxisAlignment: MainAxisAlignment.spaceBetween,
  crossAxisAlignment: CrossAxisAlignment.center,
  children: [ /* widgets */ ],
)
```

**`MainAxisAlignment` options** (along the main axis):
- `start` (default), `end`, `center`
- `spaceBetween` — first and last items touch the edges; equal gaps between items.
- `spaceAround` — equal space around each item (half-size gaps at the ends).
- `spaceEvenly` — equal gaps everywhere, including the ends.

**`CrossAxisAlignment` options** (along the cross axis):
- `center` (default), `start`, `end`
- `stretch` — stretches children to fill the cross axis.
- `baseline` — aligns text baselines (requires `textBaseline` to be set).

**Two common gotchas:**
- **`mainAxisSize`:** Defaults to `MainAxisSize.max` (takes all available space). If you set `MainAxisSize.min`, the `Row` or `Column` shrinks to fit its children, so `MainAxisAlignment.center` has no extra space to center within.
- **Unbounded height/width error:** Putting `Expanded` or `Flexible` inside a `Column` that is inside a `SingleChildScrollView` throws an unbounded constraints error, because a scrollable has infinite space in its scroll direction. Fix it by giving the `Column` a fixed height (`SizedBox`) or using slivers.
- `Row` and `Column` do not scroll or wrap—use `ListView` to scroll and `Wrap` to wrap onto new lines.

## 7. What is an `InheritedWidget`?
An `InheritedWidget` is a special widget that shares data down the widget tree efficiently. When its data changes, it rebuilds only the descendant widgets that depend on it.

- **Solves prop drilling:** Instead of passing data through 10 intermediate widgets, any descendant can read it directly in **O(1)** time (using a hash map lookup on the `Element`, not a slow tree walk).

```dart
class ThemeConfig extends InheritedWidget {
  const ThemeConfig({super.key, required this.color, required super.child});
  final Color color;

  static ThemeConfig of(BuildContext context) {
    final result = context.dependOnInheritedWidgetOfExactType<ThemeConfig>();
    assert(result != null, 'No ThemeConfig found in context');
    return result!;
  }

  @override
  bool updateShouldNotify(ThemeConfig old) => color != old.color;
}
```

- **`updateShouldNotify`:** Controls efficiency. Return `true` only when the data actually changed; returning `false` skips rebuilding dependents.
- **Two ways to read it:**
  - `dependOnInheritedWidgetOfExactType<T>()` — reads the value **and subscribes** to rebuilds when it changes (used in `build`).
  - `getInheritedWidgetOfExactType<T>()` — reads the value **without subscribing** (useful in `initState` or button callbacks).
- **Where Flutter uses it:** `Theme`, `MediaQuery`, `Navigator`, `Localizations`, `ScaffoldMessenger`, `Provider`, and Riverpod all rely on `InheritedWidget` under the hood.
- **Limitation:** `InheritedWidget` itself is immutable. To update its data, wrap it in a `StatefulWidget` or use `InheritedNotifier` / `InheritedModel`.

## 8. What is a `Scaffold`?
`Scaffold` is the standard Material Design layout structure for a screen. It coordinates the `AppBar`, `body`, `FloatingActionButton`, `Drawer`, `BottomNavigationBar`, and system insets (like the keyboard).

```dart
Scaffold(
  appBar: AppBar(title: const Text('Home')),
  body: const Center(child: Text('Content')),
  floatingActionButton: FloatingActionButton(onPressed: () {}),
  drawer: const AppDrawer(),
  bottomNavigationBar: const NavBar(),
)
```

**Key details to know:**
- **`resizeToAvoidBottomInset`:** Defaults to `true`, which shrinks the `body` when the keyboard opens. If a fixed layout overflows when the keyboard appears, wrap the body in a scrollable or set this to `false`.
- **`ScaffoldMessenger`:** Use `ScaffoldMessenger.of(context).showSnackBar(...)` to show snackbars. Because `ScaffoldMessenger` sits above `Scaffold`, the snackbar stays visible even if you navigate to another screen.
- **One `Scaffold` per screen:** Avoid nesting `Scaffold`s directly, as it causes duplicate app bars and broken drawer gestures.
- **iOS alternative:** `CupertinoPageScaffold` provides the iOS-style layout structure.

## 9. How do you create lists in Flutter?
- For a **small, fixed** number of items, use `Column` or `ListView(children: [...])`.
- For **long or infinite** lists, always use **`ListView.builder()`**.

```dart
ListView.builder(
  itemCount: items.length,
  itemBuilder: (context, index) {
    return ListTile(title: Text(items[index]));
  },
)
```

**Why `.builder()` matters:**
- `ListView(children: [...])` builds **every** item up front, even off-screen ones—causing lag or crashes with thousands of items.
- `ListView.builder()` builds items **lazily** only as they enter the viewport, and recycles/disposes off-screen ones.

**Other useful list widgets:**
- `ListView.separated(...)` — automatically inserts a divider/separator between items.
- `GridView.builder(...)` — lazy 2D grids.
- `CustomScrollView` with **Slivers** (`SliverAppBar`, `SliverList`, `SliverGrid`) — combines headers, lists, and grids into a single smooth scroll view.

**List performance tips:**
- Add a **`ValueKey(item.id)`** to list items so state follows the right item when reordering.
- Set **`itemExtent`** or **`prototypeItem`** if all rows have the same height—Flutter skips measuring each item.
- Keep `itemBuilder` fast (avoid heavy parsing or formatting inside it).
- Avoid `shrinkWrap: true` on large lists—it forces Flutter to measure every item at once, losing lazy performance. Use `Expanded` or slivers instead.

## 10. What is the `Expanded` widget?
`Expanded` forces a child of a `Row`, `Column`, or `Flex` to fill all remaining space along the main axis.

```dart
Row(
  children: [
    const Icon(Icons.home),
    const Expanded(child: Text('This fills the remaining space')),
  ],
)
```

**How layout works:**
1. The `Row` or `Column` measures all non-flexible children first.
2. It subtracts their size from the total available space.
3. It divides the **remaining** space among `Expanded` children using their `flex` values (default `flex: 1`).

```dart
Row(
  children: [
    Expanded(flex: 2, child: Container(color: Colors.red)),  // 2/3 of remaining space
    Expanded(flex: 1, child: Container(color: Colors.blue)), // 1/3 of remaining space
  ],
)
```

**Rules and common errors:**
- **Must be a direct child of `Row`, `Column`, or `Flex`:** Do not wrap `Expanded` in `Padding` or `Container`—put the `Padding` *inside* `Expanded`.
- **Requires bounded space:** Placing `Expanded` inside a `Column` within a `SingleChildScrollView` throws an unbounded constraints error because the scroll view has infinite height.
- Under the hood, `Expanded` is just `Flexible(fit: FlexFit.tight)`.

## 11. What is the `Flexible` widget?
`Flexible` is like `Expanded`, except it lets the child be **smaller** than the available space (`fit: FlexFit.loose`) instead of forcing it to fill the space (`fit: FlexFit.tight`).

- **`Expanded` (`FlexFit.tight`):** Child **must** fill its share of the remaining space. Its own width/height is ignored.
- **`Flexible` (`FlexFit.loose`):** Child **can** take up to its share of space, or stay smaller if it wants.

```dart
Row(
  children: [
    Flexible(child: Container(width: 50, color: Colors.red)),   // Stays 50px wide
    Expanded(child: Container(width: 50, color: Colors.blue)),  // Stretches to fill
  ],
)
```

**When to use `Flexible`:** Use it when you want a widget to shrink to prevent overflow, without stretching when it's short:

```dart
Row(
  children: [
    Flexible(
      child: Text(longTitle, overflow: TextOverflow.ellipsis),
    ),
    const Icon(Icons.verified), // Stays right next to short text; never pushed off-screen
  ],
)
```

**Related layout helpers:**
- `Spacer` — an `Expanded` with an empty child (`Expanded(child: SizedBox.shrink())`).
- `Wrap` — moves overflowing children to the next line instead of squeezing them.
- `FittedBox` — scales a child down to fit inside its parent.

## 12. What is a `Stack`?
`Stack` places children on top of each other, relative to the edges of the `Stack` box. Children are painted in list order, so the last child appears on top.

```dart
Stack(
  alignment: Alignment.center,
  children: [
    Image.asset('background.png'),
    const Text('Centered text on image'),
  ],
)
```

**Two types of children:**
- **Non-positioned children:** Laid out using `alignment`. They determine the size of the `Stack`.
- **`Positioned` children:** Placed using `top`, `bottom`, `left`, `right`. They do **not** affect the `Stack`'s size.

```dart
Stack(
  children: [
    Image.network(url), // Sets the Stack size
    Positioned.fill(    // Covers the entire Stack
      child: DecoratedBox(
        decoration: BoxDecoration(color: Colors.black26),
      ),
    ),
    Positioned(
      bottom: 16,
      right: 16,
      child: FloatingActionButton(onPressed: () {}),
    ),
  ],
)
```

**Key properties:**
- **`fit`:** `StackFit.loose` (default, children size themselves), `StackFit.expand` (non-positioned children fill the `Stack`), or `StackFit.passthrough`.
- **`clipBehavior`:** Defaults to `Clip.hardEdge`. Set to `Clip.none` if a badge or icon needs to hang outside the `Stack` bounds.
- **Common error:** If *all* children are `Positioned` and the parent has unbounded size, `Stack` throws an error because it has no non-positioned child to size itself.
- **Related widget:** `IndexedStack` keeps all children alive in the tree but only displays one at a time—great for preserving tab state.

## 13. What is a `SafeArea` widget?
`SafeArea` adds padding around its child so OS UI elements (status bar, iPhone notch, Dynamic Island, home indicator, rounded corners) do not overlap your content.

It reads `MediaQuery.paddingOf(context)`, applies that padding, and consumes it so nested `SafeArea`s don't add double padding.

```dart
Scaffold(
  body: SafeArea(
    top: true,
    bottom: true,
    minimum: const EdgeInsets.all(8), // Extra minimum padding even without a notch
    child: const Content(),
  ),
)
```

**Best practices:**
- **Don't wrap the whole `Scaffold`:** `AppBar` already handles the top status bar, so wrapping `Scaffold` in `SafeArea` creates an extra gap. Wrap the `body` or specific inner widgets instead.
- **Disable edges for full-bleed UI:** Set `top: false` if you want a hero image to extend behind the status bar while keeping the rest of the content safe.
- **`padding` vs `viewInsets`:** `SafeArea` uses `MediaQuery.padding` (notches/bars). It does **not** handle the keyboard—the keyboard is in `MediaQuery.viewInsets` and is handled by `Scaffold.resizeToAvoidBottomInset`.

## 14. What are Keys in Flutter?
Keys tell Flutter how to match widgets to their `Element`s and `State` during a rebuild.

By default, Flutter matches widgets by **runtimeType and position**. If you reorder, insert, or remove **stateful** widgets of the **same type** in a list, Flutter can attach the old `State` to the wrong item unless you give each item a `Key`.

```dart
ListView(
  children: items.map((item) => MyTile(key: ValueKey(item.id))).toList(),
)
```

**Common types of Keys:**
- **`ValueKey(value)`:** Uses a unique value like an ID (`ValueKey(item.id)`). Most common choice.
- **`ObjectKey(object)`:** Uses object identity (`identical`) when no single primitive ID exists.
- **`UniqueKey()`:** Generates a brand-new key on every call. Forces Flutter to destroy and recreate the widget/state (avoid using it directly inside `build` unless you intentionally want a full reset).
- **`GlobalKey`:** Unique across the whole app. Gives access to `currentState`, `currentContext`, and `RenderObject` (mainly used for `GlobalKey<FormState>()`).

**Simple rule:** You only need keys when **stateful** widgets of the **same type** can change order, be added, or be removed—or when using `AnimatedSwitcher`, `ReorderableListView`, or `Dismissible`.

## 15. What is the difference between `Container` and `SizedBox`?
- **`SizedBox`:** A simple, lightweight widget used for fixed width/height or empty spacing. It can be `const`, so Flutter skips it on rebuilds.
- **`Container`:** A convenience widget that combines `Padding`, `Margin`, `SizedBox`, `DecoratedBox`, `Align`, and `ConstrainedBox` into one.

```dart
const SizedBox(height: 16); // Best for empty spacing
const SizedBox.shrink();    // Best for "render nothing" (0x0 size)
```

**Why prefer specialized widgets over `Container`:**
- Spacing → `const SizedBox(height: 16)`
- Padding only → `Padding(...)`
- Background color only → `ColoredBox(...)`
- Centering → `Center(...)`

**When to use `Container`:** Use `Container` when you need **several** styling features together (like padding + border + rounded corners + margin).

**Gotcha:** `Container` throws an error if you set both `color` and `decoration`. Put the color inside `BoxDecoration(color: ...)` instead.

## 16. What is `MediaQuery`?
`MediaQuery` is an `InheritedWidget` that provides device and window information to its descendants:
- `size` — logical screen width and height
- `orientation` — portrait or landscape
- `padding` — system intrusions (notch, status bar, home bar)
- `viewInsets` — areas covered by system UI, mainly the **keyboard**
- `textScaler` — user's system font size setting
- `platformBrightness` — system light or dark mode

**Always use specific `.xOf(context)` methods:**
```dart
// GOOD: rebuilds ONLY when size changes
final width = MediaQuery.sizeOf(context).width;

// AVOID: rebuilds on EVERY MediaQuery change (e.g., every frame of keyboard animation)
final widthOld = MediaQuery.of(context).size.width;
```

**`MediaQuery` vs `LayoutBuilder`:**
- Use **`MediaQuery`** for screen/window size, keyboard height (`viewInsetsOf(context).bottom`), and accessibility settings (`textScalerOf(context)`).
- Use **`LayoutBuilder`** for responsive widget layouts based on the **parent's** available width/height (better for split views, dialogs, and side panels):

```dart
LayoutBuilder(
  builder: (context, constraints) => constraints.maxWidth > 600
      ? const WideLayout()
      : const NarrowLayout(),
)
```

## 17. How do you implement forms and validation?
Use a `Form` widget with a `GlobalKey<FormState>` and `TextFormField` children that define `validator` callbacks.

```dart
class _LoginFormState extends State<LoginForm> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose(); // Always dispose controllers
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _formKey,
    autovalidateMode: AutovalidateMode.onUserInteraction,
    child: Column(
      children: [
        TextFormField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          decoration: const InputDecoration(labelText: 'Email'),
          validator: (value) {
            if (value == null || value.isEmpty) return 'Email is required';
            if (!value.contains('@')) return 'Enter a valid email';
            return null; // Returning null means VALID
          },
        ),
        ElevatedButton(
          onPressed: () {
            if (_formKey.currentState!.validate()) {
              _formKey.currentState!.save();
              // Submit form
            }
          },
          child: const Text('Submit'),
        ),
      ],
    ),
  );
}
```

**Key points:**
- **`validator` return value:** Return `null` when valid, or an error string when invalid.
- **`autovalidateMode`:** `AutovalidateMode.onUserInteraction` is ideal—it validates a field only after the user interacts with it.
- **`FormState` methods:** `validate()` runs all validators, `save()` triggers `onSaved` callbacks, and `reset()` clears errors and resets values.
- **Controllers vs `onSaved`:** Use `TextEditingController` when you need live access to the text (e.g., password confirmation or character count), and always dispose it in `dispose()`.

## 18. What is the Widget Tree vs Element Tree vs Render Tree?
Flutter uses three trees under the hood to keep UI updates fast:

1. **Widget Tree:** Immutable blueprints written by you. Cheap to create and throw away on every rebuild.
2. **Element Tree:** Mutable, persistent nodes that manage lifecycle and hold `State`. Acts as the bridge between widgets and render objects.
3. **Render Tree:** Heavy `RenderObject`s that calculate layout (constraints down, sizes up), paint pixels, and handle hit-testing.

```
  Widget Tree          Element Tree              Render Tree
  (immutable,          (persistent,              (expensive: layout,
   recreated often)     holds State)              paint, hit-testing)

  Container       <->  SingleChildElement   <->  RenderDecoratedBox
     |                      |                         |
   Text           <->  StatelessElement     <->  RenderParagraph
```

**How updates work (`Widget.canUpdate`):**
- When a widget rebuilds, Flutter checks if the new widget has the **same `runtimeType` and same `key`** as the old one.
- If **yes**, Flutter reuses the existing `Element` (keeping `State` alive) and updates the `RenderObject` properties.
- If **no**, Flutter destroys the old `Element` and `State` and builds a new subtree.

This is why rebuilds are cheap, why `State` survives rebuilds, and why `const` widgets and `RepaintBoundary` improve performance.

## 19. What does the `Spacer` widget do?
`Spacer` creates flexible empty space between widgets in a `Row`, `Column`, or `Flex`. It is literally `Expanded(child: SizedBox.shrink())`.

```dart
Row(
  children: [
    const Text('Left'),
    const Spacer(flex: 2),
    const Text('Middle'),
    const Spacer(flex: 1),
    const Text('Right'),
  ],
)
```

**Choosing between `Spacer`, `SizedBox`, and `MainAxisAlignment`:**
- **`SizedBox(width: 16)`:** Fixed gap that never changes size.
- **`Spacer()`:** Flexible gap that absorbs leftover space (great for pushing one item to the far edge or creating uneven ratios with `flex`).
- **`MainAxisAlignment.spaceBetween`:** Cleaner than `Spacer` when you want equal space between all items.

**Gotchas:**
- Like `Expanded`, `Spacer` fails inside a `SingleChildScrollView` (unbounded axis) and does nothing with `MainAxisSize.min`.
- Recent Flutter versions also support a `spacing` parameter directly on `Row` and `Column` for uniform gaps.

## 20. How do you hide a widget in Flutter?
Flutter has no `visibility` property on every widget. Instead, you choose one of these approaches based on what you want to keep:

1. **Collection `if` (Best default):** Removes the widget from the tree completely. Takes no space and destroys its `State`.
```dart
Column(
  children: [
    const Header(),
    if (isLoggedIn) const ProfileTile(),
  ],
)
```

2. **`Visibility`:** Hides the widget while letting you choose what to keep:
```dart
Visibility(
  visible: showIt,
  maintainState: true,     // Keeps State, controllers, and subscriptions alive
  maintainAnimation: true, // Keeps animations running
  maintainSize: true,      // Keeps layout space reserved (requires maintainAnimation & maintainState)
  child: const ExpensiveWidget(),
)
```

3. **`Offstage`:** Builds and lays out the widget (so you can measure its size) without painting it or letting users tap it.

4. **Avoid `Opacity(opacity: 0)`:** It is the slowest option—the widget still lays out, paints into an offscreen layer, and **still receives taps**. Use `AnimatedOpacity` or `AnimatedSwitcher` if you want a fade animation.
