# Authentication Module

**Route:** `/login` (public)

## Purpose

Email/password authentication via Supabase Auth. Role-based access via `profiles` table.

## Files

| File | Role |
|---|---|
| `app/login/page.tsx` | Login page |
| `components/login-form.tsx` | Login form UI |
| `app/auth/signout/route.ts` | Sign-out handler |
| `components/logout-button.tsx` | Logout button in sidebar |
| `lib/auth.ts` | `requireAdmin()`, `requireUser()`, `getSessionProfile()` |
| `lib/auth/remember-me.ts` | Session-only cookie option |
| `lib/supabase/proxy.ts` | Session refresh in proxy layer |
| `proxy.ts` | Next.js 16 proxy entry point |
| `app/(protected)/layout.tsx` | Auth gate + sidebar |

## Roles

| Role | Stored in | Access |
|---|---|---|
| `admin` | `profiles.role` | Full: builder, generation, sync, templates, delete |
| `team` | `profiles.role` | Tracker status updates only |

## Auth Flow

```mermaid
sequenceDiagram
    participant User
    participant Login
    participant Supabase
    participant Proxy
    participant Layout

    User->>Login: Enter credentials
    Login->>Supabase: signInWithPassword
    Supabase-->>Login: Session cookies set
    User->>Proxy: Navigate to /dashboard
    Proxy->>Supabase: getUser() + refresh cookies
    Proxy->>Layout: Authenticated
    Layout->>Layout: getSessionProfile() → profiles query
```

## Server-Side Auth Pattern

```typescript
// lib/auth.ts
export const getSessionProfile = cache(async () => { ... });
export async function requireAdmin() { ... }
export async function requireUser() { ... }
```

`getSessionProfile()` is cached per-request via React `cache()`.

## User Provisioning

1. Create user in Supabase Dashboard → Auth → Users
2. Insert profile row:

```sql
INSERT INTO public.profiles (id, full_name, role)
VALUES ('<uuid>', 'Name', 'admin');
```

No public signup. No self-assignment of admin role.

## Redirects

- Unauthenticated → `/login`
- Authenticated at `/` → `/dashboard` (via proxy)

## Security Notes

- UI role gating is convenience only
- Every server action re-verifies via `requireAdmin()` / `requireUser()`
- No Supabase service role key in application code
