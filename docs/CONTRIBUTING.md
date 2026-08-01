# Contributing

## Before you start

1. Read [BRAIN.md](./BRAIN.md)  
2. Read [business-rules.md](./business-rules.md)  
3. Read [coding-standards.md](./coding-standards.md)  

---

## Workflow

1. Branch from latest `main`  
2. Implement with Server Actions + validation for writes  
3. Update docs in the same change  
4. Run `npx tsc --noEmit` and `npm run build`  
5. Open a PR describing **why**  

---

## Do not

- Redesign permissions without product approval  
- Put secrets in git  
- Add service role usage to the web app  
- Leave BRAIN.md stale after behavior changes  

---

## SQL changes

Add a migration under `supabase/migrations/`, update `schema.sql`, and document how to apply it.

---

## Releases

Follow [release-process.md](./release-process.md).
