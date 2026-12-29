---
title: "Module 3: Advanced State Management"
description: "From lifting state up and ValueNotifier to Riverpod in production, with AsyncNotifier, scoping and a comparison with BLoC."
---

Module 2 ended with a distinction: ephemeral state belongs to one widget, app state is shared. `setState` handles the first. This module handles the second.

**How this module is organised:**

- **Part 1 is for beginners.** Why `setState` runs out, lifting state up, and `ValueNotifier`.
- **Part 2 is intermediate.** Riverpod — the setup and the providers you will use daily.
- **Part 3 is advanced.** Async state, scoping, performance, and how BLoC compares.

---

## Part 1 — Beginner: When setState Is Not Enough

### 3.1 The Problem

Imagine a shopping cart. The cart badge is in the app bar, the add button is deep inside a product list, and the checkout screen needs the total.

With `setState` alone, the state must live in a common ancestor of all three — somewhere near the top of the app. Then every change rebuilds that ancestor and everything beneath it, and every widget in between needs the data passed through it as a constructor argument.

That second problem is called **prop drilling**, and it is what state management exists to solve.

### 3.2 Lifting State Up

Before reaching for a library, know the technique it is built on. **Lifting state up** means moving state to the nearest common ancestor and passing callbacks down.

```dart
class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  final List<Product> _items = [];

  void _add(Product product) => setState(() => _items.add(product));

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // State flows down as a value...
        CartBadge(count: _items.length),
        // ...and events flow up as a callback.
        Expanded(child: ProductList(onAdd: _add)),
      ],
    );
  }
}
```

**This is genuinely the right answer for small apps and local flows.** Do not add a library until the passing-down becomes painful.

### 3.3 ValueNotifier

When you want a value that widgets can listen to without rebuilding everything, `ValueNotifier` is the smallest tool that works.

```dart
// A value that notifies listeners when it changes.
final cartCount = ValueNotifier<int>(0);

// Only this builder rebuilds when the value changes.
ValueListenableBuilder<int>(
  valueListenable: cartCount,
  builder: (context, count, child) => Badge(label: Text('$count')),
)

// Elsewhere:
cartCount.value++;
```

`ChangeNotifier` is the same idea for a whole object rather than a single value:

```dart
class CartModel extends ChangeNotifier {
  final List<Product> _items = [];

  // Expose a read-only view so callers cannot mutate the list directly.
  List<Product> get items => List.unmodifiable(_items);
  double get total => _items.fold(0, (sum, p) => sum + p.price);

  void add(Product product) {
    _items.add(product);
    notifyListeners();      // nothing updates without this
  }
}
```

#### Common mistakes

- **Forgetting `notifyListeners()`.** The data changes and the UI does not. This is the single most common `ChangeNotifier` bug.
- **Forgetting to `dispose()`.** A notifier created in a `State` must be disposed, or its listeners leak.
- **Mutating the list you handed out.** If `items` returns the internal list directly, callers can modify it behind your back and no notification fires. `List.unmodifiable` prevents it.

---

## Part 2 — Intermediate: Riverpod

Riverpod is the state management solution recommended for most new Flutter apps. It solves the two problems above — sharing state and rebuilding only what changed — without needing a `BuildContext` to read state.

### 3.4 Setup

```yaml
dependencies:
  flutter_riverpod: ^2.5.1
```

Wrap your app once:

```dart
void main() {
  runApp(
    // ProviderScope stores the state of every provider.
    const ProviderScope(child: MyApp()),
  );
}
```

### 3.5 Providers

A **provider** is a declaration of a piece of state, written at the top level of a file. It is not a global variable — Riverpod stores the actual value inside `ProviderScope`, so tests get a fresh one.

The types you need:

```dart
// Provider: a value that never changes. Use for services and repositories.
final repositoryProvider = Provider<OrderRepository>((ref) {
  return OrderRepository(ref.watch(apiClientProvider));
});

// FutureProvider: a value loaded asynchronously.
final ordersProvider = FutureProvider<List<Order>>((ref) async {
  return ref.watch(repositoryProvider).fetchOrders();
});

// StreamProvider: a value that arrives repeatedly over time.
final ordersStreamProvider = StreamProvider<List<Order>>((ref) {
  return ref.watch(repositoryProvider).watchOrders();
});

// NotifierProvider: state plus the methods that change it.
final cartProvider = NotifierProvider<CartNotifier, CartState>(CartNotifier.new);
```

