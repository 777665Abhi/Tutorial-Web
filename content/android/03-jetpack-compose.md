---
title: "Module 3: Modern UI with Jetpack Compose"
description: "Build screens by describing them in Kotlin. Starts with your first composable and basic layouts, then covers state, Material 3, and how recomposition really works."
---

Jetpack Compose is how Android UI is built today. Instead of writing XML layouts and then writing code to update them, you write Kotlin functions that describe what the screen should look like for a given set of data.

When the data changes, Compose redraws what needs redrawing. You never hold a reference to a button and tell it to change its text.

**How this module is organised:**

- **Part 1 is for beginners.** Your first composable, arranging things, and styling with modifiers.
- **Part 2 is intermediate.** State, lists, and Material 3 components.
- **Part 3 is advanced.** How recomposition actually works, side effects, and performance.

---

## Part 1 — Beginner: Your First Screens

### 3.1 What a Composable Is

A composable is a normal Kotlin function with the `@Composable` annotation. It describes a piece of UI.

```kotlin
@Composable
fun Greeting(name: String) {
    Text(text = "Hello, $name")
}
```

Three rules to internalise now:

- Composable function names start with a **capital letter**, unlike normal Kotlin functions.
- They return nothing. They *emit* UI as a side effect of being called.
- They should be **side-effect free** — calling one twice should be safe. Compose may call your function far more often than you expect.

To show it on screen, call it from your Activity:

```kotlin
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            Greeting(name = "Ada")
        }
    }
}
```

### 3.2 Arranging Things: Column, Row and Box

Three layouts cover most of what you need:

- **`Column`** stacks children vertically.
- **`Row`** places children horizontally.
- **`Box`** stacks children on top of each other.

```kotlin
@Composable
fun ArticleCard(title: String, author: String) {
    Column {
        Text(text = title)
        Text(text = author)
    }
}
```

Control spacing and alignment with the arrangement and alignment parameters:

```kotlin
Column(
    // How children are spread along the main axis (vertical for a Column).
    verticalArrangement = Arrangement.spacedBy(8.dp),
    // How children line up on the cross axis.
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Text("Title")
    Text("Subtitle")
}

Row(
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.CenterVertically,
) {
    Text("Left")
    Text("Right")
}
```

A `Box` layers its children, with the last one on top:

```kotlin
Box {
    Image(painter = painterResource(R.drawable.cover), contentDescription = null)
    // Sits on top of the image, in the bottom-left corner.
    Text(
        text = "Breaking",
        modifier = Modifier.align(Alignment.BottomStart),
    )
}
```

### 3.3 Modifiers

A `Modifier` changes how a composable looks or behaves — its size, padding, background, click handling. Nearly every composable accepts one.

```kotlin
Text(
    text = "Read more",
    modifier = Modifier
        .padding(16.dp)
        .background(Color.LightGray)
        .clickable { onReadMore() },
)
```

**Order matters, and this trips up everyone at first.** Modifiers apply top to bottom, so each one wraps the result of the previous:

```kotlin
// Padding is applied first, so the background covers only the inner area.
// The padding is NOT coloured.
Modifier.padding(16.dp).background(Color.Red)

// Background is applied first, so the padding sits INSIDE the coloured area.
// This is almost always what you want.
Modifier.background(Color.Red).padding(16.dp)
```

Common modifiers worth memorising:

- `Modifier.fillMaxWidth()`, `fillMaxHeight()`, `fillMaxSize()` — take all available space
- `Modifier.size(48.dp)`, `width()`, `height()` — fixed dimensions
- `Modifier.padding(16.dp)` — space outside the content
- `Modifier.clickable { }` — respond to taps
- `Modifier.weight(1f)` — inside a Row or Column, share leftover space

```kotlin
Row {
    // Takes two thirds of the width, because weights are proportional.
    Text("Main", modifier = Modifier.weight(2f))
    Text("Side", modifier = Modifier.weight(1f))
}
```

