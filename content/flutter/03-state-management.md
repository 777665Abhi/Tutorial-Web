---
title: "Module 3: Advanced State Management"
description: "InheritedWidget and InheritedNotifier under the hood, ValueNotifier and StateNotifier, and production Riverpod patterns with a BLoC comparison."
---

Every Flutter state management library — Provider, Riverpod, BLoC, GetX — is a different ergonomic wrapper around the same two framework primitives: **`InheritedWidget`** for propagating data down the tree, and **`Listenable`** for notifying about change. Understand those two and the libraries stop being magic.

---

## Part 1: The Primitives

### 3.1 `InheritedWidget` Under the Hood

**What.** An `InheritedWidget` makes data available to every descendant in **O(1)** time, and rebuilds only the descendants that actually read it.

**How it works.** When an element is mounted, it records every `InheritedWidget` type available above it in a hash map (`_inheritedElements`), inherited from its parent. So `context.dependOnInheritedWidgetOfExactType<T>()` is a map lookup, not a tree walk — that is why `Theme.of(context)` is cheap even 40 levels deep.

The second half is the interesting part: calling `dependOnInheritedWidgetOfExactType` **registers the calling element as a dependent**. When the inherited widget is rebuilt with new data, the framework calls `updateShouldNotify`, and if that returns true it marks **only the registered dependents** dirty — not the whole subtree.

```dart
/// A hand-written InheritedWidget, so the mechanics are visible.
class AppConfig extends InheritedWidget {
  const AppConfig({
    super.key,
    required this.apiBaseUrl,
    required this.featureFlags,
    required super.child,
  });

  final String apiBaseUrl;
  final Set<String> featureFlags;

  /// The conventional static accessor. Two variants matter:
  ///
  /// `dependOnInheritedWidgetOfExactType` SUBSCRIBES — the caller rebuilds
  /// when this widget changes. This is what you want inside `build`.
  static AppConfig of(BuildContext context) {
    final config = context.dependOnInheritedWidgetOfExactType<AppConfig>();
    assert(config != null, 'No AppConfig found. Did you wrap MaterialApp?');
    return config!;
  }

  /// `getInheritedWidgetOfExactType` READS WITHOUT SUBSCRIBING — use it in
  /// callbacks and initState, where a rebuild subscription is wrong.
  static AppConfig read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<AppConfig>()!;

  /// Called when this widget is rebuilt. Return false and NO dependent
  /// rebuilds, no matter what changed. This is the performance lever.
  @override
  bool updateShouldNotify(AppConfig oldWidget) =>
      apiBaseUrl != oldWidget.apiBaseUrl ||
      !setEquals(featureFlags, oldWidget.featureFlags);
}
```

**The critical limitation:** an `InheritedWidget` is still a widget, so it is immutable. To change its data, something above it must rebuild it. That "something" is conventionally a `StatefulWidget` wrapper — and that pairing, `StatefulWidget` + `InheritedWidget`, *is* what `Provider` is.

### 3.2 `InheritedNotifier` — Change Without Rebuilding the Tree

**What.** `InheritedNotifier<T extends Listenable>` holds a `Listenable` and subscribes to it. When the listenable fires, it marks its dependents dirty **without the ancestor rebuilding at all**.

**Why.** It removes the awkward "rebuild the whole wrapper to change one value" step. This is the primitive behind `AnimatedBuilder`, `Form`, and most notifier-based libraries.

```dart
class CartModel extends ChangeNotifier {
  final _items = <String, int>{};

  Map<String, int> get items => Map.unmodifiable(_items);
  int get count => _items.values.fold(0, (sum, q) => sum + q);

  void add(String sku) {
    _items.update(sku, (q) => q + 1, ifAbsent: () => 1);
    notifyListeners();   // marks every dependent element dirty
  }
}

class CartScope extends InheritedNotifier<CartModel> {
  const CartScope({super.key, required CartModel cart, required super.child})
      : super(notifier: cart);

  static CartModel of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<CartScope>()!.notifier!;
}

// Any descendant now reads the cart and rebuilds when it changes.
class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final cart = CartScope.of(context);
    return Text('${cart.count}');
  }
}
```

