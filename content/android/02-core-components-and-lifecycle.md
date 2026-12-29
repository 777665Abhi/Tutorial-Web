---
title: "Module 2: Android Core Components & Lifecycle"
description: "What an Android app is actually made of, how screens are created and destroyed, and how to keep data safe when the system takes your app away."
---

An Android app is not a program with a single starting point. The system can start your app at a screen in the middle, pause it when a call arrives, and shut it down entirely while the user is elsewhere.

Understanding that is the difference between an app that works on your phone and one that works on everyone's.

**How this module is organised:**

- **Part 1 is for beginners.** The pieces an app is built from, and the file that declares them.
- **Part 2 is intermediate.** The lifecycle — when screens are created, hidden and destroyed.
- **Part 3 is advanced.** Talking to other apps, asking for permissions, and opening your app from a web link.

---

## Part 1 — Beginner: What an App Is Made Of

### 2.1 The Four Building Blocks

Android apps are assembled from four kinds of component:

- **Activity** — one screen the user can see and interact with. A modern app often has just one, hosting many Compose screens inside it.
- **Service** — work that runs without a screen, such as playing music.
- **BroadcastReceiver** — code that reacts to a system-wide announcement, such as the device finishing boot.
- **ContentProvider** — a way to share data with other apps. Rare in new apps.

You will spend almost all of your time with Activities. Start there.

### 2.2 The Manifest

Every app has a file called `AndroidManifest.xml`. It tells Android what your app contains and what it needs. The system reads it **before** running any of your code.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Permissions your app needs. The system shows these to the user. -->
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:name=".NewsApplication"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/Theme.News">

        <!-- android:exported says whether other apps may start this.
             Since Android 12 it is REQUIRED on any component that has an
             intent-filter, and leaving it out fails the build. -->
        <activity
            android:name=".MainActivity"
            android:exported="true">

            <!-- This filter is what puts the app in the launcher. -->
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
```

The key ideas:

- Anything the system needs to know about must be declared here.
- `android:exported="true"` means other apps can start this component. Set it to `false` for anything internal.
- The `MAIN` + `LAUNCHER` filter marks the screen that opens when the user taps your icon.

#### Common mistakes

- **Exporting components by accident.** An exported Activity can be launched by any app on the device, with any data it chooses. Unless a component is genuinely meant to be a public entry point, set `android:exported="false"`.
- **Requesting permissions you do not use.** Every permission is shown on your Play Store listing and some require a written justification. Remove the ones you no longer need — libraries often add them through manifest merging without you noticing.

### 2.3 The Application Class

`Application` is created once when your app starts, before any screen, and lives until the process ends. It is the right place for one-time setup.

```kotlin
class NewsApplication : Application() {

    override fun onCreate() {
        super.onCreate()

        // Keep this method fast. Everything here delays your app's startup,
        // and Google Play reports slow startup to you as a quality metric.
        Logger.install()
    }
}
```

Register it in the manifest with `android:name=".NewsApplication"`, as shown above.

#### Common mistakes

- **Doing real work in `onCreate`.** Loading databases, warming caches and initialising analytics all add directly to how long the user stares at a blank screen. Defer what you can until it is first needed. The Jetpack App Startup library exists for exactly this.
- **Using `Application` as a place to stash global variables.** It is tempting and it will hurt. The system can destroy your process at any time and recreate it straight into the screen the user was on, with every one of those variables reset to its default. Module 4 covers where state actually belongs.

---

## Part 2 — Intermediate: The Lifecycle

### 2.4 The Activity Lifecycle

Android tells your screen what is happening to it by calling methods in a fixed order.

Going to the foreground:

- **`onCreate`** — the screen is being made. Set up your UI here. Called once per instance.
- **`onStart`** — the screen is becoming visible.
- **`onResume`** — the screen is in front and accepting taps.

Going away:

- **`onPause`** — something is in front of it, but it may still be partly visible.
- **`onStop`** — no longer visible.
- **`onDestroy`** — being discarded.

```kotlin
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            NewsTheme {
                NewsApp()
            }
        }
    }
}
```

In a Compose app you will often write nothing but `onCreate`. The lifecycle still matters, because it governs when your data loading should start and stop.

The practical rules:

- Start things in `onStart`, stop them in `onStop`. They always pair up.
- Do not rely on `onDestroy` being called. If the system is short on memory, it may kill your process without calling it at all.
- `onPause` must be fast. The next screen cannot appear until it returns.

### 2.5 Configuration Changes and Process Death

These two are different, and mixing them up causes a specific family of bugs that only show up on real users' devices.

**A configuration change** happens when the device rotates, the user switches to dark mode, or the language changes. Android destroys your Activity and immediately creates a new one. Your app stays running in memory.

**Process death** happens when the user goes to another app and Android needs the memory. Your entire process is killed. Later the user comes back, expecting to find things where they left them, and Android recreates your app from nothing.

The difference in what survives:

- A `ViewModel` survives a configuration change. It does **not** survive process death.
- `rememberSaveable` and `SavedStateHandle` survive both.
- Plain variables survive neither.

```kotlin
class SearchViewModel(
    private val savedStateHandle: SavedStateHandle,
) : ViewModel() {

    // Stored in the saved state bundle, so it survives both rotation
    // and the system killing the app to reclaim memory.
    val query: StateFlow<String> =
        savedStateHandle.getStateFlow(key = "query", initialValue = "")

    fun onQueryChange(value: String) {
        savedStateHandle["query"] = value
    }
}
```

**How to actually test this.** Process death is easy to miss because it never happens while you are debugging. Force it:

- Run the app and navigate to a screen with some state.
- Press Home.
- In Android Studio's Logcat window, press the "Terminate Application" button.
- Reopen the app from the recents screen.

If your screen comes back empty, you have found a real bug that users will hit.

#### Common mistakes

- **Assuming a ViewModel is enough.** It handles rotation, which is the case you notice during development, and not process death, which is the case your users hit. Anything the user typed or chose belongs in `SavedStateHandle`.
- **Saving large objects into saved state.** The bundle has a size limit of around 1 MB for the whole transaction, and exceeding it crashes with `TransactionTooLargeException`. Save an ID, then reload the object.
- **Setting `android:configChanges` to avoid the problem.** It stops the recreation, but it does not stop process death, and it means your layout no longer adapts correctly. Fix the state handling instead.

### 2.6 Lifecycle-Aware Components

Rather than manually starting and stopping work in lifecycle methods, let components observe the lifecycle themselves.

```kotlin
// In Compose, this collects only while the screen is visible.
val state by viewModel.uiState.collectAsStateWithLifecycle()
```

```kotlin
// With Views, repeatOnLifecycle does the same job.
lifecycleScope.launch {
    repeatOnLifecycle(Lifecycle.State.STARTED) {
        viewModel.uiState.collect { render(it) }
    }
}
```

This is the modern approach, and it removes an entire category of leaks where something keeps running after its screen is gone.

---

## Part 3 — Advanced: Intents, Permissions and Links

### 2.7 Intents

An **Intent** is a message asking for something to happen. There are two kinds.

An **explicit** intent names the exact component to start — used inside your own app:

```kotlin
val intent = Intent(context, SettingsActivity::class.java)
startActivity(intent)
```

An **implicit** intent describes what you want, and lets the system find an app that can do it:

```kotlin
// Share some text. Android shows the user a chooser.
val intent = Intent(Intent.ACTION_SEND).apply {
    type = "text/plain"
    putExtra(Intent.EXTRA_TEXT, "Read this: https://example.com/article/1")
}
context.startActivity(Intent.createChooser(intent, "Share via"))
```

### 2.8 Getting a Result Back

When you need something back — a photo, a chosen file — use the Activity Result API. It replaces the old `startActivityForResult`, which was error-prone because it relied on matching integer request codes.

```kotlin
class ProfileActivity : ComponentActivity() {

