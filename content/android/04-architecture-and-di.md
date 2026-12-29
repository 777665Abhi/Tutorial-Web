---
title: "Module 4: App Architecture & Dependency Injection"
description: "How to organise an app so it stays workable as it grows: ViewModels, UI state, repositories, layered architecture and Hilt."
---

A small app works fine with everything in one file. A real app does not. Screens need the same data, data arrives from several places, and a change in one corner breaks something in another.

Architecture is how you keep that under control. This module builds up from the simplest useful structure to the one Google recommends for production apps.

**How this module is organised:**

- **Part 1 is for beginners.** ViewModels and why screens should not fetch their own data.
- **Part 2 is intermediate.** UI state, repositories, and the official layered architecture.
- **Part 3 is advanced.** Use cases, and dependency injection with Hilt.

---

## Part 1 — Beginner: Separating UI From Logic

### 4.1 The Problem

Here is the natural first attempt at a screen that loads data:

```kotlin
@Composable
fun ArticleScreen() {
    var articles by remember { mutableStateOf<List<Article>>(emptyList()) }

    LaunchedEffect(Unit) {
        articles = api.getArticles()     // network call in the UI
    }

    ArticleList(articles)
}
```

It works, and it has three problems:

- Rotate the device and the data is lost, so it fetches again.
- You cannot test the loading logic without running the UI.
- Add error handling, loading states and refresh, and this function becomes unreadable.

### 4.2 The ViewModel

A `ViewModel` holds the data and logic for a screen. Crucially, it **survives configuration changes** — rotate the device and the same ViewModel instance is still there, data intact.

```kotlin
class ArticleViewModel : ViewModel() {

    private val _articles = MutableStateFlow<List<Article>>(emptyList())
    // Expose the read-only type so the UI can observe but not modify.
    val articles: StateFlow<List<Article>> = _articles.asStateFlow()

    init {
        // viewModelScope is cancelled automatically when this ViewModel dies.
        viewModelScope.launch {
            _articles.value = api.getArticles()
        }
    }
}
```

```kotlin
@Composable
fun ArticleScreen(viewModel: ArticleViewModel = viewModel()) {
    val articles by viewModel.articles.collectAsStateWithLifecycle()

    ArticleList(articles)
}
```

The private-mutable, public-read-only pair is a convention you will see everywhere. It means only the ViewModel can change the state.

#### Common mistakes

- **Never put a `Context`, `Activity` or `View` in a ViewModel.** The ViewModel outlives them, so holding one leaks the whole screen. If you truly need application context, use `AndroidViewModel` or inject `@ApplicationContext`.
- **A ViewModel does not survive process death.** Rotation is handled; the system killing your app is not. Anything the user entered belongs in `SavedStateHandle`.

### 4.3 One State Object Per Screen

Exposing several separate flows — a list, a loading flag, an error — lets them disagree. The UI can end up showing a spinner and an error at once.

Expose a single state object instead, using the sealed interface from Module 1:

```kotlin
sealed interface ArticleUiState {
    data object Loading : ArticleUiState
    data class Success(val articles: List<Article>) : ArticleUiState
    data class Error(val message: String) : ArticleUiState
}
```

Now the UI handles exactly one thing, and impossible combinations cannot be represented:

```kotlin
@Composable
fun ArticleScreen(viewModel: ArticleViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    when (val current = state) {
        ArticleUiState.Loading -> LoadingIndicator()
        is ArticleUiState.Success -> ArticleList(current.articles)
        is ArticleUiState.Error -> ErrorMessage(current.message)
    }
}
```

When a screen genuinely has independent parts, a single `data class` with several fields works better than a sealed type:

```kotlin
data class SearchUiState(
    val query: String = "",
    val results: List<Article> = emptyList(),
    val isLoading: Boolean = false,
)
```

---

## Part 2 — Intermediate: Layers and Repositories

### 4.4 The Three Layers

Google's recommended architecture has three layers, and data flows in one direction:

- **UI layer** — composables and ViewModels. Shows state, sends events.
- **Domain layer** *(optional)* — business rules that do not belong to one screen.
- **Data layer** — repositories and data sources. Owns the app's data.

The rule that makes it work: **each layer may depend on the one below it, never above.** A repository knows nothing about any ViewModel, so you can test it alone and reuse it anywhere.

### 4.5 The Repository

A repository is the single source of truth for one type of data. It hides where the data came from — network, database, cache — so callers never have to care.

