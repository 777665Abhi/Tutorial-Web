---
title: "Module 7: Testing, Performance, Security & Publishing"
description: "Write tests that catch real bugs, make the app fast, protect user data, and ship to the Play Store."
---

The app works on your device. This module is about everything between that and a release users trust.

**How this module is organised:**

- **Part 1 is for beginners.** What to test, and writing your first tests.
- **Part 2 is intermediate.** Finding and fixing performance problems.
- **Part 3 is advanced.** Security, code shrinking, and the release process.

---

## Part 1 — Beginner: Testing

### 7.1 The Two Kinds of Test

- **Unit tests** run on your computer, in `src/test`. They are fast — milliseconds — so you can run hundreds on every change. Use them for ViewModels, repositories and plain logic.
- **Instrumented tests** run on a device or emulator, in `src/androidTest`. They are slow but real. Use them for UI and database tests.

Write mostly unit tests. Add instrumented tests for the few paths that genuinely need a device.

### 7.2 Your First Unit Test

```kotlin
class PriceFormatterTest {

    @Test
    fun `formats whole numbers without decimals`() {
        val result = formatPrice(10.0)

        assertEquals("$10", result)
    }
}
```

Kotlin lets you write test names in backticks, with spaces. Use that — a failing test should describe the broken behaviour in plain English.

### 7.3 Testing Coroutines and ViewModels

Coroutine code needs two things: a test dispatcher, so there is nothing to wait for, and a way to replace `Dispatchers.Main`, which does not exist outside Android.

```kotlin
// Reusable rule: swap the Main dispatcher for a test one.
class MainDispatcherRule(
    private val dispatcher: TestDispatcher = UnconfinedTestDispatcher(),
) : TestWatcher() {
    override fun starting(description: Description) = Dispatchers.setMain(dispatcher)
    override fun finished(description: Description) = Dispatchers.resetMain()
}
```

```kotlin
class ArticleViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    @Test
    fun `emits Success when the repository returns articles`() = runTest {
        val repository = FakeArticleRepository(
            articles = listOf(Article(id = "1", title = "Kotlin"))
        )
        val viewModel = ArticleViewModel(repository)

        // Turbine makes assertions on a Flow readable.
        viewModel.uiState.test {
            assertEquals(ArticleUiState.Loading, awaitItem())

            val success = awaitItem() as ArticleUiState.Success
            assertEquals(1, success.articles.size)

            cancelAndIgnoreRemainingEvents()
        }
    }
}
```

Two details that matter:

- **`runTest` skips delays.** A `delay(5_000)` in your code returns instantly, so tests stay fast.
- **A fake beats a mock.** `FakeArticleRepository` is a small real class implementing your interface. It is easier to read than mock setup, and it breaks loudly when the interface changes.

#### Common mistakes

- **A `StateFlow` with `WhileSubscribed` emits nothing until collected.** If your test asserts on `.value` without collecting, you get the initial value forever and the test passes meaninglessly. Collect it, as above.
- **Testing implementation rather than behaviour.** Assert on the state a user would see, not on which repository functions were called.

### 7.4 Room Tests

Database tests need a real SQLite, so they are instrumented. Use an in-memory database so each test starts clean:

```kotlin
@RunWith(AndroidJUnit4::class)
class ArticleDaoTest {

    private lateinit var db: NewsDatabase
    private lateinit var dao: ArticleDao

    @Before
    fun setUp() {
        db = Room.inMemoryDatabaseBuilder(
            ApplicationProvider.getApplicationContext(),
            NewsDatabase::class.java,
        ).build()
        dao = db.articleDao()
    }

    @After
    fun tearDown() = db.close()

    @Test
    fun upsertReplacesExistingRow() = runTest {
        dao.upsertAll(listOf(ArticleEntity("1", "Original", 0L)))
        dao.upsertAll(listOf(ArticleEntity("1", "Updated", 0L)))

        val all = dao.observeAll().first()

        assertEquals(1, all.size)
        assertEquals("Updated", all.first().title)
    }
}
```

**Test your migrations.** This is the test that saves you from shipping a crash to every existing user:

```kotlin
@Test
fun migrate1To2() {
    helper.createDatabase(TEST_DB, 1).apply {
        execSQL("INSERT INTO articles VALUES ('1', 'Title', 0, 0)")
        close()
    }

    // Throws if the migration does not produce the expected schema.
    helper.runMigrationsAndValidate(TEST_DB, 2, true, MIGRATION_1_2)
}
```

### 7.5 Compose UI Tests

```kotlin
class ArticleListTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun clickingAnArticleReportsItsId() {
        var clickedId: String? = null

        composeRule.setContent {
            ArticleList(
                articles = listOf(Article(id = "42", title = "Kotlin at Scale")),
                onArticleClick = { clickedId = it },
            )
        }

        composeRule.onNodeWithText("Kotlin at Scale").performClick()

        assertEquals("42", clickedId)
    }
}
```

Find nodes by what a user perceives — text and content descriptions — rather than by test tags where you can. That way the test fails when the experience breaks, which is the point, and it doubles as an accessibility check.

---

## Part 2 — Intermediate: Performance

### 7.6 Measure First

Never optimise from a hunch. The tools:

- **Android Studio Profiler** — live CPU, memory and network while you use the app.
- **Layout Inspector** — shows recomposition counts per composable. A number climbing while nothing changes on screen is your bug.
- **Macrobenchmark** — measures startup time and scroll jank repeatably, so you can prove a change helped.
- **Perfetto / System Trace** — the detailed view when you need to know exactly which frame was slow.

### 7.7 The Usual Culprits