    // Registered at construction time, so it survives recreation and the
    // result is still delivered after process death.
    private val pickImage = registerForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        // uri is null if the user backed out without choosing.
        uri?.let { viewModel.onImageSelected(it) }
    }

    private fun onChangePhotoClicked() {
        pickImage.launch("image/*")
    }
}
```

In Compose, the same thing with a remembered launcher:

```kotlin
val pickImage = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.GetContent()
) { uri -> uri?.let(onImageSelected) }

Button(onClick = { pickImage.launch("image/*") }) {
    Text("Change photo")
}
```

#### Common mistakes

- **Registering a launcher conditionally or late.** It must be registered before the Activity reaches STARTED, which in practice means at construction or in `onCreate`. Registering inside a click handler throws.
- **Assuming a result always arrives.** The user can cancel, and the system can kill your app while the other screen is open. Handle the null and restore your own state independently.

### 2.9 Runtime Permissions

Dangerous permissions — camera, location, contacts — must be requested while the app is running, and the user can say no.

```kotlin
class CameraActivity : ComponentActivity() {

    private val requestPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) openCamera() else showExplanation()
    }

    private fun onTakePhotoClicked() {
        when {
            // Already granted: just go.
            ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED -> openCamera()

            // The user said no before. Explain why you are asking again
            // BEFORE showing the system dialog a second time.
            shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) ->
                showRationaleDialog()

            else -> requestPermission.launch(Manifest.permission.CAMERA)
        }
    }
}
```

The rules that matter:

- **Ask at the moment of need**, not at app startup. A permission request with obvious context is far more likely to be granted.
- **Always handle refusal.** The feature must degrade gracefully, not crash or hang.
- **Permissions can be revoked at any time**, including while your app is in the background, and Android resets unused permissions automatically. Check before every use rather than caching the answer.

### 2.10 App Links

App Links let a web URL open directly in your app instead of a browser.

```xml
<activity android:name=".MainActivity" android:exported="true">
    <intent-filter android:autoVerify="true">
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="https" android:host="news.example.com" />
    </intent-filter>
</activity>
```

`android:autoVerify="true"` asks Android to confirm you own that domain. To pass, you must serve a file at `https://news.example.com/.well-known/assetlinks.json` containing your app's signing certificate fingerprint.

#### Common mistakes

- **Using the wrong fingerprint.** If you upload through Google Play, Play re-signs your app with its own key. The fingerprint in `assetlinks.json` must be the one from the Play Console, not your local debug or upload key. Get this wrong and verification fails for every user while working perfectly on your machine.
- **Only reading the link in `onCreate`.** If your Activity is already open, a second link arrives in `onNewIntent` instead. Apps that ignore it appear to do nothing when a link is tapped.

---

## Module 2 Recap

**The basics:**

- An Activity is one screen. The manifest declares what your app contains.
- `android:exported` decides whether other apps can reach a component. Default to `false`.
- `Application.onCreate` runs once at startup — keep it fast.

**The lifecycle:**

- Start work in `onStart`, stop it in `onStop`.
- A configuration change destroys the Activity but keeps the process; a ViewModel survives it.
- Process death kills everything; only saved state survives. Test it with Logcat's terminate button.

**Talking to the system:**

- Explicit intents target your own components, implicit ones ask the system for help.
- Use the Activity Result API and register launchers early.
- Request permissions at the point of use, and handle refusal every time.
- App Links need `autoVerify` plus the correct Play signing fingerprint in `assetlinks.json`.

**Next up — Module 3: Modern UI with Jetpack Compose**, where you start building what the user actually sees.
