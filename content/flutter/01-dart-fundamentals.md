---
title: "Module 1: Dart Fundamentals for Flutter"
description: "Variables, sound null safety, Dart 3 pattern matching, OOP with mixins and sealed classes, and async programming with Futures and Streams."
---

Every Flutter problem you will ever debug is, underneath, a Dart problem. A widget rebuilds too often because a `const` constructor was missed. A screen leaks memory because a `StreamSubscription` was never cancelled. A null check passes analysis but throws at runtime because a field was promoted when it shouldn't have been.

This module covers the Dart you actually need before writing serious Flutter code. It assumes **Dart 3.x** throughout — records, patterns, sealed classes and class modifiers are used as the default style, not as exotic extras.

---

## Part 1: Syntax, Variables and Null Safety

### 1.1 Variables, `final`, and `const`

**What.** Dart has three ways to declare a binding: 
-  `var` (mutable, type inferred)
-  `final` (assigned once at runtime)
-  `const` (assigned once at compile time).

**Why it matters in Flutter.** 
`const` is not a style preference — it is a performance primitive. A `const` widget is **canonicalised**: Dart creates exactly one instance of it for the entire program, and Flutter's element-tree diffing can skip rebuilding that subtree entirely because the old and new widget are literally the same object.

```dart
void main() {
  // Type inference: Dart knows these are String, int, double.
  var title = 'Orders';
  final createdAt = DateTime.now();   // runtime value, fixed after assignment
  const maxRetries = 3;               // compile-time value, baked into the binary

  // createdAt = DateTime.now();      // Compile error: final can only be set once.

  // `final` freezes the REFERENCE, not the object it points to.
  final tags = <String>['new'];
  tags.add('sale');                   // Allowed — the list itself is mutable.
  // tags = [];                       // Not allowed — rebinding the reference.

  // `const` freezes the object too, deeply.
  const frozen = <String>['a', 'b'];
  // frozen.add('c');                 // Runtime error: Unsupported operation.

  // Explicit types are still worth writing on public APIs and empty literals,
  // where inference would otherwise land on `dynamic` or the wrong type.
  final Map<String, int> counts = {};
}
```

**`late` — deferred and lazy initialisation.**

```dart
class OrderRepository {
  // 1. "I promise to assign this before anything reads it."
  //    Useful when the value needs `this`, or comes from an init() call.
  late final ApiClient _client;

  // 2. Lazy: the expensive computation runs on FIRST READ, not at construction.
  //    If nothing ever reads `_cache`, the work never happens.
  late final Map<String, Order> _cache = _loadFromDisk();

  void init(ApiClient client) => _client = client;

  Map<String, Order> _loadFromDisk() {
    /* expensive */
    return {};
  }
}
```

#### Pitfalls and best practices

- **Prefer `final` by default, `var` only when you genuinely reassign.** This is not pedantry: an immutable binding is one less thing to hold in your head, and the Dart analyser can optimise around it.
- **`late` without lazy initialisation is a deferred crash.** `late final ApiClient _client;` throws `LateInitializationError` if something reads it before `init()` runs, and that failure surfaces at a random call site rather than at construction. Use constructor injection where you can; reserve `late` for values that genuinely cannot exist at construction time, such as an `AnimationController` that needs `this` as its `vsync`.
- **`const` constructors are free performance.** Mark every widget constructor `const` when all its fields are `final` and the types allow it, then call it as `const MyWidget()`. Enable the `prefer_const_constructors` lint so the analyser catches the ones you miss.

### 1.2 Sound Null Safety

**What.** In Dart, `String` and `String?` are different types. A `String` can never hold null, and the compiler enforces it. "Sound" means the guarantee is total — there is no escape hatch where a non-nullable variable secretly becomes null, so the compiler can optimise on the assumption and skip null checks in generated code.

**Why.** It converts an entire class of runtime crashes into compile errors.

