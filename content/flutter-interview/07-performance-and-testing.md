---
title: "Performance & Testing"
description: "Optimize Flutter apps and ensure quality through robust testing."
---

## 1. What are the three types of tests in Flutter?
1. **Unit Testing:** Tests one function, method, or class on its own.
2. **Widget Testing:** Tests one widget to check how it renders and responds to taps or input.
3. **Integration Testing:** Tests the full app (or a big user flow) on a real device or emulator.

## 2. How do you mock dependencies in tests?
Use packages like `mockito` or `mocktail`. They let you create fake versions of dependencies (like an API client) and control what they return, so tests run fast and offline.

## 3. What is the purpose of `pumpWidget` and `pump` in Widget Testing?
- `pumpWidget`: Builds and renders your widget inside the test environment.
- `pump`: Triggers a new frame. After a tap or state change, call `pump()` so the UI updates before you check the result.

## 4. How can you identify performance issues in Flutter?
Use **Flutter DevTools**:
- **Performance overlay:** Spots jank (dropped or slow frames).
- **CPU Profiler:** Finds slow functions.
- **Memory profiler:** Finds memory leaks.

## 5. Why should you use `const` constructors in Flutter?
Adding `const` tells Flutter that a widget will never change. Flutter caches it and skips rebuilding it when the parent updates, which saves CPU work and improves performance.

## 6. What causes "Jank" (stuttering) in a Flutter app?
Jank happens when a frame takes longer than **16ms** (at 60fps) to render. Common causes include:
- Heavy work running on the main UI thread.
- Large, uncompressed images.
- Deeply nested widget trees rebuilding too often.

## 7. How do you move heavy computation off the main thread?
Dart runs on a single thread by default. To keep the UI smooth, move heavy CPU work (like parsing huge JSON files or processing images) to a background thread using `compute()` or `Isolates`.

## 8. What is the difference between Profile mode and Release mode?
- **Profile Mode:** Uses AOT compilation on a real device, but keeps debugging info so you can measure performance in DevTools.
- **Release Mode:** Fully optimized AOT build with no debug info.

Always test performance in **Profile** or **Release** mode, never in Debug mode.

## 9. What is the `RepaintBoundary` widget?
Sometimes, one changing widget forces the entire screen to repaint. Wrapping a fast-changing widget (like an animation or ticking clock) in a `RepaintBoundary` isolates it so the rest of the screen does not repaint.

## 10. How do you optimize image loading in a list?
- Resize images on the server before downloading them.
- Set `cacheWidth` and `cacheHeight` on `Image.network` so Flutter decodes the image at a smaller size, saving lots of RAM.

## 11. What are Golden Tests?
Golden tests take a screenshot of a widget and compare it pixel-by-pixel against a saved master "golden" image. If the UI shifts or changes unexpectedly, the test fails.

## 12. How do you mock Streams in Dart?
- Use a `StreamController` to emit test events manually.
- Or use `mockito` / `mocktail` to return `Stream.fromIterable([...])` when a class expects a stream.

## 13. What is `testWidgets`?
`testWidgets` is a function from `flutter_test` that sets up a headless test environment. It lets you render widgets, simulate taps or drags, and verify the UI without needing a physical device.

## 14. What is Tree Shaking?
During a release (AOT) build, the Dart compiler scans your code and removes any unused classes, functions, or assets. This makes the final app size much smaller.

## 15. What is Code Obfuscation?
Code obfuscation renames your classes, methods, and variables to short, meaningless names (like `a`, `b`, `c`) in release builds. This makes it much harder for attackers to reverse-engineer your app.

## 16. How do you detect Memory Leaks in Flutter?
Use the **Memory** tab in Flutter DevTools:
1. Take a memory snapshot.
2. Open a screen, then go back.
3. Force Garbage Collection and take another snapshot.
4. If objects from that screen (like large images or active timers) are still in memory, you have a leak.

## 17. Why is deeply nested widget code considered bad?
- It is hard to read (often called the "Pyramid of Doom").
- Putting everything in one giant `build()` method means a small state change can force Flutter to re-evaluate the whole tree, hurting performance.

## 18. What does the `rethrow` keyword do?
Inside a `catch` block, `rethrow` passes the error up while keeping the original stack trace. Using `throw e;` instead erases the original trace and makes debugging harder.

## 19. How do you profile an app's startup time?
Run your app with `flutter run --profile --trace-startup`. This saves a startup trace file that you can open in DevTools to see which functions slow down app launch.

## 20. What are Integration Tests (using `integration_test` package)?
Integration tests are end-to-end tests that run on a real device or emulator. They automatically tap buttons, type text, and check that the UI, database, and APIs all work together.
