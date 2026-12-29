---
title: "Module 1: Kotlin Fundamentals for Android"
description: "Start from plain Kotlin syntax and finish with coroutines and StateFlow. Written for complete beginners, with advanced sections clearly marked."
---

Android apps are written in Kotlin. Before you can build screens, you need to be comfortable with the language itself.

This module starts from the very beginning — variables and functions — and finishes with the asynchronous tools that every real app uses. You do not need prior Kotlin experience. If you have written Java, JavaScript or Python before, you will move quickly.

**How this module is organised:**

- **Part 1 is for beginners.** Variables, types, null safety, functions and classes.
- **Part 2 is intermediate.** The Kotlin features you will see in every Android codebase.
- **Part 3 is advanced.** Coroutines and Flow — how apps do work without freezing.

Take Part 1 slowly. Everything later depends on it.

---

## Part 1 — Beginner: Kotlin Basics

### 1.1 Variables

A variable is a name for a value.

Kotlin has two kinds. `val` creates a name you **cannot** reassign. `var` creates a name you **can** reassign.

```kotlin
val appName = "News Reader"   // cannot be changed later
var articleCount = 0          // can be changed later

articleCount = 5              // fine, because it is a var
// appName = "Something else" // error, because it is a val
```

Notice we never wrote the word `String` or `Int`. Kotlin works out the type from the value you assign. This is called **type inference**.

You can write the type out if you prefer, and sometimes you must — when there is no starting value to infer from:

```kotlin
val appName: String = "News Reader"
val articleCount: Int = 0

var selectedTab: String      // no value yet, so the type is required
selectedTab = "Home"
```

**Use `val` unless you have a reason not to.** A value that cannot change is a value you never have to track down later. This is a habit worth forming on day one, and Android tooling rewards it — Jetpack Compose decides what to redraw by comparing old values to new ones, and that only works reliably when values do not change behind its back.

#### Common mistakes

- **`val` freezes the name, not the contents.** If a `val` holds a list, you cannot swap in a different list, but you can still add items to the one it holds. These are two different things:

```kotlin
val tags = mutableListOf("news")
tags.add("sport")              // allowed: we changed the list's contents
// tags = mutableListOf()      // not allowed: we tried to swap the list
```

### 1.2 Basic Types

Kotlin's everyday types:

- `Int` — whole numbers, like `42`
- `Long` — bigger whole numbers, written `42L`
- `Double` — decimals, like `3.14`
- `Float` — smaller decimals, written `3.14f`
- `Boolean` — `true` or `false`
- `String` — text, in double quotes
- `Char` — a single character, in single quotes

String templates let you put values inside text with `$`:

```kotlin
val name = "Ada"
val unread = 7

println("Hello, $name")                       // Hello, Ada
println("You have $unread unread articles")   // You have 7 unread articles

// Use curly braces for anything more than a plain variable name.
println("Next year you will have ${unread + 1}")
```

For text spanning several lines, use triple quotes:

```kotlin
val message = """
    Welcome back.
    You have $unread articles waiting.
""".trimIndent()   // trimIndent removes the leading spaces from each line
```

### 1.3 Null Safety

This is the single most important thing Kotlin does for you, so it is worth slowing down.

In many languages, any value might secretly be "nothing" — and when you try to use it, the app crashes. In Kotlin, a value can only be null if you explicitly allow it, by adding `?` to the type.

```kotlin
val title: String = "Breaking News"
// title = null                       // error: this type cannot hold null

val subtitle: String? = null          // fine: the ? means "or null"
```

The payoff: Kotlin refuses to let you use a nullable value until you have dealt with the null case.

```kotlin
val subtitle: String? = null

// println(subtitle.length)   // error: subtitle might be null

if (subtitle != null) {
    println(subtitle.length) // fine: inside the check, Kotlin knows it is not null
}
```

That last trick — where Kotlin notices you checked and treats the value as non-null afterwards — is called a **smart cast**.

Three tools do most of the work:

