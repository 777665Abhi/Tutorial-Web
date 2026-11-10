---
title: "Module 5: Networking, APIs & Storage"
description: "Dio with interceptors and typed error handling, JSON serialization, the repository pattern, SharedPreferences, secure storage and local databases."
---

Networking code is where apps crash in the field. The happy path is ten lines; everything that matters is the other ninety — timeouts, token refresh, malformed payloads, offline, and the cache that decides whether your app opens instantly or shows a spinner.

This module builds a layered data stack: **models** (dumb data) → **data source** (HTTP and local) → **repository** (the decision layer) → **providers** (what the UI watches).

---

## Part 1: Models and JSON Serialization

### 5.1 Writing Models That Survive Bad Payloads

**What.** A model converts untyped `Map<String, dynamic>` into a typed Dart object. The conversion is where you decide what happens when the server sends something unexpected.

**Manual parsing** is fine for small models and makes the failure behaviour explicit:

```dart
class Order {
  const Order({
    required this.id,
    required this.status,
    required this.total,
    required this.placedAt,
    this.trackingUrl,
  });

  final String id;
  final OrderStatus status;
  final Money total;
  final DateTime placedAt;
  final String? trackingUrl;

  factory Order.fromJson(Map<String, dynamic> json) {
    // A map pattern validates the SHAPE and the TYPES in one step.
    // If anything is missing or the wrong type, we throw a FormatException
    // with a useful message instead of a bare "type 'Null' is not a subtype".
    if (json
        case {
          'id': final String id,
          'status': final String status,
          'total_minor': final int totalMinor,
          'currency': final String currency,
          'placed_at': final String placedAt,
        }) {
      return Order(
        id: id,
        status: OrderStatus.fromWire(status),
        total: Money(totalMinor, currency),
        // Never trust a date string — parse defensively.
        placedAt: DateTime.tryParse(placedAt)?.toLocal() ??
            (throw FormatException('Bad placed_at: $placedAt')),
        // Optional fields use `as ...?` so a missing key is simply null.
        trackingUrl: json['tracking_url'] as String?,
      );
    }
    throw FormatException('Malformed order payload: $json');
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'status': status.name,
        'total_minor': total.amountMinor,
        'currency': total.currency,
        'placed_at': placedAt.toUtc().toIso8601String(),
        if (trackingUrl != null) 'tracking_url': trackingUrl,
      };

  Order copyWith({OrderStatus? status, String? trackingUrl}) => Order(
        id: id,
        status: status ?? this.status,
        total: total,
        placedAt: placedAt,
        trackingUrl: trackingUrl ?? this.trackingUrl,
      );
}
```

**Code generation** is the production answer once you have more than a handful of models. Add `json_serializable` and `build_runner`, then:

```dart
part 'order.g.dart';

@JsonSerializable(fieldRename: FieldRename.snake)   // id → id, placedAt → placed_at
class Order {
  const Order({required this.id, required this.placedAt});

  final String id;
  final DateTime placedAt;

  factory Order.fromJson(Map<String, dynamic> json) => _$OrderFromJson(json);
  Map<String, dynamic> toJson() => _$OrderToJson(this);
}
```

Run `dart run build_runner build --delete-conflicting-outputs` to generate. Pairing it with **`freezed`** additionally generates `copyWith`, `==`, `hashCode` and `toString`, which removes the hand-written boilerplate from Module 1 entirely.

#### Pitfalls and best practices

- **Parse JSON off the UI thread when payloads are large.** `jsonDecode` on a 2 MB response blocks the frame. Wrap it: `final orders = await compute(_parseOrders, responseBody);` — `compute` spawns an isolate, and the function must be top-level or static.
- **Store dates in UTC, display in local.** `toUtc().toIso8601String()` on the way out, `.toLocal()` on the way in. Mixing them produces bugs that only appear for users in other time zones.
- **Never use `double` for money.** Minor units as `int`, as in Module 1.
- **A missing optional field and an explicit `null` should behave identically.** `json['x'] as String?` handles both; `json['x']! as String` handles neither.

---

## Part 2: HTTP with Dio

### 5.2 Why Dio

The `http` package is a fine, minimal client. **Dio** is the production choice because it provides the three things every real app needs and `http` leaves to you: **interceptors** (auth, logging, retry), **first-class timeouts and cancellation**, and **structured errors** (`DioException` with a `type`).

