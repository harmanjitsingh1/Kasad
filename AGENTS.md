# AGENTS.md — Kasad Mobile Application

This document provides a complete technical overview, architectural reference, and set of coding guardrails for AI coding agents and developers working on the **Kasad** codebase.

---

## 1. Project Overview & Core Purpose

**Kasad** is a mobile-first, 1-on-1 real-time chat application built with **Expo (Managed Workflow / Continuous Native Generation)**, **React Native**, **Expo Router**, **NativeWind**, and **Supabase**.

- **Target Platforms:**
  - **iOS** (`com.kasad.app`, tablet support enabled in `app.json`)
  - **Android** (`com.kasad.app`, `softwareKeyboardLayoutMode: "pan"`)
  - **Web** (Metro bundler with `output: "static"`)
- **Orientation & Theme:** Locked to `portrait` orientation and `light` UI style (`app.json`).
- **Workflow Mode:** Expo Managed Workflow with **Continuous Native Generation (CNG)** and **New Architecture enabled** (`newArchEnabled: true` in `app.json`). The `ios/` and `android/` directories do not exist in version control (and are listed in `.gitignore`).
- **Core User Flows & Features:**
  1. **Account Registration & Email OTP Verification:** Users sign up with full name, email, and password (`/(auth)/signup`), triggering a Supabase email OTP flow and verifying via a 6-digit code screen (`/(auth)/verify-otp`) with a 60-second resend cooldown and 10-minute (600s) expiry countdown.
  2. **Authenticated Sign-In & Session Persistence:** Users sign in (`/(auth)/login`); unverified accounts are automatically redirected to OTP verification. Sessions persist in `expo-secure-store` on native platforms and `window.localStorage` on web.
  3. **Conversations Inbox (`/(tabs)/chats`):** Lists active 1-on-1 conversations ordered by `last_message_at` descending, updated live via Supabase Realtime `postgres_changes`.
  4. **People Directory (`/(tabs)/contacts`):** Lists all other registered user `profiles` and starts or resumes deterministic 1-on-1 conversations.
  5. **Real-Time Chat Room (`/chat/[id]`):** Inverted message list with live `INSERT` subscriptions on `public.messages` scoped to the active conversation.
  6. **User Profile (`/(tabs)/profile`):** Displays the signed-in user's initials avatar, full name, email, and sign-out action.

---

## 2. Tech Stack & Key Dependencies

Exact versions observed in `package.json`:

- **Core Runtime & Framework:**
  - `expo`: `~58.1.1` (Expo SDK 58)
  - `react`: `19.3.0` / `react-dom`: `19.3.0`
  - `react-native`: `0.88.1` / `react-native-web`: `~0.21.4`
  - `typescript`: `~6.0.3`
  - `babel-preset-expo`: `^58.0.28`
- **Navigation & Routing:**
  - `expo-router`: `~58.0.34` (entry point `"main": "expo-router/entry"` in `package.json`; file-based routing under `src/app/` with `experiments.typedRoutes: true` and URL scheme `kasad` in `app.json`)
  - Supporting navigation/native primitives: `react-native-screens` (`~4.30.1`), `react-native-safe-area-context` (`~5.11.1`), `react-native-gesture-handler` (`~3.3.0`), `expo-linking` (`~58.0.17`)
- **State Management & Data Fetching:**
  - `zustand`: `^5.1.0` — global authentication/profile state (`src/store/useAuthStore.ts`)
  - Local React state (`useState`, `useEffect`) + direct `@supabase/supabase-js` queries and Realtime channels (no Redux or React Query)
- **Styling & UI System:**
  - `nativewind`: `^4.2.7` + `tailwindcss`: `^3.4.19` + `prettier-plugin-tailwindcss`: `^0.5.14`
  - Configured via `babel.config.js` (`jsxImportSource: "nativewind"` and `"nativewind/babel"`), `metro.config.js` (`withNativeWind(config, { input: './src/global.css' })`), `tailwind.config.js` (`presets: [require("nativewind/preset")]`), `nativewind-env.d.ts`, and `src/global.css`
  - Icons & SVG: `@expo/vector-icons` (`^15.0.2`, using `Ionicons`), `react-native-svg` (`15.16.0`, used by `KasadLogo.tsx`)
  - Brand Palette: Primary Blue `#2563EB` (`blue-600`), White `#FFFFFF`, Neutral grays (`gray-50`, `gray-100`, `gray-200`, `gray-300`, `gray-500`, `gray-900`), Destructive/Error Red (`red-50`, `red-200`, `red-600`)
