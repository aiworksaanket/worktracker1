# Server Actions

Server Actions are the main **write API** of this app. They are TypeScript functions marked `"use server"` and called from Client Components.

---

## Why we use them

- Run on the server (secrets stay server-side)
- Easy to attach `requireUser` / `requireAdmin`
- Easy to validate before touching Supabase
- Return a consistent `{ ok, error }` shape

---

## Result shape

```ts
type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string }; // always safe to show in UI
```

Helpers: `lib/errors/action-result.ts` (`failFromDb`, `toCaughtActionFailure`).

---

## Action inventory

### Campaigns — `app/(protected)/campaigns/actions.ts`

| Export | Gate | Purpose |
|---|---|---|
| `createCampaign` | admin | Create campaign (+ optional copy) |
| `generateCampaignStructures` | admin | Upsert/prune structures + tracker items |
| `quickCreateLanguage` / `quickCreateNameplate` | admin | Library quick-add |
| `updateNameplate` / `deleteNameplate` | admin | Nameplate admin |
| `deleteCampaign` | admin | Cascade delete |

### Campaign types — `app/(protected)/campaign-types/actions.ts`

| Export | Gate | Purpose |
|---|---|---|
| `createCampaignType` | admin | New type |
| `renameCampaignType` | admin | Rename + sync campaign text field |
| `setCampaignTypeActive` | admin | Soft disable |
| `deleteCampaignType` | admin | Delete type + related campaigns |
| `saveCampaignTypeTemplate` | admin | Regions / tactic langs / nameplates |

### Tracker — `app/(protected)/tracker/actions.ts`

| Export | Gate | Purpose |
|---|---|---|
| `updateTrackerItemStatuses` | user | Batch status (+ go-live date rules) |
| `updateTrackerGoLiveDates` | user | Change date for live items |
| `updateCampaignStatus` | admin | Active / Inactive / Archived |

### Timeline — `app/(protected)/timeline/actions.ts`

| Export | Gate | Purpose |
|---|---|---|
| `generateTimeline` | authenticated | Build report (no DB writes) |

### Pacing — `app/(protected)/pacing/actions.ts`

| Export | Gate | Purpose |
|---|---|---|
| `getPacingOverview` / `getPacingTacticDetail` / `getPacingSyncStatus` | — | Loaders |
| `syncPacingView` | user | Sheets → DB sync |
| `validatePacingConnection` | admin | Read-only Sheets validation |

---

## Pattern for new actions

```ts
"use server";

export async function myAction(input: unknown) {
  try {
    await requireAdmin(); // or requireUser()
    const id = requireUuid(...);
    if (!id.ok) return { ok: false, error: id.error };
    // ... supabase writes ...
    revalidatePath("...");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "myAction" });
  }
}
```

---

## Rules

1. Never trust the client — validate again on the server.
2. Prefer `failFromDb` over returning raw Postgres messages.
3. Call `revalidatePath` for pages that must refresh.
4. Do not put `"use server"` files that also export client-only helpers that import `server-only` into client bundles.
