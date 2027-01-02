# Chatlyst Mobile (React Native + Expo)

Native Android & iOS companion app for **Chatlyst**, connected directly to your deployed Railway backend (`https://chatlyst-production.up.railway.app`).

## Features
- **Black & Gold / White & Gold** theme switcher (persisted in `AsyncStorage`)
- Role-based JWT login & registration (stored securely via `expo-secure-store`)
- **Dashboard:** Team presence with **`(You)`** pinned at top, **`Online`** (no timer) / **`Last active ... ago`**, and **Admin-only** stats cards
- **Real-time Group Chat:** Create groups, add/remove members, delete groups, live **STOMP** messaging over `wss://.../ws/websocket`, and live **typing indicator**
- **Media & File Sharing:** Pick photos/videos (`expo-image-picker`) or documents (`expo-document-picker`), inline image preview, and tap-to-open video/audio/files
- **Admin Panel:** Toggle `USER` ↔ `ADMIN` roles, delete users, and moderate groups
- **Performance:** In-memory SWR caching, request deduplication, `FlatList`, and `React.memo`

## Run on Your Phone (Expo Go)
```bash
cd mobile
npx expo start
```
Scan the QR code with the **Expo Go** app (Android or iOS).

## Backend Configuration
Configured in `.env` (already pointing to Railway):
```env
EXPO_PUBLIC_API_URL=https://chatlyst-production.up.railway.app
EXPO_PUBLIC_WS_URL=wss://chatlyst-production.up.railway.app/ws/websocket
```

Made with ❤️ by **Chanchal Chourasiya**.