- **Backend, Auth, Storage & Native Utilities:**
  - `@supabase/supabase-js`: `^2.120.0` (Supabase Auth, PostgREST queries, Postgres Changes Realtime)
  - `expo-secure-store`: `~58.0.3` (native token persistence in `src/lib/supabase.ts`)
  - `react-native-url-polyfill`: `^4.0.0` (`'react-native-url-polyfill/auto'` imported in `src/lib/supabase.ts`)
  - `expo-splash-screen`: `~58.0.15` (controlled in `src/app/_layout.tsx`)
- **Installed Dependencies Currently Unused in `src/`:**
  - `@expo/ui` (`~58.1.0`), `expo-constants` (`~58.0.16`), `expo-device` (`~58.0.5`), `expo-font` (`~58.0.12`), `expo-glass-effect` (`~58.0.6`), `expo-image` (`~58.0.19`), `expo-image-picker` (`~58.0.10`), `expo-status-bar` (`~58.0.5`), `expo-symbols` (`~58.0.5`), `expo-system-ui` (`~58.0.7`), `expo-web-browser` (`~58.1.0`), `react-native-reanimated` (`^4.7.1`), `react-native-worklets` (`0.13.0`), `sharp` (`^0.35.6`)

---

## 3. Commands & Development Workflow

This repository uses **npm** (`package-lock.json` is present; no `bun.lock`).

### Package & Expo Management
```bash
npm install                   # Install existing dependencies from package-lock.json
npx expo install <package>    # ALWAYS use for Expo/RN packages to resolve SDK 58-compatible versions
npx expo install --fix        # Fix incompatible dependency versions
npx expo-doctor               # Diagnose Expo dependency and configuration issues
```

### Development & Verification (from `package.json` & Expo CLI)
```bash
npm start                     # Runs `expo start` (Metro dev server)
npm run android               # Runs `expo start --android`
npm run ios                   # Runs `expo start --ios`
npm run web                   # Runs `expo start --web`
npm run lint                  # Runs `expo lint` (note: no eslint config file is currently committed)
npx tsc --noEmit              # Run TypeScript type-checking
```
> **Note:** `package.json` also lists `"reset-project": "node ./scripts/reset-project.js"`, but `scripts/reset-project.js` does not exist in the repository. No automated test runner (Jest / Vitest) is currently configured.

### Native Builds & Deployment (CNG / EAS)
`ios/` and `android/` are generated on demand and are not committed:
```bash
npx expo prebuild             # Generate native ios/ and android/ projects locally if needed
npx expo run:ios              # Build & run iOS development build locally (macOS/Xcode required)
npx expo run:android          # Build & run Android development build locally
npx eas-cli@latest build --profile development   # Cloud dev build via EAS
npx eas-cli@latest build      # Production cloud build via EAS (note: no eas.json is committed yet)
npx eas-cli@latest submit     # Submit binaries to App Store / Play Store
npx eas-cli@latest update     # Publish OTA updates
```

### Environment Variables
No `.env.example` file exists in the repo. `.env` is present locally and read at build/runtime via Expo's `EXPO_PUBLIC_*` convention in `src/lib/supabase.ts`:
- `EXPO_PUBLIC_SUPABASE_URL` — Base URL of the Supabase project.
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Supabase public anonymous API key.

*(If either variable is missing, `src/lib/supabase.ts` falls back to `'https://placeholder.supabase.co'` and `'placeholder-key'`.)*

---

## 4. Directory Structure & File Map