```kotlin
val author: String? = loadAuthor()

// 1. Safe call (?.) — if author is null, the whole expression is null
//    instead of crashing.
val length: Int? = author?.length

// 2. Elvis operator (?:) — supply a fallback when the left side is null.
//    (It is called Elvis because ?: looks like a quiff, turned sideways.)
val displayName: String = author ?: "Unknown"

// 3. Safe calls chain, so you can follow several steps at once.
//    If any step is null, the result is null — no crash.
val initial: String? = author?.trim()?.firstOrNull()?.uppercase()
```

You will also see `!!`, which means "I promise this is not null, crash if I am wrong":

```kotlin
val length = author!!.length   // throws if author is null
```

#### Common mistakes

- **Avoid `!!`.** It switches off the protection you came to Kotlin for. Nearly every `!!` can be replaced by `?:` with a sensible default, or by an `if` check. When you genuinely cannot continue without the value, `requireNotNull(author) { "author missing" }` fails with a message that explains what went wrong.
- **Values from Java libraries are not checked.** Plenty of Android is still Java underneath. Kotlin cannot tell whether those values are nullable, so it trusts you. Treat anything coming from an older Java API as nullable until you have checked the documentation.

### 1.4 Functions

A function is a named, reusable block of code.

```kotlin
// fun <name>(<parameters>): <return type> { ... }
fun greet(name: String): String {
    return "Hello, $name"
}
```

When a function is just one expression, drop the braces and the `return`:

```kotlin
fun greet(name: String): String = "Hello, $name"

// The return type can be inferred here too.
fun double(value: Int) = value * 2
```

Parameters can have defaults, which removes the need for overloads:

```kotlin
fun formatPrice(amount: Double, currency: String = "USD"): String {
    return "$amount $currency"
}

formatPrice(9.99)             // "9.99 USD"
formatPrice(9.99, "EUR")      // "9.99 EUR"
```

You can also name arguments at the call site. This is worth doing whenever the meaning is not obvious:

```kotlin
// Hard to read: what do true and false mean?
showDialog(true, false)

// Clear:
showDialog(cancelable = true, showIcon = false)
```

A function that returns nothing has the return type `Unit`, which you can leave out:

```kotlin
fun logMessage(text: String) {
    println(text)
}
```

### 1.5 Conditions and Loops

`if` is an expression in Kotlin, which means it produces a value:

```kotlin
val status = if (unread > 0) "New articles" else "All caught up"
```

`when` replaces the `switch` you may know from other languages, and it is far more capable:

```kotlin
val label = when (count) {
    0 -> "Nothing here"
    1 -> "One article"
    in 2..9 -> "A few articles"        // a range
    else -> "Lots of articles"
}
```

`when` also works without a subject, as a tidy chain of conditions:

```kotlin
val size = when {
    bytes < 1024 -> "$bytes B"
    bytes < 1024 * 1024 -> "${bytes / 1024} KB"
    else -> "${bytes / (1024 * 1024)} MB"
}
```

Loops are straightforward:

```kotlin
for (i in 1..5) println(i)            // 1 2 3 4 5
for (i in 1 until 5) println(i)       // 1 2 3 4
for (i in 5 downTo 1) println(i)      // 5 4 3 2 1
for (i in 0..10 step 2) println(i)    // 0 2 4 6 8 10

for (article in articles) {
    println(article.title)
}

// When you need the position as well as the item:
for ((index, article) in articles.withIndex()) {
    println("$index: ${article.title}")
}
```

### 1.6 Classes and Objects

A class describes a kind of thing. The constructor goes in the header:

```kotlin
class Article(val title: String, val author: String) {

    // A function belonging to this class.
    fun summary(): String = "$title by $author"
}

val article = Article("Kotlin at Scale", "Ada")
println(article.title)       // Kotlin at Scale
println(article.summary())   // Kotlin at Scale by Ada
```

Writing `val` in the constructor both declares the parameter and stores it as a property. Without `val` or `var`, it is just a parameter and is not kept.

Classes in Kotlin cannot be extended unless you mark them `open`:

```kotlin
open class Screen(val name: String)

class SettingsScreen : Screen("Settings")
```

An `object` declares a single shared instance — useful for constants and helpers:

```kotlin
object AppConfig {
    const val BASE_URL = "https://api.example.com/"
    const val PAGE_SIZE = 20
}

println(AppConfig.BASE_URL)
```

#### Common mistakes

- **Classes are closed by default, and that is deliberate.** Inheritance is easy to overuse. Reach for small classes that hold other classes (composition) before reaching for `open`.
- **`const val` only works for simple values** — numbers, booleans and strings — declared at the top level or inside an `object`. For anything else, use a plain `val`.

---

## Part 2 — Intermediate: Everyday Kotlin

You now know enough to read most Kotlin. This part covers the features you will meet constantly in Android code.

### 1.7 Data Classes

Many classes exist only to hold values. Add the `data` keyword and Kotlin writes the tedious parts for you:

```kotlin
data class Article(
    val id: String,
    val title: String,
    val isBookmarked: Boolean = false,
)
```

That one line gives you:

- `equals()` — two articles with the same values count as equal
- `hashCode()` — so they work correctly in sets and as map keys
- `toString()` — readable output when logging
- `copy()` — make a modified duplicate
- Destructuring — unpack the values into separate names

```kotlin
val article = Article(id = "1", title = "Kotlin at Scale")

// copy() changes only what you name, keeping everything else.
val bookmarked = article.copy(isBookmarked = true)

// Equality compares values, not identity.
println(article == article.copy())   // true

// Destructuring.
val (id, title) = article
```

`copy()` is central to Android state handling. Screen state is usually one immutable data class, and every update produces a new copy rather than editing the old one.

#### Common mistakes

- **`equals()` only covers constructor properties.** A property declared in the class body is ignored by the generated `equals()`, `hashCode()` and `copy()`. If it matters for equality, move it into the constructor.
- **A data class holding a mutable list is a trap.** `copy()` makes a shallow copy, so the original and the copy share the same list. Both appear to change at once, and Compose may not notice either. Use the read-only `List` type and build a new list when you need a change.

### 1.8 Collections

Kotlin separates read-only views from mutable collections:

```kotlin
val readOnly: List<String> = listOf("a", "b")
val mutable: MutableList<String> = mutableListOf("a", "b")

mutable.add("c")      // fine
// readOnly.add("c")  // no such function
```

The transformation functions are where Kotlin shines:

```kotlin
val articles = listOf(
    Article("1", "Kotlin Basics", isBookmarked = true),
    Article("2", "Compose Layouts"),
    Article("3", "Room Migrations", isBookmarked = true),
)

val titles = articles.map { it.title }                    // transform each item
val saved = articles.filter { it.isBookmarked }           // keep what matches
val first = articles.firstOrNull { it.id == "2" }         // find one, or null
val count = articles.count { it.isBookmarked }            // how many match
val sorted = articles.sortedBy { it.title }               // order by something
val grouped = articles.groupBy { it.isBookmarked }        // Map of key to list
val anySaved = articles.any { it.isBookmarked }           // true if any match
```

`it` is the automatic name for a single parameter. You can name it yourself when that reads better:

```kotlin
val titles = articles.map { article -> article.title }
```

#### Common mistakes

- **`List` is read-only, not frozen.** `listOf()` gives you a type without `add()`, but if that list came from a `MutableList` elsewhere, the owner can still change it. To hand out something genuinely safe, call `.toList()` to take a snapshot.
- **Chaining creates a new list at every step.** For short lists this is irrelevant. For thousands of items in a tight loop, `asSequence()` processes items one at a time and avoids the intermediate lists.

### 1.9 Sealed Classes and Interfaces

A sealed type is one where you list every possible subtype up front. That is useful for representing "one of these specific situations".

The classic example is screen state, which is always exactly one of loading, success or error:

```kotlin
sealed interface ArticleUiState {
    // data object: a single instance that carries no extra values.
    data object Loading : ArticleUiState

    data class Success(val articles: List<Article>) : ArticleUiState

    data class Error(val message: String) : ArticleUiState
}
```

Because the compiler knows the full list, a `when` over a sealed type needs no `else`:

```kotlin
fun render(state: ArticleUiState) = when (state) {
    ArticleUiState.Loading -> showSpinner()
    is ArticleUiState.Success -> showArticles(state.articles)   // smart cast
    is ArticleUiState.Error -> showMessage(state.message)
}
```

Notice there is no `else` branch. That is the real benefit: **if you add a fourth state later, this `when` stops compiling** until you handle it. The compiler finds every place that needs updating.

#### Common mistakes

- **Adding `else` throws the benefit away.** With an `else`, new states silently fall into it and you get a blank screen instead of a build error. Write out every branch.
- **Use a sealed type whenever a `Boolean` pair would be ambiguous.** Holding `isLoading` and `errorMessage` as separate fields allows nonsense combinations, like loading and failed at the same time. A sealed type makes those states impossible to express.

### 1.10 Lambdas and Higher-Order Functions

A lambda is a function written inline, in braces. A higher-order function is one that takes a function as a parameter.

```kotlin
// onClick is a parameter whose type is "a function taking nothing,
// returning nothing".
fun setListener(onClick: () -> Unit) {
    onClick()
}

setListener { println("clicked") }
```

When the function parameter is last, it can go outside the parentheses — which is why so much Android code looks like a block of configuration:

```kotlin
fun retry(times: Int, action: (attempt: Int) -> Unit) {
    for (i in 1..times) action(i)
}

retry(times = 3) { attempt ->
    println("Attempt $attempt")
}
```

### 1.11 Scope Functions

Five small functions let you run a block in the context of an object: `let`, `run`, `apply`, `also` and `with`. Beginners find them confusing because they are so similar, so here is the only distinction that matters:

- **`apply`** — refers to the object as `this`, returns **the object**. Use it to configure something.
- **`also`** — refers to the object as `it`, returns **the object**. Use it for a side trip, like logging.
- **`let`** — refers to the object as `it`, returns **the block's result**. Use it to transform, or to run code only when a value is not null.
- **`run`** — refers to the object as `this`, returns **the block's result**. Use it to compute something from an object.
- **`with`** — like `run`, but the object is an argument rather than a receiver.

```kotlin
// apply: configure and return the same object.
val intent = Intent(context, DetailActivity::class.java).apply {
    putExtra("articleId", id)
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}

// let: run only when not null.
subtitle?.let { text ->
    view.setSubtitle(text)
}

// also: step aside without changing the chain.
val user = loadUser()
    .also { Log.d("Auth", "Loaded ${it.id}") }

// run: compute a value from an object.
val summary = article.run { "$title by $author" }
```

If you are unsure which to use, `let` and `apply` cover the large majority of real cases.

#### Common mistakes

- **Nesting scope functions makes `it` ambiguous.** Two levels of `let` leave readers guessing which object `it` refers to. Name the parameters instead: `article?.let { art -> ... }`.
- **Do not use `?.let { }` as a replacement for an `if`.** When there is also an else case, a plain `if (x != null) ... else ...` is clearer.

### 1.12 Extension Functions

You can add a function to a type you do not own, including types from the Android framework:

```kotlin
// "fun <Type>.<name>" adds a function to that type.
fun String.toSlug(): String =
    lowercase().replace(" ", "-").filter { it.isLetterOrDigit() || it == '-' }

"Kotlin At Scale".toSlug()   // "kotlin-at-scale"
```

This is how Android's own Kotlin libraries are built. `collectAsStateWithLifecycle()`, which you will meet in Part 3, is an extension function.

Extensions can also target nullable types, which is handy for cleaning up null checks:

```kotlin
fun String?.orPlaceholder(): String = if (isNullOrBlank()) "Not available" else this
```

#### Common mistakes

