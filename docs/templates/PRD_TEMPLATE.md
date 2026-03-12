# PRD: <Feature / Project Name>

## 1) Summary (2–4 sentences)
What are we building and why?

## 2) Problem / Motivation
- Current pain:
- Who feels it:
- Why now:

## 3) Goals (what success looks like)
- Goal 1:
- Goal 2:
- Goal 3:

## 4) Non‑Goals (explicitly out of scope for this PRD)
- Non-goal 1:
- Non-goal 2:

## 5) Users & User Stories (plain English)
- As a <user>, I want <to do something> so that <benefit>.
- As a <user>, I want …

## 6) MVP Definition (minimum usable version)
MVP means:
- Must have:
  - …
- Nice to have later:
  - …
- “Done” checklist:
  - [ ] I can create a record
  - [ ] I can edit a record
  - [ ] I can search/filter records
  - [ ] Data is stored in SQLite and persists after refresh

## 7) Data to Track (Excel-style)
List the main “things” (records) and the fields for each one.

Example format:
- Table: `invoices`
  - `vendor` (text)
  - `amount_cents` (number)
  - `status` (open/paid/void)
  - `due_date` (date)

## 8) Basic UX (screens/pages)
Start simple. The default approach in Kenobi is:
- Use the built-in table viewer first
- Add custom pages only if the table viewer is not enough

Screens:
- Screen 1:
- Screen 2:

## 9) Edge Cases / Rules
- Validation rules (e.g., required fields):
- Duplicate handling:
- Status transitions:

## 10) Milestones (small steps)
Keep steps small so the agent can implement one at a time.
- Milestone 1 (schema + table viewer):
- Milestone 2 (imports):
- Milestone 3 (dashboard):

## 11) Open Questions (what we need to decide)
- Question 1:
- Question 2:

