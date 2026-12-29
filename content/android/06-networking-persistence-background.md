---
title: "Module 6: Networking, Local Persistence & Background Work"
description: "Fetch data from the internet with Retrofit, store it with Room and DataStore, and run reliable background jobs with WorkManager."
---

So far the repositories from Module 4 have been sketches. This module fills them in: getting data from a server, keeping it on the device, and doing work that must finish even if the user closes the app.

**How this module is organised:**

- **Part 1 is for beginners.** Calling an API with Retrofit.
- **Part 2 is intermediate.** Storing data with Room and DataStore.
- **Part 3 is advanced.** Error handling, background work and foreground services.

---

## Part 1 — Beginner: Talking to a Server

### 6.1 Retrofit

Retrofit turns an HTTP API into a Kotlin interface. You describe the endpoints; it writes the networking code.

Add the dependencies:

```kotlin
implementation("com.squareup.retrofit2:retrofit:2.11.0")
implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
implementation("com.jakewharton.retrofit:retrofit2-kotlinx-serialization-converter:1.0.0")
```

And remember the internet permission in your manifest, or every request fails:

```xml
<uses-permission android:name="android.permission.INTERNET" />
```

Describe the response shape with a `@Serializable` data class:

```kotlin
@Serializable
data class ArticleDto(
    val id: String,
    val title: String,
    // @SerialName maps a JSON field name to a different Kotlin name.
    @SerialName("published_at") val publishedAt: String,
)
```

Then the API interface:

```kotlin
interface NewsApi {

    // suspend means Retrofit runs this off the main thread for you.
    @GET("articles")
    suspend fun getArticles(
        @Query("page") page: Int = 1,
    ): List<ArticleDto>

    @GET("articles/{id}")
    suspend fun getArticle(@Path("id") id: String): ArticleDto
}
```

And the setup:

```kotlin
val json = Json {
    // Without this, a new field added by the server crashes your app.
    // Turn it on from day one.
    ignoreUnknownKeys = true
}

val retrofit = Retrofit.Builder()
    .baseUrl("https://api.example.com/")   // must end with a slash
    .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
    .build()

val api: NewsApi = retrofit.create()
```

#### Common mistakes

- **Forgetting `ignoreUnknownKeys = true`.** The default is to throw when the JSON contains a field you did not declare. Backends add fields all the time, and this turns a harmless change into a crash for everyone on the old version.
- **A `baseUrl` without a trailing slash.** Retrofit throws immediately, with a message that is easy to miss.
- **Exposing `ArticleDto` to your UI.** Map it to your own model in the repository, so a server change does not ripple into your screens.

### 6.2 Adding Headers and Logging

An `OkHttpClient` with interceptors handles cross-cutting concerns:

```kotlin
val client = OkHttpClient.Builder()
    .addInterceptor { chain ->
        val request = chain.request().newBuilder()
            .addHeader("Authorization", "Bearer ${tokenProvider.current()}")
            .build()
        chain.proceed(request)
    }
    .addInterceptor(
        HttpLoggingInterceptor().apply {
            // Never log bodies in a release build: tokens and personal data
            // end up in Logcat where any app with log access can read them.
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BODY
                    else HttpLoggingInterceptor.Level.NONE
        }
    )
    .build()
```

---

## Part 2 — Intermediate: Storing Data on the Device

### 6.3 Room

Room is a database library. You define tables as classes and queries as functions, and it checks your SQL **at compile time**.

```kotlin
@Entity(tableName = "articles")
data class ArticleEntity(
    @PrimaryKey val id: String,
    val title: String,
    val publishedAt: Long,
    val isBookmarked: Boolean = false,
)
```

The DAO holds the queries:

```kotlin
@Dao
interface ArticleDao {

    // Returning Flow makes this observable: any write to the table
    // automatically pushes a new list to every collector.
    @Query("SELECT * FROM articles ORDER BY publishedAt DESC")
    fun observeAll(): Flow<List<ArticleEntity>>

    @Query("SELECT * FROM articles WHERE id = :id")
    fun observeById(id: String): Flow<ArticleEntity?>

    // upsert inserts or updates, so a refresh does not need two paths.
    @Upsert
    suspend fun upsertAll(articles: List<ArticleEntity>)

    @Query("DELETE FROM articles")
    suspend fun clear()
}
```

And the database class:

```kotlin
@Database(
    entities = [ArticleEntity::class],
    version = 1,
    // Writes the schema to a file so Room can verify your migrations.
    // Keep these files in version control.
    exportSchema = true,
)
abstract class NewsDatabase : RoomDatabase() {
    abstract fun articleDao(): ArticleDao
}
```

That `Flow` return type is what makes the offline-first pattern from Module 4 work. Write to the database and the UI updates itself.

#### Common mistakes

- **Running queries on the main thread.** Room throws for `suspend`-less blocking calls on the main thread, which is a feature. Make queries `suspend` or return `Flow`.
- **Bumping the version without a migration.** Your app will crash on launch for every existing user. There are two options, and only one is acceptable in production:

```kotlin
// Development only: wipes all user data on a schema change.
Room.databaseBuilder(context, NewsDatabase::class.java, "news.db")
    .fallbackToDestructiveMigration()
    .build()

// Production: describe the change explicitly.
val MIGRATION_1_2 = object : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE articles ADD COLUMN summary TEXT NOT NULL DEFAULT ''")
    }
}

Room.databaseBuilder(context, NewsDatabase::class.java, "news.db")
    .addMigrations(MIGRATION_1_2)
    .build()
```

