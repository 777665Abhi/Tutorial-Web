---
title: "Architecture & Patterns"
description: "Clean Architecture, MVVM, Dependency Injection, and SOLID."
---

## 1. What is Clean Architecture?
Clean Architecture is a way to organize code into layers (Presentation, Domain, Data). It was popularized by Robert C. Martin (Uncle Bob).

- **Main rule (Dependency Rule):** Dependencies only point inward.
- **Core idea:** Your business logic (Domain) does not depend on the UI, database, or third-party packages.

## 2. What are the layers in Flutter Clean Architecture?
1. **Presentation Layer:** The UI (Widgets) and state management (BLoC, Provider).
2. **Domain Layer:** Pure business logic. Contains Entities, Use Cases, and Repository interfaces. Has zero Flutter dependencies.
3. **Data Layer:** Handles fetching and saving data. Contains Models (DTOs), Data Sources (API/local DB), and Repository implementations.

## 3. What is the role of a Repository?
A Repository is the single source of truth for data. The Domain layer asks it for data (e.g., `getUser()`), and the Repository decides whether to fetch from the network or local storage.

```dart
class UserRepositoryImpl implements UserRepository {
  final RemoteDataSource remote;
  final LocalDataSource local;

  Future<User> getUser(String id) async {
    if (await networkInfo.isConnected) {
      final user = await remote.getUser(id);
      local.cacheUser(user);
      return user;
    } else {
      return local.getUser(id);
    }
  }
}
```

## 4. What is a Use Case (Interactor)?
A Use Case is a class that handles one specific business action (e.g., `LoginUserUseCase`).

- It takes input from the Presentation layer.
- It calls the Repository and returns the result.
- This keeps BLoCs and Controllers small and focused.

```dart
class LoginUserUseCase {
  final UserRepository repository;
  LoginUserUseCase(this.repository);

  Future<User> execute(String email, String password) {
    return repository.login(email, password);
  }
}
```

## 5. What is MVVM in Flutter?
MVVM stands for **Model-View-ViewModel**:
- **View:** The Flutter UI (Stateless or Stateful widgets).
- **ViewModel:** Holds the UI state and prepares data for the View (using `ChangeNotifier` or `StateNotifier`).
- **Model:** The data sources and business logic.

## 6. How is MVVM different from MVC?
- **MVC:** The Controller directly updates and controls the View.
- **MVVM:** The ViewModel knows nothing about the View. Instead, the View listens to the ViewModel (via Streams or Listeners) and rebuilds when data changes.

## 7. What is Dependency Injection (DI)?
Dependency Injection means passing a class's dependencies from the outside instead of creating them inside the class.

- Makes code easier to reuse.
- Makes unit testing simple because you can pass in mock objects.

```dart
// BAD: Hardcoded dependency
class LoginController {
  final api = ApiService();
}

// GOOD: Injected dependency
class LoginController {
  final ApiService api;
  LoginController({required this.api});
}
```

## 8. What is `get_it`?
`get_it` is a popular Service Locator package for Dart. It acts as a central registry where you register dependencies (like Repositories or ViewModels) and grab them anywhere in your app.

```dart
final getIt = GetIt.instance;

void setup() {
  getIt.registerSingleton<ApiService>(ApiService());
  getIt.registerFactory<LoginBloc>(() => LoginBloc(getIt()));
}

// Later in UI:
final api = getIt<ApiService>();
```

## 9. What is the difference between a Singleton and a Factory in DI?
- **Singleton:** Created only once. Every request returns the exact same instance. Good for API clients and databases.
- **Factory:** Creates a brand new instance every time you request it. Good for BLoCs and ViewModels.

## 10. What is `injectable`?
`injectable` is a code-generation package that works with `get_it`. You add annotations like `@injectable` or `@singleton` to your classes, and `build_runner` writes the `getIt.register...` setup code for you.

## 11. Explain SOLID principles briefly.
1. **S — Single Responsibility:** A class should have only one job.
2. **O — Open/Closed:** Open for extension, closed for modification.
3. **L — Liskov Substitution:** A subclass should work anywhere its parent class is expected.
4. **I — Interface Segregation:** Many small, specific interfaces are better than one huge interface.
5. **D — Dependency Inversion:** Depend on abstractions (interfaces), not concrete classes.

## 12. How do you implement Dependency Inversion in Flutter?
- Create an abstract class (interface) in the **Domain layer** (e.g., `UserRepository`).
- Implement it in the **Data layer** (`UserRepositoryImpl`).
- Make your UI and Use Cases depend only on the abstract `UserRepository`.
- Connect the interface to the real class during DI setup.

## 13. What is the DTO (Data Transfer Object) pattern?
A DTO (or Model) matches the exact JSON format from an API. You write a mapper function (like `toEntity()`) to convert the DTO into a clean **Entity** for your Domain layer. This protects your app if the API structure changes.

## 14. What is the difference between an Entity and a Model?
- **Model:** Knows about JSON, APIs, and serialization (like `@JsonSerializable`).
- **Entity:** A plain Dart class for core business data. It knows nothing about JSON, APIs, or databases.

## 15. What is Equatable?
`Equatable` is a Dart package that automatically implements `==` and `hashCode` for your classes. In BLoC, it helps check if two states hold the same data so the UI does not rebuild unnecessarily.

```dart
class UserState extends Equatable {
  final String name;
  UserState(this.name);

  @override
  List<Object> get props => [name];
}
```

## 16. What is Freezed?
`Freezed` is a code generator for creating immutable data classes and union (sealed) types in Dart. It automatically generates `copyWith`, `toString`, `==`, and pattern matching methods (`when`, `map`).

```dart
@freezed
class NetworkState with _$NetworkState {
  const factory NetworkState.loading() = Loading;
  const factory NetworkState.success(String data) = Success;
  const factory NetworkState.error(String msg) = Error;
}
```

## 17. What is the Singleton Pattern and why is it an anti-pattern in UI?
A Singleton ensures only one instance of a class exists across the whole app.

- **Why it's bad for UI/testing:** Global static singletons keep their state between tests, making unit tests hard to isolate and debug.
- **Better approach:** Use a Dependency Injection container or Service Locator like `get_it`.

## 18. What is the Repository vs Service?
- **Service:** Performs a specific action or task (e.g., `StripePaymentService`).
- **Repository:** Manages data collections. It hides whether data comes from an API or a local cache.

## 19. How do you handle Environment Variables (Flavors)?
- Pass values at build time using `--dart-define`, then read them with `String.fromEnvironment()`.
- Or use a package like `flutter_dotenv` to load them from a `.env` file.

```bash
flutter run --dart-define=API_URL=https://dev.api.com
```

## 20. What is the Observer Pattern?
In the Observer Pattern, one object (the Subject) keeps a list of listeners (Observers) and notifies them whenever its state changes. In Flutter, `ChangeNotifier` and `Stream` use this pattern.