```text
Kasad/
├── .vscode/
│   ├── extensions.json                  # Recommends `expo.vscode-expo-tools`
│   └── settings.json                    # Enables organizeImports, fixAll, sortMembers on save
├── assets/
│   └── images/
│       ├── adaptive-icon.png            # Android adaptive icon foreground (#2563EB bg)
│       ├── favicon.png                  # Web static output favicon
│       ├── icon.png                     # App icon
│       └── splash-icon.png              # Splash screen graphic (160px, #FFFFFF bg)
├── OtherThings/
│   └── DataSchema.sql                   # Canonical Supabase PostgreSQL schema, triggers, RLS, Realtime
├── src/
│   ├── app/                             # Expo Router file-based screens & navigators ONLY
│   │   ├── _layout.tsx                  # Root layout: global CSS, splash control, auth listener & route guard
│   │   ├── index.tsx                    # Entry redirect (`/(tabs)/chats` vs `/(auth)/login`) & loading view
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx              # Auth Stack navigator (headerless, slide_from_right)
│   │   │   ├── login.tsx                # Email/password login + unverified-email redirect
│   │   │   ├── signup.tsx               # Account registration (full_name, email, password)
│   │   │   └── verify-otp.tsx           # 6-digit signup OTP verification + countdown/resend
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx              # Bottom Tabs navigator (Chats, People, Profile)
│   │   │   ├── chats.tsx                # Conversations inbox with Realtime subscription
│   │   │   ├── contacts.tsx             # Other users directory + conversation creation
│   │   │   └── profile.tsx              # Current user profile summary & sign-out button
│   │   └── chat/
│   │       └── [id].tsx                 # Dynamic 1-on-1 chat room screen (inverted FlatList + Realtime)
│   ├── components/
│   │   └── ui/
│   │       ├── KasadLogo.tsx            # Brand SVG speech-bubble "K" icon + optional "Kasad" wordmark
│   │       └── KeyboardAwareWrapper.tsx # SafeAreaView + ScrollView keyboard height padding wrapper
│   ├── lib/
│   │   └── supabase.ts                  # Supabase client init, URL polyfill, SecureStore/localStorage adapter
│   ├── services/
│   │   └── chatService.ts               # Conversation deduplication/creation & message sending helpers
│   ├── store/
│   │   └── useAuthStore.ts              # Zustand store (`session`, `profile`, `isLoading`, actions)
│   ├── types/
│   │   └── index.ts                     # TypeScript interfaces: `Profile`, `Conversation`, `Message`
│   └── global.css                       # Tailwind CSS directives (`@tailwind base/components/utilities`)
├── AGENTS.md                            # This file
├── app.json                             # Expo app config (scheme, bundle IDs, splash, typedRoutes, newArch)
├── babel.config.js                      # Babel config for Expo + NativeWind
├── expo-env.d.ts                        # Generated Expo TypeScript types (do not edit)
├── LICENSE                              # Repository license
├── metro.config.js                      # Metro config wrapped with `withNativeWind`
├── nativewind-env.d.ts                  # Generated NativeWind TypeScript types (do not edit)
├── package.json                         # Dependencies and npm scripts
├── package-lock.json                    # Locked npm dependency tree
├── README.md                            # Minimal project title readme
└── tailwind.config.js                   # Tailwind content paths & NativeWind preset
```

---

## 5. Architecture, Data Flow & Business Logic

### Navigation Map & Route Guards
Routing is managed by **Expo Router** (`src/app/`) with `experiments.typedRoutes: true` and URL scheme `kasad`:

| Route Path | File | Navigator / Behavior | Params |
| --- | --- | --- | --- |
| `/` | `src/app/index.tsx` | Initial loader (`KasadLogo` + `ActivityIndicator`) or `<Redirect>` | — |
| `/(auth)/login` | `src/app/(auth)/login.tsx` | Auth Stack (`headerShown: false`) | — |
| `/(auth)/signup` | `src/app/(auth)/signup.tsx` | Auth Stack (`headerShown: false`) | — |
| `/(auth)/verify-otp` | `src/app/(auth)/verify-otp.tsx` | Auth Stack (`headerShown: false`) | `email?: string` |
| `/(tabs)/chats` | `src/app/(tabs)/chats.tsx` | Tab ("Chats", custom `KasadLogo` header) | — |
| `/(tabs)/contacts` | `src/app/(tabs)/contacts.tsx` | Tab ("People") | — |
| `/(tabs)/profile` | `src/app/(tabs)/profile.tsx` | Tab ("Profile") | — |
| `/chat/[id]` | `src/app/chat/[id].tsx` | Root `<Slot />` stack screen with `<Stack.Screen>` header | `id: string`, `name: string` |