- **Storing dates as strings.** Store a `Long` timestamp so you can sort and compare in SQL.

### 6.4 DataStore

For small values — settings, flags, a theme choice — a database is overkill. DataStore replaces `SharedPreferences`, which blocked the main thread and had no error handling.

```kotlin
private val Context.dataStore by preferencesDataStore(name = "settings")

class SettingsRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private object Keys {
        val DARK_MODE = booleanPreferencesKey("dark_mode")
    }

    val darkMode: Flow<Boolean> = context.dataStore.data
        .catch { e ->
            // A corrupt file throws IOException. Recover rather than crash.
            if (e is IOException) emit(emptyPreferences()) else throw e
        }
        .map { prefs -> prefs[Keys.DARK_MODE] ?: false }

    suspend fun setDarkMode(enabled: Boolean) {
        context.dataStore.edit { prefs -> prefs[Keys.DARK_MODE] = enabled }
    }
}
```

**Never use DataStore for tokens or passwords.** It is not encrypted. Module 7 covers where secrets belong.

---

## Part 3 — Advanced: Errors and Background Work

### 6.5 Typed Error Handling

Throwing exceptions from a repository pushes the problem to every caller. Returning a type that describes the outcome makes the UI handle each case deliberately.

```kotlin
sealed interface ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>
    data class NetworkError(val cause: IOException) : ApiResult<Nothing>
    data class HttpError(val code: Int, val message: String) : ApiResult<Nothing>
    data class UnknownError(val cause: Throwable) : ApiResult<Nothing>
}

suspend fun <T> safeApiCall(block: suspend () -> T): ApiResult<T> =
    try {
        ApiResult.Success(block())
    } catch (e: CancellationException) {
        throw e                                   // never swallow cancellation
    } catch (e: IOException) {
        ApiResult.NetworkError(e)                 // no connection, timeout
    } catch (e: HttpException) {
        ApiResult.HttpError(e.code(), e.message())
    } catch (e: Throwable) {
        ApiResult.UnknownError(e)
    }
```

Now the UI can respond properly — offer retry for a network error, sign the user out on a 401, show a message on anything else — instead of printing one generic failure.

### 6.6 WorkManager

Use WorkManager for work that **must happen eventually**, even if the user leaves the app or the device restarts: syncing, uploading, cleanup.

Do not use it for work the user is waiting on. That belongs in a coroutine in your ViewModel.

```kotlin
@HiltWorker
class SyncWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val repository: ArticleRepository,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = try {
        repository.refresh()
        Result.success()
    } catch (e: IOException) {
        // retry() reschedules with exponential backoff.
        Result.retry()
    } catch (e: Exception) {
        // failure() gives up permanently — right for bad data,
        // wrong for a temporary outage.
        Result.failure()
    }
}
```

Scheduling it:

```kotlin
val request = PeriodicWorkRequestBuilder<SyncWorker>(
    repeatInterval = 6, repeatIntervalTimeUnit = TimeUnit.HOURS,
)
    .setConstraints(
        Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .setRequiresBatteryNotLow(true)
            .build()
    )
    .build()

WorkManager.getInstance(context).enqueueUniquePeriodicWork(
    uniqueWorkName = "article-sync",
    // KEEP preserves the existing schedule. UPDATE would reset the timer
    // on every app launch, so a 6-hour sync might never actually run.
    existingPeriodicWorkPolicy = ExistingPeriodicWorkPolicy.KEEP,
    request = request,
)
```

#### Common mistakes

- **Work must be idempotent.** WorkManager can run your job more than once — after a retry, a reboot, or a process kill. Running it twice must not create duplicate records or send a message twice.
- **The minimum period is 15 minutes.** Anything shorter is silently raised. WorkManager batches jobs to save battery, so treat the interval as "no sooner than", not "exactly".
- **Returning `failure()` for a network problem.** That abandons the work permanently. Use `retry()` for anything temporary.

### 6.7 Foreground Services

When work is user-visible and must continue while the app is in the background — music, navigation, an active upload — use a foreground service. It shows a permanent notification, which is the point: the user can see it is running.

```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />

<service
    android:name=".UploadService"
    android:foregroundServiceType="dataSync"
    android:exported="false" />
```

```kotlin
class UploadService : Service() {

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Android 12+ requires this within 5 seconds of starting, or the
        // system throws ForegroundServiceDidNotStartInTimeException.
        startForeground(NOTIFICATION_ID, buildNotification())
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
```

The rules have tightened with each Android release:

- A `foregroundServiceType` is required from Android 10, and must match a declared permission from Android 14.
- You cannot generally start one from the background on Android 12 and later.
- If WorkManager can do the job, use WorkManager. It is less fragile.

---

## Module 6 Recap

**Networking:**

- Retrofit turns an interface into HTTP calls; mark functions `suspend`.
- Always set `ignoreUnknownKeys = true`, and end `baseUrl` with a slash.
- Map DTOs to your own models at the repository boundary.
- Never log request bodies in release builds.

**Storage:**

- Room checks SQL at compile time; return `Flow` so writes update the UI.
- Write real migrations — `fallbackToDestructiveMigration` deletes user data.
- DataStore for small settings, and never for secrets.

**Reliability:**

- Return a typed result rather than throwing, and always rethrow `CancellationException`.
- WorkManager for work that must eventually happen; make it idempotent and use `retry()` for temporary failures.
- Foreground services only for ongoing, user-visible work.

**Next up — Module 7: Testing, Performance, Security & Publishing**, which covers getting this app into users' hands safely.
