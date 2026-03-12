# Schema Proposal (Draft) — <Project Codename>

This document is written for a non-technical PM and for the coding agent.
It should read like “Excel sheets we want, plus how they link together”.

## 1) Summary
What data are we storing and what will we be able to do with it?

## 2) Core Concepts (glossary)
Define your terms in plain English.
- Term 1:
- Term 2:

## 3) Tables (Excel-style)
For each table:
- What it represents
- The fields (columns)
- Any links to other tables (foreign keys)

### Table: `<table_name>`
Represents:

Fields:
- `id` (integer, auto)
- …

Relationships:
- `<table_name>.<field>` links to `<other_table>.id` because …

Rules:
- Required fields:
- Uniqueness:

## 4) Reporting / Views (what questions we want to answer)
- Question 1:
- Question 2:

## 5) First Migration Plan
List the migration files you expect to create.
- `0001_<something>.sql`: …
- `0002_<something>.sql`: …

## 6) Open Questions
- …

