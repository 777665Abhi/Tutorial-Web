---
title: "Networking & Storage"
description: "Handle APIs, JSON parsing, SQLite, and local caching in Flutter."
---

## 1. How do you make HTTP requests in Flutter?
- Use the `http` package for simple `GET`/`POST` calls.
- Use `dio` when you need advanced features like interceptors, global config, timeouts, or file downloads.

## 2. What is `Dio` and what features does it offer over `http`?
`Dio` is a powerful HTTP client for Dart. Compared to `http`, it adds:
- Interceptors (for auth headers and logging)
- `FormData` for easy file uploads
- Request cancellation (`CancelToken`)
- Built-in timeout and retry/download support

## 3. How do you parse JSON in Dart?
Use `jsonDecode()` from `dart:convert` to turn a JSON string into a `Map<String, dynamic>`.
- Then pass that map into a `fromJson()` factory constructor to create a strongly typed Dart object.

## 4. What is `json_serializable`?
`json_serializable` is a code-generation package that writes `fromJson` and `toJson` methods for your model classes automatically.
- It reduces boilerplate and avoids typos in JSON keys.

## 5. Explain local storage options in Flutter.
- **`SharedPreferences`**: Best for small key-value data like user settings or theme flags.
- **`Sqflite`**: A relational SQLite database for structured data and complex queries.
- **`Hive`**: A fast, lightweight NoSQL key-value database written in pure Dart.

## 6. What is the difference between Hive and Sqflite?
- **`Sqflite`**: Wraps native SQLite on Android/iOS and runs queries asynchronously using SQL.
- **`Hive`**: Written in pure Dart, stores data as key-value boxes, and keeps data in memory for very fast synchronous reads.

## 7. How do you handle offline capability?
Use a cache-first strategy inside your Repository:
1. Read cached data from the local database (`Hive`/`Sqflite`) and show it immediately.
2. Fetch fresh data from the API in the background.
3. Save the new data locally and update the UI.

## 8. What are Interceptors used for in API calls?
Interceptors sit between your app and the network to handle cross-cutting tasks in one place:
- Adding auth headers (like `Bearer` tokens) to every request
- Logging requests and responses
- Handling global errors (such as refreshing an expired token on `401`)

## 9. How do you cancel a network request in Dio?
Pass a `CancelToken` to the Dio request and call `cancelToken.cancel()`.
- This stops the request immediately and prevents wasted work or errors if the user leaves the screen.

## 10. How do you securely store sensitive data (like passwords)?
Never store passwords or secrets in `SharedPreferences` or plain `Hive`.
- Use `flutter_secure_storage`, which encrypts values using the **Android Keystore** and **iOS Keychain**.

## 11. How do you implement WebSockets in Flutter?
Use the `web_socket_channel` package to keep a two-way connection open with the server.
- Send data with `channel.sink.add()`.
- Display incoming messages in real time using a `StreamBuilder`.

## 12. What are Server-Sent Events (SSE)?
Unlike WebSockets (two-way), SSE is a one-way connection where the server continuously pushes updates to the client over HTTP.
- It is commonly used for live feeds or streaming AI/chat responses.

## 13. What is Retrofit for Dart?
`retrofit` is a code generator for `dio` inspired by Android's Retrofit.
- You define an abstract class with annotations like `@GET('/users')`, and it generates the HTTP client code automatically.

## 14. What is Isar Database?
Isar is a fast NoSQL database built as a modern successor to Hive.
- It supports asynchronous queries, multi-entry indexes, and full-text search.
- It works well for large offline-first apps.

## 15. How does `shared_preferences` work under the hood?
- On **Android**, it uses native `SharedPreferences` (stored as an XML file).
- On **iOS**, it uses `NSUserDefaults`.
- Because it is not encrypted, never store sensitive data in it.

## 16. How do you securely store API tokens?
Use the `flutter_secure_storage` package.
- Under the hood, it stores tokens encrypted via **Keystore / EncryptedSharedPreferences** on Android and **Keychain** on iOS.

## 17. How do you cache images in Flutter?
Use the `cached_network_image` package.
- It downloads the image once, saves it to local storage, and reuses it from cache on future loads to save bandwidth and speed up scrolling.

## 18. How do you implement Pull-to-Refresh?
Wrap a scrollable widget (like `ListView`) in a `RefreshIndicator`.
- Pass an `onRefresh` function that returns a `Future`.
- The loading spinner stays visible until the `Future` finishes.

## 19. What is a Pagination strategy?
Instead of loading all records at once, fetch data in small pages (for example, 20 items at a time).
- Use a `ScrollController` to detect when the user nears the bottom of the list.
- Fetch the next page and append it to the existing list.

## 20. What is JWT (JSON Web Token), and how do you handle expiration?
A JWT is a signed token used to authenticate API requests.
- When an API returns `401 Unauthorized` (expired token), use a Dio Interceptor to catch the error.
- Pause the failed request, call `/refresh-token` to get a new JWT, and retry the original request automatically.