```dart
void demonstrateNullSafety() {
  String name = 'Ada';          // Can never be null.
  String? nickname;             // Defaults to null, explicitly allowed.

  // ?.  — safe call: evaluates to null instead of throwing.
  final int? length = nickname?.length;

  // ??  — default value when the left side is null.
  final display = nickname ?? name;

  // ??= — assign only if currently null.
  nickname ??= 'Addie';

  // ...  — chain safe calls; the whole chain short-circuits to null.
  final initial = nickname?.trim().substring(0, 1).toUpperCase();

  // !   — "I assert this is not null." Throws if you are wrong.
  final forced = nickname!.length;
}
```

**Type promotion** is the mechanism that makes null safety pleasant rather than exhausting. After a null check, the analyser *promotes* the variable to its non-nullable type for the rest of the scope:

```dart
void printLength(String? value) {
  if (value == null) return;
  // From here on, `value` is promoted to `String` — no `!` needed.
  print(value.length);
}
```

**The promotion rule that trips everyone up:** promotion works on **local variables**. It does not work on **public or mutable fields**, because another thread of execution — a callback, a getter override, a subclass — could change them between the check and the use.

```dart
class Profile {
  String? nickname;               // public and mutable: does NOT promote
  final String? _email;           // private and final: DOES promote (Dart 3.2+)

  Profile(this.nickname, this._email);

  void bad() {
    if (nickname != null) {
      // print(nickname.length);  // Compile error: field cannot be promoted.
    }
  }

  void good() {
    // Copy to a local first. This is the idiomatic fix.
    final nick = nickname;
    if (nick != null) {
      print(nick.length);         // Promoted — safe and clean.
    }
  }

  void alsoGood() {
    if (_email != null) {
      print(_email.length);       // Private + final fields promote since Dart 3.2.
    }
  }
}
```

#### Pitfalls and best practices

- **Every `!` is a `TypeError` waiting to happen.** It does not make the value non-null; it asserts that it already is, and crashes if not. Treat each one as a claim you must be able to defend. The local-variable copy above removes most of them.
- **Do not make fields nullable to dodge initialisation order.** A nullable field forces every reader to handle a null that your design says is impossible. Prefer a required constructor parameter, a `late final`, or a sentinel default value.
- **In Flutter, a nullable state field usually means you are modelling "loading" badly.** `User? user` cannot distinguish "still loading" from "loaded, no user". A sealed `Result` type (section 2.4) expresses that properly.

### 1.3 Control Flow and Dart 3 Pattern Matching

**What.** Dart has the control flow you expect — `if`, `for`, `while`, `try` — plus a pattern-matching system added in Dart 3 that makes `switch` into a genuine expression and lets you destructure data inline.

**When to use patterns.** Any time you are branching on the *shape* of data: parsing JSON, handling a sealed state hierarchy, mapping status codes, or pulling several fields out of one object.

```dart
// --- switch EXPRESSIONS: every branch returns a value. Note `=>` and commas. ---
String describeStatus(int code) => switch (code) {
      200 || 201 || 204 => 'Success',          // logical-or pattern
      >= 400 && < 500 => 'Client error',       // relational patterns combined
      >= 500 => 'Server error',
      _ => 'Unexpected ($code)',               // wildcard — the default case
    };

// --- Guards: a `when` clause adds a condition to a pattern. ---
String shippingBand(int grams) => switch (grams) {
      < 0 => throw ArgumentError('Negative weight'),
      var g when g < 500 => 'Letter',
      var g when g < 2000 => 'Parcel',
      _ => 'Freight',
    };

// --- Destructuring: pull values out in the binding itself. ---
void destructuring() {
  final (lat, lng) = (12.97, 77.59);                 // record pattern
  final [first, second, ...rest] = [1, 2, 3, 4, 5];  // list pattern with rest
  final {'id': int id, 'title': String title} =      // map pattern, typed
      {'id': 7, 'title': 'Keyboard'};

  // Destructuring inside a for-in loop.
  final scores = {'ada': 99, 'alan': 95};
  for (final MapEntry(key: name, value: score) in scores.entries) {
    print('$name scored $score');
  }
}

// --- if-case: match one shape without a full switch. Perfect for raw JSON. ---
String? extractUserName(Map<String, dynamic> response) {
  // Matches the nested shape AND type-checks AND binds, in one expression.
  if (response case {'data': {'user': {'name': String name}}}) {
    return name;
  }
  return null;
}
```