#### Common mistakes

- **Forgetting to pass the modifier down.** Every composable you write should accept `modifier: Modifier = Modifier` and apply it to its outermost element. Without it, callers cannot position your component.
- **Putting the modifier parameter in the wrong place.** By convention it is the first optional parameter, after all required ones. Following the convention means callers can use trailing-lambda syntax naturally.

```kotlin
@Composable
fun ArticleCard(
    title: String,                       // required first
    modifier: Modifier = Modifier,       // then the modifier
    onClick: () -> Unit = {},            // then other optionals
) {
    Column(modifier = modifier) { Text(title) }
}
```

### 3.4 Previews

Add `@Preview` to see a composable in Android Studio without running the app:

```kotlin
@Preview(showBackground = true)
@Composable
private fun ArticleCardPreview() {
    NewsTheme {
        ArticleCard(title = "Kotlin at Scale", author = "Ada")
    }
}
```

Previews only work for composables that take no arguments, which is why you write a small private wrapper that supplies sample data. This is also a good design pressure: if a composable is hard to preview, it is probably doing too much.

---

## Part 2 — Intermediate: State and Real Components

### 3.5 State and `remember`

**State** is data that can change and that the UI should reflect.

Compose functions run repeatedly, so a plain local variable is reset every time. `remember` tells Compose to keep a value across those re-runs, and `mutableStateOf` makes changes to it trigger a redraw.

```kotlin
@Composable
fun Counter() {
    // remember: survive re-runs. mutableStateOf: notify Compose on change.
    var count by remember { mutableStateOf(0) }

    Button(onClick = { count++ }) {
        Text("Clicked $count times")
    }
}
```

The `by` keyword lets you read and write `count` as if it were a normal variable. Without it you would write `count.value`.

`remember` survives redraws but **not** configuration changes. For small UI state that should survive rotation, use `rememberSaveable`:

```kotlin
var expanded by rememberSaveable { mutableStateOf(false) }
```

#### Common mistakes

- **`mutableStateOf` without `remember`.** The state is recreated on every redraw, so it resets instantly and your UI appears frozen. They almost always go together.
- **Using `remember` for important data.** It is for UI details — whether a section is expanded, the position of a scroll. Data your app owns belongs in a ViewModel, which Module 4 covers.

### 3.6 State Hoisting

A composable that owns its own state cannot be controlled or tested from outside. **Hoisting** means moving the state up to the caller and passing down two things: the current value, and a callback to change it.

```kotlin
// Stateless: it knows nothing, so it is reusable, previewable and testable.
@Composable
fun SearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    TextField(
        value = query,
        onValueChange = onQueryChange,
        modifier = modifier,
    )
}

// Stateful: owns the state and passes it down.
@Composable
fun SearchScreen() {
    var query by rememberSaveable { mutableStateOf("") }

    SearchField(query = query, onQueryChange = { query = it })
}
```

This pattern — **state flows down, events flow up** — is the single most important design rule in Compose. Follow it and most state bugs disappear.

### 3.7 Lists

Do not put a long list inside a `Column`. A `Column` builds every child immediately, even the ones off screen. Use `LazyColumn`, which only builds what is visible.

```kotlin
@Composable
fun ArticleList(
    articles: List<Article>,
    onArticleClick: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        items(
            items = articles,
            // key lets Compose track items across changes. Without it,
            // inserting at the top rebuilds everything below and loses
            // scroll position and item state.
            key = { article -> article.id },
        ) { article ->
            ArticleCard(
                title = article.title,
                modifier = Modifier.clickable { onArticleClick(article.id) },
            )
        }
    }
}
```

#### Common mistakes

- **Omitting `key`.** It is optional and almost always wrong to leave out. With a stable key, Compose can move items rather than rebuild them.
- **Nesting a `LazyColumn` inside a `Column` that scrolls.** This gives the list unbounded height and crashes. Use a single `LazyColumn` and emit the header with its own `item { }` block.

