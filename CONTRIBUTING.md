# Contributing

1. Start from the PRD. If the change alters scope, edit `docs/prd/MASTER-PRD.md` and add a change-log row. New requirements get the next free ID in their group and the source tag `NEW` until approved (DOC-005).
2. Write the test first. Name tests after the requirement they prove, for example `GOV-003: ...`.
3. Run `pnpm run ci` before pushing. It must pass.
4. Keep `packages/*` free of I/O so they stay testable and portable.
5. Never decide authorization outside `packages/domain`.
6. Mark anything unverified honestly (for example "not yet run against PostgreSQL").


## Before every commit: four-step review (PRD DOC-010)

Run `pnpm review`. It runs the mechanical checks and tells you what to judge: (1) requirements and documents, (2) code correctness and security, (3) tests and checks, (4) experience and the prototype. Fix every comment before committing and list the four steps in the commit message.
