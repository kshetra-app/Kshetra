# Development standard

Follow the project's existing authority and safety rules. Read the records indexed in delivery.json and tools/delivery/README.md before editing. Preserve unrelated work.

1. Identify the user, observable outcome, non-goals and failure cases. Reproduce the issue and record the baseline.
2. Run node tools/delivery/review.mjs impact. Trace the full path through UI, authorization, services, storage and cache. Reuse existing sources. Record a decision for any new authority.
3. Implement the smallest reversible change and regression test. Update the existing journey mapping. Check migrations on isolated copies and verify recovery.
4. Run validation, framework tests, verify and the project's full pipeline. Check relevant devices, languages, permissions, persistence and failure recovery. Report skipped and failed checks.
5. Require independent review and owner acceptance against the exact revision. Keep private evidence out of Git. Never infer deployment permission from test results.
6. Promote only the authorized build. Verify service health and user outcomes, monitor regressions, record rollback triggers and update the original registers.
