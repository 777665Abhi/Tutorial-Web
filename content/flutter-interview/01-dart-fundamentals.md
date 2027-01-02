---
title: "Dart Fundamentals"
description: "Master Dart basics, null safety, async/await, and OOP concepts."
---

## 1. What is Dart?
Dart is an object-oriented, strongly typed programming language created by Google. It is the language behind Flutter for building mobile, web, and desktop apps from one codebase.

```dart
void main() {
  print('Hello, Dart!');
}
```

**Why Flutter uses Dart:**
Dart can compile in **two ways**:

- **JIT (Just-In-Time)** in debug mode: Runs code fast during development and enables **hot reload** (see code changes in under a second without losing app state).
- **AOT (Ahead-Of-Time)** in release mode: Compiles directly to native ARM/x64 machine code. There is no bridge or interpreter, so apps run smoothly at 60/120 fps.

**Other key features for UI apps:**

- **Single-threaded with an event loop:** No shared-memory threads, so there are no locks or race conditions on UI state. Heavy work runs in **isolates** (see Question 19).
- **Sound null safety:** Catches null errors at compile time and helps the compiler optimize code.
- **Fast garbage collection:** Built to create and clean up many short-lived objects quickly, which matches how Flutter rebuilds widgets.
- **Familiar syntax:** Looks like Java, Kotlin, Swift, JavaScript, and C#, making it easy to learn.

**Beyond Flutter:** Dart can also compile to JavaScript for the web, run on servers, and build CLI tools.

## 2. What is Sound Null Safety in Dart?
Sound null safety (introduced in Dart 2.12) means variables **cannot be `null`** unless you explicitly allow it with `?`. This prevents null crashes at runtime.

```dart
String name = "Alice";
// name = null; // Compile error

String? nullableName = null; // Allowed
```

**Why "sound" matters:**
- If Dart says a variable is non-nullable, it is **guaranteed** to never be `null` at runtime.
- Because the compiler knows a value cannot be `null`, it skips extra null checks. This makes Dart apps **faster**, not just safer.

**Type promotion (flow analysis):**
Dart tracks null checks and automatically promotes a nullable variable to non-nullable:

```dart
void greet(String? name) {
  if (name == null) return;
  print(name.toUpperCase()); // Promoted to String (no ! needed)
}
```

**Common null-aware operators:**

```dart
String? name;

name?.length;      // Returns null if name is null
name ?? 'Guest';   // Uses 'Guest' if name is null
name ??= 'Guest';  // Assigns 'Guest' only if name is null
name!.length;      // Forces non-null (throws error if null)
```

- **Avoid `!` when possible:** Using `!` tells the compiler "trust me." If you are wrong, the app crashes. Prefer `??`, an early `return`, or a local variable.
- **Class fields don't promote:** Flow promotion does not work on class fields because a getter or subclass could change them. Copy the field to a local variable first:

```dart
class Foo {
  String? name;
  void show() {
    // if (name != null) print(name.length); // Error: field not promoted
    final n = name;
    if (n != null) print(n.length);         // Works: local variable is promoted
  }
}
```

## 3. What is the difference between `final` and `const`?
- **`final`:** Can be set only once, and its value is decided at **runtime**.
- **`const`:** A **compile-time** constant whose value is known before the app runs.

```dart
final timeNow = DateTime.now(); // Works (runtime)
// const constTime = DateTime.now(); // Error (not known at compile time)
const pi = 3.14159;
```

**Key differences:**

- **Memory sharing (canonicalization):** Two identical `const` values point to the exact same object in memory. Two identical `final` values create separate objects.

```dart
const a = [1, 2, 3];
const b = [1, 2, 3];
print(identical(a, b)); // true (same object)

final c = [1, 2, 3];
final d = [1, 2, 3];
print(identical(c, d)); // false (different objects)
```

- **Mutability:** With `final`, you cannot reassign the variable, but you can still change the contents of a mutable object (like a `List`). With `const`, the object and its contents are completely unchangeable.