**Collection literals support control flow directly**, which removes most of the list-building boilerplate from Flutter `children:` arrays:

```dart
List<String> buildMenu({required bool isAdmin, required List<String> recent}) {
  return [
    'Home',
    'Orders',
    if (isAdmin) 'Admin Panel',              // collection-if
    for (final item in recent) 'Recent: $item', // collection-for
    ...['Settings', 'Help'],                 // spread
    ...?_optionalExtras,                     // null-aware spread
  ];
}

const List<String>? _optionalExtras = null;
```

#### Pitfalls and best practices

- **Prefer `switch` expressions over `switch` statements when producing a value.** The expression form is exhaustiveness-checked against sealed types, so adding a new case to your state hierarchy becomes a compile error at every site that must handle it — which is exactly what you want.
- **A `_` wildcard defeats exhaustiveness checking.** If you add `_ =>` to a switch over a sealed type, the compiler stops telling you about new subtypes. Omit it deliberately on sealed hierarchies.
- **Map patterns do not require the map to match exactly** — extra keys are fine. That makes `if (json case {...})` an excellent, crash-free JSON parser for untrusted payloads, replacing a pile of `as` casts that would throw.

### 1.4 Functions, Parameters and Closures

```dart
// Named parameters with `required` and defaults — the Flutter standard.
Order createOrder({
  required String customerId,
  required List<String> items,
  String currency = 'INR',
  String? couponCode,              // optional because it is nullable
}) {
  return Order(customerId, items, currency, couponCode);
}

// Optional POSITIONAL parameters use square brackets.
String join(String a, [String? b, String? c]) =>
    [a, b, c].whereType<String>().join(' ');

// `typedef` names a function signature so it can be used as a type.
typedef OrderValidator = String? Function(Order order);

String? requireItems(Order o) => o.items.isEmpty ? 'Cart is empty' : null;

// Functions are first-class: pass them, store them, return them.
List<String> runValidators(Order o, List<OrderValidator> validators) =>
    validators.map((v) => v(o)).whereType<String>().toList();

// Closures capture their surrounding scope by REFERENCE, not by value.
Function makeCounter() {
  var count = 0;               // lives as long as the returned closure does
  return () => ++count;
}
```

#### Pitfalls and best practices

- **Use named parameters for anything with more than two arguments.** `createOrder(id, items, 'INR', null)` is unreadable at the call site and breaks silently when you reorder the parameters; the named form does not.
- **Closures keep their captured scope alive.** A closure that captures `this` inside a `State` object keeps that `State` — and its whole subtree — reachable by the garbage collector. This is the single most common memory leak in Flutter: a long-lived callback registered with a service and never removed.

---

## Part 2: Object-Oriented Dart

### 2.1 Classes, Constructors and Value Equality

**What.** Dart classes support initialising formal parameters (`this.x`), initializer lists, named constructors, `factory` constructors, and `const` constructors.

**Why value equality matters.** Dart's default `==` is identity — two separately created objects with identical fields are *not* equal. In Flutter that means `setState` with a new-but-equivalent object rebuilds the UI unnecessarily, and `Set`/`Map` deduplication silently fails.

```dart
/// An immutable value object. Note the `const` constructor and `final` fields.
class Money {
  const Money(this.amountMinor, this.currency)
      : assert(amountMinor >= 0, 'Money cannot be negative'); // initializer list

  /// Named constructor — a second entry point with a clearer intent.
  const Money.zero(this.currency) : amountMinor = 0;

  /// Factory constructor: may return a cached instance or a subtype,
  /// and can run logic BEFORE deciding what to construct.
  factory Money.fromJson(Map<String, dynamic> json) => Money(
        json['amount_minor'] as int,
        json['currency'] as String,
      );

  final int amountMinor;   // store money in minor units (paise/cents), never double
  final String currency;

  double get asDouble => amountMinor / 100;

  /// Operator overloading makes domain code read like arithmetic.
  Money operator +(Money other) {
    if (other.currency != currency) {
      throw ArgumentError('Cannot add $currency to ${other.currency}');
    }
    return Money(amountMinor + other.amountMinor, currency);
  }

  /// `copyWith` is the idiomatic way to "change" an immutable object.
  Money copyWith({int? amountMinor, String? currency}) => Money(
        amountMinor ?? this.amountMinor,
        currency ?? this.currency,
      );

  /// Value equality. `==` and `hashCode` MUST be overridden together.
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is Money &&
          other.amountMinor == amountMinor &&
          other.currency == currency;

  @override
  int get hashCode => Object.hash(amountMinor, currency);

  @override
  String toString() => '$currency ${asDouble.toStringAsFixed(2)}';
}
```

