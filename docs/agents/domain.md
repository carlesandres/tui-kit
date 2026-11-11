# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root: the project's vocabulary. This is a single-context repo.
- **The philosophy document** in `docs/`, once it exists: the principles the library follows, the options that were considered, and why each was chosen. It replaces ADRs in this repo; there is no `docs/adr/`.

If either file doesn't exist, proceed silently.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag conflicts with the philosophy document

If your output contradicts a principle or a recorded decision, say so explicitly instead of silently overriding it. A new decision that is hard to reverse, surprising without context, and the result of a real trade-off is added to the philosophy document, not written as an ADR.