```dart
final list = [1, 2];
list.add(3);         // Works
// list = [4];       // Error: cannot reassign

const constList = [1, 2];
// constList.add(3); // Runtime error: unmodifiable
```

**Why `const` is huge in Flutter:**
- Flutter **skips rebuilding `const` widgets** because they are the exact same object across frames.
- Make your own widgets `const` by marking all fields `final` and adding a `const` constructor:

```dart
class MyBadge extends StatelessWidget {
  const MyBadge({super.key, required this.label});
  final String label;

  @override
  Widget build(BuildContext context) => Text(label);
}
```

**Rule of thumb:** Use `const` whenever possible, `final` by default, and `var` only when the value will be reassigned.

## 4. What is the `late` keyword?
`late` tells Dart that a non-nullable variable will be initialized **later**, before it is first read. If you read it before setting it, Dart throws a `LateInitializationError` at runtime.

```dart
late String name;
void initialize() {
  name = "Bob"; // Must happen before reading 'name'
}
```

**When to use `late`:**

1. **In Flutter `initState()`:** When a field depends on `widget` or `context`, which are not ready when the class is created.

```dart
class _MyState extends State<MyWidget> {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: widget.duration);
  }
}
```

2. **Lazy initialization:** If `late` has an initializer, it only runs the first time the variable is read.

```dart
late final expensive = _computeExpensiveThing(); // Runs only when accessed
```

3. **Circular references:** When two objects need references to each other.

**`late final`:** Allows you to assign the variable **once** at a later time, and never change it again.

**When NOT to use `late`:**
Do not use `late` just to avoid `?` when a value might actually be missing (like data from an API). If it can be missing, make it nullable (`User?`) and handle the `null` case safely.

```dart
late User user; // Crashes if read before fetch finishes
User? user;     // Safe: UI can show a loading state
```

## 5. How does `async` and `await` work in Dart?
`async` and `await` let you write asynchronous code that reads like normal synchronous code.
- An `async` function returns a `Future`.
- `await` **suspends** the function until the `Future` finishes, without blocking the main thread.

```dart
Future<String> fetchUser() async {
  await Future.delayed(Duration(seconds: 2));
  return "Alice";
}
```

**How the event loop works:**
Dart is single-threaded and runs two queues:
1. **Microtask queue:** Runs completed `Future` callbacks. Drained **completely** before moving on.
2. **Event queue:** Runs I/O, timers, gestures, and UI events one at a time.

If a microtask keeps adding more microtasks, it can starve the event queue and freeze the UI.

**Best practices:**

- **Run independent tasks in parallel:** Sequential `await` calls wait one after another. Use `Future.wait` to run them together.

```dart
// Slow (3 seconds total)
final user = await fetchUser();
final posts = await fetchPosts();
final ads = await fetchAds();

// Fast (1 second total)
final results = await Future.wait([fetchUser(), fetchPosts(), fetchAds()]);
```

- **Use `try/catch` for errors:**

```dart
try {
  final user = await fetchUser();
} on SocketException {
  showOffline();
} catch (e) {
  showError(e);
}
```

- **Don't forget `await`:** Un-awaited futures can cause silent or unhandled errors.
- **`async` does NOT create a new thread:** Heavy CPU loops inside an `async` function still freeze the UI. Use `compute()` or an `Isolate` for heavy math or parsing.
- **Check `mounted` after `await` in Flutter:** The widget might be disposed while waiting.

```dart
await fetchData();
if (!mounted) return;
Navigator.pop(context);
```

## 6. What is a `Future`?
A `Future` represents a single value (or error) that will arrive later. It is like a `Promise` in JavaScript.

```dart
Future<int> calculate() {
  return Future.value(42);
}
```

**States of a `Future`:**
1. **Uncompleted** (still running)
2. **Completed with a value**
3. **Completed with an error**

A `Future` completes **only once**. (If you need multiple values over time, use a `Stream`.)

**Ways to create a `Future`:**

```dart
Future.value(42);                               // Already completed
Future.error(Exception('boom'));                // Already failed
Future.delayed(Duration(seconds: 1), () => 42); // Completes after delay
Future(() => expensiveSync());                  // Runs in event queue
Future.microtask(() => 42);                   // Runs in microtask queue
```

**Useful `Future` methods:**

- **`.then()` / `.catchError()` / `.whenComplete()`:** Callback style (though `async`/`await` is usually cleaner).
- **`Future.wait([...])`:** Waits for all futures in parallel and returns their results in the same order. Fails fast if any fails (unless `eagerError: false`).
- **`Future.any([...])`:** Returns the first future to complete.
- **`.timeout(...)`:** Throws a `TimeoutException` if it takes too long.

```dart
final data = await fetchData().timeout(
  const Duration(seconds: 10),
  onTimeout: () => throw TimeoutException('Too slow'),
);
```

**`Completer`:** Converts callback-based APIs into a `Future`.

```dart
Future<Location> getLocation() {
  final completer = Completer<Location>();
  locationApi.onResult = (loc) {
    if (!completer.isCompleted) completer.complete(loc);
  };
  locationApi.onError = (e) {
    if (!completer.isCompleted) completer.completeError(e);
  };
  return completer.future;
}
```

**Important limitation:** A `Future` **cannot be cancelled**. You can ignore its result, but the work still finishes.

## 7. What is a `Stream`?
A `Stream` is a sequence of asynchronous events over time (such as button clicks, WebSocket messages, or file chunks). While a `Future` gives one value, a `Stream` can emit zero, one, or many values.

```dart
Stream<int> countStream(int to) async* {
  for (int i = 1; i <= to; i++) {
    yield i;
  }
}
```

A stream can emit **data**, **errors**, and a **done** event. Unlike a `Future`, an error does not automatically close a stream.

**Two types of Streams:**

1. **Single-subscription (default):**
   - Allows only **one** listener. Listening a second time throws an error.
   - Buffers events until a listener attaches.
   - Good for file reads or HTTP responses.

2. **Broadcast:**
   - Allows **many** listeners at the same time.
   - Does **not** buffer old events; late listeners only get new events.
   - Good for UI events, WebSockets, or BLoC states.

```dart
final single = StreamController<int>();
final broadcast = StreamController<int>.broadcast();
final asBroadcast = someStream.asBroadcastStream();
```

**Listening and cancelling:**
Always cancel stream subscriptions in `dispose()` to avoid memory leaks.

```dart
late final StreamSubscription _sub;

@override
void initState() {
  super.initState();
  _sub = stream.listen(
    (data) => print(data),
    onError: (e) => print('Error: $e'),
    onDone: () => print('Closed'),
  );
}

@override
void dispose() {
  _sub.cancel();
  super.dispose();
}
```

**Stream operators:** You can chain methods like `.where()`, `.map()`, `.distinct()`, and `.asyncMap()` (or `debounce` from `rxdart`) to filter and transform events cleanly.

In Flutter, `StreamBuilder` listens to a stream and rebuilds the UI automatically whenever new data arrives.

## 8. What is the difference between `async*` and `sync*`?
Both create **generators**—functions that produce values lazily (one by one, only when asked) using `yield`.

- **`sync*`:** Returns a synchronous `Iterable`.
- **`async*`:** Returns an asynchronous `Stream` (and can use `await`).

```dart
Iterable<int> naturals() sync* {
  int i = 0;
  while (true) yield i++; // Safe: only computes what you take
}

print(naturals().take(5).toList()); // [0, 1, 2, 3, 4]
```

```dart
Stream<int> ticker() async* {
  int i = 0;
  while (true) {
    await Future.delayed(const Duration(seconds: 1));
    yield i++;
  }
}
```

**Using `yield*`:**
`yield*` forwards all items from another `Iterable` or `Stream`. It is great for recursive functions like walking a tree.

