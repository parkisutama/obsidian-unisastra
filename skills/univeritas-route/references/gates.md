# Decision prompts

Use the relevant section only. Keep the record in the existing project artifact.
Separate facts, recommendations and human decisions. Reuse an explicit decision within its original scope.
Default to pending. An approved design alone does not establish product approval.

## Product

For a brief, capture the affected user, observed problem, current workaround, evidence and biggest uncertainty.
For a PRD, add expected outcome, baseline, success measure, scope, exclusions, constraints, risks and testable acceptance criteria.
If evidence is missing, name the smallest useful experiment. Never invent interviews or measurements.

G1 belongs in the PRD. The owner can approve, request revision, hold or reject.
Record approved, revise, hold or rejected. For revision return to 3. For hold or rejection stop the affected commitment.

## Engineering

Trace the SPEC to a product decision or technical need. Check observable behavior, interfaces, data preservation,
failure and retry behavior, security, migration, recovery and tests. List unresolved ADRs and delivery order.
G2 belongs in the SPEC. Outcomes are approved, revise or blocked-by-decision.
For a bounded task, document scope and acceptance evidence in the PR. The approving review records G2.
Return to G1 if product scope changes.

## Release

Compare the candidate with the previous public contract. Check the changelog, version, migration,
recovery, CI, native scenarios and missing evidence. G3 belongs in the Release PR description for patches
or the versioned record based on the plugin's docs/releases/TEMPLATE.md for minor and major releases.
Outcomes are approved, revise, postpone or withdrawn. Leave release actions to the authorized workflow.

## Record

Use these fields for all three gates. Keep previous decisions in the artifact history.
Use none only after checking that the field does not apply.

- **Gate:** G1, G2 or G3
- **Decision:** pending
- **Decision owner:** responsible human
- **Date:** YYYY-MM-DD
- **Subject:** artifact and revision
- **Rationale:** evidence for the decision
- **Conditions:** outstanding conditions
- **Evidence gaps accepted:** only gaps explicitly accepted by the owner
- **Next review trigger:** event or date

## Learning

Compare the agreed success measure with observations from the tested version and environment.
Record missing data and unexpected consequences. Route product uncertainty to 2 and technical work to 1T.
