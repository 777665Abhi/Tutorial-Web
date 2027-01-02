---
title: "Architecture & Patterns"
description: "Explore clean architecture, repository patterns, and best practices."
---

## 1. What is Clean Architecture in Flutter?
Clean Architecture splits your app into separate layers (**Presentation**, **Domain**, and **Data**).
- Your business logic stays separate from the UI, database, and network code.
- This makes the app much easier to test, update, and maintain.

## 2. Explain the Repository Pattern.
The Repository Pattern acts as a single middleman for all your data sources (API, local database, or cache).
- The UI asks the repository for data.
- The UI does not need to know *where* the data came from.

## 3. What is Dependency Injection (DI) in Flutter?
Dependency Injection means giving an object the things it needs from the outside, instead of letting it create them itself.
- It makes classes easier to swap and test with mock data.
- In Flutter, it is commonly done with packages like `get_it`, `Riverpod`, or `Provider`.

## 4. Why should you avoid global variables?
- They tightly tie different parts of your code together.
- Any part of the app can change them, making bugs hard to track.
- They make unit testing difficult.
- Use Dependency Injection instead.

## 5. What is a Service Locator, like `get_it`?
A Service Locator is a central registry for your app's dependencies.
- You register services (like singletons or factories) when the app starts.
- Later, you can grab them anywhere in the app without passing them through constructors.

## 6. How do you implement a Singleton in Dart?
Use a private constructor and a `static final` instance variable so only one object can ever be created:

```dart
class Database {
  Database._privateConstructor();
  static final Database instance = Database._privateConstructor();
}
```

## 7. What is the Domain Layer in Clean Architecture?
It is the core, innermost layer of the app.
- It holds your business rules (**Entities**, **Use Cases**) and abstract **Repository interfaces**.
- It has **zero dependencies** on the UI (Presentation) or Data layers.

## 8. What is the Data Layer?
The Data Layer implements the repository interfaces defined in the Domain layer.
- It fetches raw data from APIs (`dio`, `http`) or local storage (`Hive`, `Sqflite`).
- It converts raw JSON into usable Dart models.

## 9. What is a Use Case (Interactor)?
A Use Case represents one specific action or business rule in the app (for example, `LoginUserUseCase`).
- It connects the Presentation layer to the Repository.
- It keeps your BLoC, Cubit, or ViewModel clean and focused.

## 10. How do you handle routing in a large Flutter app?
For large apps, use declarative routing with the **Router API (Navigator 2.0)**.
- Packages like `go_router` or `auto_route` make it easy to use.
- They also handle deep linking and web URLs cleanly.

## 11. What is the `Equatable` package?
In Dart, two objects with the exact same values are still treated as different if they live at different memory addresses.
- `Equatable` automatically overrides `==` and `hashCode` based on the class properties.
- This is essential in BLoC so Flutter knows when a new state is actually different from the old one.

## 12. What is the `Freezed` package used for?
`Freezed` is a code-generation tool for creating immutable data classes and union/sealed classes.
- It automatically generates `copyWith`, `==`, `toString`, and JSON serialization.
- It helps prevent accidental state mutations.

## 13. What is a DTO (Data Transfer Object) vs a Domain Model?
- **DTO**: Matches the exact, often messy structure returned by an API.
- **Domain Model**: A clean, app-friendly object used by your business logic and UI.
- The Data Layer converts the DTO into a Domain Model before passing it up.

## 14. What is "Feature First" vs "Layer First" folder structure?
- **Layer First**: Groups files by technical role (such as `/blocs`, `/ui`, `/repositories`). This gets messy as the app grows.
- **Feature First**: Groups files by feature (such as `/auth`, `/checkout`). Each feature has its own UI, domain, and data folders, which scales much better.

## 15. How do SOLID principles apply to Flutter?
- **Single Responsibility**: A Widget should only build UI, not make API calls.
- **Dependency Inversion**: Your UI and BLoCs should depend on abstract Repositories, not concrete HTTP clients.
- **Liskov Substitution**: Any class implementing an interface should work safely wherever that interface is expected.

## 16. What is the Presentation / UI Layer responsible for?
It is only responsible for drawing the screen and handling user input (like taps and text entry).
- It should not contain business logic, API calls, or database queries.

## 17. Explain Navigator 1.0 vs Navigator 2.0 (Router).
- **Navigator 1.0**: Imperative routing using `push()` and `pop()`. Simple for basic apps, but hard to manage with deep links or web URLs.
- **Navigator 2.0**: Declarative routing where the navigation stack is driven by app state. It gives full control over deep links and browser history.

## 18. What is the difference between Factory and LazySingleton in `get_it`?
- **Factory**: Creates and returns a brand-new instance every time you ask for it.
- **LazySingleton**: Creates the instance only the first time you ask for it, then reuses that same instance forever.

## 19. What is the `Either` type (from the `fpdart` or `dartz` package)?
`Either` is a functional programming type used for clean error handling.
- A function returns `Either<Failure, Data>` instead of throwing exceptions.
- The caller must handle both sides: `Left` (error) and `Right` (success).

## 20. Why should UI components be split into smaller Widgets instead of helper methods?
- A helper method (like `Widget buildButton()`) runs every time the parent widget rebuilds.
- A separate `StatelessWidget` class (like `class CustomButton extends StatelessWidget`) lets Flutter cache it, use `const`, and skip unnecessary rebuilds.