- **Auth Guard (`src/app/_layout.tsx`):**
  - Calls `SplashScreen.preventAutoHideAsync()` at module load and hides it once `isLoading` becomes `false`.
  - Evaluates `segments[0] === '(auth)'` (`inAuthGroup`) and `Boolean(session?.user?.email_confirmed_at)` (`isVerified`).
  - If `!session || !isVerified` and `!inAuthGroup` → `router.replace('/(auth)/login')`.
  - If `session && isVerified && inAuthGroup` → `router.replace('/(tabs)/chats')`.

### Authentication & Session Handling
1. **Storage Adapter (`src/lib/supabase.ts`):**
   - Native (iOS/Android): `ExpoSecureStoreAdapter` delegates `getItem`, `setItem`, and `removeItem` to `expo-secure-store`.
   - Web (`Platform.OS === 'web'`): Uses `window.localStorage` with `typeof window === 'undefined'` SSR safety checks.
   - Client options: `autoRefreshToken: true`, `persistSession: true`, `detectSessionInUrl: false`.
2. **Lifecycle (`src/app/_layout.tsx` & `src/store/useAuthStore.ts`):**
   - On mount, `RootLayout` reads `supabase.auth.getSession()` and subscribes to `supabase.auth.onAuthStateChange(...)`.
   - When `session?.user?.email_confirmed_at` is truthy, `fetchProfile(session.user.id)` fetches the user's row from `public.profiles`.
3. **Sign-Up & OTP Flow (`signup.tsx` → `verify-otp.tsx`):**
   - `signup.tsx` passes `{ data: { full_name } }` to `supabase.auth.signUp`. The Postgres trigger `on_auth_user_created` (`handle_new_user()` in `OtherThings/DataSchema.sql`) creates the matching `public.profiles` row.
   - If `data.user?.identities?.length === 0`, `signup.tsx` attempts `supabase.auth.resend({ type: 'signup', email })` (showing an alert if resend fails).
   - `verify-otp.tsx` verifies the 6-digit token via `supabase.auth.verifyOtp({ email, token, type: 'signup' })` and navigates to `/(tabs)/chats` when a session is returned.
4. **Sign-In & Unverified Account Recovery (`login.tsx`):**
   - Calls `supabase.auth.signInWithPassword`.
   - If Supabase returns `'email not confirmed'`, or if `data.user && !data.user.email_confirmed_at`, it signs out (if needed), resends the signup OTP, and pushes `/(auth)/verify-otp` with `{ email }`.
5. **Sign-Out (`profile.tsx` / `useAuthStore.ts`):**
   - `useAuthStore.signOut()` calls `await supabase.auth.signOut()` and resets `{ session: null, profile: null }`.

### API, Database Schema & Realtime Integration
Database definition is documented in `OtherThings/DataSchema.sql` and typed in `src/types/index.ts`:

- **`public.profiles` (`Profile`):** `id` (UUID PK referencing `auth.users`), `email`, `full_name`, `avatar_url`, `is_online`, `last_seen`, `push_token`.
  - RLS: `SELECT` allowed for `auth.role() = 'authenticated'`; `UPDATE` allowed for `auth.uid() = id`.
- **`public.conversations` (`Conversation`):** `id`, `user1_id`, `user2_id`, `last_message`, `last_message_at`, with `unique(user1_id, user2_id)`.
  - RLS: `SELECT`, `INSERT`, and `UPDATE` allowed when `auth.uid() = user1_id or auth.uid() = user2_id`.
  - Realtime: Added to `supabase_realtime` publication.
- **`public.messages` (`Message`):** `id`, `conversation_id` (cascade delete), `sender_id`, `content`, `is_read`, `created_at`.
  - RLS: `SELECT` allowed if `auth.uid()` is `user1_id` or `user2_id` on the parent conversation; `INSERT` allowed if `auth.uid() = sender_id`.
  - Realtime: Added to `supabase_realtime` publication.