- **Slow cold start.** Work in `Application.onCreate` and in your first Activity delays the first frame. Defer anything not needed immediately.
- **Jank while scrolling.** Usually a missing `key` in a `LazyColumn`, or unstable parameters preventing skipping. Both are covered in Module 3.
- **Memory leaks.** Add LeakCanary to your debug build and it reports leaks as notifications while you use the app. The usual causes are a `Context` held in a ViewModel, a listener never removed, and a Fragment collecting with `this` instead of `viewLifecycleOwner`.

### 7.8 Baseline Profiles

By default, your Kotlin is compiled to machine code gradually as the app is used, so the first few runs are slower. A **Baseline Profile** ships a list of the hot code paths, which the system compiles ahead of time at install.

This typically improves startup and first-scroll smoothness by 20–30% for no code change.

```kotlin
@RunWith(AndroidJUnit4::class)
class BaselineProfileGenerator {

    @get:Rule
    val rule = BaselineProfileRule()

    @Test
    fun generate() = rule.collect(packageName = "com.example.news") {
        pressHome()
        startActivityAndWait()

        // Exercise the journeys users actually take. Only what you
        // exercise here gets optimised.
        device.findObject(By.res("article_list")).fling(Direction.DOWN)
    }
}
```

It is one of the highest-value changes available, because it costs nothing at runtime.

---

## Part 3 — Advanced: Security and Publishing

### 7.9 Storing Secrets

The rules, in order of importance:

- **No API keys in source code.** Anyone can unzip an APK and read the strings. Keep them in `local.properties` (which is not in version control) and expose them through `BuildConfig`, or better, keep them on a server you control.
- **Tokens belong in `EncryptedSharedPreferences`**, backed by the Android Keystore, where the key never leaves secure hardware.
- **DataStore and `SharedPreferences` are plain text.** Fine for a theme setting, never for credentials.

```kotlin
private val securePrefs = EncryptedSharedPreferences.create(
    context,
    "secure_prefs",
    MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build(),
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
)
```

Two more that are easy to get right and costly to get wrong:

- **Use HTTPS everywhere.** Cleartext traffic is blocked by default from Android 9. Do not re-enable it to make a problem go away.
- **Never log personal data or tokens.** Logcat is readable by connected tools, and crash reports travel to third parties.

### 7.10 R8

R8 shrinks, optimises and obfuscates your release build. Enable it:

```kotlin
android {
    buildTypes {
        release {
            isMinifyEnabled = true        // shrink and obfuscate code
            isShrinkResources = true      // drop unused resources
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }
}
```

R8 removes code it cannot see being used. Anything reached by reflection — which includes serialization — must be kept:

```proguard
# kotlinx.serialization needs its generated serializers preserved.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class **$$serializer { *; }
-keep,includedescriptorclasses class com.example.news.**$$serializer { *; }
-keepclassmembers class com.example.news.** {
    *** Companion;
}
```

**Always test the release build before shipping.** R8 problems appear only there, and the usual symptom is a crash deserializing a response that works perfectly in debug. Also upload your `mapping.txt` to the Play Console, or every crash report will be unreadable.

### 7.11 Signing and the App Bundle

Ship an **Android App Bundle** (`.aab`), not an APK. Play generates an optimised APK per device, so users download only the screen densities, architectures and languages they need — typically 15–20% smaller.

Keep signing credentials out of the repository:

```kotlin
// keystore.properties — listed in .gitignore
val keystoreProperties = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) load(file.inputStream())
}

android {
    signingConfigs {
        create("release") {
            storeFile = file(keystoreProperties["storeFile"] as String)
            storePassword = keystoreProperties["storePassword"] as String
            keyAlias = keystoreProperties["keyAlias"] as String
            keyPassword = keystoreProperties["keyPassword"] as String
        }
    }
}
```

**Use Play App Signing.** Google holds the app signing key; you hold an upload key. If you lose your upload key it can be reset. Lose a self-managed app signing key and you can never update that app again — users must uninstall and reinstall from a new listing.

Remember this interacts with Module 2: the fingerprint in `assetlinks.json` must be the Play **app signing** fingerprint, not your upload key.

### 7.12 The Release Checklist

Before every release:

- `isMinifyEnabled = true`, and the release build tested on a real device.
- A Baseline Profile generated from the current code.
- Version code incremented; version name updated.
- `mapping.txt` uploaded for readable crash reports.
- Logging and debug tooling disabled in release.
- Data safety form in the Play Console matches what the app actually collects.
- Migrations tested against the previous version's database.
- Rolled out as a **staged release** — start at a small percentage and watch the crash rate before going wider.

---

## Module 7 Recap

**Testing:**

- Mostly fast unit tests; instrumented tests only where a device is required.
- `runTest` plus a `MainDispatcherRule` for coroutines; Turbine for flows.
- Prefer fakes over mocks, and assert on behaviour, not implementation.
- Test Room migrations — it is the cheapest crash you will ever prevent.

**Performance:**

- Measure before changing anything.
- Watch recomposition counts, add `key` to lazy lists, use LeakCanary in debug.
- Add a Baseline Profile; it is free speed.

**Shipping:**

- Secrets out of source; tokens in `EncryptedSharedPreferences`.
- Enable R8, keep reflection-reached classes, and always test the release build.
- Ship an `.aab` with Play App Signing, and roll out in stages.

---

## Where to Go Next

You now have the full picture: the language, the framework, the UI toolkit, architecture, data and release.

Good next steps:

- **Build something small end to end.** One screen that fetches, stores and displays data will teach you more than any further reading.
- **Read Google's [Now in Android](https://github.com/android/nowinandroid) sample.** It is a production-quality app using everything in this course.
- **Add the pieces this course did not cover:** paging with Paging 3, images with Coil, and adaptive layouts for tablets and foldables.

Go back to Module 1 whenever a Kotlin detail feels shaky. Most Android problems turn out to be Kotlin problems wearing an Android costume.