#### Pitfalls and best practices

- **`updateShouldNotify` returning `true` unconditionally rebuilds every dependent on every ancestor rebuild.** That is the single biggest `InheritedWidget` performance mistake, and it is the default if you write `=> true`.
- **Never call `dependOnInheritedWidgetOfExactType` in `initState`.** The dependency is registered but the element is not yet ready to handle a change notification. Use it in `build` or `didChangeDependencies`; in callbacks use the non-subscribing read.
- **Raw `InheritedWidget` has no granularity.** Any dependent that reads *anything* rebuilds when *anything* changes. Splitting one fat scope into several narrow ones — or using a library with selector support — is how you fix that.

### 3.3 `ValueNotifier`, `ChangeNotifier` and `StateNotifier`

**`ValueNotifier<T>`** is the lightest reactive primitive in Flutter: a `ChangeNotifier` holding a single value that notifies when the value is replaced. For one piece of state, it beats any library.

```dart
class FilterBar extends StatefulWidget {
  const FilterBar({super.key});

  @override
  State<FilterBar> createState() => _FilterBarState();
}

class _FilterBarState extends State<FilterBar> {
  final _selected = ValueNotifier<OrderStatus?>(null);

  @override
  void dispose() {
    _selected.dispose();   // a ChangeNotifier holds listeners: always dispose
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (final status in OrderStatus.values)
          // Only this builder closure rebuilds — not the whole Row,
          // and not the expensive siblings.
          ValueListenableBuilder<OrderStatus?>(
            valueListenable: _selected,
            builder: (context, selected, _) => FilterChip(
              label: Text(status.label),
              selected: selected == status,
              onSelected: (on) => _selected.value = on ? status : null,
            ),
          ),
      ],
    );
  }
}
```

**The equality trap.** `ValueNotifier` fires only when `value != oldValue`. With a mutable object, mutating in place changes nothing by `==`, so **no notification is sent**:

```dart
final notifier = ValueNotifier<List<String>>([]);

notifier.value.add('x');          // BROKEN: same List instance, no notification
notifier.value = [...notifier.value, 'x'];   // CORRECT: a new instance
```

This is why immutability and state management go together. Replace, never mutate.

**`ChangeNotifier`** is the multi-field version — you call `notifyListeners()` manually. It is simple and ships with Flutter, but it is mutable by design, which makes it easy to forget a notification and hard to reason about history.

**`StateNotifier`** (from the `state_notifier` package) was the Riverpod 1.x standard: an immutable-state notifier with a protected setter. **In Riverpod 2.x and later it is superseded by `Notifier` and `AsyncNotifier`**, which do the same job with better type inference and no extra dependency. You will still meet `StateNotifier` in existing codebases, so it is worth recognising:

```dart
// Legacy pattern — recognise it, but prefer `Notifier` in new code.
class CounterNotifier extends StateNotifier<int> {
  CounterNotifier() : super(0);

  // `state` is protected: only this class can set it.
  // Assigning a new value notifies listeners automatically.
  void increment() => state = state + 1;
}
```

---

## Part 2: Riverpod in Production

Riverpod is the primary standard used throughout this masterclass. The reasons are concrete: providers are **compile-time safe** (no runtime `ProviderNotFoundException`), **testable without a widget tree**, **composable** (`ref.watch` one provider from another), and **independent of `BuildContext`**, which means your business logic is plain Dart.

The examples below use the explicit (non-generated) API, which is stable across Riverpod 2.x and 3.x. The `@riverpod` code-generation syntax produces the same providers with less boilerplate; adopt it once the concepts are clear.

### 3.4 Setup and Provider Types

```dart
void main() {
  // ProviderScope holds the state of every provider. One at the root.
  runApp(const ProviderScope(child: MyApp()));
}
```

**The provider types you will actually use:**

