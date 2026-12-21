# AI software delivery playbook

Use the same workflow from product discovery to support. Start with the product owner's decision and end each cycle with evidence the owner can inspect. The tool runs locally with Node 20.11+ and Git. It adds no application dependencies.

## First use

From the project root run the following commands.

```sh
node tools/delivery/review.mjs validate
node --test tools/delivery/review.test.mjs
node tools/delivery/review.mjs verify
```

Open **.delivery/dashboard.html**. Search by journey, file or outcome. Expand a row to see how to test it. Local dashboards link to local files. GitHub Actions dashboards link to the tested revision. Use **.delivery/handover.md** for the next session and **.delivery/snapshot.json** for machine processing. Each run replaces the snapshot. Save immutable evidence separately for a release. Do not publish local paths, customer data, logs or secrets.

- **validate** checks ownership, source references, route coverage and file existence without running product code.
- **impact** lists direct matches for local changes. Add a base commit or branch to include changes since that revision. Unmapped paths need manual review. This is not a dependency graph.
- **report** creates an inventory without testing and clears old pass indicators.
- **verify** runs the mapped test files once each. Only run reviewed code from a trusted checkout with isolated test credentials. Jest workspaces use the repository's existing Jest installation. Node test files must declare named tests. Failed, missing, skipped and empty suites require investigation.
- **release .delivery/evidence.json** reruns verify and checks the evidence index. A nonzero exit blocks the recommendation. A zero exit means the index and registered signatures passed verification. It never deploys, authorizes a release, signs evidence or verifies the truth of a reviewer's statement.

## Adopt in another product

Copy the tools/delivery folder alone into the new repository. Run `node tools/delivery/review.mjs init "Product name"` at the root. Initialization refuses to overwrite delivery.json. Exclude /.delivery/ from Git. Link the team's existing records, use its own CI and adapt the agent instructions in the next section. Multiple roles may point to one document. Where a record is missing, establish it once using the forms below. Do not copy Poligram's data, statuses or workflows.

- Set project and goal. Assign each records key to its authoritative repository-relative file. Sources maps a business fact to its authoritative directory or service. Identify derived caches and invalidation in the architecture record.
- For Expo Router set inventory to the app directory. The scanner covers .tsx files except _layout.tsx. Omit inventory for other routing systems and enumerate entry files manually. Dynamic menus and role gates still require review.
- List Jest workspace directories in jest. Put cross-cutting Node test paths in checks. Each journeys item has a stable uppercase id, title, owner, unique screens array, entry path, acceptance scenario in accept and tests array. Backend-only journeys can have no screens. Empty test lists remain visible and block release review. Other test systems run through the existing CI and require evidence. Add a runner adapter before using their results as mapped checks.
- Run validate and verify. Run the framework self-tests in CI. Adopt release review separately through the project's authorized promotion process. Do not change a live deployment pipeline as part of setup.

## Operating instructions for the next AI session

Read the governing instructions and last handover. Inspect real code, history, current failures and live configuration separately. State the intended outcome, affected users, affected records and failure risks. Prefer the existing implementation. Deliver a complete journey, test negative cases, inspect the diff and report gaps. Keep founder decisions, independent review and engineering execution distinct.

## Fifteen stages and exit criteria

| Stage | Accountable role | Required decision or evidence before advancing |
|---|---|---|
| 1 Vision | Founder | Name the audience, problem, measurable outcome, commercial constraints and exclusions. |
| 2 Feasibility | Product and engineering | Confirm source access, permissions, costs, maintenance and fallback. Classify as feasible, engineering needed, external dependency, investigation or defer. |
| 3 Requirements | Product | Assign a stable ID, owner, priority, release scope and a measurable user outcome. |
| 4 Feature breakdown | Analyst | Inventory screens, nested actions, roles, entry paths, outputs and dependencies. Reconcile orphaned steps. |
| 5 User experience | Design | Review the journey in normal, loading, empty, partial, unavailable, denied, expired, invalid and successful states. |
| 6 Architecture | Technical lead | Document reuse, service contracts, authorization boundaries, dependencies, expected load and recovery decisions. |
| 7 Data | Data owner | Establish authoritative keys, provenance, date, retention, uniqueness, history, corrections and cache invalidation. |
| 8 Plan | Delivery lead | Record baseline, dependencies, release order, risks, acceptance tests, reviewer and rollback. |
| 9 Implementation | Engineer | Connect interface, validation, permissions, persistence, jobs and downstream consumers. Remove temporary scaffolding. |
| 10 Functional checks | QA | Reproduce the old failure. Verify the happy path, rejection, retry, cancellation and regression tests. |
| 11 Integration | QA | Use real Staging flows, accounts and devices. Verify cross-user results, persistence and external receipts. |
| 12 Quality | Independent reviewer | Inspect the diff, evidence and remaining risk. Reproduce consequential results without relying on the author's conclusion. |
| 13 Readiness | Release owner | Rehearse restore, migration and recovery. Confirm supported configuration, CI, signed artifacts and explicit approval. |
| 14 Deployment | Operator | Promote the reviewed artifact, record version and time, verify critical journeys and watch error rates. Stop on agreed thresholds. |
| 15 Operations | Product and support | Measure outcomes, availability, defects, cost, data freshness and feedback. Assign follow-ups with dates and start the next cycle. |

## Reusable forms

Use these fields inside existing records. Never keep a competing status ledger.

**Product brief** — target user, problem, need, outcome metric with baseline and target, constraints, costs, exclusions, viability decision, owner and review date.

