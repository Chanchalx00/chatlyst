<div align="center">
  <img src="frontend/public/logo.svg" alt="Chatlyst Logo" width="88" height="88" />
  <h1>Chatlyst</h1>
  <p><strong>Role-Based Real-Time Group Chat &amp; Team Workspace</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Spring%20Boot-4.1.0-6DB33F?style=flat-square&logo=springboot&logoColor=white" alt="Spring Boot" />
    <img src="https://img.shields.io/badge/Java-21+-ED8B00?style=flat-square&logo=openjdk&logoColor=white" alt="Java 21+" />
    <img src="https://img.shields.io/badge/MySQL-8.0-4479A1?style=flat-square&logo=mysql&logoColor=white" alt="MySQL" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Three.js-WebGL%203D-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  </p>
</div>

---

## Overview

**Chatlyst** is a full-stack collaboration workspace built with **Spring Boot**, **MySQL**, **WebSocket STOMP**, and **React + Vite**. It combines role-based authentication (JWT + Google OAuth2), real-time group messaging, rich media sharing, live online duration & last-active presence tracking, and a dual **Black & Gold / White & Gold** 3D glass UI.

## Key Features

- **Role-Based Authentication & Authorization**
  - Email/password sign-up & login with BCrypt hashing and stateless JWT tokens.
  - **Continue / Sign up with Google** (cryptographically verified ID tokens via Google Identity Services).
  - Public registration always creates a `USER`; `/api/admin/**` endpoints and `/admin` routes require `ADMIN`.
- **Real-Time Group Chat**
  - Create groups, add or remove members, and delete groups (group host or system `ADMIN`).
  - Instant messaging powered by Spring WebSocket + STOMP over SockJS (`/ws`) with JWT handshake auth and membership checks on subscribe.
- **Media File Sharing**
  - Upload and share images, videos, audio clips, PDFs, Office documents, TXT/CSV/JSON/ZIP (up to **25 MB**).
  - Inline image, video, and audio previews plus downloadable file cards.
  - UUID filenames, strict extension allow-list, path-traversal guards, and `X-Content-Type-Options: nosniff`.
- **Live Online Time & Last Active Presence**
  - Supports multiple open browser tabs per user.
  - Broadcasts live presence updates on `/topic/presence`.
  - Shows **active session duration**, **accumulated total online time**, and **`Last active ... ago`** ticking live every second.
- **Admin Moderation Panel**
  - View all users with live presence metrics, promote/demote roles (`USER` ↔ `ADMIN`), delete users, and moderate/delete any group.
- **Dual-Theme 3D Glass UI**
  - Instant Sun/Moon theme switcher between **Dark (Black & Gold)** and **Light (White & Gold, iOS/macOS frosted glass)**.
  - Custom **Three.js** 3D floating glass chat-bubble scenes with live conversation pulse threads (automatically synced to the active theme).
  - Smooth **Framer Motion** spring animations, 3D tilt glare cards, dynamic SEO meta tags, Open Graph banner, JSON-LD schema, and PWA manifest.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Spring Boot 4.1.0, Spring Security 7, Spring Data JPA, Hibernate, Spring WebSocket (STOMP + SockJS), JJWT 0.12.6, Google API Client, Bean Validation |
| **Database** | MySQL 8.0 |
| **Frontend** | React 19, Vite 6, React Router 7, Axios, `@stomp/stompjs`, `sockjs-client`, Three.js, Framer Motion, Lucide React |

---

## Project Structure

