# Product analytics and mobile navigation

## Reports that answer product questions

| Decision | Report | Source and completion rule |
| --- | --- | --- |
| Which screens earn their place? | Screen opens, observed accounts/installations, and daily trends over 7, 30 or 90 days | The existing universal event table and one authenticated usage query. The admin can refresh and export the same data shown in the report. The first release implements this report. |
| Where do people stop in onboarding or creation? | Steps completed, elapsed time, failure reason and recovery rate | Register a fixed list of transitions for signup, constituency setup, verification, publishing, and first civic action. Use canonical server records to confirm successful transitions. Define the time window and sequence before calculating abandonment. |
| What brings people back? | Sign-up cohorts with observed day-1, day-7 and day-30 return rates | Start with a verified signup timestamp, count only cohorts old enough for each measurement, and label the coverage and denominator. The existing executive query has day-7 and day-30 logic. Its remaining database dependencies require reconciliation. |
| Does content reach its audience? | Feed opens, Shorts playback starts and completion, Live attendance, and news outbound opens | Use a small event list per surface and attach only the identifiers needed to aggregate content-level results. Reuse existing counters for operational totals. Distinguish an opened player from completed playback. |
| Where are people getting errors or slow results? | Error and timing distributions by screen, build and broad device class | Use the existing application diagnostics and API monitoring. Correlate with a bounded incident reference. Keep diagnostic reports free of message text, search terms, coordinates and identity documents. |
| Do campaigns and publishing services generate revenue? | Payment and delivery totals with reconciliation status | Use verified billing and delivery records. Product events describe how people use the feature. |

Place product reports in the staff web dashboard. Keep collection optional on the device. Report from the canonical event store in Supabase, and derive financial and operational totals from their existing ledgers. Keep report filters bounded and use the same query for display and export. In the first release, App usage reports show dates in IST and distinguish accounts from guest installations in the count definition. Day 1 is the first recorded coverage date. The current day is partial. Do not interpret uninstrumented historical activity as zero use.

Use static screen patterns with no route parameters or search strings. The deployed ingestion route allows a defined event vocabulary and drops free-form metadata, location and entity identifiers. Keep ordinary business reports aggregate. If a future support workflow needs individual timelines, give it a named permission and access audit. Before a general rollout, set event retention and deletion, staff access, cohort suppression for small groups, and confirm that the privacy notice describes the actual instrumentation. Keep private content and political affiliation inference outside product analytics.

## Navigation rules

**Back follows the route the person took.** Keep separate controls for section and Home navigation. Use stack push for new destinations, replacement only for redirects or consumed records, and close for overlays. Keep tabs and list context stable during an in-app return. An Android system Back action closes the focused overlay or returns one drilldown level before leaving the screen. At a top-level tab, keep the navigator's existing visited-tab history. The Map tab is Home and can be selected deliberately.

| Entry and drill-down | Expected return behavior |
| --- | --- |
| Map or Explore → constituency → candidate or representative | Return to the exact prior snapshot, list or map, preserving geography and filters. A standalone candidate or representative route can fall back to Explore. |
| Explore, Community or News → Search → person, party, or article | Return to the same search query and list. A detached search returns to Explore. A detached reader returns to News. |
| Community → Feed, Shorts or Live → details, comments or player | Close comments or editor first, then the detail/player, then the originating segment. Keep geography and archive selection. Return a detached Live detail to Live. |
| Community → Direct Messages → conversation or request | Return to the current inbox tab, then Community. After decline or report, close the conversation using the same navigation rule. |
| More → Civic Dashboard → issue → comment form and Civic Metrics | Close transient controls first, then return to the selected civic list and geography. A detached issue or Civic Metrics returns to the Civic Dashboard. |
| More → Delimitation, Parliament, Election Results, Pages & Leaders, Political Parties, Academy | Close details first, preserve the parent selection, and return to More when the user leaves that section. Preserve the existing redirects for retired delimitation routes. |
| More → Local Bodies → district → mandal → panchayat → representative | Go up one level at a time, keeping the chosen state and restoring the parent search text. At district level, return to the actual entry or More. |
| More or profile → Campaign Manager, contributor verification, edits and setup | Keep the user's context behind forms, preserve drafts where the feature supports them, and close a completed form back to its caller. Confirm before discarding unsaved changes once each form implements that contract. |
| Notifications, an external share, or a browser link → detail | Respect an existing in-app history. With no history, use a designated owning section where wired. Existing Expo deep links can establish the tab root as an anchor. Verify exact cold-start behavior on device before changing that anchor globally. |

The first implementation uses a common Back and fallback helper in custom screens and preserves search text inside the Local Bodies hierarchy. Native headers, cold-start deep links, modal draft protection, list scroll restoration, notifications and account switches require separate handset checks. Test each journey from its actual possible sources with both the on-screen and system Back controls. Include guest versus signed-in access and small-screen, large-text and multilingual checks before rollout.
