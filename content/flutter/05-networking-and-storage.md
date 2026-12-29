---
title: "Module 5: Networking, APIs & Storage"
description: "Fetch data over HTTP, turn JSON into typed models, handle failures properly, and store data locally with SharedPreferences and Hive."
---

Your screens need data. This module covers getting it from a server, converting it into Dart objects you can trust, handling the many ways that goes wrong, and keeping a copy on the device.

**How this module is organised:**

- **Part 1 is for beginners.** Making a request and parsing JSON.
- **Part 2 is intermediate.** Dio, typed errors, and the repository pattern.
- **Part 3 is advanced.** Interceptors, token refresh, and local databases.

---

## Part 1 — Beginner: HTTP and JSON

### 5.1 Making a Request

The `http` package is the simplest way to start:

```yaml
dependencies:
  http: ^1.2.0
```

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

Future<List<dynamic>> fetchOrders() async {
  final response = await http.get(
    Uri.parse('https://api.example.com/orders'),
  );

  // Always check the status. A 404 still returns a response object,
  // and its body will not be the JSON you expect.
  if (response.statusCode != 200) {
    throw Exception('Request failed: ${response.statusCode}');
  }

  return jsonDecode(response.body) as List<dynamic>;
}
```

### 5.2 Turning JSON Into Objects

`jsonDecode` gives you `Map<String, dynamic>` — untyped, and a source of runtime crashes. Convert it to a real class immediately.

```dart
class Order {
  const Order({
    required this.id,
    required this.total,
    required this.createdAt,
  });

  final String id;
  final double total;
  final DateTime createdAt;

  factory Order.fromJson(Map<String, dynamic> json) {
    return Order(
      id: json['id'] as String,
      // JSON numbers may arrive as int or double. num handles both.
      total: (json['total'] as num).toDouble(),
      createdAt: DateTime.parse(json['created_at'] as String),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'total': total,
        'created_at': createdAt.toIso8601String(),
      };
}
```

Parsing a list:

```dart
final decoded = jsonDecode(response.body) as List<dynamic>;
final orders = decoded
    .map((item) => Order.fromJson(item as Map<String, dynamic>))
    .toList();
```

### 5.3 Surviving a Bad Payload

Real APIs send nulls where you expected values, strings where you expected numbers, and fields that disappear without warning. A parser that assumes perfection crashes for real users.

```dart
factory Order.fromJson(Map<String, dynamic> json) {
  return Order(
    // Fall back rather than crash on a missing id.
    id: json['id'] as String? ?? '',

    // num.tryParse handles the server sending "12.50" as a string.
    total: switch (json['total']) {
      final num n => n.toDouble(),
      final String s => double.tryParse(s) ?? 0,
      _ => 0,
    },

    // tryParse returns null instead of throwing on a malformed date.
    createdAt: DateTime.tryParse(json['created_at'] as String? ?? '') ??
        DateTime.fromMillisecondsSinceEpoch(0),
  );
}
```

#### Common mistakes

- **Letting `Map<String, dynamic>` reach your widgets.** Every typo then becomes a runtime crash, and a server change ripples through your whole UI. Parse at the boundary, once.
- **Using `as` where the type is not guaranteed.** `json['total'] as double` throws when the server sends `12` instead of `12.0`. Use `num` and convert.
- **Writing `fromJson` by hand in a large app.** It is fine for a few models and tedious for fifty. `json_serializable` or `freezed` generate it for you.

---

## Part 2 — Intermediate: Dio and Repositories

### 5.4 Why Dio

`http` is fine for simple cases. For a real app you want interceptors, timeouts, cancellation and structured errors built in. Dio provides all of them.

```yaml
dependencies:
  dio: ^5.4.0
```

```dart
final dio = Dio(
  BaseOptions(
    baseUrl: 'https://api.example.com',
    // Without timeouts, a dead network leaves requests hanging forever
    // and your spinner spins indefinitely.
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 15),
    headers: {'Accept': 'application/json'},
  ),
);