- **Extensions are resolved by the declared type, not the runtime type.** They are compiled as static helper functions, not real methods, so they do not participate in inheritance. If you need overriding behaviour, use a real method.
- **Keep extensions where they belong.** An extension on `String` that formats a price belongs to your pricing code, not to a shared `StringExtensions.kt` that everything imports.

---

## Part 3 — Advanced: Coroutines and Flow

This is the hardest part of the module, and the most important for real apps.

**The problem it solves.** Android runs your UI on a single thread, called the main thread. Everything you see — drawing, scrolling, taps — happens there. If you perform slow work on that thread, such as a network request, the screen freezes until it finishes. Freeze for long enough and Android kills your app with an "Application Not Responding" error.

So slow work must happen elsewhere. Coroutines are Kotlin's way of expressing that without the tangle of callbacks.

### 1.13 Suspend Functions

A **coroutine** is a block of work that can pause and resume. A function marked `suspend` is one that can pause.

```kotlin
// This function can pause partway through without blocking the thread.
suspend fun loadArticles(): List<Article> {
    val response = api.getArticles()    // pauses here, frees the thread
    return response.map { it.toArticle() }
}
```

While a suspend function is paused, the thread is free to do other things — such as keep your UI responsive. When the result arrives, the function continues from where it left off.

The key rule: **a suspend function can only be called from another suspend function, or from inside a coroutine.** Kotlin enforces this, so you cannot accidentally call slow code from the wrong place.

### 1.14 Starting Coroutines and Structured Concurrency

Coroutines run inside a **scope**. A scope defines how long the work is allowed to live. When the scope is cancelled, everything inside it is cancelled too.

This is called **structured concurrency**, and it is what prevents leaked background work.

Android gives you ready-made scopes. In a `ViewModel`, use `viewModelScope` — it is cancelled automatically when the ViewModel is destroyed:

```kotlin
class ArticleViewModel(private val repository: ArticleRepository) : ViewModel() {

    fun refresh() {
        // launch starts a coroutine and returns immediately.
        viewModelScope.launch {
            val articles = repository.loadArticles()
            // ...update state...
        }
    }
}
```

To run several pieces of work at the same time, use `async` and `await`:

```kotlin
suspend fun loadScreen(): ScreenData = coroutineScope {
    // Both requests start immediately and run concurrently.
    val articles = async { repository.loadArticles() }
    val profile = async { repository.loadProfile() }

    // await() waits for each result.
    ScreenData(articles.await(), profile.await())
}
```

**Dispatchers** decide which thread a coroutine uses:

- `Dispatchers.Main` — the UI thread. The default in `viewModelScope`.
- `Dispatchers.IO` — for network and disk work.
- `Dispatchers.Default` — for heavy computation, like sorting a large list.

```kotlin
suspend fun readCache(): String = withContext(Dispatchers.IO) {
    file.readText()     // disk work, moved off the main thread
}
```

#### Common mistakes

- **Never use `GlobalScope`.** It is tied to nothing, so its work outlives the screen that started it. That is a memory leak and often a crash when the coroutine finishes and writes to a destroyed screen. Use `viewModelScope`, or a scope you own.
- **The function doing the slow work should choose its own dispatcher.** Put `withContext(Dispatchers.IO)` inside the repository function, not at every call site. Callers can then call it from anywhere without knowing the details.
- **Never swallow `CancellationException`.** Cancellation is delivered as an exception, so a blanket `catch (e: Exception)` will trap it and break cancellation. Rethrow it:

```kotlin
try {
    repository.loadArticles()
} catch (e: CancellationException) {
    throw e                       // let cancellation propagate
} catch (e: Exception) {
    showError(e)
}
```

### 1.15 Flow

A suspend function returns **one** value. A `Flow` delivers **many** values over time — a database table that keeps changing, a search box that keeps producing queries.

A Flow is **cold**: nothing happens until someone collects it, and each collector gets its own run.