### 3.6 Reading Providers in Widgets

Use `ConsumerWidget` instead of `StatelessWidget`. It gives you a `ref`:

```dart
class CartBadge extends ConsumerWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // watch: read the value AND rebuild when it changes.
    final count = ref.watch(cartProvider).items.length;

    return Badge(label: Text('$count'));
  }
}
```

The three ways to read, and when to use each:

- **`ref.watch(...)`** — in `build`, when the widget should rebuild on change. This is the default.
- **`ref.read(...)`** — in callbacks like `onPressed`, for a one-off read. Never in `build`.
- **`ref.listen(...)`** — in `build`, to run a side effect such as showing a snackbar, without rebuilding.

```dart
ElevatedButton(
  // read, not watch: this is a one-off action, not a subscription.
  onPressed: () => ref.read(cartProvider.notifier).add(product),
  child: const Text('Add to cart'),
)
```

```dart
// Side effects go in listen, never in build.
ref.listen<CartState>(cartProvider, (previous, next) {
  if (next.items.length > (previous?.items.length ?? 0)) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Added to cart')),
    );
  }
});
```

For a stateful widget, use `ConsumerStatefulWidget` and `ConsumerState`, which give you `ref` as a field.

#### Common mistakes

- **Calling `ref.watch` inside a callback.** It only subscribes correctly during `build`. In an `onPressed`, use `ref.read`.
- **Calling `ref.read` in `build`.** It gets the value once and never updates, so your UI silently goes stale.
- **Showing a dialog or snackbar inside `build`.** `build` can run many times. Side effects belong in `ref.listen`.

### 3.7 Writing a Notifier

A `Notifier` holds state and the methods that change it. The state is immutable — you replace it rather than editing it, which is why `copyWith` from Module 1 matters.

```dart
class CartState {
  const CartState({this.items = const []});

  final List<Product> items;

  double get total => items.fold(0, (sum, p) => sum + p.price);

  CartState copyWith({List<Product>? items}) =>
      CartState(items: items ?? this.items);
}

class CartNotifier extends Notifier<CartState> {
  @override
  CartState build() => const CartState();      // the initial state

  void add(Product product) {
    // Build a NEW list. Mutating the old one would not be detected,
    // because Riverpod compares old state to new.
    state = state.copyWith(items: [...state.items, product]);
  }

  void remove(String productId) {
    state = state.copyWith(
      items: state.items.where((p) => p.id != productId).toList(),
    );
  }
}
```

**The critical rule: always assign a new object to `state`.** `state.items.add(product)` changes the existing list, so the old and new state are the same object, and Riverpod sees no change. Nothing rebuilds.

---

## Part 3 — Advanced: Async State and Performance

### 3.8 AsyncNotifier

Most real state is loaded from somewhere, which means it has three possible conditions: loading, data, or error. `AsyncValue` models exactly that, and `AsyncNotifier` manages it.

```dart
class OrdersNotifier extends AsyncNotifier<List<Order>> {
  @override
  Future<List<Order>> build() async {
    // Riverpod wraps this in AsyncValue automatically: loading while it
    // runs, data on success, error if it throws.
    return ref.watch(repositoryProvider).fetchOrders();
  }

  Future<void> refresh() async {
    state = const AsyncValue.loading();
    // guard() catches errors and converts them into AsyncValue.error,
    // so you never need a try/catch here.
    state = await AsyncValue.guard(
      () => ref.read(repositoryProvider).fetchOrders(),
    );
  }

  Future<void> markShipped(String id) async {
    final previous = state.valueOrNull ?? [];

    // Optimistic update: show the change immediately...
    state = AsyncValue.data([
      for (final o in previous)
        if (o.id == id) o.copyWith(status: OrderStatus.shipped) else o,
    ]);

    try {
      await ref.read(repositoryProvider).markShipped(id);
    } catch (e, st) {
      state = AsyncValue.error(e, st);   // ...and roll back on failure
    }
  }
}

final ordersProvider =
    AsyncNotifierProvider<OrdersNotifier, List<Order>>(OrdersNotifier.new);
```

