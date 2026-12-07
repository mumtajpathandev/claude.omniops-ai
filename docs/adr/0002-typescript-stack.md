# ADR-0002: TypeScript for the backend packages and API

Status: accepted provisionally, 7 Dec 2026. **Departs from the PRD's candidate list (ARC-004), which names FastAPI (Python) for the API. Needs product owner confirmation.**

Context: the build environment has no network, so no dependencies can be installed. Node 22 runs TypeScript directly, and has `node:test`, `node:http` and `node:sqlite` built in. Python had no web framework installed.

Decision: write the domain, catalog, collector and API in TypeScript using Node built-ins only. The authorization matrix, the approval rules and the contract types are then shared by the API and the future web app (Next.js and React are still the candidate front end).

Consequences:
- No framework yet. `apps/api` uses `node:http`. Moving to a framework later changes the edges, not `packages/*`.
- Type checking uses `tsc` with a small local typing file (`tools/node-shim.d.ts`). Replace it with `@types/node` once packages can be installed.
- Syntax must stay erasable (no enums, no constructor parameter properties). `erasableSyntaxOnly` enforces it.
- If the product owner prefers Python for services, `packages/domain` and `packages/catalog` are small and specified by tests, so they can be ported.
