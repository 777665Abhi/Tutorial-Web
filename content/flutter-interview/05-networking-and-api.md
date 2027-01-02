---
title: "Networking & API"
description: "HTTP package, Dio, JSON serialization, and websockets."
---

## 1. How do you make HTTP requests in Flutter?
You can use:
- Dart's built-in `HttpClient` (`dart:io`),
- The official `http` package for simple requests, or
- Third-party packages like `dio` for advanced features.

```dart
import 'package:http/http.dart' as http;

Future<void> fetchData() async {
  final response = await http.get(Uri.parse('https://api.example.com/data'));
  if (response.statusCode == 200) {
    print(response.body);
  }
}
```

## 2. What is the `dio` package?
`dio` is a feature-rich HTTP client for Dart. Compared to the basic `http` package, it includes:
- Interceptors and global configuration
- `FormData`, file uploads/downloads, and request cancellation
- Automatic JSON decoding and timeout handling

```dart
final dio = Dio();
final response = await dio.get('https://api.example.com/data');
print(response.data); // Already decoded from JSON
```

## 3. How do you parse JSON in Dart?
Use `jsonDecode()` from `dart:convert` to turn a JSON string into a `Map<String, dynamic>`, then pass it to a `fromJson` factory constructor.

```dart
import 'dart:convert';

Map<String, dynamic> userMap = jsonDecode('{"name": "Alice"}');
final user = User.fromJson(userMap);
```

## 4. Why doesn't Dart use Reflection for JSON parsing?
Flutter disables runtime reflection (`dart:mirrors`) so apps can be compiled ahead-of-time (AOT) into small, fast native binaries.
- Because of this, JSON parsing is done manually or with code generation.

## 5. What is `json_serializable`?
`json_serializable` is an official code-generation package (used with `build_runner`) that writes `fromJson` and `toJson` methods for you.
- It saves time and prevents manual key-name typos.

```dart
@JsonSerializable()
class User {
  final String name;
  User(this.name);

  factory User.fromJson(Map<String, dynamic> json) => _$UserFromJson(json);
  Map<String, dynamic> toJson() => _$UserToJson(this);
}
```

## 6. How do you handle network exceptions?
Wrap network calls in `try / catch` blocks and handle specific failures like `SocketException` (no internet) or `HttpException`.

```dart
try {
  final response = await http.get(url);
} on SocketException {
  print('No Internet connection');
} catch (e) {
  print('Unknown error: $e');
}
```

## 7. What is an Interceptor?
An Interceptor (available in packages like `dio`) sits between your app and the network.
- It lets you inspect or modify requests before they are sent, and responses or errors before they reach your code.
- Common uses: adding auth tokens, logging, and refreshing expired tokens.

```dart
dio.interceptors.add(InterceptorsWrapper(
  onRequest: (options, handler) {
    options.headers["Authorization"] = "Bearer $token";
    return handler.next(options);
  },
));
```

## 8. What is `FutureBuilder`?
`FutureBuilder` is a widget that listens to a `Future` and rebuilds the UI based on its current state (loading, error, or data).

```dart
FutureBuilder<String>(
  future: fetchData(),
  builder: (context, snapshot) {
    if (snapshot.connectionState == ConnectionState.waiting) {
      return CircularProgressIndicator();
    } else if (snapshot.hasError) {
      return Text('Error: ${snapshot.error}');
    } else {
      return Text('Data: ${snapshot.data}');
    }
  },
)
```

## 9. How do you cancel an HTTP request?
In `dio`, attach a `CancelToken` to the request and call `cancelToken.cancel()` when you no longer need the response (such as when the user leaves the screen).

```dart
final cancelToken = CancelToken();
dio.get(url, cancelToken: cancelToken);

// Cancel later
cancelToken.cancel("User cancelled");
```

## 10. How do you implement WebSockets in Flutter?
Use the `web_socket_channel` package.
- Use `channel.sink.add()` to send messages.
- Listen to `channel.stream` to receive real-time messages.

```dart
final channel = WebSocketChannel.connect(Uri.parse('wss://echo.websocket.events'));
channel.sink.add('Hello!');
channel.stream.listen((message) {
  print(message);
});
```

## 11. What is the difference between `StreamBuilder` and `FutureBuilder`?
- **`FutureBuilder`**: Listens to a `Future` and builds once when the single result arrives.
- **`StreamBuilder`**: Listens to a `Stream` and rebuilds every time a new value is emitted (great for WebSockets or live database updates).

## 12. How do you handle file uploads?
Use `http.MultipartRequest` or Dio's `FormData` to send binary files in a `POST` request.

```dart
FormData formData = FormData.fromMap({
  "file": await MultipartFile.fromFile(filePath, filename: "upload.jpg"),
});
response = await dio.post("/upload", data: formData);
```

## 13. What is Retrofit for Dart?
`retrofit` is a code generator for `dio` inspired by Android's Retrofit.
- You write an abstract class with annotations like `@GET`, and it generates the API client code for you.

```dart
@RestApi(baseUrl: "https://api.example.com")
abstract class RestClient {
  factory RestClient(Dio dio, {String baseUrl}) = _RestClient;

  @GET("/users/{id}")
  Future<User> getUser(@Path("id") String id);
}
```

## 14. What is the Isolate approach for heavy JSON parsing?
Parsing huge JSON payloads on the main UI thread can cause frame drops (jank).
- Use `compute()` to run the parsing function in a background Isolate so the UI stays smooth.

```dart
final users = await compute(parseJsonInBackground, jsonString);
```

## 15. How do you mock HTTP requests for testing?
Use `http_mock_adapter` (for `dio`) or `MockClient` (for `http`).
- They intercept requests during unit tests and return fake JSON responses instead of hitting a real server.

## 16. What is GraphQL and how do you use it in Flutter?
GraphQL is an API query language where you call a single endpoint and ask for the exact fields you want.
- In Flutter, it is usually integrated using the `graphql_flutter` package.

## 17. How do you save user tokens securely?
Never store auth tokens in `SharedPreferences`.
- Use `flutter_secure_storage`, which encrypts data using the **Android Keystore** and **iOS Keychain**.

```dart
final storage = FlutterSecureStorage();
await storage.write(key: 'jwt', value: token);
```

## 18. How do you handle pagination in Flutter?
- Listen to a `ScrollController` on your `ListView`.
- When the user scrolls near the bottom, fetch the next page from the API.
- Append the new items to your list and update the UI (or use `infinite_scroll_pagination`).

## 19. What is Certificate Pinning?
Certificate Pinning is a security check that protects against Man-in-the-Middle (MITM) attacks.
- The app stores the server's expected SSL certificate hash and blocks the connection if the certificate does not match.

## 20. How do you fetch data on app startup?
Two common ways:
- Dispatch an initial load event to your state manager (BLoC/Provider/Riverpod) in `initState` of your root screen.
- Or wrap your startup widget in a `FutureBuilder` to load data before showing the main UI.
