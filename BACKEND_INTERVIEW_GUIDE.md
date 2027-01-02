# Chatlyst Spring Boot Backend — Complete Line-by-Line Interview Guide

This guide explains **every single file (46 files total)** in `backend/` with line numbers, annotation breakdowns, design reasoning (**"Why is this line here?"**), real-world trade-offs, and interview Q&A.

> **Tip:** Read Sections 1–2 first to memorize the big picture, then use Sections 3–12 as a line-by-line reference when studying each file, and practice Section 13 out loud before your interview.

---

## 1. 30-Second Interview Elevator Pitch

> "Chatlyst's backend is a layered **Spring Boot 4.1 / Java 21** REST + WebSocket application backed by **MySQL 8** and **Spring Data JPA**. It implements stateless **JWT authentication**, **Google OAuth2 ID-token verification**, and **Role-Based Access Control (`USER`, `ADMIN`)** via Spring Security 7. Real-time group chat, typing indicators, multi-tab online presence tracking, and private user notifications run over **STOMP + SockJS WebSockets**, authenticated at the STOMP `CONNECT` and `SUBSCRIBE` frames via a `ChannelInterceptor`. Media sharing uses multipart uploads stored on disk with extension allow-listing, UUID filenames, path-traversal protection, and `X-Content-Type-Options: nosniff`. The app is containerized with a multi-stage Java 21 Dockerfile and deployed on Railway."

---

## 2. Architecture, Flows & Database Schema

### Layered Architecture

```mermaid
flowchart LR
    Client["Web (React) / Mobile (Expo)"]
    Filter["JwtAuthFilter / WebSocketAuthInterceptor"]
    Ctrl["Controllers & STOMP Controller"]
    Svc["Services (Business Logic)"]
    Repo["JPA Repositories"]
    DB["MySQL 8"]
    Disk["Local Disk (uploads/)"]
    Broker["STOMP Simple Broker (/topic)"]

    Client -->|"HTTP + Bearer JWT"| Filter --> Ctrl
    Client <-->|"WS/STOMP + Bearer JWT"| Filter --> Ctrl
    Ctrl --> Svc --> Repo --> DB
    Svc --> Disk
    Svc --> Broker --> Client
```

### Database Schema (ER Diagram)

```mermaid
erDiagram
    users ||--o{ chat_groups : "creates (created_by_id)"
    users ||--o{ group_members : "joins (user_id)"
    chat_groups ||--o{ group_members : "has (group_id)"
    chat_groups ||--o{ chat_messages : "contains (group_id)"
    users ||--o{ chat_messages : "sends (sender_id)"

    users {
        bigint id PK
        varchar name
        varchar email UK
        varchar password_hash "NULL for Google-only users"
        varchar google_id UK
        varchar avatar_url
        enum role "USER | ADMIN"
        bit online
        datetime last_active_at
        datetime current_session_started_at
        bigint total_online_seconds
        datetime created_at
    }
    chat_groups {
        bigint id PK
        varchar name
        varchar description
        bigint created_by_id FK
        datetime created_at
    }
    group_members {
        bigint id PK
        bigint group_id FK "UK(group_id, user_id)"
        bigint user_id FK "UK(group_id, user_id)"
        bit group_admin
        datetime joined_at
    }
    chat_messages {
        bigint id PK
        bigint group_id FK "IDX(group_id, created_at)"
        bigint sender_id FK
        varchar content "max 4000"
        enum type "TEXT|IMAGE|VIDEO|AUDIO|FILE"
        varchar media_url
        varchar media_name
        varchar media_content_type
        bigint media_size
        datetime created_at
    }
```

### Real-Time Message + Notification + Presence Flow

```mermaid
sequenceDiagram
    participant A as User A (Client)
    participant API as GroupController / ChatStompController
    participant Int as WebSocketAuthInterceptor
    participant MS as MessageService
    participant DB as MySQL
    participant B as STOMP Broker
    participant U as User B (Client)

    U->>Int: CONNECT (Authorization: Bearer JWT)
    Int-->>U: Authenticated Principal
    U->>Int: SUBSCRIBE /topic/groups/1 (checks membership)
    U->>Int: SUBSCRIBE /topic/users/2/notifications (checks own ID)
    A->>API: POST /api/groups/1/messages (Bearer JWT)
    API->>MS: sendMessage(1, req, userA)
    MS->>DB: INSERT chat_messages + UPDATE userA.lastActiveAt
    MS->>B: convertAndSend /topic/groups/1 (MessageDto)
    MS->>B: convertAndSend /topic/users/2/notifications (NotificationDto)
    B-->>U: Instant message & notification push
```

### Full File Map (46 Files)

| Layer | Files |
|---|---|
| Build / Infra (3) | `pom.xml`, `Dockerfile`, `application.properties` |
| Entrypoint (1) | `ChatDashboardApplication.java` |
| Config (3) | `DataInitializer.java`, `SecurityConfig.java`, `WebSocketConfig.java` |
| Entities & Enums (6) | `Role.java`, `MessageType.java`, `User.java`, `ChatGroup.java`, `GroupMember.java`, `ChatMessage.java` |
| Repositories (4) | `UserRepository.java`, `ChatGroupRepository.java`, `GroupMemberRepository.java`, `ChatMessageRepository.java` |
| DTOs (10) | `AuthResponse`, `LoginRequest`, `RegisterRequest`, `UserDto`, `CreateGroupRequest`, `GroupDto`, `MessageDto`, `SendMessageRequest`, `DashboardStatsDto`, `NotificationDto` |
| Exceptions (2) | `ApiException.java`, `GlobalExceptionHandler.java` |
| Security (4) | `JwtService.java`, `CustomUserDetailsService.java`, `JwtAuthFilter.java`, `WebSocketAuthInterceptor.java` |
| Services (5) | `AuthService.java`, `PresenceService.java`, `FileStorageService.java`, `GroupService.java`, `MessageService.java` |
| WebSocket (2) | `WebSocketEventListener.java`, `ChatStompController.java` |
| Controllers (6) | `AuthController`, `UserController`, `DashboardController`, `GroupController`, `FileController`, `AdminController` |

---

## 3. Build, Deployment & Config Files

### 3.1 `backend/pom.xml` (92 lines)
Maven build descriptor — tells Maven which dependencies, Java version, and plugins to use.