**Requirement** — ID, job or milestone ID, priority, owner, user role, entry point, prerequisites, action, expected visible result, persistent result, forbidden result, authoritative data, dependencies, acceptance evidence and release target.

**Decision** — ID, context, options, evidence, trade-off, selected approach, authorization, migration impact and reversal plan.

**Defect** — ID, journey, build, environment, severity, reproduction, expected and observed result, data impact, root cause, correction, regression test, owner and independent retest. Escalate unsafe access, corruption or a broken critical flow before release.

**Evidence** — revision, signed artifact digest, environment, configuration version, date, tester, role, device, language, preconditions, actions, observed results, test run, redacted artifact and outcome. Record skipped work explicitly.

**Change and release** — source and target versions, affected services, data counts before and after, backup and restore evidence, approvals, pilot results, rollback thresholds, monitoring window, incident owner and final decision.

**Handover** — requested outcome, work performed, exact revision, tests and evidence, unresolved risks, next reproducible step, decisions needed and source links. Append findings to the relevant operating record before replacing a snapshot.

## Review matrix

| Area | What to demonstrate |
|---|---|
| Purpose and scope | Trace each requirement to a route or service, test, acceptance record and owner. Retire obsolete routes deliberately. |
| Code and architecture | Review duplication, dependencies, contracts, failure handling, upgrades and ownership. Check derived copies against authoritative values. |
| Data and integrations | Verify schema, constraints, access, dates, missing fields, unique identities, imports, stale cache, retries and external receipts. |
| Interaction | Exercise create, read, edit, remove, undo, follow, reactions, reporting, blocking, archiving, filtering, paging, sharing and notifications where applicable. |
| Navigation and design | Verify back, deep links, scroll, focus, keyboard, preserved drafts, font scaling, contrast, screen readers, narrow layouts and long translations. |
| Privacy and security | Check permission boundaries, consent, minimization, account switching, deletion, logs and role revocation. Seek qualified review where needed. |
| Resilience and cost | Test interruptions, concurrent users, delayed responses, load, latency, resource limits and recovery against a documented budget. |
| Quality and operations | Examine assertions, disabled tests, regressions, real-device outcomes, environment differences, dependency health, recovery drills and production monitoring. |

## Evidence index

After verify, copy .delivery/evidence-template.json to .delivery/evidence.json once for the candidate revision. Fill in the references after the appropriate reviewers provide evidence. The template is regenerated on every run. The filled file is never overwritten by the tool. The nine shared checks cover independent review, full CI, data integrity, privacy and security, recovery, performance, accessibility and localization, Staging parity and founder acceptance.

Use the exact candidate Git revision in revision and on each item. Put redacted evidence files in a private project-local directory. Reference the existing evidence instead of copying it into the codebase. Each item needs file, sha256, reviewer, revision, environment (staging or release) and result (pass). The top-level author must differ from the independent reviewer. The items object must contain every journey ID and the nine shared review keys shown by the engine. Obtain SHA-256 from the artifact itself, for example with Get-FileHash in PowerShell. Do not submit credentials or raw screenshots containing personal information.

The check confirms paths and hashes against the supplied index. The reviewer must authenticate the original CI run, reviewer identity and approval, confirm that the evidence actually covers the criterion and rule out unresolved blockers. Preserve existing signed approvals. After deployment, record live evidence in the release register. Never infer production verification from a Staging run.

## Measurement

Count fully accepted, unique requirements against the agreed release scope. Keep deferred work visible. Report data completeness, integration, testing, security, infrastructure and live readiness independently. A test-file count cannot establish a product completion percentage. A historical acceptance may need retesting for a newer build.

## Controls, devices and signed acceptance

For another Git repository, copy AGENTS.template.md to its root as AGENTS.md only when absent. Otherwise merge the instructions into its existing policy. Add the three first-use commands to its existing CI job and retain dashboard.html and control-review.json as private build artifacts. Review the behavior on a branch before requiring the job for merges. Keep one delivery.json per repository.

Set controls to a TypeScript application directory to index JSX event handlers using the project's TypeScript installation. Inspect control-review.json. For each reviewed binding enter its journey IDs in the signed index under controls. Include the observations in those journeys' evidence files. The scanner covers routes and direct component imports. Review indirect imports, gestures, native menus and permission-dependent states manually.

For Android, configure android.packageId, minimum and probes. Each probe needs a journey, a harmless deep link and expected labels or a source JSON path with fields. Use only authorized test devices in the expected language. Run node tools/delivery/android.mjs with unlocked phones and no unrelated devices attached. It opens links on all authorized devices and reads their accessibility trees. Record the resulting relative file, its sha256 and the independently verified APK hash in android.apk. Compare against the signed build receipt for the revision. A device APK hash alone cannot establish its source commit. The two Poligram archive probes test navigation and displayed names. The PRESS and STAFF store tests still need real role checks.

Point authorities at the existing trusted JSON registry. Its authorities array uses keyId, identity, role, status ACTIVE, algorithm Ed25519, validFrom, optional validUntil and publicKeyFile relative to the registry. Protect changes to that registry with independent review. After all evidence is complete, a REVIEWER or CTO and a separate FOUNDER sign the exact evidence.json bytes with their own private signing tools. Use their exact registry identities as reviewers. Keep keys private. Store detached signatures in evidence.json.signatures.json with keys independent-review and founder-acceptance, each containing keyId and base64 signature. Any edit requires fresh signatures. The engine checks registered signatures, paths and hashes. Human reviewers must authenticate the build, author, approvals and actual observations.