### 3.8 Material 3

Material 3 provides ready-made components that follow Android's design system.

```kotlin
@Composable
fun ArticleScreen(
    articles: List<Article>,
    onArticleClick: (String) -> Unit,
) {
    Scaffold(
        topBar = {
            TopAppBar(title = { Text("Top Stories") })
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { /* ... */ }) {
                Icon(Icons.Default.Refresh, contentDescription = "Refresh")
            }
        },
    ) { innerPadding ->
        // innerPadding keeps content clear of the bars. Applying it is not
        // optional: skip it and your first item hides behind the app bar.
        ArticleList(
            articles = articles,
            onArticleClick = onArticleClick,
            modifier = Modifier.padding(innerPadding),
        )
    }
}
```

Take colours and fonts from the theme rather than hard-coding them, so dark mode and dynamic colour work automatically:

```kotlin
Text(
    text = title,
    style = MaterialTheme.typography.titleMedium,
    color = MaterialTheme.colorScheme.onSurface,
)
```

#### Common mistakes

- **Ignoring `innerPadding`.** It is the most common Compose layout bug. Content slides under the top bar and the bottom navigation.
- **Hard-coding `Color.White` or `Color.Black`.** Both break dark mode. `MaterialTheme.colorScheme.surface` and `onSurface` adapt on their own.

---

## Part 3 — Advanced: How Compose Really Works

Everything so far will get you a working app. This part is what separates a smooth app from a janky one.

### 3.9 Recomposition

When state changes, Compose re-runs the composables that read that state. This is **recomposition**.

Three things to understand about it:

- **It is selective.** Only functions that read the changed state re-run. A sibling that did not read it is untouched.
- **It can happen often.** During an animation, many times per second.
- **It can be skipped or run out of order.** Never rely on when or how many times your function runs.

This is why composables must have no side effects. Code like this is a bug:

```kotlin
@Composable
fun BadScreen(viewModel: MyViewModel) {
    // WRONG: runs on every recomposition — possibly dozens of times a second.
    viewModel.loadData()

    Text("Hello")
}
```

### 3.10 The Three Phases

Compose draws a frame in three phases:

1. **Composition** — work out *what* to show.
2. **Layout** — work out *where* and *how big*.
3. **Drawing** — render pixels.

The trick to smooth animations is to read rapidly changing state as **late** as possible. If you read it during composition, all three phases rerun. If you read it during layout or drawing, only that phase reruns.

```kotlin
// Slower: reading scroll offset here recomposes on every scroll frame.
Box(modifier = Modifier.offset(x = offset.dp))

// Faster: the lambda defers the read to the layout phase.
Box(modifier = Modifier.offset { IntOffset(offset.roundToInt(), 0) })
```

The same applies to backgrounds and transparency — `Modifier.graphicsLayer { alpha = ... }` defers the read to drawing, whereas `Modifier.alpha(value)` reads at composition time.

### 3.11 Stability and Skipping

Compose skips re-running a composable when it can prove the parameters have not changed. To prove it, the types must be **stable**.

A type is stable when Compose can trust that `equals()` reflects real change. `data class` holding only `val` properties of stable types qualifies. `List<T>` does not — it is an interface, and the object behind it may be mutable.

```kotlin
// UNSTABLE: List is an interface, so Compose cannot assume anything.
// This composable re-runs even when the content is identical.
@Composable
fun ArticleList(articles: List<Article>) { /* ... */ }

// STABLE: ImmutableList from kotlinx.collections.immutable makes the
// guarantee explicit, so Compose can skip when nothing changed.
@Composable
fun ArticleList(articles: ImmutableList<Article>) { /* ... */ }
```

Two practical fixes:

- Use `kotlinx.collections.immutable` and `ImmutableList` in composable parameters.
- Or enable **strong skipping mode**, standard in Kotlin 2.x Compose builds, which treats unstable parameters as skippable when they are equal.