| Lines | Code | Explanation |
|---|---|---|
| 1–5 | `<project ...>` | Standard Maven 4.0.0 XML root. |
| 7–12 | `<parent> spring-boot-starter-parent 4.1.0` | **BOM (Bill of Materials)** — pins compatible versions of Spring Framework 7, Spring Security 7, Hibernate 7, Tomcat 11, and plugins so you don't manually resolve version conflicts. |
| 14–18 | `groupId`, `artifactId`, `version`, `name`, `description` | Maven coordinates identifying this artifact as `com.chatdashboard:chatlyst-backend:1.0.0`. |
| 20–23 | `<java.version>21</java.version>`, `<jjwt.version>0.12.6` | Compiles with `--release 21` (even when built on JDK 26) and centralizes the JJWT version property. |
| 26–29 | `spring-boot-starter-webmvc` | Spring Boot 4's starter for Spring MVC + embedded Tomcat + Jackson JSON (renamed from `spring-boot-starter-web` in Boot 3). |
| 30–33 | `spring-boot-starter-security` | Spring Security 7 filter chain, `BCryptPasswordEncoder`, `@PreAuthorize`. |
| 34–37 | `spring-boot-starter-data-jpa` | Hibernate ORM + Spring Data JPA repositories + HikariCP connection pool. |
| 38–41 | `spring-boot-starter-websocket` | Spring WebSocket + STOMP message broker + SockJS fallback. |
| 42–45 | `spring-boot-starter-validation` | Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@Email`, `@Size`) powered by Hibernate Validator. |
| 47–51 | `mysql-connector-j` (`scope=runtime`) | MySQL JDBC driver. `runtime` because your code compiles against standard `java.sql` / JPA interfaces, not MySQL classes directly. |
| 53–69 | `jjwt-api`, `jjwt-impl` (`runtime`), `jjwt-jackson` (`runtime`) | JJWT splits its public API from implementation and JSON serializer so your code only couples to `jjwt-api`. |
| 71–75 | `google-api-client:2.7.2` | Provides `GoogleIdTokenVerifier` to cryptographically verify Google OAuth2 ID tokens against Google's public keys. |
| 77–81 | `spring-boot-starter-webmvc-test` (`scope=test`) | JUnit/MockMvc test support (only available during test phase). |
| 84–91 | `spring-boot-maven-plugin` | Packages the app into a single executable **fat JAR** (embedding Tomcat + all dependencies) and provides `mvn spring-boot:run`. |

### 3.2 `backend/Dockerfile` (19 lines)
**Multi-stage Docker build** — compiles in a full JDK+Maven image, then copies only the final `.jar` into a tiny Alpine JRE image (smaller, faster to start, smaller attack surface).

| Lines | Code | Explanation |
|---|---|---|
| 2–3 | `FROM maven:3.9-eclipse-temurin-21 AS build` / `WORKDIR /app` | Stage 1 ("build") with Maven 3.9 and Java 21 JDK. |
| 4–5 | `COPY pom.xml .` / `RUN mvn -B -q dependency:go-offline` | **Docker layer caching trick:** copies `pom.xml` *before* `src/` so Maven dependencies aren't re-downloaded when only Java code changes. `-B` = batch (non-interactive), `-q` = quiet. |
| 6–7 | `COPY src ./src` / `RUN mvn -B -q package -DskipTests` | Copies source and builds `target/*.jar`, skipping tests during image build. |
| 10–13 | `FROM eclipse-temurin:21-jre-alpine` / `mkdir -p /app/uploads` / `COPY --from=build ...` | Stage 2: lightweight JRE-only Alpine container (~180 MB vs ~600 MB JDK). Creates the upload directory and copies the fat JAR. |
| 15–17 | `ENV PORT=8080`, `ENV UPLOAD_DIR=/app/uploads`, `EXPOSE 8080` | Defaults and port documentation (Railway injects its own `PORT` at runtime). |
| 19 | `ENTRYPOINT ["java", "-jar", "/app/app.jar"]` | Exec form (JSON array) so `java` is PID 1 and receives `SIGTERM` cleanly for graceful shutdown. |

### 3.3 `backend/src/main/resources/application.properties` (28 lines)
Externalized configuration using Spring's `${ENV_VAR:default}` placeholder syntax.

| Lines | Property | Explanation |
|---|---|---|
| 1 | `server.port=${PORT:8080}` | Uses host-injected `PORT` (Railway/Render) or falls back to `8080` locally. |
| 4 | `spring.datasource.url=jdbc:mysql://...` | JDBC URL with `createDatabaseIfNotExist=true` (auto-creates `chatlyst` DB locally), `useSSL=false` (local MySQL without TLS), `allowPublicKeyRetrieval=true` (required by MySQL 8 `caching_sha2_password` without SSL), and `serverTimezone=UTC`. Note: overridable via `SPRING_DATASOURCE_URL` for cloud SSL databases. |
| 5–7 | `username`, `password`, `driver-class-name` | Defaults to `root`/`root` locally; overridden via `DB_USER`/`DB_PASSWORD` in Railway. |
| 9 | `spring.jpa.hibernate.ddl-auto=update` | Hibernate compares entities to DB tables on startup and creates missing tables/columns (does **not** drop columns or relax `NOT NULL` — see `DataInitializer`!). |
| 10 | `spring.jpa.open-in-view=false` | **Best practice:** disables the Open Session In View anti-pattern so Hibernate closes DB connections when `@Transactional` methods finish, not while serializing HTTP JSON. Forces intentional eager/DTO mapping inside services. |
| 11 | `hibernate.format_sql=false` | Keeps logs compact. |
| 14–15 | `app.jwt.secret`, `app.jwt.expiration-ms=86400000` | HMAC signing secret (must be overridden in prod!) and 24-hour token lifetime (`86,400,000 ms`). |
| 18–21 | `app.upload.dir`, `spring.servlet.multipart.*` | Enables multipart uploads up to `25MB` per file / `30MB` total request (extra 5 MB headroom for multipart headers/boundaries). |
| 24 | `app.cors.allowed-origins` | Comma-separated frontend origins allowed by CORS. |
| 28 | `app.google.client-id` | Google OAuth2 Web Client ID (blank default disables Google login gracefully with an explicit error). |

### 3.4 `ChatDashboardApplication.java` (11 lines)

| Lines | Code | Explanation |
|---|---|---|
| 6 | `@SpringBootApplication` | Meta-annotation combining `@Configuration`, `@EnableAutoConfiguration` (wires Tomcat, JPA, Security, Jackson, etc. from classpath), and `@ComponentScan` (scans `com.chatdashboard.*` for `@Service`, `@Controller`, `@Component`, etc.). |
| 7–10 | `main` → `SpringApplication.run(...)` | Bootstraps the Spring `ApplicationContext`, starts embedded Tomcat, connects to MySQL, runs `CommandLineRunner` beans like `DataInitializer`. |

---

## 4. Configuration Layer (`config/`)

### 4.1 `SecurityConfig.java` (97 lines)
Defines how HTTP requests are authenticated, authorized, and CORS-checked in **Spring Security 7**.

| Lines | Code | Explanation |
|---|---|---|
| 26–28 | `@Configuration`, `@EnableWebSecurity`, `@EnableMethodSecurity` | Marks as config, activates Spring Security filter chain, and enables method-level annotations like `@PreAuthorize("hasRole('ADMIN')")`. |
| 31–43 | Constructor with `@Value("${app.cors.allowed-origins:...}")` | Injects `JwtAuthFilter` (constructor injection = immutable & testable) and splits comma-separated CORS origins, trimming whitespace and dropping blanks. |
| 45–46 | `@Bean public SecurityFilterChain securityFilterChain(HttpSecurity http)` | Registers the modern lambda-DSL security filter chain (replaced the old `WebSecurityConfigurerAdapter`). |
| 48 | `.cors(cors -> cors.configurationSource(...))` | Plugs our `CorsConfigurationSource` into Spring Security **before** auth checks so preflight `OPTIONS` requests succeed. |
| 49 | `.csrf(AbstractHttpConfigurer::disable)` | Safe to disable **only because** auth uses `Authorization: Bearer <JWT>` headers (not cookies), so browsers don't auto-attach credentials on cross-site requests. |
| 50 | `.sessionManagement(...STATELESS)` | Tells Spring Security **never** to create or read `HttpSession` / `JSESSIONID` — every request authenticates independently from its JWT. |
| 51–58 | `.authorizeHttpRequests(...)` | **First-match-wins** URL rules:<br>• `OPTIONS /**` → `permitAll` (CORS preflight)<br>• `/api/auth/register`, `/login`, `/google`, `/api/health` → `permitAll`<br>• `GET /api/files/**` → `permitAll` (browser `<img>`/`<video>` tags don't send Bearer headers; filenames are unguessable UUIDs)<br>• `/ws/**` → `permitAll` (SockJS HTTP handshake cannot attach custom `Authorization` headers; auth happens inside `WebSocketAuthInterceptor` on STOMP `CONNECT`)<br>• `/api/admin/**`, `/api/dashboard/stats` → `hasRole("ADMIN")` (Spring automatically checks authority `ROLE_ADMIN`)<br>• `anyRequest()` → `authenticated()` (fail-closed default!). |
| 59–70 | `.exceptionHandling(...)` | Custom JSON handlers for `401 Unauthorized` (unauthenticated) and `403 Forbidden` (wrong role) so API clients receive structured JSON instead of HTML login redirects. |
| 71 | `.addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)` | Runs our JWT filter **before** Spring's form-login filter so the `SecurityContext` is populated early for every request. |
| 76–86 | `corsConfigurationSource()` | Configures allowed origins, HTTP methods (`GET..OPTIONS`), headers (`*`), and `allowCredentials(true)` for all paths `/**`. |
| 88–91 | `passwordEncoder()` → `new BCryptPasswordEncoder()` | Adaptive one-way hash with automatic per-user random salt (default cost factor 10). |
| 93–96 | `authenticationManager(AuthenticationConfiguration)` | Exposes Spring Security's auto-configured `AuthenticationManager` (which wires our `CustomUserDetailsService` + `PasswordEncoder` automatically — note Spring Security 7 removed `new DaoAuthenticationProvider()`'s no-arg constructor!). |

### 4.2 `WebSocketConfig.java` (38 lines)
Configures Spring's **STOMP-over-WebSocket** messaging infrastructure.

| Lines | Code | Explanation |
|---|---|---|
| 11–13 | `@Configuration`, `@EnableWebSocketMessageBroker` | Activates a STOMP message broker backed by Spring's messaging module. |
| 15–19 | `WebSocketAuthInterceptor` injection | Injects our custom STOMP frame interceptor. |
| 21–25 | `configureMessageBroker(...)` | • `enableSimpleBroker("/topic", "/queue")`: in-memory pub/sub broker for server-to-client broadcasts (`/topic/groups/{id}`, `/topic/presence`, `/topic/users/{id}/notifications`).<br>• `setApplicationDestinationPrefixes("/app")`: client messages sent to `/app/...` route to `@MessageMapping` controller methods. |
| 27–32 | `registerStompEndpoints(...)` | Registers `/ws` with SockJS fallback (`withSockJS()`). Web clients connect via SockJS at `/ws`; native React Native mobile clients use SockJS's built-in raw WebSocket endpoint at `/ws/websocket`. `setAllowedOriginPatterns("*")` allows web/mobile origins (auth is enforced at STOMP `CONNECT`). |
| 34–37 | `configureClientInboundChannel(...)` | Attaches `authInterceptor` to every **inbound** client STOMP frame (`CONNECT`, `SUBSCRIBE`, `SEND`). |

### 4.3 `DataInitializer.java` (92 lines)
Runs once after the Spring context starts to prepare schema fixes, clean stale presence, and seed starter data.

| Lines | Code | Explanation |
|---|---|---|
| 16–17 | `@Component` + `implements CommandLineRunner` | Spring automatically invokes `run(String... args)` once the app is fully initialized. |
| 27–43 | Constructor injection | Injects 4 repositories, `PasswordEncoder`, `PresenceService`, and `JdbcTemplate`. |
| 49–53 | `jdbcTemplate.execute("ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL")` | **Real bug fix we encountered!** Hibernate's `ddl-auto=update` does **not** alter an existing `NOT NULL` column to `NULL` in MySQL. When Google Sign-In was added (where `passwordHash` is `null`), existing DBs threw `Column 'password_hash' cannot be null`. This self-heals existing MySQL DBs safely inside `try/catch`. |
| 56 | `presenceService.resetAllStalePresence()` | If the server crashed or restarted abruptly, users who were `online = true` in MySQL would stay stuck online forever. This resets them on startup and saves their elapsed time. |
| 58–72 | Seed `admin@chatlyst.local` (`ADMIN`) & `user@chatlyst.local` (`USER`) | **Idempotent** seeding (`findByEmailIgnoreCase().orElseGet(...)`) so restarting the server never creates duplicate users. Passwords are BCrypt-encoded. |
| 74–90 | Seed default `"General"` group + welcome message | Only runs when `groupRepository.count() == 0`. Adds Admin as `groupAdmin = true` and Demo User as regular member, plus an initial `TEXT` welcome message. |

---

## 5. Entities & Enums (`entity/`)

### 5.1 `Role.java` (6 lines) & `MessageType.java` (9 lines)
- `Role`: `USER`, `ADMIN`. Stored as string via `@Enumerated(EnumType.STRING)` (safer than ordinal integers — reordering enum values won't corrupt existing DB rows!).
- `MessageType`: `TEXT`, `IMAGE`, `VIDEO`, `AUDIO`, `FILE`.

### 5.2 `User.java` (92 lines)
Maps to table `users`.

| Lines | Field / Annotation | Explanation |
|---|---|---|
| 6–7 | `@Entity`, `@Table(name = "users")` | Avoids SQL reserved-word issues with `user`. |
| 10–12 | `@Id @GeneratedValue(IDENTITY)` | Auto-increment `BIGINT` primary key in MySQL. |
| 14–18 | `name` (len 100, NOT NULL), `email` (len 150, NOT NULL, UNIQUE) | Unique constraint ensures one account per email at the DB level (prevents race-condition duplicates). |
| 20–21 | `passwordHash` (`nullable = true`) | Nullable so Google-only accounts don't need a fake password. |
| 23–27 | `googleId` (UNIQUE, len 128), `avatarUrl` (len 500) | Links Google's immutable `sub` ID and stores profile picture URL. |
| 29–31 | `@Enumerated(EnumType.STRING) Role role = Role.USER` | Safe default least-privilege role. |
| 33–41 | `online`, `lastActiveAt`, `currentSessionStartedAt`, `totalOnlineSeconds` | Stores presence state and accumulated online duration using UTC `java.time.Instant` (never timezone-ambiguous `Date` or `LocalDateTime`). |
| 43–44 | `createdAt` (`updatable = false`) | Prevents accidental overwriting on SQL `UPDATE`. |
| 46–91 | No-arg constructor, convenience constructor, getters/setters | JPA requires a non-private no-arg constructor to instantiate entities via reflection. No Lombok used — guarantees compatibility with JDK 26 and zero annotation-processor surprises. |

### 5.3 `ChatGroup.java` (50 lines)
Maps to table `chat_groups`.
- `id`, `name` (len 120, NOT NULL), `description` (len 400).
- Lines 20–22: `@ManyToOne(fetch = FetchType.EAGER, optional = false) @JoinColumn(name = "created_by_id", nullable = false) private User createdBy;` — tracks the group owner. `EAGER` works smoothly with `open-in-view=false` when building `GroupDto` (since every group summary shows its creator).
- `createdAt` (`updatable = false`).

### 5.4 `GroupMember.java` (54 lines)
**Join entity** (instead of `@ManyToMany`) modeling the many-to-many relationship between `User` and `ChatGroup` **with extra columns** (`groupAdmin`, `joinedAt`).
- Lines 7–10: `@UniqueConstraint(columnNames = {"group_id", "user_id"})` guarantees a user cannot be added to the same group twice even under concurrent requests.
- Line 17: `group` is `FetchType.LAZY` (you rarely need full group details when only checking membership).
- Line 21: `user` is `FetchType.EAGER` (member lists always render user name/avatar/online status).
- Line 26: `groupAdmin` distinguishes group creator/host permissions from system-wide `Role.ADMIN`.

### 5.5 `ChatMessage.java` (76 lines)
Maps to table `chat_messages`.
- Lines 7–9: **`@Index(name = "idx_messages_group_created", columnList = "group_id, created_at")`** — composite index makes fetching chat history (`WHERE group_id = ? ORDER BY created_at ASC`) fast even with hundreds of thousands of messages!
- `group` (`LAZY`), `sender` (`EAGER`), `content` (`length = 4000`), `type` (`MessageType`, `STRING`).
- Lines 31–40: `mediaUrl` (`/api/files/<uuid>.<ext>`), `mediaName` (sanitized original name), `mediaContentType`, `mediaSize` (bytes).
- Line 42: `@Column(name = "created_at", nullable = false, updatable = false)` matches the index column name.

---

## 6. Repositories (`repository/`)

All 4 extend `JpaRepository<Entity, Long>`, giving CRUD, pagination, and sorting out of the box. Spring Data derives SQL automatically from method names:

- **`UserRepository.java` (12 lines):**
  - `findByEmailIgnoreCase(String email)` → case-insensitive lookup (`LOWER(email) = LOWER(?)`).
  - `findByGoogleId(String googleId)` → lookup Google-linked account.
  - `existsByEmailIgnoreCase(String email)` → fast existence check on registration.
  - `countByOnlineTrue()` → `SELECT COUNT(*) FROM users WHERE online = true` for admin stats.
- **`ChatGroupRepository.java` (7 lines):** inherits standard `findAll`, `findById`, `save`, `count`, `delete`.
- **`GroupMemberRepository.java` (24 lines):**
  - `findByUserId`, `findByGroupId`, `findByGroupIdAndUserId`, `existsByGroupIdAndUserId`, `countByGroupId`.
  - `deleteByGroupId` & `deleteByUserId` use `@Modifying` + `@Transactional` because derived bulk deletes execute a modifying JPQL query (required outside an enclosing write transaction).
- **`ChatMessageRepository.java` (23 lines):**
  - `findByGroupIdOrderByCreatedAtAsc(Long groupId)` → hits composite index `idx_messages_group_created`.
  - `countByGroupId`, `countByTypeNot(MessageType.TEXT)` → counts media messages for admin stats.
  - `findTopByGroupIdOrderByCreatedAtDesc(Long groupId)` → fetches the latest message preview per group (`LIMIT 1`).
  - `deleteByGroupId`, `deleteBySenderId` → `@Modifying @Transactional` cleanup methods.

---

## 7. DTOs (`dto/`)

> **Why DTOs instead of returning Entities directly?** (Classic interview question!)
> 1. **Security:** Never leak `User.passwordHash` or `User.googleId` to clients!
> 2. **Decoupling:** Changing DB columns won't accidentally break API contracts.
> 3. **Avoids circular JSON references & `LazyInitializationException`** (especially with `open-in-view=false`).
> 4. **Input validation:** Request DTOs isolate Bean Validation rules cleanly.

| File | Type | Line-by-Line Purpose |
|---|---|---|
| `AuthResponse.java` (14L) | Output | Wraps `{ token, user }` returned by `/register`, `/login`, `/google`. |
| `LoginRequest.java` (19L) | Input | `@NotBlank @Email email`, `@NotBlank password`. |
| `RegisterRequest.java` (28L) | Input | `@NotBlank @Size(2–100) name`, `@NotBlank @Email email`, `@NotBlank @Size(6–100) password`. Notice **no `role` field** — prevents mass-assignment privilege escalation! |
| `UserDto.java` (54L) | Output | Static factory `UserDto.from(User u)` strips `passwordHash`/`googleId` and computes `activeSessionSeconds` dynamically via `Duration.between(currentSessionStartedAt, Instant.now())` when online (lines 34–38). |
| `CreateGroupRequest.java` (25L) | Input | Validated `name` (`2–120`), optional `description` (`≤400`), optional `memberIds`. |
| `GroupDto.java` (59L) | Output | Full group summary + nested static `MemberDto(user, groupAdmin, joinedAt)` + `memberCount`, `messageCount`, `lastMessage`. |
| `MessageDto.java` (44L) | Output | `MessageDto.from(ChatMessage m)` flattens `group.getId()` and converts `sender` via `UserDto.from(...)`. |
| `SendMessageRequest.java` (30L) | Input | Optional `content`, `type` (defaults `TEXT`), and optional media metadata (`mediaUrl`, `mediaName`, `mediaContentType`, `mediaSize`). |
| `DashboardStatsDto.java` (23L) | Output | Admin metrics: `totalUsers`, `onlineUsers`, `totalGroups`, `totalMessages`, `mediaFilesShared`. |
| `NotificationDto.java` (14L) | Output | Modern Java **`record`** (immutable, concise, auto-generated `equals`/`hashCode`/`toString`/getters): `{ id, type, groupId, groupName, senderId, senderName, preview, createdAt }`. |

---

## 8. Exception Handling (`exception/`)

### 8.1 `ApiException.java` (16 lines)
Custom unchecked exception (`extends RuntimeException`) carrying an `HttpStatus` + message. Being unchecked means services can throw `new ApiException(HttpStatus.NOT_FOUND, "...")` cleanly inside lambdas and `@Transactional` methods (which roll back on `RuntimeException` by default!).

### 8.2 `GlobalExceptionHandler.java` (61 lines)
`@RestControllerAdvice` intercepts exceptions thrown across all controllers and converts them into one consistent JSON shape: `{ timestamp, status, error, message }`.

| Lines | Handler | HTTP Status |
|---|---|---|
| 19–22 | `ApiException` | Uses `ex.getStatus()` (`400`, `401`, `403`, `404`, `409`, etc.) |
| 24–27 | `BadCredentialsException` | `401 Unauthorized` — generic `"Invalid email or password."` (prevents user enumeration). |
| 29–32 | `AccessDeniedException` | `403 Forbidden` (triggered by `@PreAuthorize` failures). |
| 34–41 | `MethodArgumentNotValidException` | `400 Bad Request` — formats first `@Valid` field error as `field: message`. |
| 43–46 | `MaxUploadSizeExceededException` | `413 Content Too Large` (`HttpStatus.CONTENT_TOO_LARGE`, the non-deprecated Spring 7 constant!). |
| 48–51 | Fallback `Exception` | `500 Internal Server Error`. |
| 53–60 | `build(...)` helper | Builds a `LinkedHashMap` to preserve key order in the JSON response. |

---

## 9. Security Layer (`security/`)

### 9.1 `JwtService.java` (65 lines)
Creates, parses, and validates HMAC-SHA JWT tokens using **JJWT 0.12.6**.

| Lines | Code | Explanation |
|---|---|---|
| 20–29 | Constructor with `@Value("${app.jwt.secret}")` | **Fail-fast check:** enforces `secret.getBytes(UTF_8).length >= 32` (256 bits required for HS256). Builds a `SecretKey` via `Keys.hmacShaKeyFor(...)`. |
| 31–44 | `generateToken(User user)` | Sets `sub` = email, custom claims (`userId`, `role`, `name`), `iat` = now, `exp` = now + 24h, signs with HMAC key, compacts to `header.payload.signature` string. |
| 46–48 | `extractEmail(String token)` | Parses and returns `subject`. |
| 50–57 | `isValid(String token)` | Parses signature + checks expiration; catches **any** exception (tampered signature, malformed token, expired token) and returns `false`. |
| 59–64 | `parseClaims(String token)` | `Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload()` — cryptographically verifies the HMAC signature before trusting any claim. |

### 9.2 `CustomUserDetailsService.java` (33 lines)
Bridges our JPA `User` entity to Spring Security's `UserDetails` contract.
- Line 24–25: Loads user by email (case-insensitive) or throws `UsernameNotFoundException`.
- Line 27–31: Returns Spring's `User(email, passwordHashOrEmpty, [ROLE_<role>])`. **Notice line 29:** `user.getPasswordHash() != null ? user.getPasswordHash() : ""` prevents a `NullPointerException` / `IllegalArgumentException` when authenticating Google-only users via JWT! **Notice line 30:** prefixes `"ROLE_"` so `hasRole("ADMIN")` matches automatically.

### 9.3 `JwtAuthFilter.java` (54 lines)
Runs **once per HTTP request** (`extends OncePerRequestFilter`).

| Lines | Code | Explanation |
|---|---|---|
| 33–36 | Read `Authorization` header | Only acts if header starts with `"Bearer "`; strips prefix (7 chars). |
| 37 | `jwtService.isValid(token) && getAuthentication() == null` | Skips work if invalid or already authenticated in this request. |
| 39–45 | Load `UserDetails` & populate `SecurityContextHolder` | Looks up user **from DB** (so deleted users or role changes take effect immediately even before token expiry!). Creates `UsernamePasswordAuthenticationToken` with `null` credentials and user's authorities, attaches request details, stores in thread-local `SecurityContextHolder`. |
| 46–48 | `catch (Exception ignored)` | If a token belonged to a deleted user, leaves `SecurityContext` empty so downstream rules return `401`. |
| 52 | `filterChain.doFilter(request, response)` | Always continues the filter chain (never swallows public requests). |

### 9.4 `WebSocketAuthInterceptor.java` (92 lines)
**Crucial security component!** Protects STOMP WebSocket frames (which bypass HTTP servlet filters after the initial handshake).

| Lines | Code | Explanation |
|---|---|---|
| 41–42 | `MessageHeaderAccessor.getAccessor(..., StompHeaderAccessor.class)` | **Important detail:** `getAccessor` (not `wrap`) mutates the actual message headers so `accessor.setUser(auth)` persists for the entire WebSocket session! |
| 44–60 | `StompCommand.CONNECT` branch | Reads `Authorization: Bearer <token>` STOMP **native header**, validates JWT, loads `UserDetails`, and attaches the `Authentication` `Principal` to the STOMP session. Throws `IllegalArgumentException` to reject unauthenticated connections. |
| 61–74 | `SUBSCRIBE /topic/groups/{groupId}` | Prevents eavesdropping! Parses `groupId`, fetches user, rejects unless user is `ADMIN` or a row exists in `group_members`. |
| 75–87 | `SUBSCRIBE /topic/users/{userId}/...` | Prevents reading someone else's private notifications! Rejects unless user is `ADMIN` or `user.getId().equals(targetUserId)`. |

---

## 10. Service Layer (`service/`)

### 10.1 `AuthService.java` (196 lines)
Handles email/password signup, email/password login, Google OAuth2 sign-in/up, and logout.

| Lines | Method | Line-by-Line Explanation |
|---|---|---|
| 64–86 | `register(RegisterRequest)` | `@Transactional`. Normalizes email (`trim().toLowerCase()`). Rejects duplicate emails with `409 Conflict`. **Hardcodes `Role.USER`** (never trusts client role!). Hashes password with BCrypt, saves user, auto-joins `"General"` group (lines 81, 184–189), mints JWT, returns `AuthResponse`. |
| 88–107 | `login(LoginRequest)` | `@Transactional`. Normalizes email. Lines 93–95: helpful UX guard — if account has `passwordHash == null && googleId != null`, returns a clear message telling them to click **Continue with Google** instead of generic bad credentials. Line 97: delegates password verification to Spring Security's `AuthenticationManager` (BCrypt constant-time comparison). Updates `lastActiveAt`, mints JWT. |
| 109–176 | `loginWithGoogle(String credential)` | `@Transactional`. Fails cleanly if `GOOGLE_CLIENT_ID` is unset or `credential` is blank. Lines 121–126: builds `GoogleIdTokenVerifier` with `NetHttpTransport`, `GsonFactory`, and `audience = googleClientId` (blocks tokens issued for other apps!). Verifies signature, expiry, issuer, audience. Checks `email` exists and **`emailVerified == true`** (blocks unverified spoofed emails!). Looks up by immutable `googleId` first, then falls back to `email` (links existing account seamlessly!). Creates a new `USER` with `passwordHash = null` and joins `"General"` if new; otherwise attaches `googleId` and refreshes `avatarUrl`. Mints and returns our own Chatlyst JWT. |
| 178–182 | `logout(String email)` | Calls `presenceService.markOfflineByEmail(email)` so user goes offline immediately instead of waiting for WebSocket disconnect timeout. |

### 10.2 `PresenceService.java` (133 lines)
Tracks online status, **multi-tab sessions**, `lastActiveAt`, and accumulated `totalOnlineSeconds`.

| Lines | Code | Explanation |
|---|---|---|
| 21–23 | `userSessions`, `sessionToUser` (`ConcurrentHashMap`) | Thread-safe maps! `userId -> Set<sessionId>` handles a user having **3 browser tabs + 1 mobile app open simultaneously**: closing 1 tab keeps them online until their **last** session closes! `sessionId -> userId` allows O(1) lookup on disconnect (since `SessionDisconnectEvent` only reliably gives `sessionId`). |
| 30–45 | `resetAllStalePresence()` | Startup cleanup: marks any leftover `online = true` rows offline and credits their elapsed seconds. |
| 47–65 | `onSessionConnected(email, sessionId)` | Records session; if user was offline (`wasOffline`), sets `online = true` and `currentSessionStartedAt = now`. Updates `lastActiveAt`, saves to MySQL, broadcasts `UserDto` to `/topic/presence`. |
| 67–80 | `onSessionDisconnected(sessionId)` | Removes `sessionId`; **only** calls `markUserOffline(userId)` when the user's session set becomes empty. |
| 82–94 | `heartbeat(email)` | Updates `lastActiveAt` (and flips back `online = true` if somehow marked offline) and broadcasts to `/topic/presence`. |
| 96–105 | `markOfflineByEmail(email)` | Used by `/api/auth/logout`: clears all active sessions for that user and immediately marks them offline. |
| 107–113 | `removeUserTracking(userId)` | Cleans in-memory maps when an admin deletes a user (prevents memory leaks!). |
| 115–128 | `markUserOffline(userId)` | Computes `elapsed = Duration.between(currentSessionStartedAt, now).getSeconds()`, adds to `totalOnlineSeconds`, sets `online = false`, `currentSessionStartedAt = null`, `lastActiveAt = now`, saves, broadcasts. |
| 130–132 | `broadcast(UserDto)` | Pushes updated presence to `/topic/presence`. |

### 10.3 `FileStorageService.java` (155 lines)
Safely handles multipart media uploads & downloads on local disk.

| Lines | Code | Explanation |
|---|---|---|
| 24–34 | `ALLOWED_EXTENSIONS`, `IMAGE/VIDEO/AUDIO_EXTENSIONS` | **Allow-list** (never a deny-list!) blocks dangerous files like `.html`, `.svg`, `.js`, `.exe`, `.sh` (preventing stored XSS and malware execution). |
| 38–45 | Constructor | Resolves `uploadRoot` to an absolute normalized `Path` and ensures the directory exists via `Files.createDirectories`. |
| 47–87 | `store(MultipartFile)` | 1. Rejects empty files.<br>2. Strips directory info (`Paths.get(...).getFileName()`) and sanitizes filename chars with regex.<br>3. Checks extension against allow-list.<br>4. Generates random **`UUID.randomUUID() + "." + ext`** (prevents collisions and guessing).<br>5. **Path-traversal guard:** `target.startsWith(this.uploadRoot)` ensures writes cannot escape `uploads/`.<br>6. Streams file to disk via `Files.copy` in try-with-resources.<br>7. Classifies `MessageType` (`IMAGE`/`VIDEO`/`AUDIO`/`FILE`) and returns metadata map. |
| 89–105 | `loadAsResource(storedName)` | Rejects `..`, `/`, `\` and re-checks `path.startsWith(uploadRoot)` + `Files.exists(path)`, returning a Spring `UrlResource`. |
| 107–131 | `detectContentType(storedName)` | Uses `Files.probeContentType`, falling back to explicit extension `switch` (reliable on minimal Alpine Docker images where OS MIME maps can be incomplete!). |
| 133–141 | `isInlineSafe(contentType)` | Only `image/*`, `video/*`, `audio/*`, `application/pdf`, and `text/plain` render `inline`; everything else (`zip`, `docx`, etc.) forces `attachment` download! |

### 10.4 `GroupService.java` (207 lines)
Manages groups, membership, RBAC checks, and group-added notifications.

| Lines | Method | Explanation |
|---|---|---|
| 45–60 | `getGroupsForUser(User)` | `ADMIN` sees all groups; `USER` only sees groups from `memberRepository.findByUserId(...)`. Converts via `toSummaryDto` and sorts newest first. |
| 62–68 | `getAllGroups()` | Admin moderation list of all groups. |
| 70–75 | `getGroupDetail(groupId, requester)` | Loads group, calls `ensureCanAccess` (403 if not member/ADMIN). |
| 77–102 | `createGroup(req, creator)` | Saves group, adds creator with `groupAdmin = true`, deduplicates `memberIds` with `HashSet`, removes creator (avoid duplicate), adds each valid member, and calls `notifyGroupAdded`. |
| 104–119 | `addMember(groupId, userId, requester)` | Calls `ensureCanManage`, adds row if missing, sends `GROUP_ADDED` notification. |
| 121–134 | `removeMember(groupId, userId, requester)` | Allows **leaving yourself** (`removingSelf = true`) OR requires `ensureCanManage` to kick someone else. |
| 136–143 | `deleteGroup(groupId, requester)` | Checks `ensureCanManage`, deletes **messages → members → group** in child-to-parent order to satisfy MySQL foreign-key constraints! |
| 150–155 | `ensureCanAccess` | Allows system `ADMIN` OR any member. |
| 157–166 | `ensureCanManage` | Allows system `ADMIN`, group creator (`createdBy`), OR any member with `groupAdmin == true`. |
| 168–182 | `notifyGroupAdded` | Sends `NotificationDto` (`GROUP_ADDED`) to `/topic/users/{recipientId}/notifications` (casting `(Object)` to avoid Spring's ambiguous `convertAndSend` overload!). |
| 184–200 | `toSummaryDto` | Fetches `memberEntities` once and reuses `memberEntities.size()` for `memberCount` (saved 1 extra SQL `COUNT` per group!), fetches `messageCount` and `lastMessage`. |

### 10.5 `MessageService.java` (112 lines)
Handles chat history reads, message persistence, live group broadcast, and private member notifications.

| Lines | Method | Explanation |
|---|---|---|
| 46–52 | `getMessages(groupId, requester)` | Enforces `ensureCanAccess`, returns messages ordered oldest → newest using our composite DB index. |
| 54–111 | `sendMessage(groupId, req, sender)` | `@Transactional`. Validates access and requires non-empty `content` OR `mediaUrl`. Sets type and media metadata, saves `ChatMessage`, updates `sender.lastActiveAt`, broadcasts `MessageDto` to `/topic/groups/{groupId}` (line 86, cast `(Object)`), then loops all group members (skipping sender) to push a truncated 90-char preview `NotificationDto` to `/topic/users/{recipientId}/notifications` (lines 89–108). |

---

## 11. WebSocket Layer (`websocket/`)

### 11.1 `WebSocketEventListener.java` (39 lines)
Listens to Spring's internal WebSocket lifecycle events using `@EventListener`:
- `handleSessionConnected(SessionConnectedEvent)` (lines 21–29): wraps the event message in `StompHeaderAccessor`, reads authenticated `Principal` (set by `WebSocketAuthInterceptor`) and STOMP `sessionId`, calls `presenceService.onSessionConnected(...)`.
- `handleSessionDisconnect(SessionDisconnectEvent)` (lines 31–38): reads `sessionId` and calls `presenceService.onSessionDisconnected(...)`.

### 11.2 `ChatStompController.java` (81 lines)
Handles client-to-server messages sent to `/app/...`.

| Lines | Code | Explanation |
|---|---|---|
| 22 | `public record TypingEvent(...)` | Typed immutable record — fixed Railway's Docker compilation error (`reference to convertAndSend is ambiguous` when passing a `Map<String, Object>` because `AbstractMessageSendingTemplate` has both `convertAndSend(D, Object)` and `convertAndSend(Object, Map<String, Object>)`!). |
| 44–54 | `@MessageMapping("/chat/{groupId}")` | Handles direct STOMP sends to `/app/chat/{groupId}`; resolves `Principal` → `User` and reuses `MessageService.sendMessage` (single source of truth!). |
| 56–73 | `@MessageMapping("/chat/{groupId}/typing")` | Receives `{ typing: true/false }` from `/app/chat/{groupId}/typing`, verifies group membership or `ADMIN`, and broadcasts `TypingEvent` to `/topic/groups/{groupId}/typing` (no DB write — pure ephemeral event!). |
| 75–80 | `@MessageMapping("/presence.heartbeat")` | Receives periodic client pings to refresh `lastActiveAt`. |

---

## 12. Controller Layer (`controller/`)

All controllers are thin HTTP adapters — they validate input, resolve the authenticated user (`@AuthenticationPrincipal UserDetails`), delegate business logic to services/repositories, and return `ResponseEntity<DTO>`.

- **`AuthController.java` (61 lines)** — `/api/auth`
  - `POST /register` (`201 Created`, `@Valid`)
  - `POST /login` (`200 OK`, `@Valid`)
  - `POST /google` (`200 OK`, `{ credential }`)
  - `POST /logout` (`200 OK`, marks user offline)
  - `GET /me` (`200 OK`, returns current `UserDto`)
- **`UserController.java` (47 lines)** — `/api`
  - `GET /health` (public health check returning `{"status":"OK"}` for Railway/uptime monitors)
  - `GET /users` (returns all users sorted online-first, then alphabetically)
  - `POST /users/heartbeat` (REST fallback heartbeat endpoint)
- **`DashboardController.java` (43 lines)** — `/api/dashboard`
  - Class-level `@PreAuthorize("hasRole('ADMIN')")` (defense-in-depth alongside `SecurityConfig` URL matcher!).
  - `GET /stats` returns `DashboardStatsDto` with 5 count queries (`totalUsers`, `onlineUsers`, `totalGroups`, `totalMessages`, `mediaFilesShared`).
- **`GroupController.java` (111 lines)** — `/api/groups`
  - `GET /` (`listMyGroups`), `POST /` (`createGroup`, `201 Created`, `@Valid`), `GET /{groupId}` (`getGroup`), `POST /{groupId}/members` (`addMember`), `DELETE /{groupId}/members/{userId}` (`removeMember`), `DELETE /{groupId}` (`deleteGroup`), `GET /{groupId}/messages` (`getMessages`), `POST /{groupId}/messages` (`sendMessage`, `201 Created`).
  - Helper `currentUser(principal)` fetches the `User` entity cleanly from DB.
- **`FileController.java` (40 lines)** — `/api/files`
  - `POST /upload` (`@RequestParam("file") MultipartFile`) → stores and returns `{ storedName, url, fileName, contentType, size, messageType }`.
  - `GET /{storedName:.+}` → regex `:.+` **prevents Spring from truncating file extensions**! Sets `Content-Disposition` (`inline` for safe media, `attachment` otherwise) and **`X-Content-Type-Options: nosniff`** (stops browsers from sniffing a fake `.txt` into executable JS/HTML).
- **`AdminController.java` (139 lines)** — `/api/admin`
  - Class-level `@PreAuthorize("hasRole('ADMIN')")`.
  - `GET /users` (sorted by ID).
  - `PATCH /users/{id}/role` — validates role enum (`USER`/`ADMIN`) and **blocks removing your own `ADMIN` role** (prevents accidental lockout!).
  - `DELETE /users/{id}` — `@Transactional`, blocks self-deletion, calls `presenceService.removeUserTracking`, then deletes user's sent messages → memberships → groups owned by user (and their messages/members) → user row (ordered to satisfy FK constraints!).
  - `GET /groups` & `DELETE /groups/{groupId}` — moderation endpoints.

---

## 13. Top 20 Interview Questions & Model Answers

1. **Why JWT instead of server-side sessions?**
   Stateless horizontal scaling (no shared session store needed), works identically across Web (React) and Mobile (React Native / Expo) where cookies are awkward, and avoids CSRF. Trade-off: harder immediate revocation without a token blacklist/short expiry + refresh tokens.
2. **Why is CSRF disabled in `SecurityConfig`?**
   CSRF exploits browsers auto-attaching cookies on cross-site requests. Since our API uses `Authorization: Bearer <JWT>` (explicitly attached in JS/mobile), cross-site forms cannot forge it.
3. **What is the difference between Authentication (`401`) and Authorization (`403`)?**
   Authentication proves *who* you are (JWT check → `401`). Authorization checks *what* you're allowed to do (`hasRole("ADMIN")`, group membership → `403`).
4. **How does `hasRole("ADMIN")` map to `ROLE_ADMIN`?**
   Spring Security automatically prepends `"ROLE_"` in `hasRole(...)` and `hasAuthority("ROLE_ADMIN")` checks the exact string. `CustomUserDetailsService` builds `SimpleGrantedAuthority("ROLE_" + user.getRole().name())`.
5. **Why protect `/api/admin/**` in both `SecurityConfig` AND `@PreAuthorize`?**
   **Defense in depth** — if someone refactors a URL path or adds a route mapping later, method security still enforces `ADMIN`.
6. **Why WebSocket + STOMP instead of HTTP polling or SSE?**
   HTTP polling wastes bandwidth/latency. SSE is one-way (server → client only). WebSocket is full-duplex bidirectional low-latency (great for chat + typing + heartbeats). STOMP adds pub/sub destinations (`/topic/...`, `/app/...`), headers (JWT on `CONNECT`), and framing on top of raw WebSockets.
7. **Why did you allow `/ws/**` as `permitAll()` in `SecurityConfig`?**
   Browser WebSocket/SockJS handshakes cannot send custom `Authorization` headers. Authentication happens in `WebSocketAuthInterceptor` on the STOMP `CONNECT` frame, and per-topic authorization happens on `SUBSCRIBE`.
8. **Why do you use `MessageHeaderAccessor.getAccessor(...)` instead of `StompHeaderAccessor.wrap(...)` in the interceptor?**
   `wrap(...)` creates a copy, so `setUser(...)` wouldn't mutate the actual message headers passed downstream; `getAccessor(...)` mutates the original accessor in place (or returns mutable headers when `isMutable()`).
9. **How does Google Sign-In work on the backend without trusting the client?**
   The frontend sends Google's signed **ID token** (JWT), NOT just an email string. `AuthService` uses `GoogleIdTokenVerifier` to cryptographically verify Google's signature, expiry, issuer, `email_verified`, and that `aud` matches our `GOOGLE_CLIENT_ID` before creating/linking a user and issuing our own JWT.
10. **Why did `Column 'password_hash' cannot be null` happen even after adding `@Column(nullable = true)`?**
    Hibernate's `ddl-auto=update` creates missing tables/columns, but in MySQL it does not alter existing `NOT NULL` constraints to `NULL`. We fixed the live table and added a safe `ALTER TABLE` guard in `DataInitializer` (in production teams, **Flyway** or **Liquibase** handles this cleanly).
11. **How does multi-tab presence work?**
    `PresenceService` tracks `userId → Set<sessionId>` and `sessionId → userId`. Connecting the first tab marks the user online and records `currentSessionStartedAt`. Closing 1 of 2 tabs keeps them online; only closing the last tab adds elapsed seconds to `totalOnlineSeconds` and marks them offline.
12. **Why is `spring.jpa.open-in-view=false` important?**
    With `true` (Spring Boot default), a DB connection stays checked out from HikariCP during the entire HTTP response including JSON serialization — causing connection pool starvation under load and hiding N+1 queries. Setting `false` keeps transactions short and explicit.
13. **Why did `convertAndSend(destination, map)` fail to compile in `ChatStompController`?**
    `AbstractMessageSendingTemplate` has two overloaded methods: `convertAndSend(D destination, Object payload)` and `convertAndSend(Object payload, Map<String, Object> headers)`. Passing `(String, Map<String, Object>)` matches both equally! Using a typed `TypingEvent` record and casting to `(Object)` removes the ambiguity.
14. **How do you secure file uploads?**
    Extension allow-list (blocks `.html`/`.svg`/`.js`/`.exe`), stripping client directories + regex sanitizing filename, random UUID storage name, normalized `Path.startsWith(uploadRoot)` check against path traversal (`../../etc/passwd`), 25 MB multipart limit, `Content-Disposition: attachment` for non-media types, and `X-Content-Type-Options: nosniff`.
15. **What happens if two users register with the same email at the exact same millisecond?**
    The DB-level `UNIQUE` constraint on `users.email` prevents duplicate rows even if both pass `existsByEmailIgnoreCase(...)`. One succeeds; the second throws `DataIntegrityViolationException` (nice improvement: map it to `409 Conflict` in `GlobalExceptionHandler`).
16. **How does `@Transactional` work under the hood?**
    Spring wraps the bean in a dynamic proxy. When a method is entered externally, the proxy opens a DB transaction, commits on normal return, and rolls back on unchecked (`RuntimeException` / `Error`) exceptions. *(Gotcha: calling another `@Transactional` method inside the same class via `this.foo()` bypasses the proxy!)*
17. **What is the difference between `FetchType.LAZY` and `FetchType.EAGER`?**
    `EAGER` loads the related entity immediately (via JOIN or extra SELECT). `LAZY` returns a Hibernate proxy and queries only when accessed inside an open transaction. We used `LAZY` on `GroupMember.group` and `ChatMessage.group` to avoid loading full group objects unnecessarily.
18. **Why do you use constructor injection instead of `@Autowired` field injection?**
    Enables `final` immutable fields, guarantees required dependencies exist at construction (fails fast), makes unit testing easy with plain `new MyService(...)` (no Spring context needed), and surfaces circular dependencies immediately.
19. **Why is `GroupMember` an explicit entity instead of `@ManyToMany`?**
    Because membership has its own business attributes (`groupAdmin`, `joinedAt`), and explicit join entities give full control over unique constraints, indexes, and queries without Hibernate's hidden join-table quirks.
20. **How did you handle foreign-key deletion when deleting a user or group?**
    Because entities don't declare `CascadeType.REMOVE` / `ON DELETE CASCADE`, `AdminController.deleteUser` and `GroupService.deleteGroup` explicitly delete children first (`messages → members → group → user`) inside a single `@Transactional` block so either everything succeeds or everything rolls back atomically.

---

## 14. Honest Code Review: Known Limitations & How to Scale

Being able to **critique your own code honestly** is one of the strongest signals in a backend interview:

| Area | Current Implementation | Production Upgrade |
|---|---|---|
| **Multi-instance WebSockets** | In-memory `enableSimpleBroker` & `ConcurrentHashMap` in `PresenceService` (works for 1 Railway container). | Replace with an external STOMP broker relay (**RabbitMQ** or **Redis Pub/Sub**) and store presence sets in **Redis** with TTL so multiple backend replicas share presence & messages. |
| **Schema Migrations** | `spring.jpa.hibernate.ddl-auto=update` + `ALTER TABLE` in `DataInitializer`. | Use **Flyway** or **Liquibase** versioned SQL migrations with `ddl-auto=validate`. |
| **Auth Tokens & Secrets** | 24-hour JWT access token only; default dev secret fallback in `application.properties`; `logout` doesn't revoke JWT until expiry. | Short-lived access token (15 min) + rotated DB/Redis refresh token, token blacklist on logout, remove hardcoded secret fallback in prod profile, and make `GoogleIdTokenVerifier` a reusable singleton `@Bean`. |
| **File Storage & Validation** | Local container disk (`uploads/`); validates extension only; `GET /api/files/**` is public via UUID. | Store media on **S3 / Cloudflare R2 / Cloudinary** (survives container restarts + CDN caching), verify **magic bytes** (e.g. Apache Tika) so renamed executables are rejected, and use short-lived signed URLs for private groups. |
| **Query Performance (N+1)** | `GroupService.toSummaryDto` executes `findByGroupId`, `countByGroupId`, and `findTopByGroupId...` once **per group**; `getGroupsForUser` loads all groups then loops. | Add `Pageable` pagination on `/messages`, `/users`, `/groups`; use aggregate JPQL projection queries (or `JOIN FETCH`) for counts & latest message in 1–2 queries. |
| **Race Conditions & Validation** | Concurrent `existsByEmailIgnoreCase` relies on DB `UNIQUE` (returns 500 instead of 409); `POST /groups/{id}/messages` lacks `@Valid` / length validation beyond DB column; `WebSocketAuthInterceptor` uses `Long.parseLong(rawId)` without guarding non-numeric IDs. | Map `DataIntegrityViolationException` → `409 Conflict`, add `@Valid` + `@Size` on `SendMessageRequest`, validate path IDs gracefully, and add rate limiting (e.g. Bucket4j / Redis). |
| **Tests & Observability** | No unit/integration tests written yet; no structured logging or metrics. | Add JUnit 5 + Mockito unit tests, Testcontainers (MySQL) integration tests, Spring Boot Actuator (`/actuator/health`, Prometheus metrics), and SLF4J structured logging. |
| **Seeded Demo Accounts** | `DataInitializer` seeds `admin@chatlyst.local` / `admin123` automatically. | Gate seeding behind `@Profile("dev")` so production never ships default passwords. |
| **Notification Delivery Status** | Backend already pushes `NotificationDto` to `/topic/users/{id}/notifications` (and secures subscriptions in `WebSocketAuthInterceptor`); **frontend/mobile notification UI isn't connected yet**. | Connect web toast/bell + browser Notification API and Expo local/FCM push notifications (so offline mobile users also receive alerts!). |
