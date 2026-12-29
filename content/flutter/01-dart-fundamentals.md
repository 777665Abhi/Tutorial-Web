---
title: "Module 1: Dart Fundamentals for Flutter"
description: "Start from plain Dart syntax and finish with Futures and Streams. Written for complete beginners, with advanced sections clearly marked."
---

Flutter apps are written in Dart. Before you can build screens, you need to be comfortable with the language itself.

This module starts at the very beginning — variables and functions — and ends with the asynchronous tools every real app uses. You do not need prior Dart experience. If you have written JavaScript, Java or Python before, you will move quickly.

**How this module is organised:**

- **Part 1 is for beginners.** Variables, types, null safety, functions and control flow.
- **Part 2 is intermediate.** Classes and the object-oriented features you will meet constantly.
- **Part 3 is advanced.** Async programming — how apps do work without freezing.

Take Part 1 slowly. Everything later depends on it.

---

## Part 1 — Beginner: Dart Basics

### 1.1 Variables

A variable is a name for a value. Dart gives you three ways to declare one:

- **`var`** — the value can be reassigned later.
- **`final`** — assigned once, when the program runs.
- **`const`** — assigned once, and known before the program even runs.

```dart
void main() {
  var title = 'Orders';               // can be reassigned
  final createdAt = DateTime.now();   // set once, at runtime
  const maxRetries = 3;               // set once, at compile time

  title = 'Archived orders';          // fine
  // createdAt = DateTime.now();      // error: final is assigned once
}
```

Notice we never wrote `String` or `int`. Dart works out the type from the value. This is called **type inference**.

You can write the type out, and sometimes you should — especially for empty collections, where there is nothing to infer from:

```dart
final Map<String, int> counts = {};   // without the type, this is less useful
final List<String> tags = [];
```

**The difference between `final` and `const`** catches everyone at first:

- `final` means *this name cannot be reassigned*. The object it points to can still change.
- `const` means *this object is frozen*, completely and permanently.

```dart
final tags = <String>['new'];
tags.add('sale');          // allowed: the list itself is mutable
// tags = [];              // not allowed: we tried to rebind the name

const frozen = <String>['a', 'b'];
// frozen.add('c');        // runtime error: Unsupported operation
```

**Why `const` matters so much in Flutter.** A `const` value is created exactly once for the whole program. When Flutter compares the old and new versions of your UI, a `const` widget is literally the same object both times, so Flutter skips rebuilding it entirely. Marking widgets `const` is one of the cheapest performance wins available — Part 2 of Module 2 returns to this.

**Prefer `final` by default.** Use `var` only when you genuinely reassign. A value that cannot change is one less thing to track.

### 1.2 Basic Types

Dart's everyday types:

- `int` — whole numbers, like `42`
- `double` — decimals, like `3.14`
- `num` — either an `int` or a `double`
- `bool` — `true` or `false`
- `String` — text, in single or double quotes
- `List<T>` — an ordered collection
- `Map<K, V>` — key-value pairs

String interpolation puts values inside text with `$`:

```dart
final name = 'Ada';
final unread = 7;

print('Hello, $name');                    // Hello, Ada
print('You have $unread new orders');     // You have 7 new orders

// Use braces for anything beyond a plain variable name.
print('Next year: ${unread + 1}');
```

Collections are straightforward:

```dart
final tags = <String>['new', 'sale'];
final prices = <String, double>{'widget': 9.99};

tags.add('featured');
prices['gadget'] = 19.99;

print(tags.first);        // new
print(tags.length);       // 3
print(prices['widget']);  // 9.99
```

### 1.3 Null Safety

This is the most important thing Dart does for you, so slow down here.

In Dart, `String` and `String?` are **different types**. A `String` can never hold null. The `?` is what permits null.

```dart
String title = 'Breaking News';
// title = null;              // error: String cannot hold null

String? subtitle = null;      // fine: the ? allows it
```

Dart is **sound**, meaning the guarantee is total. There is no loophole where a non-nullable variable secretly becomes null. That lets the compiler skip null checks entirely in the generated code, so you get safety and speed.

The payoff: Dart refuses to let you use a nullable value until you have dealt with the null case.

```dart
String? subtitle;

// print(subtitle.length);    // error: subtitle might be null

if (subtitle != null) {
  print(subtitle.length);     // fine: Dart knows it is not null here
}
```

That last trick — Dart noticing you checked, and treating the value as non-null afterwards — is called **promotion**.

Three tools do most of the work:

```dart
String? author = loadAuthor();

// 1. ?. — if author is null, the whole expression is null, no crash.
final int? length = author?.length;

// 2. ?? — supply a fallback when the left side is null.
final String displayName = author ?? 'Unknown';

// 3. ??= — assign only if currently null.
author ??= 'Anonymous';
```

You will also see `!`, which means "I promise this is not null, crash if I am wrong":

```dart
final length = author!.length;   // throws if author is null
```

#### Common mistakes

- **Avoid `!`.** It switches off the protection you came for. Nearly every `!` can be replaced by `??` with a sensible default, or by an `if` check.
- **Promotion does not work on class fields.** Dart can promote a local variable, but not an instance field, because another piece of code could change it in between. Copy it to a local first:

```dart
class Profile {
  String? name;

  void show() {
    // print(name.length);          // error, even inside a null check
    final current = name;           // copy to a local...
    if (current != null) {
      print(current.length);        // ...and now promotion works
    }
  }
}
```

- **`late` is a deferred crash.** `late` tells Dart "I will assign this before anything reads it". If you are wrong, it throws `LateInitializationError` at a random call site rather than at construction. It has one genuinely good use — lazy initialisation:

```dart
class OrderRepository {
  // The expensive work runs on FIRST READ, not at construction.
  // If nothing ever reads _cache, it never runs at all.
  late final Map<String, Order> _cache = _loadFromDisk();

  Map<String, Order> _loadFromDisk() => {};
}
```

### 1.4 Functions

```dart
// <return type> <name>(<parameters>) { ... }
String greet(String name) {
  return 'Hello, $name';
}
```

When a function is a single expression, use the arrow form:

```dart
String greet(String name) => 'Hello, $name';
```

Dart has two kinds of optional parameter, and the named kind is what Flutter uses everywhere.

**Named parameters** go in braces. They are optional unless marked `required`:

```dart
// Called as: createOrder(id: '1', quantity: 5)
Order createOrder({
  required String id,
  int quantity = 1,          // default value
  String? note,              // optional, may be null
}) {
  return Order(id: id, quantity: quantity, note: note);
}
```

**Positional optional parameters** go in square brackets:

```dart
String format(String text, [String suffix = '']) => '$text$suffix';

format('Total');          // Total
format('Total', ':');     // Total:
```

Named parameters are strongly preferred for anything with more than one or two arguments. `createOrder(id: '1', quantity: 5)` tells you what the values mean; `createOrder('1', 5)` does not.

Functions are values in Dart, so you can pass them around:

```dart
void onEach(List<String> items, void Function(String) action) {
  for (final item in items) {
    action(item);
  }
}

onEach(tags, (tag) => print(tag));
```

### 1.5 Control Flow

```dart
// if / else works as you would expect.
if (count > 0) {
  print('Has items');
} else {
  print('Empty');
}

// Ternary for simple either-or values.
final label = count > 0 ? 'Has items' : 'Empty';

// Loops.
for (var i = 0; i < 5; i++) print(i);

for (final tag in tags) print(tag);    // prefer this for collections

while (hasMore) {
  fetchNextPage();
}
```

`switch` in Dart 3 is an **expression**, so it produces a value directly:

```dart
final message = switch (statusCode) {
  200 => 'OK',
  404 => 'Not found',
  >= 500 => 'Server error',          // comparison patterns work
  _ => 'Unexpected',                  // _ is the catch-all
};
```

Collection operations will quickly become your default tool:

```dart
final orders = <Order>[/* ... */];

final totals = orders.map((o) => o.total);              // transform each
final paid = orders.where((o) => o.isPaid);             // keep matching
final first = orders.firstWhere((o) => o.id == '1');    // find one
final sum = orders.fold<double>(0, (a, o) => a + o.total);
final anyUnpaid = orders.any((o) => !o.isPaid);
```

These return lazy `Iterable`s, not lists. Add `.toList()` when you need a real list — which in Flutter you usually do, because widgets want lists.

---

## Part 2 — Intermediate: Classes and Objects

### 1.6 Classes and Constructors

```dart
class Order {
  final String id;
  final int quantity;

  // Shorthand: this.id assigns the parameter straight to the field.
  Order({required this.id, this.quantity = 1});

  double get total => quantity * 9.99;     // a computed property

  void describe() => print('Order $id x$quantity');
}

final order = Order(id: 'A1', quantity: 3);
print(order.total);
```

Useful constructor variations:

```dart
class Order {
  final String id;
  final int quantity;

  Order({required this.id, required this.quantity});

  // A NAMED constructor, for an alternative way to build the object.
  Order.single(String id) : this(id: id, quantity: 1);

  // A FACTORY constructor can return a cached or subclass instance,
  // and is the standard way to build an object from JSON.
  factory Order.fromJson(Map<String, dynamic> json) {
    return Order(
      id: json['id'] as String,
      quantity: json['quantity'] as int? ?? 1,
    );
  }

  // A const constructor allows const instances. Every field must be final.
  const Order.empty() : id = '', quantity = 0;
}
```

### 1.7 Value Equality

By default, two objects are equal only if they are the *same instance*. For value types, that is rarely what you want:

```dart
final a = Order(id: 'A1', quantity: 1);
final b = Order(id: 'A1', quantity: 1);
print(a == b);     // false — different instances
```

Override `==` and `hashCode` together to compare by value:

```dart
class Order {
  final String id;
  final int quantity;

  const Order({required this.id, required this.quantity});

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is Order && id == other.id && quantity == other.quantity;

  // These two MUST agree: equal objects must have equal hash codes,
  // or the object will go missing from Sets and Maps.
  @override
  int get hashCode => Object.hash(id, quantity);
}
```

A `copyWith` method is the standard way to make a modified version:

```dart
Order copyWith({String? id, int? quantity}) => Order(
      id: id ?? this.id,
      quantity: quantity ?? this.quantity,
    );
```

This matters enormously for state management, which is built on replacing immutable objects rather than editing them.

In real projects, most teams generate all of this with `freezed` rather than writing it by hand.

#### Common mistakes

- **Overriding `==` without `hashCode`.** The object then behaves correctly in a list and vanishes from a `Set` or `Map` key. Always do both.
- **`copyWith` cannot set a field back to null.** Since `id ?? this.id` treats null as "not provided", there is no way to clear a value. If you need that, use a sentinel value or generate the class with `freezed`, which handles it.

### 1.8 Inheritance, Abstract Classes and Mixins

```dart
// abstract: cannot be instantiated, only extended or implemented.
abstract class Repository {
  Future<List<Order>> fetchAll();          // no body: subclasses must provide one

  void log(String message) => print(message);   // a shared implementation
}

class ApiRepository extends Repository {
  @override
  Future<List<Order>> fetchAll() async => [];
}
```

`extends` inherits the implementation. `implements` takes only the shape, forcing you to write everything yourself — useful for test fakes.

A **mixin** adds behaviour to a class without inheritance. This is how Flutter supplies things like `SingleTickerProviderStateMixin`:

```dart
mixin Loggable {
  String get logTag;

  void log(String message) => print('[$logTag] $message');
}

class OrderService with Loggable {
  @override
  String get logTag => 'OrderService';
}
```

A class can use many mixins but extend only one class.

### 1.9 Sealed Classes

A sealed class lists every possible subtype up front. That is exactly what you want for "one of these specific situations" — which is what screen state always is.

```dart
sealed class OrdersState {
  const OrdersState();
}

class OrdersLoading extends OrdersState {
  const OrdersLoading();
}

class OrdersLoaded extends OrdersState {
  final List<Order> orders;
  const OrdersLoaded(this.orders);
}

class OrdersFailed extends OrdersState {
  final String message;
  const OrdersFailed(this.message);
}
```

Because Dart knows the full list, a `switch` over a sealed class needs no default case:

```dart
Widget build(BuildContext context) => switch (state) {
      OrdersLoading() => const CircularProgressIndicator(),
      OrdersLoaded(:final orders) => OrderList(orders),   // destructures!
      OrdersFailed(:final message) => ErrorView(message),
    };
```

The real benefit: **add a fourth state and this `switch` stops compiling** until you handle it. The compiler finds every place that needs updating.

The `OrdersLoaded(:final orders)` syntax is **pattern matching** — it checks the type and pulls out the field in one step.

#### Common mistakes

- **Adding a `default` case throws the benefit away.** New states fall silently into it, and you get a blank screen instead of a build error. Write out every branch.
- **Use a sealed class instead of several booleans.** Holding `isLoading` and `errorMessage` as separate fields permits nonsense, like loading and failed at once. A sealed class makes that impossible to express.

### 1.10 Records, Enums and Extensions

**Records** group values without declaring a class. Use them for small, local returns:

```dart
// Returns two values at once, each with a name.
({int width, int height}) getSize() => (width: 1920, height: 1080);

final size = getSize();
print(size.width);

// Destructure them directly.
final (width: w, height: h) = getSize();
```

**Enhanced enums** can hold data and methods:

```dart
enum OrderStatus {
  pending('Pending', isFinal: false),
  shipped('Shipped', isFinal: false),
  delivered('Delivered', isFinal: true);

  const OrderStatus(this.label, {required this.isFinal});

  final String label;
  final bool isFinal;
}

print(OrderStatus.shipped.label);     // Shipped
```

**Extensions** add methods to types you do not own:

```dart
extension StringX on String {
  String get capitalized =>
      isEmpty ? this : '${this[0].toUpperCase()}${substring(1)}';
}

print('orders'.capitalized);   // Orders
```

Extensions are resolved by the *declared* type, not the runtime type, so they do not participate in inheritance. For overriding behaviour, use a real method.

---

## Part 3 — Advanced: Asynchronous Dart

**The problem it solves.** Dart runs your app on a single thread. Everything — drawing, taps, your code — happens there. If you do slow work on that thread, such as a network request, the UI freezes until it finishes.