```dart
Iterable<Node> walk(Node node) sync* {
  yield node;
  for (final child in node.children) {
    yield* walk(child);
  }
}
```

**Quick summary:**
- Normal function (`sync`): 1 value, now
- `async`: 1 value, later (`Future`)
- `sync*`: Many values, now, lazily (`Iterable`)
- `async*`: Many values, later (`Stream`)

**Gotcha:** A `sync*` function does not run any code inside its body until you actually start iterating over the returned `Iterable`.

## 9. How do you implement named parameters in functions?
Wrap named parameters in curly braces `{}`. By default, they are optional unless you mark them with `required`.

```dart
void configure({required int width, int height = 100}) {
  print("W: $width, H: $height");
}

configure(width: 50); // height defaults to 100
```

**Dart's three parameter styles:**

```dart
void a(int x, String y);                   // Positional, required
void b(int x, [String? y, int z = 0]);     // Positional, optional ([])
void c({required int x, String y = 'hi'}); // Named ({})
```

*(You cannot mix `[]` and `{}` in the same function.)*

**Why Flutter uses named parameters everywhere:**
- Widgets take many arguments. Named parameters make code readable and order-independent.
- Adding a new optional named parameter does not break existing code.

**Null safety rules for named parameters:**
A non-nullable named parameter must either have `required` or a compile-time constant default value:

```dart
void f({required int a});      // Must be passed
void f({int a = 0});           // Has default
void f({int? a});              // Nullable, can be omitted
// void f({int a});            // Error: non-nullable without default or required
```

If you need a runtime default (like `DateTime.now()`), make the parameter nullable and assign it inside the function:

```dart
void f({DateTime? t}) {
  t ??= DateTime.now();
}
```

**Widget constructor shorthand:**
Use `super.key` and `this.field` to keep constructors short:

```dart
class Badge extends StatelessWidget {
  const Badge({super.key, required this.label, this.color = Colors.blue});
  final String label;
  final Color color;
}
```

## 10. What are Factory Constructors?
A `factory` constructor does not always create a new instance. Like a static method, it uses `return` and can return a cached object or a subclass.

```dart
class Logger {
  static final Logger _cache = Logger._internal();
  factory Logger() {
    return _cache; // Always returns the same instance
  }
  Logger._internal();
}
```

**Three common uses for `factory`:**

1. **Singletons / Caching:** Return an existing instance instead of creating a new one.

```dart
class Symbol {
  static final _cache = <String, Symbol>{};
  factory Symbol(String name) =>
      _cache.putIfAbsent(name, () => Symbol._internal(name));
  Symbol._internal(this.name);
  final String name;
}
```

2. **Returning a subtype:** Decide which subclass to return based on input.

```dart
abstract class Shape {
  factory Shape(String type) {
    switch (type) {
      case 'circle': return Circle();
      case 'square': return Square();
      default: throw ArgumentError('Unknown: $type');
    }
  }
}
```

3. **JSON parsing (`fromJson`):** Run logic, validation, or defaults before creating the object.

```dart
class User {
  const User({required this.id, required this.name});
  final String id;
  final String name;

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] as String,
      name: json['name'] as String? ?? 'Unknown',
    );
  }
}
```

**Two rules to remember:**
- A `factory` constructor **cannot access `this`** because no instance exists yet.
- A `factory` constructor **cannot be `const`** (unless it redirects to a `const` generative constructor).

## 11. Does Dart support Multiple Inheritance?
No. A Dart class can only `extends` **one** superclass.

**Why:** Multiple inheritance causes the **diamond problem**—if two parent classes define the same method, it is unclear which one the child should inherit.

**How Dart solves code reuse instead:**
Dart gives you **mixins** (`with`) and **interfaces** (`implements`):

```dart
class Duck extends Bird with Swimmer, Walker implements Trackable {
  // extends:    1 parent class (API + implementation)
  // with:       many mixins (reusable implementation)
  // implements: many interfaces (API contract only)
}
```

