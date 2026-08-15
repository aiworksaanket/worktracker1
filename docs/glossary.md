# Glossary

Domain terminology used throughout Work Tracker.

---

## Campaign Operations

| Term | Definition |
|---|---|
| **Campaign** | An instance of a campaign type with a name, date range, and status. E.g. "ITTT July 2026". Stored in `campaigns`. |
| **Campaign Type** | A template defining regions, tactics, nameplates, and languages. E.g. "P&S", "ITTT", "Newcomer". Stored in `campaign_types`. |
| **Campaign Structure** | One row per unique (campaign, tactic, region, variant). The generated execution scaffold. Stored in `campaign_structures`. |
| **Tracker Item** | One execution-state row per (structure, nameplate, language). The atomic unit of tracking. Stored in `campaign_tracker_items`. |
| **Tracker History** | Immutable event log of status changes. Written only by Postgres trigger. Stored in `campaign_tracker_history`. |

---

## Geography

| Term | Definition |
|---|---|
| **Region** | A geographic market area. Stored as plain text in structures. |
| **Parent Region** | A grouping label for sub-regions. E.g. CEN groups OTDA, SWOTDA, NOTDA. |
| **Leaf Region** | The actual region name in structures. E.g. "OTDA", "VTDA", "ATL". |
| **Sub-region** | A leaf region that belongs to a parent. E.g. OTDA is a sub-region of CEN. |
| **Reporting Region** | Pacing-specific region token parsed from sheet campaign names. May differ from Builder geography. |
| **Standalone Region** | A region with no parent. E.g. ATL, QUB. |

### Common region codes

| Code | Parent | Meaning |
|---|---|---|
| OTDA | CEN | Ontario TDA |
| SWOTDA | CEN | South-Western Ontario TDA |
| NOTDA | CEN | Northern Ontario TDA |
| VTDA | PAC | Vancouver TDA |
| BCITDA | PAC | BC Interior TDA |
| AB | PRA | Alberta |
| MB | PRA | Manitoba |
| SK | PRA | Saskatchewan |
| ATL | — | Atlantic (standalone) |
| QUB | — | Quebec (standalone) |
| CEN | — | Central (parent group) |
| PAC | — | Pacific (parent group) |
| PRA | — | Prairie (parent group) |

---

## Tactics & Creative

| Term | Definition |
|---|---|
| **Tactic** | A digital advertising channel. Display, Demand Gen, YouTube, Social, 3P Tags. |
| **Variant** | A creative sub-type within a tactic. Social has Regular, Animated, Video, Carousel. All others use "Regular". |
| **Nameplate** | A vehicle model name used in ad creative. E.g. Tacoma, Corolla, RAV4. |
| **Language** | A language code for ad creative. E.g. ENG, FRE, CHS, HIN. |
| **Audience** | Optional audience segment on a nameplate. E.g. `[FamilyBuilders]`. Stripped in Timeline display. |

---

## Tracker Statuses

| Status | Meaning |
|---|---|
| `pending` | Ad not started |
| `approval_pending` | Submitted for client review (Social only) |
| `live` | In-market / complete |

**Progress** = count of `live` / total items. `approval_pending` is NOT counted as done.

---

## Timeline Terms

| Term | Definition |
|---|---|
| **Timeline Event** | A resolved "went to live" event from tracker history. |
| **Coverage** | For a (tactic, region): how many items exist vs how many are live. |
| **Fully live by** | Date label when all items in a heading scope are live on the same date. |
| **Onwards** | Date label when partially live or multiple go-live dates exist. |
| **All Lang** | Display label when every configured language for a nameplate went live. |
| **Oxford join** | Format for combining items: "A & B" or "A, B & C". Used for nameplates and regions. |
| **Signature** | Stable string from row content used to combine identical sub-regions. |

### Timeline region rules

| Rule | Behavior |
|---|---|
| `combined` | Sub-regions merged under parent heading (PRA, PAC) |
| `separate` | Each sub-region gets own heading under parent (CEN) |
| `standalone` | Top-level region, no parent (ATL) |

---

## Pacing Terms

| Term | Definition |
|---|---|
| **Pacing View** | A landing page tab for pacing data. E.g. "ITTT July". Stored in `pacing_views`. |
| **Pacing %** | `(amountSpent / expectedSpendToDate) × 100` |
| **Expected Spend** | Budget prorated by elapsed flight days |
| **Under Pace** | Pacing < 90% |
| **On Pace** | Pacing 90% – 100% |
| **Over Pace** | Pacing > 100% |
| **Not Live** | YouTube campaign with no Went Live On date |
| **Weighted Rollup** | `SUM(spent) / SUM(expected) × 100` — never average of campaign %s |
| **External Row Key** | Unique sheet row identifier: `{spreadsheetId}:{sheetName}:{rowNumber}` |
| **Flight End** | Derived: Went Live On + Total Flight (Days) − 1 day |

### ITTT worksheet patterns

| Worksheet | Campaign name pattern |
|---|---|
| Display | `JanDec_Base_Display` (year-round) |
| Demand Gen | `{Mon}_Base_DemandGen` — current Eastern Canada month |
| Social | `{Mon}_Base_Social` |
| YouTube | `{Mon}_Base_YouTube` |

---

## Dashboard Terms

| Term | Definition |
|---|---|
| **DashItem** | Flattened tracker item for dashboard aggregation. |
| **Scope** | Filter: all campaigns or specific campaign type. |
| **Completion %** | `live / total` for dashboard donuts and matrix. |
| **Pending Creative Work** | All non-live items (pending + approval_pending). |
| **Go-Live Trend** | Daily count of items going live, from history. |
| **OVERALL** | Sentinel scope meaning all active campaigns. |

---

## Technical Terms

| Term | Definition |
|---|---|
| **Server Action** | Next.js `"use server"` function for mutations. |
| **Server Component** | Default React component that runs on server. |
| **Proxy** | Next.js 16 session layer (`proxy.ts`, formerly middleware). |
| **RLS** | Row-Level Security — Postgres policies. Partially implemented. |
| **Revalidation** | `revalidatePath()` — invalidates Next.js cache after mutations. |
| **Variant Key** | Composite map key: `"tacticId::variant"`. |
| **Template Source** | `"db"`, `"fallback"`, or `"none"` — where template data came from. |

---

## Abbreviations

| Abbrev | Meaning |
|---|---|
| TDA | Toyota Dealer Association |
| ITTT | Into The Turn (campaign type) |
| P&S | (campaign type) |
| ENG/FRE | English/French language codes |
| CHS/CHT | Simplified/Traditional Chinese |
| HIN/PUN | Hindi/Punjabi |
| FIL | Filipino |
| SPN | Spanish |
| ARB | Arabic |
| ADR | Architectural Decision Record (in `docs/decisions/`) |
