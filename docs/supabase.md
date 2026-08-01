# Supabase

How this project uses Supabase.

---

## Products used

| Product | Use |
|---|---|
| Auth | Email/password login |
| Postgres | All application data |
| RLS | Partial row security |
| SQL Editor | Manual schema/migrations |
| Dashboard | Create users, inspect data |

We do **not** use Supabase Edge Functions in this app today.

---

## Clients in code

| Client | File | Used by |
|---|---|---|
| Browser | `lib/supabase/client.ts` | Client Components (reads / limited legacy writes) |
| Server | `lib/supabase/server.ts` | RSC + Server Actions |
| Proxy helper | `lib/supabase/proxy.ts` | Session refresh in `proxy.ts` |

Always prefer the **server client inside Server Actions** for mutations.

---

## Keys

| Key | In app? |
|---|---|
| Anon / publishable | Yes (`NEXT_PUBLIC_…`) |
| Service role | **No** — bypasses RLS; keep out of Next.js |

---

## Applying SQL

This repo is **not** wired to `supabase db push` in CI.

1. Open Supabase → SQL Editor  
2. Paste a migration file from `supabase/migrations/`  
3. Run  
4. Keep `schema.sql` updated in git  

See [installation.md](./installation.md) and [database.md](./database.md).

---

## Provisioning a user

1. Authentication → Add user  
2. Copy user UUID  
3. SQL:

```sql
insert into public.profiles (id, full_name, role)
values ('<uuid>', 'Full Name', 'admin'); -- or 'team'
```

To change role later (SQL Editor only):

```sql
update public.profiles set role = 'admin' where id = '<uuid>';
```

App sessions cannot change `role`.