```dart
// 1. Provider — a dependency that never changes. Ideal for services.
final apiClientProvider = Provider<ApiClient>((ref) {
  final client = ApiClient(baseUrl: 'https://api.example.com');
  // onDispose runs when the provider is destroyed. Clean up here.
  ref.onDispose(client.close);
  return client;
});

final orderServiceProvider = Provider<OrderService>((ref) {
  // ref.watch composes providers. If apiClient is ever replaced,
  // this provider rebuilds automatically.
  return OrderService(ref.watch(apiClientProvider));
});

// 2. FutureProvider — async data with loading/error states handled for you.
//    `family` parameterises a provider by an argument.
//    `autoDispose` destroys the state when nothing is listening — essential
//    for screen-scoped data, or you leak every order you ever viewed.
final orderDetailProvider =
    FutureProvider.autoDispose.family<Order, String>((ref, orderId) async {
  // keepAlive prevents disposal while a request is in flight or briefly after.
  final link = ref.keepAlive();
  ref.onDispose(link.close);

  return ref.watch(orderServiceProvider).fetchOrder(orderId);
});

// 3. StreamProvider — for real-time sources.
final connectivityProvider = StreamProvider<bool>((ref) {
  return ref.watch(connectivityMonitorProvider).onChanged;
});

// 4. NotifierProvider — mutable state with methods. The workhorse.
final cartProvider = NotifierProvider<CartNotifier, CartState>(CartNotifier.new);

// 5. AsyncNotifierProvider — the same, for state that loads asynchronously.
final ordersProvider =
    AsyncNotifierProvider<OrdersNotifier, List<Order>>(OrdersNotifier.new);
```

### 3.5 A Production `Notifier` with Immutable State

```dart
/// Immutable state. In a real project generate this with `freezed`;
/// written out here so the contract is visible.
class CartState {
  const CartState({this.lines = const [], this.coupon});

  final List<CartLine> lines;
  final String? coupon;

  Money get subtotal => lines.fold(
        const Money.zero('INR'),
        (sum, line) => sum + line.lineTotal,
      );

  bool get isEmpty => lines.isEmpty;

  CartState copyWith({List<CartLine>? lines, String? coupon}) =>
      CartState(lines: lines ?? this.lines, coupon: coupon ?? this.coupon);

  @override
  bool operator ==(Object other) =>
      other is CartState &&
      listEquals(other.lines, lines) &&
      other.coupon == coupon;

  @override
  int get hashCode => Object.hash(Object.hashAll(lines), coupon);
}

class CartNotifier extends Notifier<CartState> {
  @override
  CartState build() {
    // `build` sets the INITIAL state and may read other providers.
    // It re-runs whenever a watched dependency changes.
    return const CartState();
  }

  void add(Product product) {
    final existing = state.lines.indexWhere((l) => l.sku == product.sku);

    // Always produce a NEW list and a NEW state object. Riverpod compares
    // with `==`, so mutating `state.lines` in place would notify nobody.
    final updated = [...state.lines];
    if (existing >= 0) {
      updated[existing] = updated[existing].withQuantity(
        updated[existing].quantity + 1,
      );
    } else {
      updated.add(CartLine.fromProduct(product));
    }

    state = state.copyWith(lines: updated);
  }

  void remove(String sku) {
    state = state.copyWith(
      lines: state.lines.where((l) => l.sku != sku).toList(),
    );
  }

  void clear() => state = const CartState();
}
```

### 3.6 An `AsyncNotifier` — Loading, Errors and Optimistic Updates

`AsyncValue<T>` is Riverpod's sealed union of loading, data and error. It makes the three-state problem from Module 1 impossible to get wrong.

```dart
class OrdersNotifier extends AsyncNotifier<List<Order>> {
  @override
  Future<List<Order>> build() async {
    // Throwing here is fine — Riverpod converts it into AsyncError.
    // Loading state is handled automatically while this future runs.
    final customerId = ref.watch(currentUserProvider).id;
    return ref.watch(orderServiceProvider).fetchOrders(customerId);
  }

  /// Pull-to-refresh. `guard` runs the callback and wraps the result in
  /// AsyncData, or any throw in AsyncError — no try/catch needed.
  Future<void> refresh() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(() async {
      final customerId = ref.read(currentUserProvider).id;
      return ref.read(orderServiceProvider).fetchOrders(customerId);
    });
  }

  /// Optimistic update: show the change immediately, roll back on failure.
  Future<void> cancel(String orderId) async {
    final previous = state;

    // `valueOrNull` is null while loading — nothing to update optimistically.
    final current = state.valueOrNull;
    if (current == null) return;

    state = AsyncValue.data([
      for (final o in current)
        if (o.id == orderId) o.copyWith(status: OrderStatus.cancelled) else o,
    ]);

    try {
      await ref.read(orderServiceProvider).cancelOrder(orderId);
    } catch (e) {
      state = previous;    // roll back to exactly what the user saw before
      rethrow;
    }
  }
}
```

### 3.7 Consuming Providers in Widgets

```dart
class OrdersScreen extends ConsumerWidget {
  const OrdersScreen({super.key});

  // ConsumerWidget gives you a `WidgetRef` alongside the BuildContext.
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ordersAsync = ref.watch(ordersProvider);

    // ref.listen runs SIDE EFFECTS on change — navigation, snackbars, dialogs.
    // Never do these inside build itself.
    ref.listen<AsyncValue<List<Order>>>(ordersProvider, (previous, next) {
      if (next case AsyncError(:final error)) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('Failed: $error')));
      }
    });

    return Scaffold(
      appBar: AppBar(
        title: const Text('Orders'),
        actions: const [_CartBadge()],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.read(ordersProvider.notifier).refresh(),
        child: switch (ordersAsync) {
          AsyncLoading() => const Center(child: CircularProgressIndicator()),
          AsyncError(:final error) => ErrorView(
              message: '$error',
              onRetry: () => ref.invalidate(ordersProvider),
            ),
          AsyncData(value: final orders) when orders.isEmpty =>
            const EmptyView(message: 'No orders yet'),
          AsyncData(value: final orders) => ListView.builder(
              itemCount: orders.length,
              itemBuilder: (_, i) => OrderTile(order: orders[i]),
            ),
        },
      ),
    );
  }
}

/// `select` is the granularity tool: this widget rebuilds ONLY when the
/// item count changes, not when any other part of the cart changes.
class _CartBadge extends ConsumerWidget {
  const _CartBadge();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(cartProvider.select((cart) => cart.lines.length));
    return Badge(label: Text('$count'), child: const Icon(Icons.shopping_cart));
  }
}
```

#### Pitfalls and best practices

- **`ref.watch` in `build`, `ref.read` in callbacks.** `watch` subscribes; using it inside an `onPressed` creates a subscription that never updates and may throw. `read` takes a one-off snapshot; using it in `build` means your UI silently stops updating. This one distinction causes most Riverpod bugs.
- **Use `.select()` for anything reading one field of a large state object.** Without it, the widget rebuilds on every unrelated change to that object.
- **Default to `autoDispose` for screen-scoped providers.** Riverpod keeps provider state alive for the app's lifetime otherwise, which is a memory leak dressed as a cache.
- **Never mutate state in place.** `state.lines.add(x)` changes the list but leaves `state` identical by reference, so `==` sees no change and no widget rebuilds. Always assign a new object.
- **Keep `build()` pure.** No navigation, no snackbars, no analytics calls. Side effects belong in `ref.listen` or in event handlers.

---

## Part 3: The BLoC Alternative

BLoC is the other mainstream standard, and the better fit for teams that want an explicit, auditable event log — each state change traces back to a named event, which makes `BlocObserver` logging and time-travel debugging straightforward.

**The model:** UI dispatches an **Event** → the **Bloc** maps it to a new **State** → the UI rebuilds. State is immutable; transitions are explicit.