### 5.3 A Typed Failure Model

Before any networking code, define what failure *means* to your app. Mapping every transport error into a small, sealed domain vocabulary is what lets the UI show a useful message instead of "Exception: DioException [bad response]".

```dart
sealed class AppFailure implements Exception {
  const AppFailure(this.message);
  final String message;
}

final class NetworkFailure extends AppFailure {
  const NetworkFailure() : super('No internet connection.');
}

final class TimeoutFailure extends AppFailure {
  const TimeoutFailure() : super('The server took too long to respond.');
}

final class UnauthorizedFailure extends AppFailure {
  const UnauthorizedFailure() : super('Your session expired. Please sign in.');
}

final class ServerFailure extends AppFailure {
  const ServerFailure(this.statusCode, super.message);
  final int statusCode;
}

final class ParseFailure extends AppFailure {
  const ParseFailure() : super('The server sent an unexpected response.');
}
```

### 5.4 Configuring Dio with Interceptors

```dart
Dio createDio({required String baseUrl, required TokenStore tokens}) {
  final dio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      // These three are distinct. All of them must be set.
      connectTimeout: const Duration(seconds: 10),   // establishing the socket
      receiveTimeout: const Duration(seconds: 20),   // between received bytes
      sendTimeout: const Duration(seconds: 20),      // uploading the body
      headers: {'Accept': 'application/json'},
      // Treat only 2xx as success; everything else becomes a DioException
      // we can map centrally, rather than being checked at each call site.
      validateStatus: (status) => status != null && status >= 200 && status < 300,
    ),
  );

  dio.interceptors.addAll([
    _AuthInterceptor(dio: dio, tokens: tokens),
    // Keep logging out of release builds — it leaks tokens into logcat.
    if (kDebugMode)
      LogInterceptor(requestBody: true, responseBody: true, logPrint: debugPrint),
  ]);

  return dio;
}

/// Attaches the access token, and transparently refreshes it on a 401.
class _AuthInterceptor extends QueuedInterceptor {
  _AuthInterceptor({required this.dio, required this.tokens});

  final Dio dio;
  final TokenStore tokens;

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await tokens.accessToken;
    if (token != null) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    // Only attempt refresh once per request — the `_retried` flag stops
    // an infinite loop when the refresh endpoint itself returns 401.
    final isAuthError = err.response?.statusCode == 401;
    final alreadyRetried = err.requestOptions.extra['_retried'] == true;

    if (!isAuthError || alreadyRetried) {
      return handler.next(err);
    }

    try {
      await tokens.refresh();
    } catch (_) {
      await tokens.clear();
      return handler.next(err);     // refresh failed: surface the 401
    }

    // Replay the original request with the new token.
    final options = err.requestOptions..extra['_retried'] = true;
    options.headers['Authorization'] = 'Bearer ${await tokens.accessToken}';

    try {
      final response = await dio.fetch<dynamic>(options);
      handler.resolve(response);    // the caller never sees the 401
    } on DioException catch (e) {
      handler.next(e);
    }
  }
}
```

**`QueuedInterceptor` rather than `Interceptor` is deliberate.** It processes requests one at a time, so when five parallel requests all hit a 401, only the first triggers a refresh and the rest wait for it — instead of five simultaneous refresh calls racing each other and invalidating one another's tokens.

### 5.5 The Remote Data Source

