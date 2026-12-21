# Poligram delivery instructions

Start with [the existing execution protocol](AGENT_EXECUTION_PROTOCOL.md). Follow its reading order, authority rules and applicable amendments. Report unavailable references by name. Do not invent an approval. The repository's historical Kshetra and PANIN material belongs to Poligram.

Use [the delivery playbook](tools/delivery/README.md) for implementation and evidence collection. The project configuration in [delivery.json](delivery.json) indexes product journeys and files. Existing decisions, defects, acceptance, execution and release records remain authoritative in their own domains. The generated report is a local snapshot.

1. Inspect the checkout, uncommitted changes and deployed revision separately. Preserve unrelated work. Run `node tools/delivery/review.mjs impact`. Trace shared services and indirect dependencies manually.
2. Select a journey ID, agree on an observable outcome and reproduce failures before changing code. Extend the same journey when possible. For a new screen, assign one primary journey and add its acceptance path. Record additional consumers in the existing design or task record.
3. Trace the real UI, server, access rules, persistence, cache and release target. Check historical imports before sourcing data. Keep authoritative records, identifiers, dates and provenance intact. Avoid new data stores or fallback fixtures for existing facts.
4. Run validation, the mapped checks and relevant existing CI suites. Verify user-visible changes on small and large screens, in supported languages, after relogin and with a separate user where permissions apply. Record actual build, environment, role and observations without sensitive material.
5. Explain any failing, skipped or untested cases. Review changes independently, update the original registers when appropriate and leave an actionable handover. Never equate automated success with product acceptance.
6. Keep development, Staging and Production isolated. Do not trigger an automatic deployment through a push unless that deployment is authorized. Preserve backups and rehearse data changes before promotion. Never store credentials or private evidence in this repository.