final response = await dio.get<List<dynamic>>('/orders');
```

Dio decodes JSON for you and throws a `DioException` on a non-2xx status, so the status check is handled.

### 5.5 Typed Failures

Throwing raw exceptions pushes the problem to every caller, who then writes a generic "Something went wrong". Convert failures into types your UI can respond to intelligently.

```dart
sealed class Failure {
  const Failure(this.message);
  final String message;
}

class NetworkFailure extends Failure {
  const NetworkFailure() : super('No internet connection');
}

class ServerFailure extends Failure {
  const ServerFailure(this.statusCode) : super('Server error ($statusCode)');
  final int statusCode;
}

class UnauthorizedFailure extends Failure {
  const UnauthorizedFailure() : super('Please sign in again');
}

class ParseFailure extends Failure {
  const ParseFailure() : super('Unexpected response from server');
}
```

Map Dio's exceptions onto them in one place:

```dart
Failure mapDioException(DioException e) {
  return switch (e.type) {
    DioExceptionType.connectionTimeout ||
    DioExceptionType.receiveTimeout ||
    DioExceptionType.connectionError =>
      const NetworkFailure(),

    DioExceptionType.badResponse => switch (e.response?.statusCode) {
        401 || 403 => const UnauthorizedFailure(),
        final code? => ServerFailure(code),
        _ => const ServerFailure(0),
      },

    _ => const ServerFailure(0),
  };
}
```

Now the UI can offer retry for a network failure, sign the user out on 401, and show a message otherwise — instead of one unhelpful string for everything.

### 5.6 The Repository

A repository is the single place your app asks for a kind of data. It hides whether the answer came from the network or the cache.

```dart
class OrderRepository {
  OrderRepository({required this.remote, required this.local});

  final OrderRemoteDataSource remote;
  final OrderLocalDataSource local;

  Future<List<Order>> getOrders({bool forceRefresh = false}) async {
    if (!forceRefresh) {
      final cached = await local.getOrders();
      if (cached.isNotEmpty) return cached;
    }

    try {
      final fresh = await remote.fetchOrders();
      await local.saveOrders(fresh);     // keep the cache current
      return fresh;
    } on DioException catch (e) {
      // Offline but with a cache: showing stale data beats an error screen.
      final cached = await local.getOrders();
      if (cached.isNotEmpty) return cached;
      throw mapDioException(e);
    }
  }
}
```

**The rule that makes this worth doing:** your widgets and notifiers depend on `OrderRepository`, never on Dio. Swap the API for a different backend and nothing above the repository changes. Tests pass a fake repository with no network at all.

---

## Part 3 — Advanced: Interceptors and Local Databases

### 5.7 Interceptors

An interceptor runs on every request or response. Use them for concerns that apply everywhere.

```dart
dio.interceptors.add(
  InterceptorsWrapper(
    onRequest: (options, handler) async {
      final token = await tokenStorage.read();
      if (token != null) {
        options.headers['Authorization'] = 'Bearer $token';
      }
      handler.next(options);          // continue the chain
    },
    onError: (error, handler) {
      logger.warning('Request failed: ${error.requestOptions.path}');
      handler.next(error);
    },
  ),
);
```

**Token refresh** is the case worth getting right. If ten requests fail with a 401 at once, a naive implementation fires ten refresh calls — and nine of them fail because the first one rotated the token.

`QueuedInterceptor` processes one at a time, which solves it:

```dart
class AuthInterceptor extends QueuedInterceptor {
  AuthInterceptor(this._dio, this._tokenStorage);

