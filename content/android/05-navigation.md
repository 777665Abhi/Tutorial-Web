---
title: "Module 5: Navigation & Multi-Screen Flows"
description: "Move between screens in Compose: setting up a NavHost, passing data with type-safe routes, managing the back stack, bottom navigation and deep links."
---

Most apps have more than one screen. Navigation is how you move between them, and how the back button knows where to go.

Compose handles this with a single component that swaps screens in and out, plus a controller that remembers where the user has been.

**How this module is organised:**

- **Part 1 is for beginners.** Setting up navigation and moving between two screens.
- **Part 2 is intermediate.** Passing data, and controlling the back stack.
- **Part 3 is advanced.** Bottom navigation that preserves state, and deep links.

---

## Part 1 — Beginner: Moving Between Screens

### 5.1 The Two Pieces

Navigation in Compose needs two things:

- **`NavController`** — remembers which screen you are on and the history behind it. This history is called the **back stack**.
- **`NavHost`** — the area of the screen that shows whichever destination is current.

Add the dependency first:

```kotlin
// build.gradle.kts
implementation("androidx.navigation:navigation-compose:2.8.4")
implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
```

### 5.2 Defining Destinations

Each destination is a `@Serializable` type. A screen with no data is a `data object`; a screen that needs data is a `data class`.

```kotlin
@Serializable
data object Feed

@Serializable
data class ArticleDetail(val articleId: String)
```

This is called **type-safe navigation**. Older Android code used strings like `"article/{articleId}"`, where a typo became a crash at runtime. With types, a mistake is a compile error.

### 5.3 Your First NavHost

```kotlin
@Composable
fun NewsApp() {
    val navController = rememberNavController()

    NavHost(
        navController = navController,
        startDestination = Feed,       // the type itself, not a string
    ) {
        // composable<T> registers a destination for route type T.
        composable<Feed> {
            FeedScreen(
                onArticleClick = { articleId ->
                    // navigate() pushes a new screen onto the back stack.
                    navController.navigate(ArticleDetail(articleId))
                },
            )
        }

        composable<ArticleDetail> { backStackEntry ->
            // toRoute() turns the entry back into your typed route.
            val route: ArticleDetail = backStackEntry.toRoute()

            ArticleDetailScreen(
                articleId = route.articleId,
                onBack = { navController.navigateUp() },
            )
        }
    }
}
```

That is a complete, working two-screen app. The system back button already works, because `navigate()` added an entry to the back stack.

#### Common mistakes

- **Never pass the `NavController` into a screen.** Pass lambdas like `onArticleClick` instead. A screen that takes a `NavController` cannot be previewed, cannot be tested without navigation, and gradually becomes where all navigation logic hides.
- **Call `rememberNavController()` once**, at the top. Calling it inside a screen creates a second, unrelated controller.

---

## Part 2 — Intermediate: Data and the Back Stack

### 5.4 Reading Arguments in a ViewModel

You saw `toRoute()` on a back stack entry. The same function works on `SavedStateHandle`, so a ViewModel can read its own route without the screen passing anything in:

```kotlin
@HiltViewModel
class ArticleDetailViewModel @Inject constructor(
    repository: ArticleRepository,
    savedStateHandle: SavedStateHandle,
) : ViewModel() {

    // Fully typed, and it survives process death because navigation
    // arguments are part of saved state.
    private val route: ArticleDetail = savedStateHandle.toRoute()

    val uiState: StateFlow<ArticleDetailUiState> =
        repository.observeArticle(route.articleId)
            .map(ArticleDetailUiState::Success)
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5_000),
                initialValue = ArticleDetailUiState.Loading,
            )
}
```

This is the preferred approach. The screen does not need to know the id at all.

Optional arguments are properties with defaults:

```kotlin
@Serializable
data class ArticleDetail(
    val articleId: String,
    val highlightComment: String? = null,
)
```

