# QuickBank — Online Banking, Transaction & Real-Time Notification System

**Tagline:** *Banking Made Simple, Secure and Smart.*

> **Important Educational Notice:** QuickBank is an educational banking simulation platform. It does not connect to real bank accounts, payment networks, or financial institutions.

---

## Architecture Overview

This repository includes:

1. **Live Full-Stack Web Application (Root `/server.ts` + `/src/`)**
   - **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, jsPDF (for PDF Transaction Receipts & Account Statements), Light & Dark mode.
   - **Backend & Real-Time Engine:** Express REST API, WebSocket (`ws` on `/ws`) real-time notification stream, SQLite (`node:sqlite`) transactional ledger, BCrypt password hashing (`bcryptjs`), HMAC-SHA256 signed Bearer sessions, and deadlock-free ordered per-account mutex locking (`server/concurrency.ts`).

2. **Java 21 + Spring Boot 3 + MySQL Reference Backend (`/backend-spring-boot/`)**
   - Maven project (`pom.xml`) configured for Java 21, Spring Boot 3.4, Spring Security (BCrypt + RBAC), Spring Data JPA / Hibernate, WebSocket STOMP (`/ws`), and MySQL 8.
   - `com.novabank.exception`: `BankingException`, `InsufficientFundsException`, `InvalidAccountException`, `DailyLimitExceededException`, `FraudAlertException`, `TransactionFailedException`, and `GlobalExceptionHandler`.
   - `com.novabank.concurrency`: `AccountLockManager` (`ReentrantLock` with ordered lock acquisition), `TransactionTask` (`Callable`), `NotificationDispatcherTask` (`Runnable`), and `ConcurrentTransactionProcessor` (`ExecutorService` + `synchronized` telemetry).
   - MySQL DDL & Seed Scripts: `src/main/resources/schema.sql` & `src/main/resources/data.sql`.

---

## Demo Accounts (Live App)

| Role | Email | Password | Account Number |
| :--- | :--- | :--- | :--- |
| Customer | `alex.morgan@quickbank.io` | `Alex@2026` | `QB-1001-4829-01` |
| Customer | `priya.nair@quickbank.io` | `Priya@2026` | `QB-1002-7391-04` |
| Customer | `marcus.chen@quickbank.io` | `Marcus@2026` | `QB-1003-9154-08` |
| Customer | `sophia.alvarez@quickbank.io` | `Sophia@2026` | `QB-1004-6182-03` |
| Customer | `liam.oconnor@quickbank.io` | `Liam@2026` | `QB-1005-3947-12` |
| Customer | `amara.okafor@quickbank.io` | `Amara@2026` | `QB-1006-8503-19` |
| Customer | `noah.lindqvist@quickbank.io` | `Noah@2026` | `QB-1007-2468-05` |
| Admin | `admin@quickbank.io` | `Admin@2026` | `QB-0000-0001-00` |

---

## Running Locally

### 1. Live Web App (React + Express + WebSocket)
```bash
npm install
npm run dev
```
The server starts on `http://localhost:3000`.

### 2. Java 21 + Spring Boot 3 + MySQL Backend
1. Initialize MySQL:
   ```bash
   mysql -u root -p < backend-spring-boot/src/main/resources/schema.sql
   mysql -u root -p < backend-spring-boot/src/main/resources/data.sql
   ```
2. Set environment variables (`DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`) and run:
   ```bash
   cd backend-spring-boot
   mvn spring-boot:run
   ```