- **Mixins (`with`):** Let you share concrete code across classes. Conflicts are resolved cleanly because the **last mixin wins**.
- **Implicit interfaces (`implements`):** Every class in Dart is also an interface. You can `implements` any class (even a concrete one) as long as you override all its members—which makes writing fake classes for tests very easy.

```dart
class Logger {
  void log(String m) => print(m);
}

class FakeLogger implements Logger {
  @override
  void log(String m) {} // Must implement all members
}
```

**Dart 3 class modifiers:** Authors can now restrict inheritance using `final class`, `interface class`, `base class`, or `sealed class`.

## 12. What are Mixins?
Mixins let you reuse a class's methods and fields across multiple class hierarchies without using inheritance. You apply them with the `with` keyword.

```dart
mixin Swimmer {
  void swim() => print("Swimming");
}

class Duck extends Bird with Swimmer {}
```

**Think of mixins as "can-do" abilities:**
- Inheritance (`extends`) means **is-a** (a `Duck` *is a* `Bird`).
- A mixin (`with`) means **can-do** (a `Duck` *can* swim; a `Fish` and `Submarine` can also swim).

**Important mixin features:**

- **Order matters:** If two mixins have the same method, the **last one listed wins**.

```dart
mixin A { String who() => 'A'; }
mixin B { String who() => 'B'; }

class C with A, B {}
print(C().who()); // 'B'
```

- **Restricting a mixin with `on`:** Limit which classes can use the mixin so it can safely call their properties.

```dart
mixin Flyer on Bird {
  void fly() => print('$name is flying'); // Safe: Bird has 'name'
}
```

- **Mixins can hold state:** Unlike interfaces, mixins can have fields.

**Common mixins in Flutter:**
- `SingleTickerProviderStateMixin` / `TickerProviderStateMixin` (for animations)
- `WidgetsBindingObserver` (for app lifecycle events)
- `AutomaticKeepAliveClientMixin` (keeps scrolled list items alive)

```dart
class _MyState extends State<MyWidget> with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: const Duration(seconds: 1));
}
```

*(In Dart 3, use `mixin` for mixins that cannot be instantiated, or `mixin class` if you want both.)*

## 13. What is the difference between `extends`, `implements`, and `with`?
- **`extends`:** Inherits **API + implementation** from **1** parent class. You can call `super`.
- **`implements`:** Inherits **only the API** (contract) from **1 or more** classes. You must rewrite every method and field, and there is no `super`.
- **`with`:** Adds **implementation** from **1 or more** mixins without creating a parent-child hierarchy.

```dart
class Animal {
  String name = 'generic';
  void speak() => print('...');
}

class Dog extends Animal {
  @override
  void speak() => print('Woof'); // Can call super.speak()
}

class Robot implements Animal {
  @override
  String name = 'R2';             // Must reimplement fields too!
  @override
  void speak() => print('Beep');  // Cannot call super
}
```

**When to use each:**
- **`extends`:** True "is-a" relationship (`extends StatelessWidget`, `extends State<T>`).
- **`implements`:** Enforcing a contract, implementing multiple interfaces, or creating fake objects for unit tests.
- **`with`:** Sharing reusable behavior across unrelated classes.

**Combining all three (order is fixed):**

```dart
class Duck extends Bird with Swimmer, Walker implements Trackable {}
```

## 14. What is the cascade notation `..` ?
Cascade notation (`..`) lets you call multiple methods or set multiple properties on the **same object** in one chain, without repeating the object's name.

```dart
var paint = Paint()
  ..color = Colors.black
  ..strokeCap = StrokeCap.round
  ..strokeWidth = 5.0;
```

**How it works:**
Each `..` operation ignores the return value of the property or method (even `void`) and returns the **original object** instead.

```dart
final list = <int>[]
  ..add(1)
  ..add(2)
  ..sort(); // add() returns void, but .. keeps returning list
```

**Benefits:**
- Less typing and cleaner code.
- The whole chain is a single expression, so you can pass it directly as an argument or assign it to a `final` variable.

