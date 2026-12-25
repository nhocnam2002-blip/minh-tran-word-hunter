# Classroom Management — consolidated review
Built against Reasy main after PR #88. This branch intentionally does **not** merge or deploy until owner review.

## Scope
- Existing Classroom foundation plus optional join approval (disabled by default), active/pending/removed/left membership.
- Published Word Hunter, Scanning Zone, Reading Studio, Escape Room and Critical Strike assignments. Existing teacher-owned published Word Hunter can be assigned without changing global studentLibrary. Draft, publish to active roster, add new students, deadline, allow starts after deadline, close/archive.
- Each launch binds a server-generated native attempt ID to the assigned recipient. No unrelated self-practice is imported. Reading Studio/Escape uses frozen revision; other modes reject changed content before launch. No copied answer bank.
- Results: latest linked attempt, per-mode native metrics, late marker, private feedback, filters, CSV export (formula-safe), Reading resume/review links. Previous native attempts remain in normal history. Word Hunter/Scanning Zone/Critical Strike keep their current native retry behavior; mid-attempt resume is not newly implemented for them. Deadline controls new starts; a native run already underway can finish and is marked late if it ends after deadline.
- Class announcements with read badge; class overview. Live Sessions in all six modes, private membership check at join, native host controls/results, teacher-only room results. Existing standalone live rooms keep their guest policies.

## Test / deployment checklist
- npm run check and npm test (including classroom permission, recipient isolation, all mode adapters, native Reading submission, Word attempt provenance and live join guard).
- Before deploying: verify migration SQL on staging/production with explicit approval, apply migration `20261225110000_classroom_learning.sql` BEFORE code merge, verify RLS/table privileges and RPC grants, check actual database join/assignment publish transaction with rollback. This migration is additive except expanding the membership status constraint/replacing the join RPC; default behavior stays unchanged.
- Merge this PR only after review and successful CI. Verify Cloudflare release script versions. Sign in with test teacher and student accounts to exercise both roles, including mobile and existing modes.
- Roll back frontend/worker commit if necessary; retain classroom tables and data. Do not remove class records or modify existing results to roll back.
- No staging SQL or authenticated browser smoke test performed in this review branch. Local Chromium binary unavailable. Production remains on Phase 1.
