# Decoding Lab pilot

The Lab reads existing published Reading passages by immutable SHA-256; no Reading test or attempt changes. 5 annotated passages, 164 curated sentences, 50 discourse records, 6 core micro-lessons and 12 translation patterns. The other passages remain visible as pending. Original corpus and annotation answer ranges are **not** committed to this public repository. The server reads the private RLS-protected `wh_workspace` row `decoder-content-pilot-v1` (version `decoder-pilot-1`).

## Release checks
- Verify production content row exists, has 5 passages and 18 lessons/patterns, matches published hashes.
- Apply additive classroom mode-check migration before enabling.
- Run `npm test` and `npm run check`. The real-content test runs locally with private content; CI skips that test rather than exposing the answer bank.
- Preview branch enables DECODER_ENABLED=1; production first uses admin-only rollout because preview lacks cloud credentials. Set DECODER_ENABLED=1 in production only after verified authentication, UI, and classroom flow.
- Rollback: set DECODER_ENABLED=0 and deploy. Keep private learning history, content, and expanded allowlist; do not delete assignments or attempts.
- No paid AI calls, automatic translation grading, live rooms, or changes to existing game logic.
