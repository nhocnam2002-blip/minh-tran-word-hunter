# Reasy frontend architecture

## Phase 1: modular extraction (behavior-preserving)

The frontend continues using ordinary browser scripts, consistent with the existing
`Wh*` feature modules. The new modules also export CommonJS APIs for Node tests.
No framework, build dependency, API contract, database migration, or permissions
change is required for this phase.

| Path | Owns |
| --- | --- |
| `public/app.js` | Application composition, navigation, existing page orchestration and remaining Word Hunter flows |
| `public/core/session.js` | Current account, credential and session generation; restoration, remember choice and login return route |
| `public/core/api-client.js` | API transport, authorization headers, status errors and stale-response checks |
| `public/core/app-state.js` | Shared online/configuration flags and account-scoped application state |
| `public/core/workspace-store.js` | Workspace catalog, local fallback, revision and serialized cloud writes |
| `public/core/utils.js` | DOM selection, escaping, IDs, cloning, shuffling, storage and formatting |
| `public/word-hunter/question-model.js` | Question creation/validation, practice mode rules, public question shape |
| `public/word-hunter/catalog.js` | Demo bank, seed defaults and catalog merging |
| `public/word-hunter/study-review.js` | Study cards, option translations and example rendering |
| `public/data/built-in-study.js` | Built-in study notes |
| `public/data/context-option-meanings.js` | Context-dependent Vietnamese meanings |
| `public/data/option-translations.js` | Option translations and fallback definitions |
| `public/data/example-translations.js` | Example sentence translations |

Existing Reading Studio, Scanning Zone, Critical Strike, Battlefield, Classroom,
Decoding Lab, Pet and other modules retain their existing entry points and contracts.
The backend remains a modular monolith behind the Worker API.

### Dependency direction

- `index.html` loads dependencies before consumers and then the application shell.
- Utilities and data must not depend on the application shell, feature state or APIs.
- Word Hunter logic consumes utility and study-data modules through explicit
  dependencies. The study renderer receives the loading flag as an argument.
- `app.js` composes the shared core services and delegates to feature APIs. It
  retains page orchestration and feature-local state until those flows can be
  migrated safely. Avoid adding new feature-specific logic to it.
- Keep existing storage keys, action names, public question shapes and permission
  checks stable; authorization and authoritative grading remain on the server.
- New assets are ordinary static files under `public/`. This phase deliberately
  does not introduce lazy loading or claim a reduction in initial network bytes.

## Phase 2: shared core services

The composition root constructs a session, API client, app state and workspace
store once. Feature modules continue receiving the existing `api(action, payload,
auth)` callback and account accessor; their server contracts do not change.

- Session owns credential storage (existing keys, remember preference and cookie
  sentinel), account restoration and return/welcome markers. Requests capture
  the account generation; a response from a previous account cannot trigger
  new-account hooks or invalidate the current account.
- API client retains the same endpoints, POST body, header and status behavior.
  The composition root handles session expiration and feature notifications.
- App state holds runtime configuration and account-scoped shared UI state;
  account transitions reset the workspace and view caches.
- Workspace store owns local demo persistence, cloud snapshot loading, revision
  tracking and a serialized write queue. Each queued operation is scoped to the
  session that scheduled it and cannot write into a newly signed-in account.
- Login view submits credentials through the API and passes the result and
  remember choice to the composition root rather than managing storage itself.

No backend, database schema, permissions, UI design or public API changes are
part of this extraction. Core tests cover session restoration, cookie/bearer
handling, account transitions, API errors, write ordering and the real
composition root's student, teacher and admin startup through mocked transport.

### Future phases

1. Migrate route and action dispatch into a small router and feature controllers,
   beginning with individual Word Hunter views and then Live Room, Starred Zone,
   Student Progress and staff screens.
2. Define feature lifecycle contracts (mount, refresh, unmount), then evaluate
   native ES modules, lazy loading and a bundler only if measured benefits justify
   the migration.
3. Add browser-level role/navigation, gameplay and accessibility regression tests
   to complement server and pure-function tests.

Keep each migration independently testable and reviewable. Run
`npm run check` and `npm test` before merging. A failed test or missing asset is a
blocker; do not remove existing coverage to make a refactor pass.
