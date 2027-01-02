---
title: "OOPs in Java: The Complete Guide"
description: "Master Object-Oriented Programming in Java — Classes, Objects, Encapsulation, Inheritance, Polymorphism, and Abstraction with real-world examples."
---

Object-Oriented Programming (**OOP**) is the foundation of Java. Instead of writing long procedural scripts where data and logic float around separately, OOP organizes software into **objects**—self-contained units that bundle **state (fields)** and **behavior (methods)** together.

Whether you are building Android apps, Spring Boot microservices, or preparing for Java interviews, mastering the four pillars of OOP is non-negotiable.

---

## 1. Classes and Objects

- **Class:** A blueprint or template that defines what attributes and behaviors an entity will have.
- **Object:** A concrete instance created from that blueprint in heap memory using the `new` keyword.

```java
public class BankAccount {
    // State (fields)
    private String owner;
    private double balance;

    // Constructor
    public BankAccount(String owner, double initialBalance) {
        this.owner = owner;
        this.balance = initialBalance;
    }

    // Behavior (methods)
    public void deposit(double amount) {
        if (amount > 0) {
            balance += amount;
        }
    }

    public double getBalance() {
        return balance;
    }
}

// Creating objects
BankAccount aliceAccount = new BankAccount("Alice", 1000.0);
aliceAccount.deposit(500.0);
```

---

## 2. The Four Pillars of OOP in Java

### Pillar 1: Encapsulation (Data Hiding + Validation)

**Encapsulation** means wrapping data (`private` fields) and the methods that operate on that data inside a single class, and controlling access through `public` getters/setters.

**Why it matters:** Without encapsulation, any code could set `account.balance = -9999`. With encapsulation, you enforce invariants in one place.

```java
public class User {
    private int age;

    public int getAge() {
        return age;
    }

    public void setAge(int age) {
        if (age < 0 || age > 150) {
            throw new IllegalArgumentException("Invalid age: " + age);
        }
        this.age = age;
    }
}
```

---

### Pillar 2: Inheritance (`extends` — "IS-A" Relationship)

**Inheritance** allows a child class (subclass) to reuse and extend fields and methods from a parent class (superclass).

```java
public class Vehicle {
    protected String brand;

    public void startEngine() {
        System.out.println("Engine starting...");
    }
}

public class ElectricCar extends Vehicle {
    private int batteryPercent = 100;

    public void charge() {
        batteryPercent = 100;
    }
}

ElectricCar myCar = new ElectricCar();
myCar.startEngine(); // Inherited from Vehicle
myCar.charge(); // Specific to ElectricCar
```

**Important Java Rules:**
- Java supports **single class inheritance** (`class A extends B`), avoiding the C++ "diamond problem".
- A class can implement **multiple interfaces** (`class A implements X, Y`).
- Prefer **Composition over Inheritance** ("HAS-A" over "IS-A") when you only want code reuse without tight coupling.

Composition : Composition is a mechanism where a class contains references to objects of other classes, allowing objects to be composed of other objects.

Composition Example
```java
public class Engine {
    public void start() {
        System.out.println("Engine starting...");
    }
}

public class Car {
    private Engine engine; // HAS-A

    public Car() {
        this.engine = new Engine();
    }

    public void drive() {
        engine.start();
        System.out.println("Car is driving...");
    }
}
```

---

### Pillar 3: Polymorphism ("Many Forms")

**Polymorphism** lets the same method name or parent reference behave differently depending on the context or actual object type.

why we need polymorphism : Polymorphism is required in object-oriented programming to allow the same method to be implemented in different ways by different classes, enabling flexibility and code reuse.  

#### A. Compile-Time Polymorphism (Method Overloading)
Same method name, **different parameter list** (count, types, or order) in the same class. Resolved at compile time.

```java
public class Calculator {
    public int add(int a, int b) {
        return a + b;
    }

    public double add(double a, double b) {
        return a + b;
    }
}
```

#### B. Runtime Polymorphism (Method Overriding & Dynamic Dispatch)
A subclass provides its own implementation of a parent method. Resolved at **runtime** based on the actual object in memory, not the reference type.

```java
public class Notification {
    public void send(String msg) {
        System.out.println("Sending generic: " + msg);
    }
}

public class EmailNotification extends Notification {
    @Override
    public void send(String msg) {
        System.out.println("Sending Email: " + msg);
    }
}

// Parent reference pointing to Child object
Notification n = new EmailNotification();
n.send("Welcome!"); // Outputs: Sending Email: Welcome!
```

---

### Pillar 4: Abstraction (Hiding Complexity, Exposing Contract)

**Abstraction** hides internal implementation details and exposes only what an object *does*, not *how* it does it. Java achieves abstraction in two ways:

1. **`abstract class`** — Can have both abstract methods (no body) and concrete methods, plus instance fields and constructors. Best for closely related classes sharing base state.
2. **`interface`** — Pure contract (plus `default` and `static` methods since Java 8). Best for defining capabilities (`Comparable`, `Serializable`, `PaymentGateway`) across unrelated classes.

```java
public interface PaymentGateway {
    void pay(double amount);
}

public class StripeGateway implements PaymentGateway {
    @Override
    public void pay(double amount) {
        System.out.println("Charged $" + amount + " via Stripe");
    }
}

public class RazorpayGateway implements PaymentGateway {
    @Override
    public void pay(double amount) {
        System.out.println("Charged ₹" + amount + " via Razorpay");
    }
}
```

Your checkout service only depends on `PaymentGateway`, so you can swap providers without rewriting business logic.

---

## 3. Quick Summary Table

| Pillar | Core Idea | Java Keywords / Mechanism |
| :--- | :--- | :--- |
| **Encapsulation** | Bundle data + protect invariants | `private` fields, `public` getters/setters |
| **Inheritance** | Reuse & specialize behavior | `extends`, `super` |
| **Polymorphism** | One interface, many behaviors | Overloading (compile-time), `@Override` (runtime) |
| **Abstraction** | Expose contract, hide internals | `abstract class`, `interface`, `implements` |