Rendering it is exhaustive, so you cannot forget a case:

```dart
@override
Widget build(BuildContext context, WidgetRef ref) {
  final orders = ref.watch(ordersProvider);

  return orders.when(
    loading: () => const Center(child: CircularProgressIndicator()),
    error: (error, stackTrace) => ErrorView(message: '$error'),
    data: (orders) => OrderList(orders: orders),
  );
}
```

For a refresh that should keep showing old data rather than flashing a spinner, check `isLoading` against the existing value instead of using `when`.

### 3.9 Rebuilding Less with select

`ref.watch(cartProvider)` rebuilds whenever **any** part of the cart changes. If a widget only needs the count, that is wasteful.

`select` narrows the subscription:

```dart
// Rebuilds only when the LENGTH changes, not when a price updates.
final count = ref.watch(cartProvider.select((cart) => cart.items.length));
```

This is the main performance lever in Riverpod. Reach for it when a widget rebuilds more often than its displayed data changes.

### 3.10 autoDispose and family

**`autoDispose`** destroys the state when nothing is listening any more. Use it for screen-specific state, so leaving a screen does not leave its data in memory:

```dart
final orderDetailProvider =
    FutureProvider.autoDispose.family<Order, String>((ref, orderId) async {
  // keepAlive prevents disposal while a request is in flight, so a quick
  // back-and-forth does not cancel and restart the load.
  final link = ref.keepAlive();
  Timer(const Duration(minutes: 5), link.close);

  return ref.watch(repositoryProvider).fetchOrder(orderId);
});
```

**`family`** creates a separate provider per argument — one per order id, here. Combined, they are how detail screens are usually built.

```dart
// In the widget:
final order = ref.watch(orderDetailProvider('order-123'));
```

Keep family arguments simple — a string or an int. A complex object needs correct `==` and `hashCode`, or you will silently create a new provider on every build.

### 3.11 How BLoC Compares

BLoC is the other widely used option, and it is common in larger teams. It models everything as events going in and states coming out.

```dart
sealed class OrdersEvent {}
class OrdersRequested extends OrdersEvent {}

class OrdersBloc extends Bloc<OrdersEvent, OrdersState> {
  OrdersBloc(this._repository) : super(const OrdersLoading()) {
    on<OrdersRequested>((event, emit) async {
      emit(const OrdersLoading());
      try {
        emit(OrdersLoaded(await _repository.fetchOrders()));
      } catch (e) {
        emit(OrdersFailed('$e'));
      }
    });
  }

  final OrderRepository _repository;
}
```

How to choose:

- **Riverpod** is less code for the same result, has compile-time safety, and does not need `BuildContext`. It is the better default for most apps and all small ones.
- **BLoC** gives you an explicit, auditable event log, which large teams value for traceability and which makes complex flows easier to trace. It costs noticeably more boilerplate.

Both are good. **The expensive mistake is mixing several approaches in one codebase** — pick one and apply it consistently.

#### Common mistakes

- **Putting business logic in widgets.** A notifier or bloc should be testable with no widgets involved at all. If testing your logic needs `pumpWidget`, the logic is in the wrong place.
- **One giant provider for the whole app.** Every change then rebuilds everything that watches it. Split state by feature.
- **Forgetting `autoDispose` on screen state.** Without it, every screen the user visits keeps its data for the lifetime of the app.

---

## Module 3 Recap

**The basics:**

- Lifting state up is the right answer for small apps — do not add a library too early.
- `ValueNotifier` and `ChangeNotifier` for simple shared values; always `notifyListeners()` and always `dispose()`.

**Riverpod:**

- `ProviderScope` once at the root; providers declared at the top level.
- `watch` in `build`, `read` in callbacks, `listen` for side effects.
- State is immutable: assign a new object, never mutate the old one.

**Going deeper:**

- `AsyncNotifier` plus `AsyncValue.guard` for loading, data and error.
- `select` to narrow rebuilds; `autoDispose` and `family` for screen state.
- Riverpod for less boilerplate, BLoC for explicit event traceability — pick one.

**Next up — Module 4: Routing & Navigation**, where these screens get connected.