**Null-aware cascade (`?..`):**
If the object is `null`, the entire cascade chain is safely skipped:

```dart
controller?..forward()..repeat(); // Does nothing if controller is null
```

**Watch out:** Only put one semicolon at the very end of the chain. Putting a semicolon in the middle breaks the cascade.

## 15. What is the null-aware spread operator `...?` ?
The spread operator (`...`) inserts all items from one collection into another. The null-aware spread (`...?`) does the same, **only if the collection is not `null`**.

```dart
List<int>? extras = null;
var list = [1, 2, ...?extras]; // Safely evaluates to [1, 2]
```

Without `?`, spreading a `null` list would throw a runtime error.

**Collection `if`, `for`, and `...` in Flutter:**
Dart lets you use `if`, `for`, and `...` directly inside lists, sets, and maps. This keeps Flutter `build()` methods clean:

```dart
Column(
  children: [
    const Header(),

    if (isLoggedIn) const ProfileTile(),

    if (isAdmin) ...[
      const Divider(),
      const AdminPanel(),
    ],

    for (final item in items) ItemTile(item),

    ...?optionalWidgets,

    const Footer(),
  ],
)
```

- **Merging maps and sets:** Spreads also work on maps (`{...defaults, ...overrides}` where later keys win) and sets (`{...setA, ...setB}`).

## 16. What is the null-coalescing operator `??` ?
`??` returns the left value if it is **not `null`**; otherwise, it evaluates and returns the right value.

```dart
String? name;
String displayName = name ?? "Guest"; // "Guest"
```

**Key points:**
- **Short-circuiting:** The right side only runs if the left side is `null`.
- **`??=` (null-aware assignment):** Assigns a value only if the variable is currently `null`.

```dart
String? cache;
String get value => cache ??= computeExpensive(); // Computed once
```

- **Only checks for `null`:** Unlike JavaScript's `||`, `??` does not treat `0`, `false`, or `""` as empty/missing.

```dart
final count = 0 ?? 10; // Result is 0, not 10
```

**Other null-aware operators:**
- `user?.name`: Returns `null` if `user` is `null` (stops the whole chain).
- `user!.name`: Asserts non-null (throws if `null`).
- `user?..save()`: Null-aware cascade.

In Flutter, `??` is commonly used for fallback text or styles:

```dart
Text(
  widget.label ?? 'Untitled',
  style: widget.style ?? Theme.of(context).textTheme.bodyMedium,
)
```

## 17. How do Extension Methods work in Dart?
Extension methods let you add new methods, getters, setters, or operators to existing classes—even classes you don't own like `String`, `List`, or `BuildContext`.

```dart
extension StringCasing on String {
  String toTitleCase() => "${this[0].toUpperCase()}${substring(1)}";
}

print("hello".toTitleCase()); // "Hello"
```

**Key facts:**

- **Resolved statically (at compile time):** Dart picks the extension based on the variable's **declared type**. Extensions do **not** work on `dynamic` variables.

```dart
dynamic d = "hello";
// d.toTitleCase(); // Runtime error!
```

- **Can extend generic and nullable types:**

```dart
extension ListExtras<T> on List<T> {
  T? get firstOrNull => isEmpty ? null : first;
}

extension StringOrNull on String? {
  bool get isNullOrBlank => this == null || this!.trim().isEmpty;
}
```

- **Very useful for `BuildContext` in Flutter:**

```dart
extension ContextX on BuildContext {
  ThemeData get theme => Theme.of(this);
  TextTheme get textTheme => Theme.of(this).textTheme;
  Size get screenSize => MediaQuery.sizeOf(this);
}

// Usage: context.textTheme.titleLarge
```

**Limitations:**
- Extensions **cannot add fields** (no state).
- Extensions **cannot override** existing methods on the class.
- If two extensions have the same method name, resolve the conflict with `hide` on import or call it explicitly: `StringCasing("hello").toTitleCase()`.