```text
.
├── backend/
│   ├── pom.xml
│   └── src/main/
│       ├── resources/
│       │   └── application.properties
│       └── java/com/chatdashboard/
│           ├── ChatDashboardApplication.java
│           ├── config/        # Security, WebSocket, DataInitializer
│           ├── controller/    # Auth, User, Dashboard, Group, File, Admin
│           ├── dto/           # Request & response models
│           ├── entity/        # User, ChatGroup, GroupMember, ChatMessage, Role, MessageType
│           ├── exception/     # ApiException & GlobalExceptionHandler
│           ├── repository/    # Spring Data JPA repositories
│           ├── security/      # JWT service/filter, UserDetailsService, WS auth interceptor
│           ├── service/       # Auth, Presence, Group, Message, FileStorage
│           └── websocket/     # STOMP controller & connect/disconnect listener
└── frontend/
    ├── .env.example
    ├── index.html             # SEO, Open Graph, Twitter Card & JSON-LD metadata
    ├── package.json
    ├── vite.config.js         # Proxies /api and /ws to localhost:8080
    ├── public/                # logo.svg, favicon.svg, og-image.svg, robots.txt, sitemap.xml
    └── src/
        ├── api/client.js      # Axios instance with Bearer JWT interceptor
        ├── components/        # Scene3D, Tilt3D, Logo, Footer, ThemeToggle, GoogleSignInButton, ...
        ├── context/           # AuthContext, ThemeContext
        ├── hooks/             # useDocumentTitle
        ├── lib/               # STOMP socket manager & time/file formatters
        └── pages/             # Login, Register, Dashboard, Chat, Admin
```

---

## Default Seeded Accounts

Created automatically on first startup in [`DataInitializer.java`](backend/src/main/java/com/chatdashboard/config/DataInitializer.java) alongside a default **General** group:

| Role | Email | Password |
|---|---|---|
| `ADMIN` | `admin@chatlyst.local` | `admin123` |
| `USER` | `user@chatlyst.local` | `user123` |

> **Security note:** Change or remove these demo accounts and override `JWT_SECRET` / `DB_PASSWORD` before deploying to production.

---

## Getting Started Locally

### Prerequisites
- **Java 21+** and **Maven 3.9+**
- **MySQL 8.0** running locally
- **Node.js 18+** and **npm**

### 1. Clone the repository
```bash
git clone <your-repo-url>
cd <repo-folder>
```

### 2. Start the Backend
```bash
cd backend

# Optional overrides (defaults: root / root, DB: chatlyst)
export DB_USER=root
export DB_PASSWORD=root
export JWT_SECRET="replace-with-a-long-random-secret-key-at-least-32-bytes"
export GOOGLE_CLIENT_ID="your-google-client-id.apps.googleusercontent.com"

mvn spring-boot:run
```
The backend runs on **`http://localhost:8080`** and automatically creates the `chatlyst` database and tables.

### 3. Start the Frontend
```bash
cd frontend
cp .env.example .env   # Optional: set VITE_GOOGLE_CLIENT_ID for Google Sign-In
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser. Vite proxies `/api` and `/ws` directly to `http://localhost:8080`.

---

## Google OAuth2 Setup (Optional)

1. Open **Google Cloud Console → APIs & Services → Credentials**.
2. Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
3. Add **`http://localhost:5173`** (and your deployed frontend URL) under **Authorized JavaScript origins**.
4. Set the same Client ID in:
   - `frontend/.env` → `VITE_GOOGLE_CLIENT_ID=...`
   - Backend environment → `GOOGLE_CLIENT_ID=...`
5. Restart both servers.

---

## Environment Variables

### Backend (`backend/src/main/resources/application.properties`)
| Variable | Default | Description |
|---|---|---|
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_NAME` | `chatlyst` | MySQL database name |
| `DB_USER` | `root` | MySQL username |
| `DB_PASSWORD` | `root` | MySQL password |
| `SPRING_DATASOURCE_URL` | *(auto)* | Override full JDBC URL (e.g. if your host requires SSL) |
| `JWT_SECRET` | *(dev placeholder)* | Signing secret (must be at least 32 bytes; always override in prod) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `UPLOAD_DIR` | `uploads` | Directory where shared media files are stored |
| `GOOGLE_CLIENT_ID` | *(empty)* | Google OAuth2 Web Client ID |

### Frontend (`frontend/.env`)
| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | *(empty — uses Vite proxy)* | Backend base URL in production (no trailing `/api`) |
| `VITE_WS_URL` | `/ws` | WebSocket endpoint URL in production (`https://your-api/ws`) |
| `VITE_GOOGLE_CLIENT_ID` | *(empty)* | Google OAuth2 Web Client ID |

