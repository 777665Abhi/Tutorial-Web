---
title: "Platform Integration"
description: "Connect Flutter with native Android/iOS code, Firebase, and device APIs."
---

## 1. What are Method Channels?
Method Channels let Flutter talk to native Android (Kotlin/Java) and iOS (Swift/Objective-C) code. Flutter sends a message over the channel, native code runs, and a result is sent back to Flutter.

## 2. How do you write platform-specific code in Flutter without Method Channels?
- **FFI (Foreign Function Interface):** Call C, C++, or Rust libraries directly from Dart.
- **Interop generators:** Use `jnigen` (for Java/Kotlin) and `ffigen` (for Objective-C/Swift) to call native APIs directly.

## 3. How do you handle different UI behaviors between Android and iOS?
- Flutter includes **Material** widgets (Android style) and **Cupertino** widgets (iOS style).
- Check `Platform.isIOS` from `dart:io` to pick the right widget (e.g., `CupertinoButton` vs `ElevatedButton`), or use a package like `flutter_platform_widgets`.

## 4. What is Firebase, and why is it popular with Flutter?
Firebase is Google's Backend-as-a-Service (BaaS) platform. It is popular with Flutter because Google maintains the official `FlutterFire` plugins for Authentication, Firestore, Push Notifications, and Analytics.

## 5. How do you handle Push Notifications in Flutter?
Use the `firebase_messaging` package.
- Configure **APNs** for iOS and `google-services.json` for Android.
- Handle notifications in all three app states: **Foreground**, **Background**, and **Terminated**.

## 6. What is a Flutter Plugin vs a Flutter Package?
- **Package:** Contains only Dart code (e.g., `provider`, `http`).
- **Plugin:** Contains Dart code plus native Android/iOS code (e.g., `camera`, `shared_preferences`).

## 7. How do you access device features like the camera or GPS?
- Add a plugin like `camera` or `geolocator`.
- Declare the required permissions in the native config files (`AndroidManifest.xml` for Android, `Info.plist` for iOS).

## 8. What is the role of `Info.plist` and `AndroidManifest.xml`?
These are the native configuration files for iOS (`Info.plist`) and Android (`AndroidManifest.xml`). They store app metadata, declare permissions (like camera or location), and register background services or URL schemes.

## 9. How do you implement Deep Linking in Flutter?
Deep links let a URL (like `myapp://details/5`) open a specific screen in your app.
1. Configure `AndroidManifest.xml` and `Info.plist` to catch the URLs.
2. Use Flutter's `Router` API or `go_router` to read the URL and show the matching screen.

## 10. How can you deploy a Flutter app to the Web?
Run `flutter build web`. Flutter renders your UI using CanvasKit (WebAssembly + WebGL) or HTML. Just make sure you do not use mobile-only native plugins (like SQLite), as they will fail in the browser.

## 11. What is the `pigeon` package?
`pigeon` generates type-safe Dart and native (Kotlin/Swift) communication code from a single interface file. It replaces manual Method Channels, which rely on error-prone strings and dynamic types.

## 12. What is the difference between App Links (Android) / Universal Links (iOS) and Deep Links?
- **Deep Links:** Use custom schemes (e.g., `myapp://`). Less secure because any app can claim the same scheme.
- **App Links / Universal Links:** Use standard `https://` URLs. Much more secure because you verify ownership with a file hosted on your web server.

## 13. How do you run code in the background when the app is closed?
Use a package like `workmanager` or `flutter_background_service`. They connect to Android's `WorkManager` and iOS's `BGTaskScheduler` to wake up the app and run a Dart isolate in the background.

## 14. What are Flavors (Environments) in Flutter?
Flavors let you build different versions of your app (like Development, Staging, and Production) from one codebase. Each flavor can have its own app icon, package name, and API URL.

## 15. How do you embed Native UI components in Flutter?
Use **Platform Views** (`AndroidView` on Android, `UiKitView` on iOS). They let you place native UI components—like Google Maps or a native video player—directly inside your Flutter widget tree.

## 16. What is CI/CD, and how is it used in Flutter?
CI/CD (Continuous Integration / Continuous Deployment) automates testing and releases. Tools like GitHub Actions, Codemagic, or Bitrise automatically run tests on every commit, build the APK/IPA, and upload it to the app stores.

## 17. What is Fastlane?
Fastlane is an open-source tool used with Flutter to automate release tasks, such as taking screenshots, managing iOS provisioning profiles, and uploading builds to Google Play and the App Store.

## 18. How do you handle App Permissions?
Use the `permission_handler` package. You must:
1. Declare the permissions in `AndroidManifest.xml` and `Info.plist`.
2. Request the permissions at runtime in Dart before using the feature.

## 19. How does Flutter integrate with Google Analytics?
Use the `firebase_analytics` package. You can log custom events with `logEvent()`, track screen views by adding `FirebaseAnalyticsObserver` to your Navigator, and view reports in the Firebase Console.

## 20. What is the `flutter_dotenv` package used for?
It loads environment variables (like API keys and secrets) from a `.env` file. This keeps sensitive keys out of your source code so they are not exposed in public repositories.