**Measure before optimising.** Run the Compose compiler metrics to see which composables are actually restartable and skippable, rather than guessing.

### 3.12 Side Effects

A side effect is anything that reaches outside the composable — starting a network call, showing a snackbar, logging. Because composables re-run unpredictably, these need special handling.

**`LaunchedEffect`** runs a coroutine when it enters the composition, and restarts if its key changes:

```kotlin
@Composable
fun ArticleScreen(articleId: String, viewModel: ArticleViewModel) {
    // Runs once per articleId. Changing the id cancels the old coroutine
    // and starts a new one; the same id does nothing on recomposition.
    LaunchedEffect(articleId) {
        viewModel.load(articleId)
    }
}
```

Use `LaunchedEffect(Unit)` for something that should run exactly once.

**`DisposableEffect`** is for things that must be cleaned up:

```kotlin
DisposableEffect(lifecycleOwner) {
    val observer = LifecycleEventObserver { _, event -> handle(event) }
    lifecycleOwner.lifecycle.addObserver(observer)

    // onDispose runs when leaving the composition or when the key changes.
    onDispose {
        lifecycleOwner.lifecycle.removeObserver(observer)
    }
}
```

**`rememberUpdatedState`** keeps a long-running effect pointed at the latest callback without restarting it:

```kotlin
@Composable
fun AutoDismiss(onTimeout: () -> Unit) {
    // Without this, a new onTimeout would be captured but never used,
    // because LaunchedEffect(Unit) does not restart.
    val currentOnTimeout by rememberUpdatedState(onTimeout)

    LaunchedEffect(Unit) {
        delay(5_000)
        currentOnTimeout()
    }
}
```

#### Common mistakes

- **Passing the wrong keys.** `LaunchedEffect(Unit)` when the work depends on an id means the effect never reruns for a new id, and the screen shows stale data. Keys must include everything the effect depends on.
- **Launching work directly in the composable body.** Always wrap it in `LaunchedEffect`, or it runs on every recomposition.

### 3.13 Animations

For simple value changes, `animate*AsState` is all you need:

```kotlin
val color by animateColorAsState(
    targetValue = if (selected) MaterialTheme.colorScheme.primary
                  else MaterialTheme.colorScheme.surface,
    label = "card colour",
)

Box(modifier = Modifier.background(color))
```

For appearing and disappearing content, use `AnimatedVisibility`:

```kotlin
AnimatedVisibility(
    visible = expanded,
    enter = fadeIn() + expandVertically(),
    exit = fadeOut() + shrinkVertically(),
) {
    Text(article.body)
}
```

To animate layout size changes automatically, add one modifier:

```kotlin
Column(modifier = Modifier.animateContentSize()) {
    Text(title)
    if (expanded) Text(body)
}
```

---

## Module 3 Recap

**The basics:**

- A composable is a capitalised function that describes UI and returns nothing.
- `Column`, `Row` and `Box` cover most layouts.
- Modifier order matters: `background().padding()` is not `padding().background()`.
- Accept `modifier: Modifier = Modifier` in every component you write.

**State:**

- `remember { mutableStateOf(...) }` for UI state, `rememberSaveable` to survive rotation.
- Hoist state: values flow down, events flow up.
- `LazyColumn` for lists, always with a `key`.
- Apply the `Scaffold` `innerPadding`, and take colours from `MaterialTheme`.

**Going deeper:**

- Recomposition is selective, frequent and unordered — so no side effects in the body.
- Defer reads of fast-changing state to layout or drawing with lambda modifiers.
- Unstable parameters prevent skipping; `ImmutableList` or strong skipping mode fixes it.
- `LaunchedEffect` for coroutines, `DisposableEffect` for cleanup, with correct keys.

**Next up — Module 4: App Architecture & Dependency Injection**, where you organise all of this into something maintainable.
