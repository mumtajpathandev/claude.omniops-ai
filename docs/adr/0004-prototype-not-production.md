# ADR-0004: The prototype stays a prototype

Status: accepted, 7 Dec 2026 (DOC-007).

`apps/prototype` is the reference for behaviour and layout. It uses sample data held in memory and a stand-in permission function. The production web app is a new application that calls `apps/api`, built from the prototype's tested patterns (answer-first headlines, unknown drawn as unknown, disabled actions that say why, data tables, visual-first values), not from its code.