## 18. What is the difference between `dynamic` and `Object`?
- **`Object`:** The root class of all non-null types in Dart. Type checking is still **on**, so you can only call `Object` methods (like `.toString()` or `.hashCode`).
- **`dynamic`:** Turns **off** compile-time type checking. You can call any method on it, and errors will only show up as crashes at runtime.

```dart
Object a = "Hello";
// a.length; // Compile error

dynamic b = "Hello";
print(b.length); // Works at runtime (crashes if b is an int)
```

**Best practices:**
- **Prefer `Object?` with `is` checks:** Dart promotes the type safely inside the `if` block.

```dart
void handle(Object? value) {
  if (value is String) {
    print(value.length); // Safely promoted to String
  } else if (value is int) {
    print(value.isEven);
  }
}
```

- **Cast `dynamic` at the boundary:** You will see `dynamic` in `jsonDecode()` (`Map<String, dynamic>`) and platform channels. Convert it into typed model classes right away in `fromJson` so `dynamic` does not spread through your app.
- **Enable strict lints:** Turn on `avoid_dynamic_calls`, `strict-casts`, and `strict-raw-types` in `analysis_options.yaml` to catch accidental `dynamic` types.

## 19. What is an Isolate?
Dart is single-threaded, so heavy CPU work on the main thread freezes the UI. **Isolates** are separate worker threads with their **own memory heap and event loop**.

Because isolates do **not** share memory, there are no locks, deadlocks, or race conditions. They communicate only by passing messages through ports.

```dart
// Simple one-off background task with compute()
Future<List<Photo>> parsePhotos(String json) => compute(_parse, json);

List<Photo> _parse(String json) {
  final list = jsonDecode(json) as List;
  return list.map((e) => Photo.fromJson(e)).toList();
}
```

**`async` vs `Isolate`:**
- **`async`/`await`:** Concurrency on **one thread**. Best for **waiting** (network calls, file I/O, timers).
- **`Isolate`:** True parallelism on **another thread**. Best for **computing** (parsing huge JSON, image processing, encryption).

**Three ways to run isolates:**
1. **`compute(fn, arg)`** (Flutter): Easiest way to run a top-level or static function in the background and get the result.
2. **`Isolate.run(() => ...)`** (Dart 2.19+): Clean, modern one-shot background execution.
3. **`Isolate.spawn(...)`:** For long-lived workers that send multiple messages back and forth using `SendPort` and `ReceivePort`.

**Limitations:**
- Functions passed to `compute` or `Isolate.spawn` cannot capture UI state.
- Isolates cannot touch widgets or `BuildContext`.
- Sending huge data between isolates copies it (use `TransferableTypedData` for large byte buffers).

## 20. What is the difference between `==` and `identical()`?
- **`==`:** Checks **value equality** (can be overridden in your class).
- **`identical(a, b)`:** Checks **reference equality** (do `a` and `b` point to the exact same object in memory?).

```dart
var a = [1, 2];
var b = [1, 2];
print(a == b);          // false (List does not override ==)
print(identical(a, b)); // false
```

By default, `==` behaves just like `identical()` unless a class overrides it.

**Overriding `==` and `hashCode`:**
Whenever you override `==`, you **must** also override `hashCode` (using `Object.hash`). Equal objects must have the same `hashCode`, or `Set` and `Map` lookups will break.

```dart
class Point {
  const Point(this.x, this.y);
  final int x, y;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is Point && x == other.x && y == other.y;

  @override
  int get hashCode => Object.hash(x, y);
}
```

In real projects, packages like **`equatable`** or **`freezed`** generate `==` and `hashCode` for you automatically.

**Why this matters in Flutter:**
- **State management (BLoC / Riverpod):** Rebuild checks compare the old state and new state with `==`. If you forget to override `==`, every emission looks "different" and triggers unnecessary UI rebuilds.
- **`const` widgets:** Identical `const` widgets share the same memory address (`identical(a, b)` is `true`), which lets Flutter skip rebuilding them.