```dart
class OrderRemoteDataSource {
  const OrderRemoteDataSource(this._dio);

  final Dio _dio;

  Future<List<Order>> fetchOrders({
    required String customerId,
    CancelToken? cancelToken,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/orders',
        queryParameters: {'customer_id': customerId},
        // A CancelToken lets you abort in-flight requests — essential for
        // search-as-you-type and for cancelling when a screen is disposed.
        cancelToken: cancelToken,
      );

      final data = response.data?['orders'] as List<dynamic>?;
      if (data == null) throw const ParseFailure();

      return data
          .cast<Map<String, dynamic>>()
          .map(Order.fromJson)
          .toList(growable: false);
    } on DioException catch (e) {
      throw _mapDioException(e);
    } on FormatException {
      throw const ParseFailure();
    } on TypeError {
      // Thrown by a bad `as` cast — still a parsing problem to the user.
      throw const ParseFailure();
    }
  }
}

/// One place that translates transport errors into domain failures.
AppFailure _mapDioException(DioException e) => switch (e.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.sendTimeout ||
      DioExceptionType.receiveTimeout =>
        const TimeoutFailure(),
      DioExceptionType.connectionError => const NetworkFailure(),
      DioExceptionType.badResponse => switch (e.response?.statusCode) {
          401 || 403 => const UnauthorizedFailure(),
          final int code => ServerFailure(
              code,
              // Prefer the server's own message when it sends one.
              (e.response?.data is Map
                      ? (e.response!.data as Map)['message'] as String?
                      : null) ??
                  'Request failed ($code).',
            ),
          null => const ServerFailure(0, 'Request failed.'),
        },
      DioExceptionType.cancel => const ServerFailure(0, 'Request cancelled.'),
      _ => const ServerFailure(0, 'Something went wrong.'),
    };
```

#### Pitfalls and best practices

- **Set all three timeouts.** A `connectTimeout` alone will not save you from a server that accepts the connection and then stalls forever.
- **Cancel in-flight requests on dispose.** Hold a `CancelToken`, call `token.cancel()` in `dispose` or `ref.onDispose`. Without it, a user swiping through screens accumulates orphaned requests, each holding a response buffer.
- **Never log request or response bodies in release.** `LogInterceptor` will happily print bearer tokens, and on Android those go to logcat where any app with the right permission can read them.
- **Map errors once, at the data source boundary.** If `DioException` reaches your widgets, your UI layer now depends on your HTTP client, and swapping it means touching every screen.

---

## Part 3: The Repository Layer

**What.** A repository decides *where* data comes from — network, cache, or both — and is the only layer the rest of the app talks to. It is what makes offline support and instant-open caching possible without the UI knowing anything about it.

```dart
class OrderRepository {
  OrderRepository({
    required OrderRemoteDataSource remote,
    required OrderLocalDataSource local,
  })  : _remote = remote,
        _local = local;

  final OrderRemoteDataSource _remote;
  final OrderLocalDataSource _local;

  /// Stale-while-revalidate: emit the cache immediately so the screen
  /// paints with content, then emit fresh data when it arrives.
  /// Returning a Stream (rather than a Future) is what makes this possible.
  Stream<List<Order>> watchOrders(String customerId) async* {
    final cached = await _local.getOrders(customerId);
    if (cached.isNotEmpty) yield cached;

    try {
      final fresh = await _remote.fetchOrders(customerId: customerId);
      await _local.saveOrders(customerId, fresh);
      yield fresh;
    } on AppFailure {
      // Offline with a usable cache is a success, not an error.
      if (cached.isEmpty) rethrow;
    }
  }
}
```

---

## Part 4: Local Storage

Choosing storage is mostly about matching the tool to the shape of the data.

- **`shared_preferences`** — a few primitive key/value pairs: theme mode, onboarding seen, last tab. Backed by `SharedPreferences` on Android and `NSUserDefaults` on iOS. Not encrypted, not for large data, and the whole file is loaded into memory.
- **`flutter_secure_storage`** — anything sensitive: tokens, API keys, PINs. Backed by the Android Keystore and the iOS Keychain. Slower per read, so cache the value in memory for the session.
- **A local database** — structured collections you query, sort or watch: cached orders, messages, offline queues. **Hive** is the simplest (a fast, pure-Dart key/value and object store with no native dependency), while **Drift** is the right choice when you need real relational queries, joins and migrations over SQLite.
- **The file system** (`path_provider`) — images, downloads, exports. Note the distinction: `getApplicationDocumentsDirectory()` is backed up and persists; `getTemporaryDirectory()` can be cleared by the OS at any time.

### 5.6 SharedPreferences Behind an Interface

Never let `SharedPreferences` leak into your widgets. Wrapping it keeps the call sites typed and the implementation swappable.

