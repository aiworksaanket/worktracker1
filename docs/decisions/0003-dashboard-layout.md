# ADR 0003 – Dashboard V2 Layout

**Date**: 2026-06  
**Status**: Accepted

---

## Context

The original dashboard had a 3-row layout with unequal card widths:
- Row 1: Overview (2/3 width) + Overall Progress (1/3 width)
- Row 2: Tactic Overview + Region Overview + Matrix (3 equal columns)
- Row 3: Daily Trend + Pending (2 equal columns)

This layout caused alignment inconsistencies and the "Overview" card duplicated KPI information that could live inside the "Overall Progress" card.

The user provided a reference image showing the desired V2 layout.

---

## Decision

Restructure to a **3×2 equal-card grid**:

**Row 1**: Overall Progress | Tactic Overview | Region Overview  
**Row 2**: Daily Go-Live Trend | Pending Work by Region | Region × Tactic Matrix

Move KPI summary (Total Ads, Live/Active, Pending, Approval) into the Overall Progress card below the donut chart.

Remove the separate Overview section. Remove "View detailed report" footer links from the completion cards.

---

## Implementation

- New `KpiBox` component renders each KPI in a bordered box with icon, count, and percentage
- Four `KpiBox` components inside a `grid-cols-4 divide-x` container
- `CompletionCard` `footer` and `footerHref` props made optional
- All 6 cards use identical `rounded-lg border border-border bg-card p-4` styling

**No calculations were changed.** All aggregation logic in `lib/dashboard-stats.ts` is unchanged.

---

## Alternatives Considered

| Alternative | Reason Not Chosen |
|---|---|
| Keep 3-row mixed layout | Inconsistent card heights, alignment complaints |
| Separate KPI row above cards | More rows, less compact |
| Move Matrix to row 1 | Reference image was explicit about placement |

---

## Consequences

- Dashboard is now consistently grid-aligned at all viewport widths
- KPI information is not duplicated (removed Overview section)
- Footer links removed — users navigate to Timeline directly from TopNav if needed
- Card heights depend on content (Tactic/Region cards with many rows will be taller)

---

## Future Considerations

- If more KPIs are needed, the KPI row could expand (currently 4 boxes, could go to 5 with smaller text)
- The Matrix card may overflow horizontally if there are many tactics — `overflow-x-auto` is already applied