```dart
// --- Events ---
sealed class OrdersEvent {
  const OrdersEvent();
}

final class OrdersRequested extends OrdersEvent {
  const OrdersRequested();
}

final class OrderCancelled extends OrdersEvent {
  const OrderCancelled(this.orderId);
  final String orderId;
}

// --- State ---
sealed class OrdersState {
  const OrdersState();
}

final class OrdersLoading extends OrdersState {
  const OrdersLoading();
}

final class OrdersLoaded extends OrdersState {
  const OrdersLoaded(this.orders);
  final List<Order> orders;
}

final class OrdersFailed extends OrdersState {
  const OrdersFailed(this.message);
  final String message;
}

// --- Bloc ---
class OrdersBloc extends Bloc<OrdersEvent, OrdersState> {
  OrdersBloc(this._service) : super(const OrdersLoading()) {
    on<OrdersRequested>(_onRequested);
    // `transformer` controls concurrency: droppable() ignores a new event
    // while one is in flight — the standard fix for double-tap submissions.
    on<OrderCancelled>(_onCancelled, transformer: droppable());
  }

  final OrderService _service;

  Future<void> _onRequested(
    OrdersRequested event,
    Emitter<OrdersState> emit,
  ) async {
    emit(const OrdersLoading());
    final result = await _service.fetchOrders('me');
    emit(switch (result) {
      Success(data: final orders) => OrdersLoaded(orders),
      Failure(error: final e) => OrdersFailed('$e'),
      Loading() => const OrdersLoading(),
    });
  }

  Future<void> _onCancelled(
    OrderCancelled event,
    Emitter<OrdersState> emit,
  ) async {
    if (state case OrdersLoaded(orders: final orders)) {
      await _service.cancelOrder(event.orderId);
      emit(OrdersLoaded([
        for (final o in orders)
          if (o.id == event.orderId)
            o.copyWith(status: OrderStatus.cancelled)
          else
            o,
      ]));
    }
  }
}

// --- UI ---
class OrdersView extends StatelessWidget {
  const OrdersView({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<OrdersBloc, OrdersState>(
      // buildWhen is BLoC's equivalent of `select` — skip rebuilds you
      // do not need. Without it, every emitted state rebuilds this subtree.
      buildWhen: (prev, next) => prev != next,
      builder: (context, state) => switch (state) {
        OrdersLoading() => const Center(child: CircularProgressIndicator()),
        OrdersFailed(message: final m) => ErrorView(message: m),
        OrdersLoaded(orders: final orders) => ListView.builder(
            itemCount: orders.length,
            itemBuilder: (_, i) => OrderTile(order: orders[i]),
          ),
      },
    );
  }
}
```

**`Cubit` is BLoC without events** — you call methods that emit directly. It removes most of the boilerplate above and is the right default unless you specifically want the event log.

#### Choosing between them

- **Riverpod** suits apps with lots of derived and async data — caching, dependency composition, parameterised queries. Less boilerplate, no `BuildContext` coupling, excellent testability.
- **BLoC** suits large teams and regulated domains where an explicit, traceable event stream is worth the extra code, and where a strict, uniform convention matters more than terseness.
- **Both are correct choices.** What is *not* correct is mixing three approaches in one codebase, or putting business logic in widgets.

#### Pitfalls and best practices

- **`emit` after a Bloc is closed throws.** Check `isClosed` in long-running async handlers, or use `emit.isDone`.
- **Blocs must not call other blocs.** Cross-bloc coordination belongs in the repository layer, or in a `BlocListener` at the UI boundary. Chaining blocs produces cycles that are very hard to debug.
- **State classes need value equality.** Without `==`/`hashCode` (or `freezed`/`Equatable`), every `emit` of an equivalent state triggers a rebuild, because `BlocBuilder` compares with `==`.

---

## Module 3 Recap

- **`InheritedWidget` is O(1) lookup plus targeted dependent invalidation.** `updateShouldNotify` is the lever that decides who rebuilds.
- **`InheritedNotifier` combines that with `Listenable`,** letting data change without rebuilding the provider.
- **`ValueNotifier` is the right tool for a single piece of local state** — do not reach for a library when a notifier will do.
- **`StateNotifier` is legacy; `Notifier`/`AsyncNotifier` replace it** in Riverpod 2 and later.
- **Immutability is not optional.** Every one of these systems detects change with `==`. Mutating in place means no rebuild.
- **`watch` to subscribe, `read` for one-off, `listen` for side effects, `select` for granularity.**

**Next up — Module 4: Routing & Navigation**, where the same declarative principles apply to the navigation stack itself.