#### Common mistakes

- **Pass identifiers, not objects.** Navigation arguments are written into the back stack, which Android saves to disk. Sending a whole `Article` bloats that state and can throw `TransactionTooLargeException`. Send the id and let the ViewModel load the rest.
- **Custom types need a `NavType`.** Primitives, strings and enums work out of the box. Anything else needs a serializer and a `typeMap` entry.

### 5.5 Controlling the Back Stack

```kotlin
// Push a new screen on top.
navController.navigate(ArticleDetail(articleId = "abc123"))

// Go back one step. Prefer navigateUp() in UI callbacks: it returns to the
// right place when the user arrived from a deep link outside the app.
navController.navigateUp()

// Replace the current screen, so back exits rather than returning to it.
// Typical for splash screens and login.
navController.navigate(Feed) {
    popUpTo<Splash> { inclusive = true }
}

// Clear everything — for example after signing out.
navController.navigate(Login) {
    popUpTo(navController.graph.id) { inclusive = true }
}

// Avoid stacking duplicates when the user double-taps.
navController.navigate(Feed) { launchSingleTop = true }
```

### 5.6 Nested Graphs

Group related screens into a sub-graph. This is useful for multi-step flows, like onboarding or checkout, and it gives those screens a shared parent entry:

```kotlin
@Serializable
data object SettingsGraph

NavHost(navController = navController, startDestination = Feed) {
    composable<Feed> { /* ... */ }

    navigation<SettingsGraph>(startDestination = Settings) {
        composable<Settings> { /* ... */ }
        composable<Notifications> { /* ... */ }
    }
}
```

A ViewModel scoped to the graph entry is shared by exactly those screens, and cleared when the flow ends:

```kotlin
val parentEntry = remember(backStackEntry) {
    navController.getBackStackEntry(SettingsGraph)
}
val sharedViewModel: SettingsViewModel = hiltViewModel(parentEntry)
```

That is better than an Activity-scoped ViewModel, which lives forever whether or not the flow is active.

---

## Part 3 — Advanced: Bottom Navigation and Deep Links

### 5.7 Bottom Navigation That Preserves State

A bottom bar has one requirement users notice immediately: **each tab must remember its own scroll position and history.**

Four options achieve that, and leaving out any one of them produces a bar that feels broken.

```kotlin
@Composable
fun NewsApp() {
    val navController = rememberNavController()

    // Drives recomposition as the current route changes.
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentDestination = backStackEntry?.destination

    Scaffold(
        bottomBar = {
            NavigationBar {
                TopLevelDestination.entries.forEach { destination ->
                    // hasRoute checks the whole hierarchy, so a tab stays
                    // selected while you are deep inside its nested graph.
                    val selected = currentDestination?.hierarchy?.any {
                        it.hasRoute(destination.route::class)
                    } == true

                    NavigationBarItem(
                        selected = selected,
                        onClick = {
                            navController.navigate(destination.route) {
                                // Pop back to the start so the stack does not
                                // grow endlessly as tabs are tapped...
                                popUpTo(navController.graph.findStartDestination().id) {
                                    saveState = true    // ...remembering state...
                                }
                                launchSingleTop = true  // ...no duplicates...
                                restoreState = true     // ...and restore on return.
                            }
                        },
                        icon = {
                            Icon(
                                if (selected) destination.selectedIcon
                                else destination.unselectedIcon,
                                contentDescription = null,
                            )
                        },
                        label = { Text(stringResource(destination.labelRes)) },
                    )
                }
            }
        },
    ) { innerPadding ->
        NewsNavHost(
            navController = navController,
            modifier = Modifier.padding(innerPadding),
        )
    }
}

// An enum keeps the bar's configuration in one place.
enum class TopLevelDestination(
    val route: Any,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    @StringRes val labelRes: Int,
) {
    FEED(Feed, Icons.Filled.Home, Icons.Outlined.Home, R.string.feed),
    BOOKMARKS(Bookmarks, Icons.Filled.Bookmark, Icons.Outlined.BookmarkBorder, R.string.bookmarks),
    SETTINGS(SettingsGraph, Icons.Filled.Settings, Icons.Outlined.Settings, R.string.settings),
}
```