```kotlin
interface ArticleRepository {
    fun observeArticles(): Flow<List<Article>>
    suspend fun refresh()
}

class OfflineFirstArticleRepository(
    private val api: NewsApi,
    private val dao: ArticleDao,
    private val ioDispatcher: CoroutineDispatcher,
) : ArticleRepository {

    // The database is the source of truth. The UI reads only from here, so
    // it always has something to show, even with no network.
    override fun observeArticles(): Flow<List<Article>> =
        dao.observeAll().map { entities -> entities.map { it.toArticle() } }

    override suspend fun refresh() = withContext(ioDispatcher) {
        val remote = api.getArticles()
        // Writing to the database automatically updates every collector
        // of observeArticles() above.
        dao.upsertAll(remote.map { it.toEntity() })
    }
}
```

This is the **offline-first** pattern, and it is worth adopting as a default. Reads come from local storage, so the screen is never empty; the network only fills that storage.

Defining the repository as an `interface` matters: the ViewModel depends on the interface, so tests can supply a fake with no network or database at all.

#### Common mistakes

- **Letting network types reach the UI.** A Retrofit response class belongs to the data layer. Map it to your own model at the repository boundary, or every API change ripples through your screens.
- **Repositories that return `suspend fun getArticles(): List<Article>`.** A one-shot read cannot tell the UI when data changes later. Return a `Flow` for anything observable.

### 4.6 Putting It Together

```kotlin
@HiltViewModel
class ArticleViewModel @Inject constructor(
    private val repository: ArticleRepository,
) : ViewModel() {

    val uiState: StateFlow<ArticleUiState> =
        repository.observeArticles()
            .map<List<Article>, ArticleUiState> { ArticleUiState.Success(it) }
            .catch { emit(ArticleUiState.Error(it.message ?: "Unknown error")) }
            .stateIn(
                scope = viewModelScope,
                // Keep the flow alive briefly after the screen goes away, so
                // a rotation does not cancel and restart the work.
                started = SharingStarted.WhileSubscribed(5_000),
                initialValue = ArticleUiState.Loading,
            )

    fun onRefresh() {
        viewModelScope.launch {
            try {
                repository.refresh()
            } catch (e: CancellationException) {
                throw e                  // never swallow cancellation
            } catch (e: Exception) {
                // ...surface the error...
            }
        }
    }
}
```

This is **unidirectional data flow**: state travels down to the UI, events travel up as function calls. The same rule you learned for composables, now applied to the whole screen.

### 4.7 Saving State That Must Survive Anything

`SavedStateHandle` is given to your ViewModel by the framework and writes to the same storage Android uses to restore your app after killing it.

```kotlin
@HiltViewModel
class SearchViewModel @Inject constructor(
    private val savedStateHandle: SavedStateHandle,
    private val repository: ArticleRepository,
) : ViewModel() {

    val query: StateFlow<String> =
        savedStateHandle.getStateFlow(KEY_QUERY, "")

    val results: StateFlow<List<Article>> = query
        .debounce(300)                       // wait for typing to settle
        .flatMapLatest { repository.search(it) }   // cancel the previous search
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    fun onQueryChange(value: String) {
        savedStateHandle[KEY_QUERY] = value
    }

    private companion object {
        const val KEY_QUERY = "query"
    }
}
```

Navigation arguments land in `SavedStateHandle` automatically, which is how a detail screen knows which item to show without the UI passing it down.

---

## Part 3 — Advanced: Use Cases and Dependency Injection

### 4.8 Use Cases

When logic is needed by more than one ViewModel, or a ViewModel grows too large, extract a use case: one class, one job.

```kotlin
// Named as a verb, with a single operator function so it reads like a call.
class GetBookmarkedArticlesUseCase @Inject constructor(
    private val articles: ArticleRepository,
    private val bookmarks: BookmarkRepository,
) {
    operator fun invoke(): Flow<List<Article>> =
        combine(articles.observeArticles(), bookmarks.observeIds()) { all, ids ->
            all.filter { it.id in ids }
        }
}
```

```kotlin
// Called like a function.
val bookmarked = getBookmarkedArticles()
```

**Do not add use cases by default.** A use case that only forwards a call to a repository is noise. Add one when logic is shared between ViewModels, or combines several repositories.

### 4.9 Why Dependency Injection

Look at what the ViewModel needs: a repository, which needs an API and a DAO, which need Retrofit and a database. Constructing that by hand in every screen is painful and makes testing impossible.

**Dependency injection** means a class declares what it needs in its constructor, and something else supplies it. Hilt is the standard tool for this on Android.

### 4.10 Hilt Basics

Three steps get you started.

**1. Annotate the Application:**

```kotlin
@HiltAndroidApp
class NewsApplication : Application()
```

