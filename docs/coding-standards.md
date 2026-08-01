# Coding Standards

Also see root [PROJECT_RULES.md](../PROJECT_RULES.md).

---

## Must follow

1. **Server Actions re-verify auth** — `requireUser` / `requireAdmin`.  
2. **Validate on the server** — use `lib/validation`.  
3. **User-safe errors** — never return raw Postgres messages.  
4. **Do not break business rules** — [business-rules.md](./business-rules.md).  
5. **Update docs** when behavior changes — especially [BRAIN.md](./BRAIN.md).  
6. **No service role** in the Next.js app.  
7. **Timeline is read-only.**  
8. **Progress = live / total.**  

---

## Style

| Area | Standard |
|---|---|
| Components | PascalCase files, function components |
| Functions | camelCase |
| DB | snake_case |
| Actions result | `{ ok: true } \| { ok: false, error }` |
| Data loading | Prefer parallel `Promise.all` in RSC |
| Client state | Only for interaction (drag, dialogs, dirty forms) |
| Comments | Explain why, not what |

---

## Next.js 16 note

This is **not** classic Next 13 training data. Check `node_modules/next/dist/docs/` when unsure. Session gate is `proxy.ts`, not legacy `middleware.ts` naming.

---

## Design tokens

Use CSS variables from `app/globals.css` (Toyota red / black / grey system). Prefer existing `PageHeader`, buttons, and card patterns over inventing new chrome.