#### Pitfalls and best practices

- **Overriding `==` without `hashCode` corrupts every hash-based collection.** Two objects that are `==` but have different hash codes will both land in a `Set`, and `map[key]` will miss. `Object.hash(...)` handles the combining for you.
- **A `copyWith` using `??` cannot set a field back to null.** `copyWith(couponCode: null)` is indistinguishable from "don't change it". When you need nullable clearing, take a sentinel object or generate the class with `freezed`, which solves this properly.
- **Never model currency as `double`.** `0.1 + 0.2 != 0.3` in binary floating point. Store minor units as `int` and format on display, as above.

### 2.2 Inheritance, Abstract Classes and Interfaces

**What.** `extends` inherits implementation. `implements` takes only the *interface* and forces you to write every member yourself — and in Dart, **every class implicitly defines an interface**, so you can `implements` any class.

```dart
/// Abstract: cannot be instantiated; may hold shared implementation.
abstract class PaymentMethod {
  const PaymentMethod(this.label);

  final String label;

  /// Abstract member — subclasses must provide it.
  Future<PaymentResult> charge(Money amount);

  /// Concrete shared behaviour.
  bool canAfford(Money balance, Money amount) =>
      balance.amountMinor >= amount.amountMinor;
}

class UpiPayment extends PaymentMethod {
  const UpiPayment(this.vpa) : super('UPI');

  final String vpa;

  @override
  Future<PaymentResult> charge(Money amount) async {
    // ...call the UPI gateway
    return const PaymentResult.success();
  }
}

/// `implements` is how you write a test double without inheriting behaviour.
class FakePayment implements PaymentMethod {
  @override
  String get label => 'Fake';

  @override
  Future<PaymentResult> charge(Money amount) async =>
      const PaymentResult.success();

  @override
  bool canAfford(Money balance, Money amount) => true;
}
```

**Class modifiers (Dart 3)** let a library author state the rules instead of writing them in a doc comment:

- `base` — subtypes must also be `base`/`final`/`sealed`; they may extend but not `implements`.
- `interface` — others may `implements` it but not `extends` it.
- `final` — closed to both extension and implementation outside the library.
- `sealed` — implicitly abstract and final, and the compiler knows the complete subtype list.

### 2.3 Mixins

**What.** A mixin is reusable behaviour that can be mixed into many unrelated classes without a shared base class.

**When.** When several classes need the same capability — logging, serialisation, disposal tracking — but a common superclass would be an artificial hierarchy.

```dart
/// A plain mixin: usable by any class.
mixin Loggable {
  String get logTag => runtimeType.toString();

  void log(String message) {
    // In production, route to your logging framework instead of print.
    print('[$logTag] $message');
  }
}

/// `on` constrains the mixin: it can only be applied to Disposable subtypes,
/// which means it may safely call their members.
mixin SubscriptionBag on Disposable {
  final List<StreamSubscription<void>> _subscriptions = [];

  void track(StreamSubscription<void> sub) => _subscriptions.add(sub);

  @override
  void dispose() {
    for (final sub in _subscriptions) {
      sub.cancel();
    }
    _subscriptions.clear();
    super.dispose();   // cooperative: always call through
  }
}

abstract class Disposable {
  void dispose() {}
}

/// Mixins apply left to right; later ones override earlier ones.
class OrderController extends Disposable with Loggable, SubscriptionBag {
  void start(Stream<Order> orders) {
    log('starting');
    track(orders.listen((o) => log('got ${o.customerId}')));
  }
}
```

#### Pitfalls and best practices

