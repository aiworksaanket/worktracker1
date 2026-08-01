# Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Always redirected to `/login` | Missing/invalid Supabase env, or no `profiles` row | Check `.env.local`; insert profile |
| Login succeeds then blank shell | Client hydration / preview origin | Check `allowedDevOrigins` in `next.config.ts` |
| Tracker save fails on archived campaign | Expected server guard | Unarchive or view only |
| Tracker save “invalid status” | Bad status string | Use pending / approval_pending / live only |
| Generate blocked | Campaign archived | Change status first |
| Generate removed items unexpectedly | Prune of structures not in config | Confirm dialog; review builder selection |
| Timeline empty | No currently live items with go-live dates | Set items live in Tracker |
| Pacing sync “not configured” | Missing sheet id / credentials | Set env vars; share sheet with SA email |
| Pacing sync “live sync disabled” | Flag off | Validate connection, set `PACING_LIVE_SYNC_ENABLED=true` |
| Pacing sync “in progress” | Another sync running | Wait; check `pacing_sync_runs` |
| Cannot change my role in app | Expected | Role locked; use SQL Editor |
| `npm run pacing:validate` fails on `server-only` | CLI outside Next bundler | Validate from admin UI, or smoke Sheets with a small script |
| Build type errors | Select shape mismatch | Align query types with `types/database.ts` |
| Prod audit shows highs | Override missing | Ensure `gaxios` override in `package.json` |

More context: [developer-guide.md](./developer-guide.md), [security.md](./security.md).
