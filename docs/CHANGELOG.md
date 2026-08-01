# Changelog

Notable project history (high level). Detailed audit notes live under `docs/knowledge/`.

---

## 2026-07 — Security hardening release (`main` @ `afd3a60`)

- Next.js **16.2.12** + dependency overrides (`postcss`, `sharp`, `gaxios`)  
- Security headers + practical CSP  
- Structured server logging + sanitized action errors  
- Shared validation library; major writes via Server Actions  
- Tracker / campaign create / status / languages moved off raw client writes  
- DB: lock `profiles.role` from app sessions; tracker status CHECK  
- Docs system refresh (this documentation set)

Safety tag before merge: `backup/main-before-security-hardening-20260726`

---

## 2026-06 / 2026-07 — Product modules (earlier)

- Campaign Builder V2 + variants  
- Tracker Kanban + go-live dates  
- Timeline generator + export helpers  
- Dashboard KPIs  
- Pacing Sheets sync (ITTT / Newcomer / Part Service views)  

---

## Older notes

See `docs/history/changelog.md` and `docs/CHANGELOG.md` for earlier handoff-oriented logs (may be partially outdated — prefer this file + BRAIN for current truth).