- **Mixin order is resolution order.** `with A, B` means `B` wins where both define the same member. Reading `with` right-to-left tells you who takes precedence.
- **Always call `super` in an overridden lifecycle method inside a mixin.** `SubscriptionBag.dispose` above calls `super.dispose()`; omitting it silently breaks every other mixin in the chain. The same rule applies to Flutter's `initState` and `dispose`.
- **A mixin that holds state is still shared code, not shared data.** Each instance gets its own `_subscriptions`; the mixin does not create a singleton.

### 2.4 Sealed Classes — Modelling State Properly

**What.** A `sealed` class can only be extended within its own library, so the compiler knows every possible subtype and can prove a `switch` is exhaustive.

**Why this is the most important pattern in this module.** It is how you model asynchronous UI state without nullable fields and boolean flags.

```dart
/// The complete set of states a data load can be in — no illegal combinations.
sealed class Result<T> {
  const Result();
}

final class Loading<T> extends Result<T> {
  const Loading();
}

final class Success<T> extends Result<T> {
  const Success(this.data);
  final T data;
}

final class Failure<T> extends Result<T> {
  const Failure(this.error, [this.stackTrace]);
  final Object error;
  final StackTrace? stackTrace;
}

/// No `_` wildcard — so if someone adds `Refreshing<T>` later,
/// this function stops compiling until it is handled. That is the point.
String render(Result<List<Order>> state) => switch (state) {
      Loading() => 'Loading…',
      Success(data: final orders) when orders.isEmpty => 'No orders yet',
      Success(data: final orders) => '${orders.length} orders',
      Failure(error: final e) => 'Something went wrong: $e',
    };
```

Compare that with the alternative it replaces — `bool isLoading`, `List<Order>? data`, `String? error` — which allows sixteen combinations, most of them meaningless, and pushes the burden of ruling them out onto every widget.

### 2.5 Extensions and Extension Types

**What.** An `extension` adds members to a type you do not own. An `extension type` (Dart 3.3) wraps an existing type with zero runtime cost, giving you a distinct compile-time type over, say, a plain `String`.

```dart
extension IterableX<T> on Iterable<T> {
  /// Returns null instead of throwing on an empty collection.
  T? get firstOrNull => isEmpty ? null : first;

  /// Group elements by a computed key.
  Map<K, List<T>> groupBy<K>(K Function(T) keyOf) {
    final result = <K, List<T>>{};
    for (final element in this) {
      result.putIfAbsent(keyOf(element), () => []).add(element);
    }
    return result;
  }
}

extension StringX on String {
  bool get isValidEmail => RegExp(r'^[\w.+-]+@[\w-]+\.[\w.]+$').hasMatch(this);
}

/// Zero-cost wrapper: at runtime this IS a String, but the compiler
/// will not let you pass an OrderId where a CustomerId is expected.
extension type OrderId(String value) {
  bool get isValid => value.startsWith('ord_');
}
```

#### Pitfalls and best practices

- **Extension members are resolved statically.** If the static type is `dynamic`, extensions do not apply at all. And a real instance method always beats an extension of the same name — so your `extension` can be silently shadowed when the SDK adds that method later.
- **Extensions must be imported to be visible.** Unlike instance methods, they are not carried by the object. Keep them in a well-known `extensions.dart` that your barrel file exports.
- **Do not use an extension to hide business logic.** `order.canBeCancelled` reads nicely, but if the rule involves other collaborators it belongs in a service, where it can be injected and tested.

### 2.6 Records and Enhanced Enums

**Records** are anonymous, immutable, structurally-equal value bundles. Use them for multiple return values and short-lived groupings — not as a replacement for domain classes.

```dart
/// Returning two values without inventing a single-use class.
({int total, int failed}) summarise(List<Result<Order>> results) {
  var failed = 0;
  for (final r in results) {
    if (r is Failure) failed++;
  }
  return (total: results.length, failed: failed);
}

void useRecord() {
  final summary = summarise([]);
  print('${summary.failed} of ${summary.total} failed');  // named fields

  final point = (12.97, 77.59);                            // positional
  print('${point.$1}, ${point.$2}');

  // Structural equality comes free — no == override needed.
  assert((1, 'a') == (1, 'a'));
}
```