---

## API Reference

### REST Endpoints
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/register` | Public | Register a new `USER` account |
| `POST` | `/api/auth/login` | Public | Email/password login, returns JWT |
| `POST` | `/api/auth/google` | Public | Sign up / log in with Google ID token |
| `POST` | `/api/auth/logout` | Auth | Mark user offline and log out |
| `GET` | `/api/auth/me` | Auth | Current authenticated user profile |
| `GET` | `/api/dashboard/stats` | Auth | User, online, group, message & media counts |
| `GET` | `/api/users` | Auth | All users with presence & online time |
| `POST` | `/api/users/heartbeat` | Auth | Update user's `lastActiveAt` timestamp |
| `GET` | `/api/groups` | Auth | Groups visible to current user (`ADMIN` sees all) |
| `POST` | `/api/groups` | Auth | Create a new group |
| `GET` | `/api/groups/{groupId}` | Member / `ADMIN` | Group details and members |
| `POST` | `/api/groups/{groupId}/members` | Host / `ADMIN` | Add a member to a group |
| `DELETE` | `/api/groups/{groupId}/members/{userId}` | Self / Host / `ADMIN` | Leave or remove a member |
| `DELETE` | `/api/groups/{groupId}` | Host / `ADMIN` | Delete a group and its messages |
| `GET` | `/api/groups/{groupId}/messages` | Member / `ADMIN` | Fetch group message history |
| `POST` | `/api/groups/{groupId}/messages` | Member / `ADMIN` | Send text or media message (broadcast live) |
| `POST` | `/api/files/upload` | Auth | Upload a media file (multipart `file`, max 25 MB) |
| `GET` | `/api/files/{storedName}` | Public (UUID) | Serve uploaded media safely |
| `GET` | `/api/admin/users` | `ADMIN` | List all users |
| `PATCH` | `/api/admin/users/{id}/role` | `ADMIN` | Update user role (`USER` / `ADMIN`) |
| `DELETE` | `/api/admin/users/{id}` | `ADMIN` | Delete a user and their memberships/messages |
| `GET` | `/api/admin/groups` | `ADMIN` | List all groups for moderation |
| `DELETE` | `/api/admin/groups/{groupId}` | `ADMIN` | Delete any group |

### WebSocket / STOMP (`/ws`)
- Connect via SockJS with STOMP header `Authorization: Bearer <token>`.
- Subscribe to `/topic/groups/{groupId}` for live group messages (enforces membership or `ADMIN`).
- Subscribe to `/topic/presence` for real-time online/offline and session-time updates.
- Send to `/app/chat/{groupId}` for real-time STOMP messaging, or `/app/presence.heartbeat` to refresh activity.

---

## Deployment Overview

- **Database:** Managed MySQL 8 (Railway / Aiven).
- **Backend:** Container host supporting persistent WebSockets & disk volumes (Railway / Render). Set `DB_*` (or `SPRING_DATASOURCE_URL` with SSL), `JWT_SECRET`, `CORS_ORIGINS`, `GOOGLE_CLIENT_ID`, and mount a persistent volume at `UPLOAD_DIR`.
- **Frontend:** Vercel (`frontend` root directory, `npm run build` → `dist`), setting `VITE_API_URL`, `VITE_WS_URL`, and `VITE_GOOGLE_CLIENT_ID`. Add your live frontend domain to Google Cloud Console's authorized JavaScript origins.

---

<p align="center">
  Made with ❤️ by <strong>Chanchal Chourasiya</strong>
</p>