**Data Access Patterns:**
- `src/services/chatService.ts`:
  - `getOrCreateConversation(currentUserId, otherUserId)`: Lexicographically sorts `[currentUserId, otherUserId].sort()` into `[user1, user2]` so every pair maps to a single canonical row matching `unique(user1_id, user2_id)`. Looks up existing conversation, or inserts and returns `id`. Throws on insert error.
  - `sendMessage(conversationId, senderId, content)`: Trims `content` (returns early if blank), inserts into `messages` (throws on error), then updates `conversations.last_message` and `conversations.last_message_at`.
- `src/app/(tabs)/chats.tsx`: Queries `conversations` joined with `user1:profiles!user1_id(*)` and `user2:profiles!user2_id(*)`, computes `other_user` client-side, and subscribes to channel `'inbox-updates'` (`postgres_changes` `event: '*'` on `public.conversations`) to trigger `loadConversations()`.
- `src/app/(tabs)/contacts.tsx`: Queries `profiles` where `id !== session.user.id`.
- `src/app/chat/[id].tsx`: Fetches `messages` for `conversation_id = id` ordered by `created_at` descending (for `FlatList inverted`), and subscribes to channel `` `room:${id}` `` (`postgres_changes` `event: 'INSERT'` on `public.messages` filtered by `conversation_id=eq.${id}`), prepending `payload.new` to state.

### Global State & Hooks
- **`useAuthStore` (`src/store/useAuthStore.ts`):**
  - State: `session: Session | null`, `profile: Profile | null`, `isLoading: boolean` (starts `true`).
  - Actions: `setSession(session)` (also sets `isLoading: false`), `fetchProfile(userId)`, `signOut()`.
- **Custom Hooks:** None currently exist under `src/`. Screens use React hooks (`useState`, `useEffect`, `useRef`) and Expo Router hooks (`useRouter`, `useSegments`, `useLocalSearchParams`).

---

## 6. Coding Conventions & Agent Rules

### TypeScript, Imports & Naming
- **Strict TypeScript:** `tsconfig.json` extends `expo/tsconfig.base` with `"strict": true`.
- **Path Aliases:** `@/*` maps to `./src/*` and `@/assets/*` maps to `./assets/*` in `tsconfig.json` (existing files currently use relative paths like `../../lib/supabase`; prefer consistent imports within touched files).
- **File Naming & Exports:**
  - Route files in `src/app/` use lowercase/kebab-case (`verify-otp.tsx`) or dynamic segments (`[id].tsx`) and `default export` PascalCase screen components.
  - UI components live in `src/components/ui/` with PascalCase filenames (`KasadLogo.tsx`, `KeyboardAwareWrapper.tsx`).
  - Services (`chatService.ts`) and stores (`useAuthStore.ts`) use camelCase.
  - Editor config (`.vscode/settings.json`) runs `source.fixAll`, `source.organizeImports`, and `source.sortMembers` on save.

### Mandatory Guardrails for AI Agents
1. **Verify Expo SDK 58 APIs Before Coding:**
   - This project runs **Expo SDK 58 (`~58.1.1`)** and **React Native `0.88.1`** with **React `19.3.0`**. Never rely on outdated training data for Expo or RN APIs—check `https://docs.expo.dev/versions/v58.0.0/` or `https://docs.expo.dev/llms.txt`.
2. **Installing Packages:**
   - Always use `npx expo install <package>` rather than `npm install` directly for Expo/RN libraries so SDK-compatible versions are selected.
   - Remember that Expo Go only bundles standard Expo modules; adding custom native dependencies requires a development build (`npx expo run:ios|android` or `npx eas-cli@latest build --profile development`).
3. **Expo Router Discipline:**
   - Every file under `src/app/` is treated as a route. Keep non-route modules (components, services, Zustand stores, utilities, types) outside `src/app/`.
   - Use `Link`, `router`/`useRouter`, `useLocalSearchParams`, and `useSegments` from `expo-router`.
4. **Files Never to Edit Manually:**
   - Never create or manually modify `ios/` or `android/` (CNG manages native configuration via `app.json` and plugins).
   - Never manually edit `expo-env.d.ts` or `nativewind-env.d.ts` (generated by Expo and NativeWind).
   - Never commit or expose secret values from `.env`.