To hide the bar on detail screens, decide from the current destination rather than from inside the screen:

```kotlin
val showBottomBar = currentDestination?.hierarchy?.any { dest ->
    TopLevelDestination.entries.any { dest.hasRoute(it.route::class) }
} == true

Scaffold(
    bottomBar = { if (showBottomBar) NewsNavigationBar(/* ... */) },
) { /* ... */ }
```

#### Common mistakes

- **Omitting any of the four options.** Without `saveState` and `restoreState`, each tab resets its scroll position. Without `popUpTo`, the back stack grows without limit, so back must be pressed once per tab tap.
- **Putting a separate `NavHost` inside each tab.** Nested graphs in one `NavHost` do the same job and keep a single coherent back stack.

### 5.8 Deep Links

A deep link opens a specific screen from a URL.

```kotlin
composable<ArticleDetail>(
    // navDeepLink derives the URI pattern from the route type, so
    // https://news.example.com/article/abc123 maps to articleId.
    deepLinks = listOf(
        navDeepLink<ArticleDetail>(basePath = "https://news.example.com/article")
    ),
) { backStackEntry ->
    val route: ArticleDetail = backStackEntry.toRoute()
    ArticleDetailScreen(articleId = route.articleId)
}
```

The manifest side is the App Links setup from Module 2 — an `intent-filter` with `autoVerify="true"` plus `assetlinks.json` on your domain.

Opening from a notification uses a `PendingIntent` built on the same link:

```kotlin
fun buildArticlePendingIntent(context: Context, articleId: String): PendingIntent {
    val intent = Intent(
        Intent.ACTION_VIEW,
        "https://news.example.com/article/$articleId".toUri(),
        context,
        MainActivity::class.java,
    )
    // TaskStackBuilder synthesises a sensible back stack, so pressing back
    // lands on the feed rather than dumping the user out of the app.
    return TaskStackBuilder.create(context).run {
        addNextIntentWithParentStack(intent)
        getPendingIntent(
            articleId.hashCode(),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }!!
}
```

Test without publishing anything:

```bash
adb shell am start -a android.intent.action.VIEW \
  -d "https://news.example.com/article/abc123" com.example.news
```

#### Common mistakes

- **A deep link must work from a cold start.** The destination has only the arguments in the URL — no in-memory state from a previous screen. If your screen depends on something the previous screen set, it opens empty for every real deep-link user.
- **Handle the link in `onNewIntent` too.** With `launchMode="singleTop"`, a second link arrives there, and apps that only read the intent in `onCreate` silently ignore it.
- **Guard deep links in your redirect logic, not inside the screen.** A screen that checks authentication itself will build, flash and then navigate away — and any request it started runs unauthenticated.

---

## Module 5 Recap

**The basics:**

- `NavController` holds the back stack; `NavHost` shows the current destination.
- Destinations are `@Serializable` types, so a wrong argument is a compile error.
- Pass lambdas into screens, never the `NavController`.

**Data and the stack:**

- `toRoute()` reads arguments from a back stack entry or from `SavedStateHandle`.
- Pass identifiers, never whole objects.
- `navigateUp()` in UI callbacks; `popUpTo` to replace or clear.
- Nested graphs group flows and can share a scoped ViewModel.

**Going deeper:**

- Bottom navigation needs `popUpTo` plus `saveState`, `launchSingleTop` and `restoreState`.
- Deep links must work from a cold start, and need `autoVerify` with the correct fingerprint.

**Next up — Module 6: Networking, Local Persistence & Background Work**, where the repositories from Module 4 get real implementations.