**Enhanced enums** carry fields, constructors and methods, which turns a bare tag into a self-describing domain type.

```dart
enum OrderStatus {
  pending(label: 'Pending', isTerminal: false),
  shipped(label: 'Shipped', isTerminal: false),
  delivered(label: 'Delivered', isTerminal: true),
  cancelled(label: 'Cancelled', isTerminal: true);

  const OrderStatus({required this.label, required this.isTerminal});

  final String label;
  final bool isTerminal;

  /// Parsing lives with the type it parses — not scattered across the codebase.
  static OrderStatus fromWire(String raw) => values.firstWhere(
        (s) => s.name == raw,
        orElse: () => throw ArgumentError('Unknown status: $raw'),
      );

  bool get canCancel => this == pending || this == shipped;
}
```

#### Pitfalls and best practices

- **Prefer named record fields over positional ones** for anything crossing a function boundary. `summary.failed` survives refactoring; `summary.$2` does not.
- **A record has no name, no invariants and no methods.** The moment you want validation, a `copyWith`, or a meaningful `toString`, you want a class.
- **Switching over an enum is exhaustiveness-checked**, exactly like a sealed class — so adding `returned` to `OrderStatus` surfaces every place that needs updating.

---

## Part 3: Asynchronous Dart

### 3.1 The Event Loop

Dart is **single-threaded**. There is one thread running your code, and it processes two queues: the **microtask queue** (drained completely first — `Future.microtask`, `scheduleMicrotask`, and the continuation after an `await`) and the **event queue** (I/O, timers, gestures, frames).

This matters for one practical reason: **any synchronous work you do blocks the UI frame.** `async` does not mean "on another thread" — it means "yield to the event loop and resume later on the same thread". Parsing a 5 MB JSON string inside an `async` function still drops frames. That work belongs in an isolate (`compute()` in Flutter).

### 3.2 Futures and `async`/`await`

**What.** A `Future<T>` is a value that will exist later, or an error that will surface later. `async`/`await` lets you write code against it in a straight line.

```dart
class OrderService {
  OrderService(this._api);

  final ApiClient _api;

  /// Returns a sealed Result instead of throwing — callers cannot forget to
  /// handle failure, because the switch will not compile without it.
  Future<Result<List<Order>>> fetchOrders(String customerId) async {
    try {
      final response = await _api
          .get('/orders', query: {'customer': customerId})
          .timeout(const Duration(seconds: 10));   // always bound network calls

      final raw = response['orders'] as List<dynamic>;
      return Success(raw
          .cast<Map<String, dynamic>>()
          .map(Order.fromJson)
          .toList(growable: false));
    } on TimeoutException {
      return const Failure('The request timed out. Check your connection.');
    } on FormatException catch (e, st) {
      return Failure('The server sent an unexpected response.', st);
    } catch (e, st) {
      return Failure(e, st);
    }
  }
}
```

**Running work in parallel.** Awaiting in sequence when the calls are independent is the most common async performance bug.

```dart
// SLOW: 300ms + 400ms = 700ms, because each await blocks the next.
Future<void> sequential(ApiClient api) async {
  final user = await api.get('/me');
  final orders = await api.get('/orders');
}

// FAST: both start immediately; total time is the slower one, 400ms.
// Dart 3's record `.wait` keeps the types of each future distinct.
Future<void> parallel(ApiClient api) async {
  final (user, orders) = await (api.get('/me'), api.get('/orders')).wait;
}

// For a homogeneous list, Future.wait is still the tool.
Future<void> parallelList(ApiClient api, List<String> ids) async {
  final results = await Future.wait(ids.map((id) => api.get('/orders/$id')));
}
```

#### Pitfalls and best practices

- **`forEach` cannot await.** `list.forEach((x) async { await save(x); })` returns immediately and runs everything unawaited, so errors vanish and the function "finishes" before the work does. Use `for (final x in list) { await save(x); }`.
- **An unawaited `Future` swallows its errors** into the zone's unhandled-error handler, where they often go unnoticed. If you deliberately fire and forget, say so with `unawaited(doThing())` from `dart:async` so the intent is on the page and the lint stays quiet.
- **Bound every network call with `.timeout()`.** Without it, a hung connection leaves a spinner on screen forever.
- **In Flutter, check `mounted` after every `await` before touching `State`.** The user may have popped the screen while the request was in flight; calling `setState` on a disposed `State` throws.