So slow work must not block. Dart handles this with an **event loop**: your code runs, and when it hits something slow, it registers a callback and gives the thread back. When the result arrives, the callback is queued and runs.

That is why there are no threads in most Flutter code, and also why a long `for` loop still freezes your app — it never gives the thread back.

### 1.11 Futures and async/await

A `Future` represents a value that is not ready yet.

```dart
// async marks a function that returns a Future.
Future<List<Order>> fetchOrders() async {
  // await pauses here and frees the thread. The function resumes when
  // the result arrives.
  final response = await http.get(Uri.parse('https://api.example.com/orders'));
  return parseOrders(response.body);
}
```

Calling it:

```dart
Future<void> load() async {
  try {
    final orders = await fetchOrders();
    print('Got ${orders.length} orders');
  } on SocketException {
    print('No connection');           // catch specific types first
  } catch (e, stackTrace) {
    print('Failed: $e');
    print(stackTrace);
  } finally {
    print('Always runs');
  }
}
```

**Run independent work at the same time.** This is the single most common async mistake — awaiting one thing, then the next, when they could overlap:

```dart
// SLOW: 400ms, because the second request waits for the first.
final orders = await fetchOrders();
final profile = await fetchProfile();

// FAST: 200ms, because both start immediately.
final results = await Future.wait([fetchOrders(), fetchProfile()]);
```

#### Common mistakes

- **Forgetting `await` returns a `Future`, not a value.** The code continues immediately and your variable holds a `Future<List<Order>>` rather than a list. The analyser warns about unawaited futures — turn that lint on.
- **A `for` loop over a million items still freezes the UI.** `async` does not mean "another thread". For genuinely heavy computation, move it to another isolate with `compute()`.

```dart
// Runs on a separate isolate, so the UI keeps rendering.
final parsed = await compute(parseOrders, rawJsonString);
```

- **Check `mounted` before using a `BuildContext` after an `await`.** The widget may be gone by the time the future completes:

```dart
Future<void> _save() async {
  await repository.save(order);
  if (!mounted) return;                  // the widget was disposed
  Navigator.of(context).pop();
}
```

### 1.12 Streams

A `Future` delivers **one** value. A `Stream` delivers **many** over time — websocket messages, database changes, text field input.

```dart
// async* makes a function that yields a stream of values.
Stream<int> countdown(int from) async* {
  for (var i = from; i >= 0; i--) {
    await Future.delayed(const Duration(seconds: 1));
    yield i;              // send a value to listeners
  }
}
```

Consuming a stream:

```dart
// Option 1: await for, inside an async function.
await for (final value in countdown(3)) {
  print(value);
}

// Option 2: listen, which gives you a subscription you must cancel.
final subscription = countdown(3).listen(
  (value) => print(value),
  onError: (e) => print('Error: $e'),
  onDone: () => print('Finished'),
);
```

Streams transform much like collections:

```dart
countdown(10)
    .where((n) => n.isEven)
    .map((n) => 'Tick $n')
    .listen(print);
```

**Single-subscription vs broadcast.** By default a stream allows exactly one listener, and a second one throws. For multiple listeners, use a broadcast stream:

```dart
final controller = StreamController<int>.broadcast();
```

#### Common mistakes

- **Not cancelling subscriptions.** This is the most common memory leak in Flutter. A subscription created in a `State` keeps the widget alive forever unless you cancel it:

```dart
class _OrdersViewState extends State<OrdersView> {
  StreamSubscription<List<Order>>? _subscription;

  @override
  void initState() {
    super.initState();
    _subscription = repository.watchOrders().listen(_onOrders);
  }

  @override
  void dispose() {
    _subscription?.cancel();      // without this, the widget leaks
    super.dispose();
  }
}
```

- **Prefer `StreamBuilder` where you can.** It subscribes and cancels for you, removing the chance of forgetting.

---

## Module 1 Recap

**Beginner essentials:**

- `final` by default, `var` when you reassign, `const` for compile-time values.
- `const` widgets are a real Flutter performance win, not a style choice.
- A type holds null only if it ends in `?`, and Dart makes you handle that case.
- `?.` for safe access, `??` for defaults. Avoid `!`.
- Named parameters for anything with more than one argument.

**Classes:**

- Override `==` and `hashCode` together, and add `copyWith`.
- Mixins add behaviour without inheritance.
- `sealed class` plus `switch` gives you exhaustive, compiler-checked state.

**Async:**

- Dart is single-threaded with an event loop; `async` does not mean another thread.
- `Future.wait` for independent work that can overlap.
- Check `mounted` before using `context` after an `await`.
- Always cancel `StreamSubscription`s in `dispose`.

**Next up — Module 2: Flutter Foundations & Architecture**, where this Dart starts drawing things on screen.