**2. Annotate the Activity and ViewModel:**

```kotlin
@AndroidEntryPoint
class MainActivity : ComponentActivity() { /* ... */ }

@HiltViewModel
class ArticleViewModel @Inject constructor(
    private val repository: ArticleRepository,
) : ViewModel()
```

**3. Tell Hilt how to build things it cannot work out itself.**

For an interface, use `@Binds` — it just maps the interface to an implementation, and generates no code at runtime:

```kotlin
@Module
@InstallIn(SingletonComponent::class)
abstract class DataModule {

    @Binds
    @Singleton
    abstract fun bindArticleRepository(
        impl: OfflineFirstArticleRepository,
    ): ArticleRepository
}
```

For a type you do not own — anything from a third-party library — use `@Provides`:

```kotlin
@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    @Provides
    @Singleton
    fun provideRetrofit(): Retrofit = Retrofit.Builder()
        .baseUrl(BuildConfig.BASE_URL)
        .addConverterFactory(
            Json { ignoreUnknownKeys = true }
                .asConverterFactory("application/json".toMediaType())
        )
        .build()

    @Provides
    @Singleton
    fun provideNewsApi(retrofit: Retrofit): NewsApi = retrofit.create()
}
```

Prefer `@Binds` over `@Provides` whenever you are mapping an interface to a class you own.

### 4.11 Scopes

A scope decides how long an instance lives and who shares it:

- `SingletonComponent` with `@Singleton` — one instance for the whole app. Use for repositories, databases and network clients.
- `ViewModelComponent` with `@ViewModelScoped` — one per ViewModel.
- `ActivityRetainedComponent` — survives configuration changes.

Leave it unscoped and Hilt creates a new instance at every injection point. That is correct for cheap, stateless objects, and wrong for a database.

### 4.12 Qualifiers

When two bindings have the same type, Hilt cannot tell them apart. A qualifier annotation disambiguates — most commonly for dispatchers:

```kotlin
@Retention(AnnotationRetention.RUNTIME)
@Qualifier
annotation class IoDispatcher

@Module
@InstallIn(SingletonComponent::class)
object DispatcherModule {

    @Provides
    @IoDispatcher
    fun provideIoDispatcher(): CoroutineDispatcher = Dispatchers.IO
}
```

```kotlin
class OfflineFirstArticleRepository @Inject constructor(
    private val api: NewsApi,
    private val dao: ArticleDao,
    // Injecting the dispatcher means tests can replace it with a test one.
    @IoDispatcher private val ioDispatcher: CoroutineDispatcher,
) : ArticleRepository
```

**Injecting dispatchers rather than hard-coding `Dispatchers.IO` is what makes repositories testable.** A test can supply a scheduler it controls, so there is nothing to wait for.

### 4.13 Replacing Dependencies in Tests

Hilt can swap a whole module out for instrumented tests:

```kotlin
@HiltAndroidTest
@UninstallModules(DataModule::class)
class ArticleScreenTest {

    @get:Rule(order = 0)
    val hiltRule = HiltAndroidRule(this)

    @Module
    @InstallIn(SingletonComponent::class)
    abstract class FakeDataModule {
        @Binds
        abstract fun bindRepository(impl: FakeArticleRepository): ArticleRepository
    }
}
```

For plain unit tests, you do not need Hilt at all — construct the class and pass fakes directly. That is the real payoff of constructor injection.

#### Common mistakes

- **Scoping everything `@Singleton`.** It keeps objects alive for the life of the process whether or not they are needed, and hides state that should have been short-lived.
- **Injecting Hilt into classes that do not need it.** If a class can take its dependencies in a plain constructor, let it. Not everything needs to be in the graph.

---

## Module 4 Recap

**The basics:**

- Put screen logic in a `ViewModel`, not in a composable.
- Keep state private-mutable and public-read-only.
- Never hold a `Context` or `View` in a ViewModel.
- Expose one state object per screen so impossible states cannot occur.

**Layers:**

- UI depends on domain depends on data, never the other way.
- A repository is the single source of truth, and returns `Flow` for anything observable.
- Offline-first: read from the database, let the network fill it.
- Define repositories as interfaces so tests can replace them.

**Dependency injection:**

- `@HiltAndroidApp`, `@AndroidEntryPoint`, `@HiltViewModel` are the three annotations to start with.
- `@Binds` for interfaces you own, `@Provides` for library types.
- Scope deliberately; unscoped is the right default for cheap objects.
- Inject dispatchers with a qualifier so tests can control timing.

**Next up — Module 5: Navigation & Multi-Screen Flows**, where these screens get connected together.