```dart
Future<void> _load() async {
  final result = await widget.service.fetchOrders(widget.customerId);
  if (!mounted) return;              // the guard that prevents the crash
  setState(() => _state = result);
}
```

### 3.3 Streams and `async*`

**What.** A `Future` delivers one value; a `Stream` delivers zero or more over time. Streams are how Flutter models user input, sensors, websockets, database watches and BLoC state.

**Single-subscription vs broadcast** is the distinction that causes most Stream bugs. A normal stream allows exactly one `listen()` for its lifetime; a second subscriber throws. A broadcast stream allows many, but late subscribers miss everything emitted before they joined.

```dart
/// `async*` turns a function into a Stream generator. `yield` emits one value;
/// `yield*` delegates to another stream.
Stream<Result<List<Order>>> watchOrders(
  OrderService service,
  String customerId,
) async* {
  yield const Loading();

  while (true) {
    yield await service.fetchOrders(customerId);
    await Future<void>.delayed(const Duration(seconds: 30));
  }
}

/// A controller gives you an imperative way to push events into a stream.
class ConnectivityMonitor {
  // `onCancel` is where you release the underlying resource. Without it,
  // the platform listener keeps running after the last subscriber leaves.
  late final StreamController<bool> _controller = StreamController<bool>(
    onListen: _startPlatformListener,
    onCancel: _stopPlatformListener,
  );

  Stream<bool> get onChanged => _controller.stream;

  void _startPlatformListener() {/* subscribe to platform channel */}
  void _stopPlatformListener() {/* unsubscribe */}

  Future<void> dispose() => _controller.close();
}

/// Consuming: `await for` reads a stream like a loop.
Future<int> countFailures(Stream<Result<List<Order>>> stream) async {
  var failures = 0;
  await for (final result in stream) {
    if (result is Failure) failures++;
  }
  return failures;   // only reached when the stream closes
}

/// Transformations are lazy and compose.
Stream<String> searchSuggestions(Stream<String> rawInput) => rawInput
    .map((s) => s.trim())
    .where((s) => s.length >= 3)
    .distinct();
```

#### Pitfalls and best practices

- **Every `listen()` returns a `StreamSubscription` you must cancel.** In a Flutter `State`, store it in a field and `cancel()` it in `dispose()`. An uncancelled subscription holds the whole widget subtree alive and will call back into a disposed state. The `SubscriptionBag` mixin in section 2.3 exists for exactly this.
- **`await for` never exits on an infinite stream.** It is the right tool for a finite stream (file lines, a paginated fetch) and the wrong one for a UI event stream — use `listen()` there, so the rest of your function keeps running.
- **Close every `StreamController`.** Forgetting `close()` leaks the controller and leaves `await for` loops hanging forever.
- **Do not build your own `StreamController` when a `ValueNotifier` will do.** For single-value UI state, `ValueNotifier` is lighter, synchronous, and already integrated with `ValueListenableBuilder`. Reach for streams when you genuinely need time-based composition — debounce, merge, backpressure.

---

## Module 1 Recap

You now have the Dart that the rest of this masterclass assumes:

- **`const` is a Flutter performance tool**, not a style choice — it lets the framework skip entire subtrees.
- **Null safety is sound**, and its one sharp edge is field promotion. Copy to a local, and `!` almost disappears from your code.
- **Patterns and sealed classes replace defensive boolean flags** with states the compiler can verify are fully handled.
- **Mixins compose behaviour**; always call `super` in lifecycle overrides.
- **`async` is concurrency, not parallelism.** It yields to the event loop on the same thread — heavy work still needs an isolate.
- **Every subscription and controller has an owner responsible for disposing it.** This is the root cause of most Flutter memory leaks.

**Next up — Module 2: Flutter Foundations & Architecture**, where the widget tree, element tree and render tree explain *why* the `const` and immutability rules above exist.