5. **Styling Consistency:**
   - Use NativeWind (`className`) utility classes consistently rather than mixing ad-hoc `StyleSheet` objects unless required by RN APIs (such as `contentContainerStyle`).
   - Follow the existing visual tokens: primary `#2563EB` (`blue-600`), white surfaces (`bg-white`), light gray chat background (`bg-gray-50`), `rounded-xl` inputs/buttons, and `rounded-2xl` message bubbles.
6. **Verification Before Completion:**
   - Run `npx tsc --noEmit` (and `npm run lint` if ESLint is configured) after changes and verify all modified flows.

---

## 7. Known Quirks, Workarounds & Technical Debt

- **Existing TypeScript Error (`src/app/(auth)/verify-otp.tsx`):**
  - Running `npx tsc --noEmit` currently fails with 6 errors (`TS2339` / `TS2322`) on `useRef<Array<TextInput | null>>([])` at lines 30, 66, 87, 100, 111, 132, and 166. Under React 19 / React Native 0.88.1 typings, `TextInput` resolves as a component type rather than the instance ref type (unlike `KeyboardAwareWrapper.tsx`, which uses `ElementRef<typeof ScrollView>`).
- **Platform-Specific Implementations:**
  - **Auth Storage (`src/lib/supabase.ts`):** `expo-secure-store` does not support Web, so `ExpoSecureStoreAdapter` branches on `Platform.OS === 'web'` and uses `window.localStorage` with an SSR `typeof window === 'undefined'` guard.
  - **Keyboard Handling:**
    - `KeyboardAwareWrapper.tsx` (used in `verify-otp.tsx`) switches between iOS `keyboardWillShow`/`keyboardWillHide` and Android `keyboardDidShow`/`keyboardDidHide` listeners and adds bottom scroll padding.
    - `login.tsx` and `signup.tsx` instead use inline `KeyboardAvoidingView` (`padding` on iOS, `height` on Android).
    - `chat/[id].tsx` sets `behavior={Platform.OS === 'ios' ? 'padding' : undefined}` with `keyboardVerticalOffset={90}` and relies on `"android": { "softwareKeyboardLayoutMode": "pan" }` in `app.json`.
- **Missing / Incomplete Tooling & Repo Hygiene:**
  - `package.json` includes `"reset-project": "node ./scripts/reset-project.js"`, but `scripts/` does not exist.
  - `npm run lint` (`expo lint`) is defined in `package.json`, but no `eslint.config.*` is present yet.
  - No `.env.example`, `eas.json`, or automated test setup exists.
  - `tsconfig.json` has a redundant `"src/store/useAuthStore.ts"` entry in `include` alongside `"**/*.ts"`.
  - Minor cleanups: `src/app/chat/[id].tsx` imports from `'../..//types'` (double slash), and `src/app/(tabs)/_layout.tsx` retains a commented-out `// import '../../global.css';`.
- **Schema Features Not Yet Implemented in UI / RLS Gaps:**
  - `profiles` columns `avatar_url`, `is_online`, `last_seen`, and `push_token`, as well as `messages.is_read`, exist in `OtherThings/DataSchema.sql` and `src/types/index.ts` but are not wired into screens or services yet (avatars currently render colored initials).
  - `OtherThings/DataSchema.sql` defines `SELECT` and `INSERT` RLS policies on `public.messages`, with no `UPDATE` policy for read receipts (`is_read`).
- **Error Handling & Realtime Edge Cases:**
  - `ChatsScreen`, `ContactsScreen`, `ChatRoomScreen`, and `useAuthStore.fetchProfile` do not surface Supabase query or Realtime errors to the user.
  - `ChatRoomScreen.handleSend` clears the input optimistically before `await chatService.sendMessage(...)` without `try/catch` or restoring `text` if sending fails, and Realtime `INSERT` listeners prepend `payload.new` without ID deduplication.
  - `ChatsScreen` re-queries the entire `conversations` table on every `postgres_changes` event (`event: '*'`), which may need throttling or incremental updates as conversation volume grows.
  - `src/app/index.tsx` checks `if (session)` without verifying `email_confirmed_at`, relying on `src/app/_layout.tsx` to redirect unverified sessions back to `/(auth)/login`.
