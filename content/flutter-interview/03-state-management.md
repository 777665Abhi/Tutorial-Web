---
title: "State Management"
description: "Provider, Riverpod, BLoC, GetX, and managing application state."
---

## 1. What is Ephemeral State vs App State?
- **Ephemeral State (Local State)**: State used by only one widget. Manage it with `StatefulWidget` and `setState`.
  - *Examples*: selected tab, password visibility, current page in a `PageView`, animation progress, or text typed in a search box before submitting.
- **App State (Global State)**: State shared across different screens or widgets. Manage it with a state management tool like Provider, Riverpod, or BLoC.
  - *Examples*: logged-in user, shopping cart, cached feed, user settings, offline sync status, or app theme.

**How to tell them apart:**
Ask one question: *"Does any other part of the app need to read or change this data?"*
- If **no**, it is ephemeral state. Keep it inside a `StatefulWidget`.
- If **yes**, it is app state. Move it outside the widget tree.

**The boundary can change over time:**
- A search query starts as ephemeral state inside a text field.
- If you later need to save it across screens or send it to analytics, it becomes app state.

**Cost of getting it wrong:**
- **Making local state global** (e.g., using BLoC for a dropdown's open/close state) adds extra code and makes the widget harder to reuse.
- **Keeping app state local** (e.g., storing a shopping cart inside one screen's `StatefulWidget`) loses data on navigation and forces you to pass data down many widgets.

**Best practice:** Start with local state. Move it to app state only when a second widget needs it.

## 2. What is `InheritedWidget`?
`InheritedWidget` is a base class in Flutter that passes data down the widget tree efficiently. When its data changes, only the widgets that depend on it rebuild.

Most state management packages (like `Provider` and `flutter_bloc`) are built on top of `InheritedWidget`.

**Why it is fast:**
- Lookup is **O(1)** (instant).
- Each `Element` stores a map of the `InheritedWidget`s above it, so `Theme.of(context)` is a quick map lookup, not a slow search up the tree.

```dart
class UserScope extends InheritedWidget {
  const UserScope({super.key, required this.user, required super.child});
  final User user;

  static User of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<UserScope>()!.user;

  @override
  bool updateShouldNotify(UserScope old) => user != old.user;
}
```

**How `updateShouldNotify` works:**
- It compares the old widget with the new widget.
- If it returns `false`, dependent widgets do not rebuild.
- Make sure your data class implements `==` properly so unnecessary rebuilds do not happen.

**Two ways to read it:**
- `dependOnInheritedWidgetOfExactType<T>()`: Reads the data **and subscribes** to changes (rebuilds the widget on update). Use in `build`.
- `getInheritedWidgetOfExactType<T>()`: Reads the data **without subscribing**. Use in callbacks or `initState`.

**Why packages exist:**
`InheritedWidget` is immutable. To update its data, you must wrap it in a `StatefulWidget` and call `setState`. Writing this setup by hand for every piece of state is repetitive, which is why packages like `Provider` exist.

**Built-in examples in Flutter:** `Theme`, `MediaQuery`, `Navigator`, `Directionality`, `DefaultTextStyle`, `Localizations`, `Form`, and `ScaffoldMessenger`.

**Related classes:** `InheritedNotifier` (listens to a `Listenable`) and `InheritedModel` (lets widgets subscribe to specific fields only).

## 3. What is the `Provider` package?
`Provider` is a wrapper around `InheritedWidget` that makes state management simpler and reusable. It was Google's recommended solution for years.

```dart
ChangeNotifierProvider(
  create: (context) => CounterModel(),
  child: MyApp(),
)
```

**What `Provider` gives you over raw `InheritedWidget`:**
- Automatically disposes objects when they are no longer needed.
- Creates objects lazily (only when first read).
- Gives you `Consumer` and `Selector` for smaller rebuilds.
- Throws clear error messages if a provider is missing.

**Common provider types:**
```dart
Provider<T>(create: ...)                // Plain value, no listening
ChangeNotifierProvider<T>(create: ...)  // Listens to notifyListeners()
FutureProvider<T>(create: ...)          // Exposes a Future's result
StreamProvider<T>(create: ...)          // Exposes a Stream's latest value
ProxyProvider<A, B>(update: ...)        // Depends on another provider
ValueListenableProvider<T>(value: ...)  // Wraps a ValueNotifier
```

**Use `MultiProvider` to avoid deep nesting:**
```dart
MultiProvider(
  providers: [
    Provider<ApiClient>(create: (_) => ApiClient()),
    ChangeNotifierProvider(create: (c) => CartModel(c.read<ApiClient>())),
    ProxyProvider<AuthModel, UserRepo>(
      update: (_, auth, __) => UserRepo(auth.token),
    ),
  ],
  child: const MyApp(),
)
```

**`create` vs `.value`:**
- Use `create:` when the provider creates and owns the object (Provider will dispose it).
- Use `.value` when passing an existing object created elsewhere (Provider will not dispose it).

```dart
ChangeNotifierProvider(create: (_) => Model(), child: ...)       // Disposed automatically
ChangeNotifierProvider.value(value: existingModel, child: ...) // Not disposed
```

**Known limitations (why Riverpod was created):**
- **Runtime errors:** A missing provider crashes at runtime (`ProviderNotFoundException`), not compile time.
- **Type conflicts:** You cannot have two providers of the same type in the same scope.
- **Needs `BuildContext`:** Hard to read state outside the widget tree.
- **Complex dependencies:** `ProxyProvider` gets messy when combining multiple providers.

## 4. How do you consume a Provider?
You read a provider using `BuildContext` extension methods: `watch`, `read`, and `select`.

```dart
final counter = context.watch<CounterModel>();
Text('${counter.count}')
```

**Three ways to access state:**
- **`context.watch<T>()`**: Reads the value and **rebuilds** the widget when it changes. Use inside `build`.
- **`context.read<T>()`**: Reads the value **once** without rebuilding. Use in callbacks like `onPressed` or `initState`.
- **`context.select<T, R>((t) => t.field)`**: Rebuilds **only** when that specific field changes.

```dart
@override
Widget build(BuildContext context) {
  // Rebuilds only when count changes
  final count = context.select<CounterModel, int>((m) => m.count);

  return ElevatedButton(
    // Use read inside callbacks
    onPressed: () => context.read<CounterModel>().increment(),
    child: Text('$count'),
  );
}
```

**Common mistakes:**
- Using `context.watch` in a callback throws an error.
- Using `context.read` in `build` runs without errors, but the UI never updates.

**Limit rebuilds with `Consumer`:**
Instead of calling `watch` at the top of a big `build` method, wrap only the widget that needs to update:
```dart
Column(
  children: [
    const ExpensiveHeader(), // Never rebuilds
    Consumer<CounterModel>(
      builder: (context, model, child) => Text('${model.count}'),
    ),
  ],
)
```

**Use `Consumer`'s `child` parameter for static subtrees:**
```dart
Consumer<CartModel>(
  child: const ExpensiveIcon(), // Built once
  builder: (context, cart, child) => Row(
    children: [child!, Text('${cart.count}')],
  ),
)
```

*Note:* `Provider.of<T>(context, listen: false)` is the older syntax for `context.read<T>()`.

## 5. What is `ChangeNotifier`?
`ChangeNotifier` is a built-in Flutter class that notifies listeners when data changes. You extend it, update your fields, and call `notifyListeners()`.

```dart
class CounterModel extends ChangeNotifier {
  int count = 0;

  void increment() {
    count++;
    notifyListeners(); // Triggers UI rebuild
  }
}
```

Because it implements `Listenable`, it works with `Provider`, `AnimatedBuilder`, and `ListenableBuilder`.

**A realistic example with loading and error states:**
```dart
class UserModel extends ChangeNotifier {
  UserModel(this._repo);
  final UserRepository _repo;

  User? _user;
  bool _loading = false;
  String? _error;

  User? get user => _user;
  bool get isLoading => _loading;
  String? get error => _error;

  Future<void> load(String id) async {
    _loading = true;
    _error = null;
    notifyListeners(); // Show loading spinner

    try {
      _user = await _repo.fetch(id);
    } catch (e) {
      _error = e.toString();
    } finally {
      _loading = false;
      notifyListeners(); // Show data or error
    }
  }
}
```

**Best practices:**
- **Keep fields private and expose getters** so the UI cannot mutate state without calling `notifyListeners()`.
- **Replace lists instead of mutating them in place.** `_items.add(x)` keeps the same list reference, which breaks `Selector`/`select`. Use `_items = [..._items, x]` instead.
- **Dispose standalone notifiers** when done. `ChangeNotifierProvider` does this automatically when using `create:`.
- **Do not call `notifyListeners()` after `dispose()`**, as it throws an error. Guard async calls before notifying.

**Limitation:** `ChangeNotifier` mutates state directly and has no built-in event history. Large classes can easily turn into messy "god objects."

## 6. What is Riverpod?
Riverpod is a modern rewrite of Provider by the same author. It fixes Provider's main flaws by removing the `BuildContext` requirement and catching errors at compile time.

```dart
final counterProvider = StateProvider<int>((ref) => 0);
```

**Key advantages over Provider:**
- **Compile-time safety:** Providers are global variables, so typos fail at compile time—no `ProviderNotFoundException`.
- **No `BuildContext` needed:** Read providers from anywhere (other providers, services, or unit tests).
- **Multiple providers of the same type:** Riverpod identifies providers by variable reference, not by type.
- **Easy composition:** Providers can watch other providers with `ref.watch` and update automatically.

**Common provider types:**
```dart
// Plain dependency
final repoProvider = Provider<UserRepo>((ref) => UserRepo(ref.watch(apiProvider)));

// Async data (gives loading/data/error via AsyncValue)
final userProvider = FutureProvider<User>((ref) => ref.watch(repoProvider).fetch());

// Stream data
final messagesProvider = StreamProvider<List<Msg>>((ref) => ref.watch(dbProvider).watchAll());

// State with logic
final cartProvider = NotifierProvider<CartNotifier, Cart>(CartNotifier.new);
```

**Handling async states with `AsyncValue`:**
```dart
ref.watch(userProvider).when(
  data: (user) => Text(user.name),
  loading: () => const CircularProgressIndicator(),
  error: (e, st) => Text('Error: $e'),
);
```

**Useful modifiers:**
- **`.family`**: Pass a parameter to a provider (e.g., `userProvider(userId)`).
- **`.autoDispose`**: Automatically destroys the state when no widget is listening, preventing memory leaks.

```dart
final userProvider = FutureProvider.autoDispose.family<User, String>(
  (ref, id) => ref.watch(repoProvider).fetch(id),
);
```

**Other strengths:**
- **Code generation (`@riverpod`)** is now the recommended way to write providers with less boilerplate.
- **Easy testing:** Use `ProviderContainer` with `overrides` to mock dependencies without a widget tree.

**Downside:** It has more concepts to learn than Provider, and its API has changed across major versions.

## 7. How do you read state in Riverpod?
Extend `ConsumerWidget` instead of `StatelessWidget` to get a `WidgetRef` (`ref`) in `build`.

```dart
class CounterUI extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(counterProvider);
    return Text('$count');
  }
}
```

**The four `ref` methods:**
- **`ref.watch(p)`**: Reads and subscribes to changes. Rebuilds the widget when state updates. Use in `build`.
- **`ref.read(p)`**: Reads once without subscribing. Use in callbacks like `onPressed`.
- **`ref.listen(p, cb)`**: Runs a side effect (like showing a snackbar or navigating) without rebuilding the widget.
- **`ref.invalidate(p)` / `ref.refresh(p)`**: Forces the provider to recompute.

```dart
class UserPage extends ConsumerWidget {
  const UserPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Side effects belong in listen, never in build
    ref.listen<AsyncValue<User>>(userProvider, (prev, next) {
      next.whenOrNull(
        error: (e, _) => ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('$e'))),
      );
    });

    final user = ref.watch(userProvider);

    return Scaffold(
      body: user.when(
        data: (u) => Text(u.name),
        loading: () => const CircularProgressIndicator(),
        error: (e, _) => Text('$e'),
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => ref.read(userProvider.notifier).refresh(),
      ),
    );
  }
}
```

**Widget variants:**
- **`ConsumerWidget`**: Replaces `StatelessWidget`.
- **`ConsumerStatefulWidget` / `ConsumerState`**: Replaces `StatefulWidget` (`ref` is also available in `initState`).
- **`Consumer`**: Wraps a small part of the tree to limit rebuilds.

**Tips:**
- Use `select` to rebuild only when a specific field changes:
  `final name = ref.watch(userProvider.select((u) => u.name));`
- Remember the difference between state and notifier: `ref.watch(p)` gives the **state**, while `ref.read(p.notifier)` gives the **notifier** to call methods on.

## 8. What is the BLoC pattern?
BLoC (Business Logic Component) separates UI from business logic using Streams. It enforces a strict one-way data flow:

```
  UI ──── Event ────▶ BLoC ──── State ────▶ UI
```

1. The UI sends an **Event** (what happened, e.g., `LoginRequested`).
2. The BLoC processes the event and emits a new **State** (what the UI should show, e.g., `AuthSuccess`).
3. The UI never changes state directly.

```dart
// Events
sealed class AuthEvent {}
class LoginRequested extends AuthEvent {
  LoginRequested(this.email, this.password);
  final String email, password;
}
class LogoutRequested extends AuthEvent {}

// States
sealed class AuthState {}
class AuthInitial extends AuthState {}
class AuthLoading extends AuthState {}
class AuthSuccess extends AuthState {
  AuthSuccess(this.user);
  final User user;
}
class AuthFailure extends AuthState {
  AuthFailure(this.message);
  final String message;
}
```

Using Dart 3 `sealed` classes makes `switch` statements exhaustive—if you add a new state and forget to handle it in the UI, the compiler warns you.

**Benefits of BLoC:**
- **Testable:** Pure Dart with no Flutter dependency; easy to test with `bloc_test`.
- **Traceable:** `BlocObserver` logs every event and state change in one place.
- **Predictable:** The same sequence of events always produces the same states.
- **Scalable:** Every feature follows the same structure, making large team codebases easy to read.

**Downside:** High boilerplate. For simple features, `Cubit` or `setState` is much faster to write.

## 9. How do you implement BLoC using the `flutter_bloc` package?
Define your Events and States, then create a `Bloc` class that registers event handlers using `on<Event>`.

```dart
class CounterBloc extends Bloc<CounterEvent, int> {
  CounterBloc() : super(0) {
    on<IncrementEvent>((event, emit) => emit(state + 1));
  }
}
```

**A realistic BLoC with async logic:**
```dart
class AuthBloc extends Bloc<AuthEvent, AuthState> {
  AuthBloc(this._repo) : super(AuthInitial()) {
    on<LoginRequested>(_onLogin);
    on<LogoutRequested>(_onLogout);
  }

  final AuthRepository _repo;

  Future<void> _onLogin(LoginRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      final user = await _repo.login(event.email, event.password);
      emit(AuthSuccess(user));
    } on AuthException catch (e) {
      emit(AuthFailure(e.message));
    }
  }

  Future<void> _onLogout(LogoutRequested event, Emitter<AuthState> emit) async {
    await _repo.logout();
    emit(AuthInitial());
  }
}
```

**Providing and sending events:**
```dart
BlocProvider(
  create: (context) => AuthBloc(context.read<AuthRepository>()),
  child: const LoginPage(),
)

// Dispatch an event from the UI
context.read<AuthBloc>().add(LoginRequested(email, password));
```

**Event transformers (`bloc_concurrency`):**
Control how rapid events are handled:
- `restartable()`: Cancels the previous call (great for search-as-you-type).
- `droppable()`: Ignores new events while one is running (prevents double-taps).
- `sequential()`: Processes events one at a time in order.

```dart
on<SubmitPressed>(_onSubmit, transformer: droppable());
```

**Global logging with `BlocObserver`:**
```dart
class AppObserver extends BlocObserver {
  @override
  void onTransition(Bloc bloc, Transition transition) {
    super.onTransition(bloc, transition);
    log('${bloc.runtimeType}: ${transition.event} -> ${transition.nextState}');
  }
}
Bloc.observer = AppObserver();
```

**Important rules:**
- Only call `emit` inside an active event handler.
- `BlocBuilder` compares states with `==`. Emitting an identical state does not trigger a rebuild, so use `Equatable` or `freezed` on state classes.
- Use `HydratedBloc` if you need to save and restore state across app restarts.

## 10. What is a `BlocBuilder`?
`BlocBuilder` is a widget that listens to a BLoC (or Cubit) and rebuilds the UI when the state changes.

```dart
BlocBuilder<CounterBloc, int>(
  builder: (context, count) {
    return Text('$count');
  },
)
```

**The four main `flutter_bloc` widgets:**
- **`BlocBuilder`**: Rebuilds UI on state changes. Never put side effects here.
- **`BlocListener`**: Runs side effects once per state change (navigation, snackbars, dialogs) without rebuilding UI.
- **`BlocConsumer`**: Combines `BlocBuilder` and `BlocListener` in one widget.
- **`BlocSelector`**: Rebuilds only when a specific field of the state changes.

```dart
BlocConsumer<AuthBloc, AuthState>(
  listener: (context, state) {
    if (state is AuthFailure) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(state.message)));
    }
    if (state is AuthSuccess) {
      Navigator.pushReplacementNamed(context, '/home');
    }
  },
  builder: (context, state) => switch (state) {
    AuthLoading() => const CircularProgressIndicator(),
    AuthFailure(:final message) => ErrorView(message),
    _ => const LoginForm(),
  },
)
```

**Why side effects belong in `listener`:**
`builder` can run multiple times for the same state (for example, when a parent rebuilds). Putting navigation or a snackbar inside `builder` can trigger it multiple times. `listener` runs only once per state change.

**Controlling rebuilds:**
- Use `buildWhen` on `BlocBuilder` to skip unnecessary rebuilds:
  ```dart
  BlocBuilder<CounterBloc, int>(
    buildWhen: (previous, current) => current.isEven,
    builder: (context, count) => Text('$count'),
  )
  ```
- Use `BlocSelector` to watch a single property:
  ```dart
  BlocSelector<ProfileBloc, ProfileState, String>(
    selector: (state) => state.username,
    builder: (context, username) => Text(username),
  )
  ```

Keep `BlocBuilder`s wrapped tightly around only the widgets that need to update.

## 11. What is the difference between BLoC and Cubit?
A `Cubit` is a simpler version of `Bloc`. Instead of creating Event classes and adding them to a stream, you call methods directly on the Cubit, which calls `emit()` to output a new state.

In fact, `Bloc` extends `Cubit`, so both work seamlessly with `BlocProvider`, `BlocBuilder`, and `BlocListener`.

```dart
// Cubit: direct method call
class CounterCubit extends Cubit<int> {
  CounterCubit() : super(0);
  void increment() => emit(state + 1);
}
context.read<CounterCubit>().increment();

// Bloc: requires Event classes and handlers
sealed class CounterEvent {}
class Increment extends CounterEvent {}

class CounterBloc extends Bloc<CounterEvent, int> {
  CounterBloc() : super(0) {
    on<Increment>((event, emit) => emit(state + 1));
  }
}
context.read<CounterBloc>().add(Increment());
```

**When to choose `Cubit`:**
- Less boilerplate and cleaner call sites (`increment()` vs `add(Increment())`).
- Great for simple or medium features like toggles, forms, or basic API fetches.

**When to choose `Bloc`:**
- **Traceability:** Events record *what the user did*, which helps with debugging and analytics.
- **Event transformers:** Built-in support for debouncing, throttling, or cancelling rapid events (`restartable()`, `droppable()`).
- **Large teams:** Enforces a strict list of all possible user actions.

**Best practice:** Start with `Cubit` and upgrade to `Bloc` only when you need event tracking or event transformers.

## 12. What is GetX?
GetX is an all-in-one microframework for Flutter that handles state management, dependency injection, and navigation with minimal boilerplate. It does not rely on `InheritedWidget` or `BuildContext`.

```dart
class CounterController extends GetxController {
  var count = 0.obs; // Observable variable
  void increment() => count++;
}
```

**What GetX offers in one package:**
```dart
// State
class CartController extends GetxController {
  final items = <Item>[].obs;
  void add(Item i) => items.add(i);
}

// Dependency injection (no BuildContext)
Get.put(CartController());
final cart = Get.find<CartController>();

// Navigation & UI helpers (no BuildContext)
Get.to(() => const DetailPage());
Get.snackbar('Done', 'Item added');
```

**Pros:**
- Very fast to write with little boilerplate.
- No `BuildContext` needed for navigation, dialogs, or reading controllers.
- Good for quick prototypes and small solo projects.

**Cons (why many teams avoid it for large apps):**
- **Too much magic:** `Get.find()` hides dependencies, making the code harder to trace and unit test.
- **Does too many things:** Bundles state, routing, DI, storage, and HTTP in one package, making it hard to replace parts later.
- **Fights Flutter:** Bypasses `InheritedWidget` and Flutter's standard lifecycle patterns.
- **Community concerns:** Maintenance and long-term governance have been questioned.

Most production teams prefer Riverpod or BLoC for long-term apps because explicit dependencies and compile-time safety matter more than saving a few lines of code.

## 13. How do you use GetX in the UI?
You use the `Obx` widget, which automatically rebuilds whenever any observable (`.obs`) read inside it changes.

```dart
final c = Get.put(CounterController());
Obx(() => Text('${c.count}'))
```

**How `.obs` works:**
Adding `.obs` wraps a value in an `Rx<T>` object. When `Obx` runs its builder, it tracks every `.obs` variable accessed inside and subscribes to updates.

```dart
final count = 0.obs;            // RxInt
final name = ''.obs;            // RxString
final items = <Item>[].obs;     // RxList
final user = Rx<User?>(null);   // Explicit Rx type
```

**Three UI widgets in GetX:**
- **`Obx(() => ...)`**: Simplest reactive widget; tracks `.obs` variables read inside.
- **`GetX<Controller>(builder: ...)`**: Reactive, and can also initialize the controller.
- **`GetBuilder<Controller>(builder: ...)`**: Not reactive; rebuilds only when you call `update()` manually (uses less memory).

**Common `Obx` mistake:**
You must read the `.obs` value **inside** the `Obx` builder, not before it:
```dart
// WRONG: value is read outside, so Obx tracks nothing
final value = c.count.value;
Obx(() => Text('$value'));

// RIGHT: read inside the builder
Obx(() => Text('${c.count.value}'));
```

**Controller lifecycle:**
- `Get.put(Controller())`: Creates immediately and keeps it alive.
- `Get.lazyPut(() => Controller())`: Creates only when first used with `Get.find()`.
- `Get.put(Controller(), permanent: true)`: Keeps the controller alive across route changes (otherwise GetX auto-disposes it when its route pops).
- `GetxController` provides `onInit()`, `onReady()`, and `onClose()` hooks for setup and cleanup.

## 14. What is Redux?
Redux is a state management pattern (popularized by React) where the entire app state lives in one global, immutable `Store`. State can only change by dispatching `Actions` to pure functions called `Reducers`.

**Three core rules:**
1. **Single source of truth:** One store holds the whole app state.
2. **State is read-only:** You only change state by dispatching an action.
3. **Pure reducers:** A reducer takes `(state, action)` and returns a *new* state without side effects or mutations.

```dart
// Immutable state
class AppState {
  const AppState({required this.count, required this.user});
  final int count;
  final User? user;

  AppState copyWith({int? count, User? user}) =>
      AppState(count: count ?? this.count, user: user ?? this.user);
}

// Actions
class IncrementAction {}
class SetUserAction {
  SetUserAction(this.user);
  final User user;
}

// Pure reducer
AppState reducer(AppState state, dynamic action) {
  if (action is IncrementAction) return state.copyWith(count: state.count + 1);
  if (action is SetUserAction) return state.copyWith(user: action.user);
  return state;
}
```

Async work (like API calls) cannot happen in reducers, so it uses middleware like `redux_thunk` or `redux_epics`.

**Pros:**
- Time-travel debugging and action replay.
- Very easy to unit test pure reducer functions.

**Why it is rare in Flutter (`flutter_redux`):**
- Heavy boilerplate (`Actions`, `Reducers`, `copyWith`, middleware).
- A single global store feels unnatural compared to Flutter's tree-scoped widgets.
- **BLoC** gives similar benefits (one-way data flow, immutable states, action logs) while keeping state scoped to each feature.

## 15. What is MobX?
MobX is a reactive state management library that uses code generation (`build_runner`). You mark fields as `@observable`, methods as `@action`, and derived values as `@computed`, and `Observer` widgets rebuild automatically when data changes.

```dart
part 'counter_store.g.dart';

class CounterStore = _CounterStore with _$CounterStore;

abstract class _CounterStore with Store {
  @observable
  int count = 0;

  @computed
  bool get isEven => count % 2 == 0; // Cached until count changes

  @action
  void increment() => count++;
}
```

```dart
Observer(builder: (_) => Text('${store.count}'))
```

**Core concepts:**
- **`@observable`**: Values that can be watched.
- **`@action`**: Methods that update observables (batches updates into one rebuild).
- **`@computed`**: Derived values that are cached and only recalculated when their dependencies change.
- **`Observer`**: Widget that automatically tracks whichever observables are read inside its builder.

**Pros and cons:**
- **Pros:** Very clean reactive code and automatic caching with `@computed`.
- **Cons:** Requires `build_runner` code generation and `part` files. Unlike BLoC, it does not enforce strict one-way event flow.

Today, MobX is less common in new Flutter projects because Riverpod offers similar reactivity with better compile-time safety and less tooling friction.

## 16. What is `ValueNotifier`?
`ValueNotifier` is a built-in Flutter class that holds a single value and notifies its listeners whenever that value changes.

```dart
final counter = ValueNotifier<int>(0);
counter.value++; // Automatically notifies listeners
```

It extends `ChangeNotifier`, but you do not need to call `notifyListeners()` manually—assigning a new `.value` does it for you.

**Important gotcha (reference equality):**
`ValueNotifier` checks `oldValue == newValue` before notifying. If you mutate a list or object in place, the reference stays the same and **nothing updates**:
```dart
final items = ValueNotifier<List<String>>([]);

items.value.add('x');                 // WRONG: same list reference, no rebuild
items.value = [...items.value, 'x'];  // RIGHT: new list, triggers rebuild
```

**Always dispose it** when created inside a `State`:
```dart
final _expanded = ValueNotifier<bool>(false);

@override
void dispose() {
  _expanded.dispose();
  super.dispose();
}
```

**When to use it:**
- Great for simple, local UI state (toggles, sliders, hover states) without adding third-party packages.
- Ideal inside reusable custom widgets or packages.
- Not suited for complex app state, async loading states, or dependency injection—use Provider, Riverpod, or BLoC for those.

## 17. How does `ValueListenableBuilder` work?
`ValueListenableBuilder` listens to a `ValueNotifier` (or any `ValueListenable`) and rebuilds only the widgets inside its `builder` when the value changes.

```dart
ValueListenableBuilder<int>(
  valueListenable: counter,
  builder: (context, value, child) {
    return Text('$value');
  },
)
```

**Why use it instead of `setState`:**
`setState` rebuilds the entire widget subtree. `ValueListenableBuilder` rebuilds only the tiny part that depends on the value:
```dart
Column(
  children: [
    const ExpensiveHeader(), // Never rebuilds
    ValueListenableBuilder<int>(
      valueListenable: _counter,
      builder: (context, value, _) => Text('$value'), // Only this rebuilds
    ),
  ],
)
```

**Use the `child` parameter for performance:**
Widgets passed to `child` are built once and reused on every rebuild:
```dart
ValueListenableBuilder<bool>(
  valueListenable: _isFavourite,
  child: const ExpensiveAvatar(), // Built once
  builder: (context, isFav, child) => Row(
    children: [
      child!,
      Icon(isFav ? Icons.star : Icons.star_border),
    ],
  ),
)
```

**Related widget — `ListenableBuilder`:**
Works with any `Listenable`, such as `ChangeNotifier`, `TextEditingController`, `ScrollController`, or `AnimationController`:
```dart
ListenableBuilder(
  listenable: _textController,
  builder: (context, _) => Text('${_textController.text.length} chars'),
)
```

## 18. Why should you avoid `setState` for Global State?
`setState` only updates the `StatefulWidget` it belongs to and its children. Using it for global or shared state causes four major problems:

1. **Huge rebuilds:** Putting state at the root of the app means calling `setState` rebuilds the entire app for a tiny change.
2. **State is lost on navigation:** When a screen is popped, its `State` object is disposed and its data disappears.
3. **Hard to unit test:** Business logic inside a `State` class cannot be tested with plain Dart unit tests—it requires full widget tests.
4. **Messy communication (Prop Drilling):** Two distant widgets can only share data by passing callbacks and values through many unrelated parent widgets.

**What state management packages solve:**
- State lives outside the widget tree and survives navigation.
- Any widget at any depth can read it directly.
- Only the widgets listening to that state rebuild.
- Logic lives in plain Dart classes, making unit testing easy.

**When `setState` IS the right choice:**
Always use `setState` for local, ephemeral UI state (like a dropdown's open/closed state or a slider position). Promote state out of the widget only when multiple widgets need it or you are passing callbacks down more than one or two levels.

## 19. What is Prop Drilling?
Prop drilling is the anti-pattern of passing data through multiple widget constructors just to reach a deeply nested child that actually needs it.

```dart
// Only Avatar needs `user`, but 4 intermediate widgets must accept it
HomePage(user: user)
  -> Dashboard(user: user)
    -> ContentArea(user: user)
      -> Sidebar(user: user)
        -> ProfileCard(user: user)
          -> Avatar(user: user)
```

**Why it is bad:**
- **Tight coupling:** `Dashboard` and `Sidebar` depend on `User` even though they never use it.
- **Hard to refactor:** Adding a new parameter means editing every widget in the chain.
- **Extra rebuilds:** When `user` changes, every widget along the chain rebuilds.

**How to fix it:**
1. **Widget Composition (no package needed):** Pass the built child widget down instead of raw data:
   ```dart
   Dashboard(child: ProfileCard(avatar: Avatar(user: user)))
   ```
2. **`InheritedWidget`:** Share data down the tree so any child can read it directly.
3. **State Management (Provider, Riverpod, BLoC):** Read the state directly from the widget that needs it:
   ```dart
   final user = ref.watch(userProvider); // Riverpod
   ```

*Note:* Passing data down 1 or 2 levels is normal and clean—not prop drilling.

## 20. How do you choose a State Management solution?
**Quick guide:**
- **Local / Ephemeral state:** `setState` or `ValueNotifier`
- **Most new apps (default choice):** `Riverpod`
- **Large teams / strict architecture:** `BLoC` (or `Cubit` for simpler features)
- **Existing codebases:** `Provider`
- **Quick prototypes / solo projects:** `GetX`

**Questions to ask before choosing:**
- **How much state is shared?** If most state is local to single screens, keep things simple with `setState` and `ValueNotifier`.
- **How big is the team?** Large teams benefit from BLoC's strict, uniform structure.
- **Do you need an audit trail?** If you need to log every user action leading to a bug, BLoC's events are worth the extra code.
- **Is the app heavy on async/API calls?** Riverpod's `AsyncValue` handles loading, data, and error states cleanly.
- **What does the team already know?** A familiar tool used well beats an unfamiliar one.

**Best interview takeaway:**
You do not have to pick just one. It is completely normal to use `Riverpod` or `BLoC` for app-wide state while still using `setState` or `ValueNotifier` for local UI state inside individual widgets.
