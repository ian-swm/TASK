# Docs (Kenobi)

This folder is for **plain-English project documentation** that helps humans and the coding agent stay aligned.
If it’s written down here, the agent can use it as “ground truth” instead of guessing.

## What to keep in here
- PRDs (what we’re building and why)
- MVP scope (what “done” means for this iteration)
- Schema proposals (tables/fields/relationships in plain English)
- Decision log (important choices and why)
- Brainstorm notes and meeting minutes (context the agent should read first)

## Recommended structure (simple)
- `docs/templates/` — copy/paste starting points
- `docs/notes/` — brainstorm notes + meeting minutes (raw context)
- `docs/prd/` — PRDs (one per feature/initiative)
- `docs/schema/` — schema notes and proposals
- `docs/decisions/` — decision logs

Starter docs already exist (edit these in place):
- `docs/prd/PRD.md`
- `docs/MVP.md`
- `docs/schema/SCHEMA_PROPOSAL.md`
- `docs/decisions/DECISION_LOG.md`

## How to use this with Codex CLI
When you start a new feature, tell the agent:
- “Read `docs/prd/PRD.md` and `docs/schema/SCHEMA_PROPOSAL.md` first, then implement the MVP only.”