```kotlin
fun searchArticles(query: String): Flow<List<Article>> = flow {
    emit(emptyList())                       // send a value
    val results = api.search(query)
    emit(results)                           // send another
}

// Collecting runs the flow.
viewModelScope.launch {
    searchArticles("kotlin").collect { results ->
        println("Got ${results.size} results")
    }
}
```

Flows have operators much like collections:

```kotlin
repository.observeArticles()
    .map { list -> list.filter { it.isBookmarked } }   // transform
    .distinctUntilChanged()                            // skip repeats
    .catch { e -> emit(emptyList()) }                  // handle errors
    .flowOn(Dispatchers.IO)                            // run upstream on IO
```

### 1.16 StateFlow and SharedFlow

`Flow` is cold, but a screen needs a value available *right now* — something to draw before any new data arrives. That is `StateFlow`: a flow that always holds a current value.

```kotlin
class ArticleViewModel(repository: ArticleRepository) : ViewModel() {

    val uiState: StateFlow<ArticleUiState> =
        repository.observeArticles()
            .map { ArticleUiState.Success(it) }
            .stateIn(
                scope = viewModelScope,
                // Stay active for 5 seconds after the last collector leaves,
                // so a screen rotation does not restart the work.
                started = SharingStarted.WhileSubscribed(5_000),
                initialValue = ArticleUiState.Loading,
            )
}
```

The two types to know:

- **`StateFlow`** holds one current value and replays it to every new collector. Use it for screen state. It drops duplicates, so emitting the same value twice notifies nobody.
- **`SharedFlow`** holds no value by default and does not replay. Use it for one-off events — a snackbar message, a navigation instruction — where replaying on rotation would repeat the action.

### 1.17 Collecting Safely on Android

A coroutine that keeps collecting while the screen is in the background wastes battery and may crash on completion.

In Jetpack Compose, the safe way is one function:

```kotlin
@Composable
fun ArticleScreen(viewModel: ArticleViewModel = hiltViewModel()) {
    // Collects only while the screen is actually visible.
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    when (state) {
        ArticleUiState.Loading -> LoadingIndicator()
        is ArticleUiState.Success -> ArticleList(state.articles)
        is ArticleUiState.Error -> ErrorMessage(state.message)
    }
}
```

In an Activity or Fragment with Views, wrap collection in `repeatOnLifecycle`:

```kotlin
viewLifecycleOwner.lifecycleScope.launch {
    // Collection stops when the screen is backgrounded and restarts when
    // it returns.
    viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
        viewModel.uiState.collect { state -> render(state) }
    }
}
```

#### Common mistakes

- **`collectAsState()` is not the same as `collectAsStateWithLifecycle()`.** The first keeps collecting when your app is in the background. Always prefer the lifecycle-aware version.
- **`lifecycleScope.launch { flow.collect { } }` on its own is a bug.** That scope lives until the screen is destroyed, not until it is hidden, so collection continues in the background. `repeatOnLifecycle` is what fixes it.
- **In a Fragment, use `viewLifecycleOwner`, not `this`.** A Fragment outlives its view. Collecting against the Fragment means writing into views that no longer exist.

---

## Module 1 Recap

**Beginner essentials:**

- `val` for values that do not change, `var` for ones that do. Prefer `val`.
- A type can only hold null if it ends in `?`, and Kotlin makes you handle that case.
- `?.` for safe calls, `?:` for defaults. Avoid `!!`.
- `when` is an expression, and so is `if`.

**Everyday Kotlin:**

- `data class` for values. `copy()` to make modified versions.
- `sealed interface` for "one of these states", so `when` needs no `else`.
- `map`, `filter` and friends for collections.
- `apply` to configure, `let` to run when not null.

**Asynchronous Android:**

- `suspend` functions pause without blocking the UI thread.
- Run them in `viewModelScope`, never `GlobalScope`.
- `Flow` for streams of values; `StateFlow` for current screen state.
- Collect with `collectAsStateWithLifecycle()` in Compose, or `repeatOnLifecycle` in Views.

**Next up — Module 2: Android Core Components & Lifecycle**, where this Kotlin starts running inside a real app.
