# Release Process

How we ship WorkTracker360 safely.

---

## Branching

| Branch | Role |
|---|---|
| `main` | Production |
| Feature / hardening branches | Work in isolation, then merge to `main` |

---

## Before merge checklist

- [ ] `npx tsc --noEmit` passes  
- [ ] `npm run build` passes  
- [ ] `npm audit --omit=dev` reviewed  
- [ ] Docs updated (`BRAIN.md` + module docs)  
- [ ] SQL migrations applied to production Supabase **if schema changed**  
- [ ] Smoke: login, dashboard, tracker save, timeline, pacing, builder  

---

## Safe merge pattern (used for security-hardening)

```bash
git fetch origin

# Tag current main for rollback
git tag -a backup/main-before-<change>-YYYYMMDD <main-sha> -m "Safety backup before merge"

git checkout main
git pull --ff-only origin main

# Prefer fast-forward when possible
git merge --ff-only <feature-branch>

git push origin backup/main-before-<change>-YYYYMMDD
git push origin main
```

If `main` moved ahead of your branch, merge or rebase **feature into latest main** first, resolve conflicts, re-test, then merge to `main`.

---

## Rollback

### Before users rely on the deploy

Redeploy previous commit in the host (Vercel), or reset `main` to the backup tag (only if agreed — rewriting history needs care):

```bash
git checkout main
git reset --hard backup/main-before-<change>-YYYYMMDD
git push --force-with-lease origin main
```

### After users are active

Prefer **revert commits** (additive history), not force-push:

```bash
git revert --no-commit <first-bad>^..<last-bad>
git commit -m "Revert release …"
git push origin main
```

### Database

App rollback does **not** undo SQL migrations.  
Keep integrity migrations (role lock, status CHECK) unless there is a specific reason to reverse them with a new migration.

---

## Current production safety tag

`backup/main-before-security-hardening-20260726` → pre-hardening `main` (`bcd0f2f`).
