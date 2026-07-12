# AI Onboarding — Understanding Report Template

> Devin AI (or any AI engineer) should produce this report **before making any code changes**.

---

## Instructions

1. Read all documents listed in [AI_HANDOFF.md](../../AI_HANDOFF.md)
2. Scan the key source files listed below
3. Fill in this template with your findings
4. Flag any discrepancies between docs and code
5. List questions that need human clarification

---

## 1. Project Summary

*What is Work Tracker? Who uses it? What problem does it solve?*

---

## 2. Architecture Understanding

*Describe: Next.js App Router, Supabase, Google Sheets, proxy auth, server actions pattern.*

---

## 3. Module Status

| Module | Understood? | Notes |
|---|---|---|
| Authentication | | |
| Dashboard | | |
| Campaign Pacing | | |
| Work Tracker | | |
| Campaign Timeline | | |
| Campaign Builder | | |

---

## 4. Critical Business Rules

*List the rules you must NOT break:*

1. Progress = live / total
2. ...
3. ...

---

## 5. Data Flow Understanding

*Describe how data moves: template → structure → tracker → history → timeline/dashboard. Pacing: sheets → sync → DB → UI.*

---

## 6. Database Understanding

*Key tables and relationships. Schema application process.*

---

## 7. Environment Setup

*Were you able to run locally? What env vars are needed?*

---

## 8. Quality Gates

| Check | Result |
|---|---|
| `npx tsc --noEmit` | |
| `npm run build` | |
| `npm run lint` | |

---

## 9. Documentation vs Code Discrepancies

*List any differences found between docs and actual implementation.*

| Doc says | Code shows | File |
|---|---|---|
| | | |

---

## 10. Current Priorities

*What should be built next based on PROJECT_STATUS.md and future-roadmap.md?*

---

## 11. Technical Debt Awareness

*What cleanup is needed? What should NOT be touched?*

---

## 12. Security Posture

*Secrets handling, auth model, RLS gaps.*

---

## 13. Questions for Human Review

*Anything unclear after reading docs + scanning code.*

1. ...
2. ...

---

## 14. Ready to Develop?

- [ ] I have read START_HERE.md, brain.md, PROJECT_CONTEXT.md, PROJECT_RULES.md
- [ ] I have read business-rules.md for modules I will touch
- [ ] I understand the auth pattern (requireAdmin/requireUser)
- [ ] I will not change business logic without approval
- [ ] I will update docs when making significant changes
- [ ] I will run `npx tsc --noEmit` after changes

**Signature:** AI engineer name/model + date