  final Dio _dio;
  final TokenStorage _tokenStorage;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response?.statusCode != 401) return handler.next(err);

    // Because this is queued, the second failing request waits here and
    // then finds the already-refreshed token.
    try {
      final refreshed = await _tokenStorage.refresh();
      if (refreshed == null) return handler.next(err);

      // Retry the original request with the new token.
      final options = err.requestOptions;
      options.headers['Authorization'] = 'Bearer $refreshed';
      final response = await _dio.fetch(options);
      handler.resolve(response);
    } catch (_) {
      await _tokenStorage.clear();
      handler.next(err);
    }
  }
}
```

**Never log request or response bodies in a release build.** Tokens and personal data end up in device logs:

```dart
if (kDebugMode) {
  dio.interceptors.add(LogInterceptor(responseBody: true));
}
```

### 5.8 SharedPreferences

For small values — a theme choice, a flag, the last selected tab — `SharedPreferences` is enough.

Put it behind an interface so your code does not depend on it directly:

```dart
abstract interface class SettingsStore {
  Future<bool> isDarkMode();
  Future<void> setDarkMode(bool value);
}

class SharedPrefsSettingsStore implements SettingsStore {
  SharedPrefsSettingsStore(this._prefs);

  final SharedPreferences _prefs;
  static const _darkModeKey = 'dark_mode';

  @override
  Future<bool> isDarkMode() async => _prefs.getBool(_darkModeKey) ?? false;

  @override
  Future<void> setDarkMode(bool value) async =>
      _prefs.setBool(_darkModeKey, value);
}
```

The interface means tests use an in-memory fake, with no plugin and no device.

**Never store tokens or passwords here.** It is plain text, readable on a rooted device. Use `flutter_secure_storage`, which is backed by the iOS Keychain and Android Keystore.

### 5.9 Hive

For structured local data — a cache of orders, offline records — you want a database. Hive is fast, pure Dart, and needs no native setup.

```dart
@HiveType(typeId: 0)
class OrderEntity extends HiveObject {
  OrderEntity({required this.id, required this.total});

  @HiveField(0)
  final String id;

  @HiveField(1)
  final double total;
}
```

```dart
Future<void> initStorage() async {
  await Hive.initFlutter();
  Hive.registerAdapter(OrderEntityAdapter());   // generated
  await Hive.openBox<OrderEntity>('orders');
}

class HiveOrderLocalDataSource implements OrderLocalDataSource {
  final _box = Hive.box<OrderEntity>('orders');

  @override
  Future<List<Order>> getOrders() async =>
      _box.values.map((e) => e.toDomain()).toList();

  @override
  Future<void> saveOrders(List<Order> orders) async {
    await _box.clear();
    await _box.putAll({for (final o in orders) o.id: o.toEntity()});
  }

  // watch() emits on every change, which pairs well with StreamProvider.
  Stream<List<Order>> watchOrders() =>
      _box.watch().map((_) => _box.values.map((e) => e.toDomain()).toList());
}
```

#### Common mistakes

- **Never change or reuse a `@HiveField` number.** The number is how stored data is matched to a field. Reusing one makes old records decode into the wrong field, silently. Only ever add new numbers.
- **Storing your domain model directly.** Keep a separate entity class for storage. Otherwise a change to your app model breaks every record already on disk.
- **Opening boxes lazily all over the app.** Open them once at startup, before `runApp`, so no screen has to handle a not-yet-open box.

**If you need real SQL** — joins, complex queries, migrations — use `drift` instead. It is type-safe, generates code from your schema, and verifies queries at compile time.

---

## Module 5 Recap

**The basics:**

- Check the status code; a failed request still returns a response.
- Parse JSON into typed classes at the boundary, never in widgets.
- Assume the payload is imperfect: use `num`, `tryParse` and fallbacks.

**Structure:**

- Dio for timeouts, interceptors and structured errors.
- Map exceptions to a sealed `Failure` type so the UI can respond intelligently.
- A repository hides where data came from; everything above depends on it, not Dio.

**Going deeper:**

- `QueuedInterceptor` for token refresh, so concurrent 401s refresh once.
- Never log bodies in release; never put tokens in `SharedPreferences`.
- Hive for local storage, with separate entity classes and stable field numbers.

**Next up — Module 6: Animations & UI Polish**, where the app starts to feel finished.
