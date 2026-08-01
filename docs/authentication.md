# Authentication

## What

WorkTracker360 uses **Supabase Auth** with email + password.

Sessions are stored in cookies and refreshed on each request by the Next.js **proxy** (`proxy.ts`).

---

## Why

- Internal tool with **manual user provisioning** (no public signup)
- Cookie sessions work well with Server Components and Server Actions
- Supabase handles password hashing and session tokens

---

## How login works

1. User opens `/login`
2. `LoginForm` calls Supabase `signInWithPassword`
3. Session cookies are set via `@supabase/ssr`
4. User is redirected into the protected app
5. `proxy.ts` keeps the session fresh on later navigations

---

## Profile row

Auth user alone is not enough. Every user needs a row in `public.profiles`:

| Column | Meaning |
|---|---|
| `id` | Same UUID as `auth.users.id` |
| `full_name` | Display name |
| `role` | `admin` or `team` |
| `created_at` | Timestamp |

`getSessionProfile()` loads this row. Missing profile ⇒ treated as signed out / unauthorized.

---

## Sign out

`POST /auth/signout` clears the session cookies server-side.

---

## Remember me

The login UI can store the **email** in `localStorage` for convenience. It does **not** store the password.

---

## Related code

| File | Role |
|---|---|
| `components/login-form.tsx` | Login UI |
| `lib/supabase/client.ts` | Browser client |
| `lib/supabase/server.ts` | Server client |
| `lib/supabase/proxy.ts` | Session refresh + redirect |
| `proxy.ts` | Next.js entry |
| `lib/auth.ts` | `getSessionProfile`, `requireUser`, `requireAdmin` |
| `app/(protected)/layout.tsx` | Second auth gate |