```dart
class SettingsStore {
  SettingsStore(this._prefs);

  final SharedPreferences _prefs;

  static const _kThemeMode = 'theme_mode';
  static const _kOnboarded = 'onboarded';

  ThemeMode get themeMode => switch (_prefs.getString(_kThemeMode)) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        _ => ThemeMode.system,
      };

  // Writes are async: they return once the value has hit disk.
  Future<void> setThemeMode(ThemeMode mode) =>
      _prefs.setString(_kThemeMode, mode.name);

  bool get hasOnboarded => _prefs.getBool(_kOnboarded) ?? false;
  Future<void> setOnboarded() => _prefs.setBool(_kOnboarded, true);
}

/// Initialise once at startup so reads can be synchronous afterwards.
final settingsStoreProvider = Provider<SettingsStore>((ref) {
  throw UnimplementedError('Override in main() after SharedPreferences loads');
});

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();   // required before plugin use
  final prefs = await SharedPreferences.getInstance();

  runApp(
    ProviderScope(
      // Overriding a throwing provider is the idiomatic Riverpod way to
      // inject something that can only be created asynchronously.
      overrides: [settingsStoreProvider.overrideWithValue(SettingsStore(prefs))],
      child: const MyApp(),
    ),
  );
}
```

### 5.7 A Local Database with Hive

```dart
class OrderLocalDataSource {
  static const _boxName = 'orders_cache';

  Future<Box<String>> get _box async =>
      Hive.isBoxOpen(_boxName) ? Hive.box<String>(_boxName)
                              : await Hive.openBox<String>(_boxName);

  /// Storing JSON strings keeps the cache schema-free, which means a model
  /// change cannot corrupt the box — worst case, a stale entry fails to
  /// parse and is discarded. Hive TypeAdapters are faster but require
  /// migration discipline when fields change.
  Future<void> saveOrders(String customerId, List<Order> orders) async {
    final box = await _box;
    await box.put(
      customerId,
      jsonEncode({
        'cached_at': DateTime.now().toUtc().toIso8601String(),
        'orders': orders.map((o) => o.toJson()).toList(),
      }),
    );
  }

  Future<List<Order>> getOrders(
    String customerId, {
    Duration maxAge = const Duration(hours: 6),
  }) async {
    final box = await _box;
    final raw = box.get(customerId);
    if (raw == null) return const [];

    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final cachedAt = DateTime.parse(decoded['cached_at'] as String);

      // Expire stale entries rather than serving data from last week.
      if (DateTime.now().toUtc().difference(cachedAt) > maxAge) {
        await box.delete(customerId);
        return const [];
      }

      return (decoded['orders'] as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(Order.fromJson)
          .toList();
    } catch (_) {
      // A corrupt or outdated entry is never worth crashing over.
      await box.delete(customerId);
      return const [];
    }
  }
}

Future<void> initStorage() async {
  await Hive.initFlutter();     // picks the right directory on every platform
}
```

#### Pitfalls and best practices

- **Always version your cache and handle parse failures by deleting the entry.** A shipped model change that breaks deserialisation will otherwise crash every returning user on launch — and they cannot fix it without reinstalling.
- **Give every cache entry a TTL.** A cache with no expiry is a bug report waiting to be filed as "the app shows old prices".
- **`WidgetsFlutterBinding.ensureInitialized()` before any plugin call in `main`.** Without it, platform channels are not ready and the call fails.
- **Never put tokens in `SharedPreferences`.** On a rooted or jailbroken device they are plain text. Use secure storage.
- **Do not open and close boxes per operation.** Open once at startup, keep the handle. Opening a box reads and deserialises the whole file.
- **Migrate deliberately.** Keep a `schema_version` key; on launch, compare it, and clear or transform caches when it changes. This is the cheapest insurance in mobile development.

---

## Module 5 Recap

- **Parse defensively.** Map patterns validate shape and type together; large payloads belong in `compute`.
- **Dio's interceptors are the point** — auth refresh with `QueuedInterceptor`, logging in debug only.
- **Map transport errors into a sealed domain failure type once**, at the data source boundary.
- **Set all three timeouts and cancel on dispose.**
- **The repository decides network vs cache**; stale-while-revalidate via a `Stream` makes apps feel instant.
- **Match storage to data:** preferences for primitives, secure storage for secrets, Hive or Drift for collections, the file system for blobs.
- **Every cache needs a TTL, a version, and a safe failure mode.**

**Next up — Module 6: Animations & UI Polish**, where the data finally arrives on screen with some grace.
