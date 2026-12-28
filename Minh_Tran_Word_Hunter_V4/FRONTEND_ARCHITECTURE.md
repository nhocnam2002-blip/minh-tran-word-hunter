# Reasy frontend architecture

## Phase 1: modular extraction (behavior-preserving)

The frontend continues using ordinary browser scripts, consistent with the existing
`Wh*` feature modules. The new modules also export CommonJS APIs for Node tests.
No framework, build dependency, API contract, database migration, or permissions
change is required for this phase.

| Path | Owns |
| --- | --- |
| `public/app.js` | Application composition, shared shell rendering, existing Word Hunter authoring/playback views and feature-local state |
| `public/core/session.js` | Current account, credential and session generation; restoration, remember choice and login return route |
| `public/core/api-client.js` | API transport, authorization headers, status errors and stale-response checks |
| `public/core/app-state.js` | Shared online/configuration flags and account-scoped application state |
| `public/core/workspace-store.js` | Workspace catalog, local fallback, revision and serialized cloud writes |
| `public/core/router.js` | Pure URL parsing, route priority, role-specific landing selection and legacy link compatibility |
| `public/core/action-registry.js` | Unique delegated action registration, form synchronization, handler invocation and error feedback |
| `public/controllers/startup-controller.js` | Route execution, workspace preloading, deep-link entry and landing orchestration |
| `public/controllers/feature-navigation.js` | Adapter for entering Reading Studio, Escape Room, Scanning Zone, Critical Strike, Battlefield and Decoding Lab |
| `public/controllers/progress-controller.js` | Staff progress queries, filtering, rendering, polling, account reset and actions |
| `public/controllers/live-room-controller.js` | Word Hunter host room creation, leaderboard polling, podium rendering and actions |
| `public/controllers/*-actions.js` | Feature-specific delegated navigation, archive, staff, authoring, catalog, playback and account actions |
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
  retains the shared shell, existing Word Hunter view/render logic and remaining
  feature-local state until those flows can be migrated safely. New routes and
  delegated actions belong in the router and their owning controllers.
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

## Phase 3: routing and feature controllers

- `core/router.js` defines pure route matching, role-specific landing rules and
  URL aliases. `startup-controller.js` executes matched routes after the root
  initializes configuration and restores the session. Preserve priority for
  student welcome, classroom host links, guest rooms, direct attempts/results
  and normal dashboards. Malformed encoded game links display an error instead
  of aborting startup.
- `feature-navigation.js` mounts existing feature modules without changing
  their API contracts, assignment parameters or role-specific shells.
- `action-registry.js` dispatches the 104 established shell action names to
  nine feature-owned action maps. Duplicate names fail immediately. Each
  controller receives explicit dependencies and narrowly scoped live
  accessors for state still owned by the composition root.
- Progress and host Live Room controllers own their state, polling and
  presentation; the shell invokes their reset/close operations. A closed room
  cannot repaint a newly opened board when an old request settles.
- Home/Pet celebrations and current experience tracking remain intact, including
  refresh initialization when a student enters a Word Hunter deep link.
- No backend, database or styling change is required for this phase. The browser
  still uses ordered scripts; this refactor is not a network-loading optimization.

Route tests exercise the entry precedence, guest access and storage-compatible
legacy links. Controller tests check registration coverage, dispatch, roles,
assignment flow, progression queries and stale board responses. Composition
tests load the actual served modules with mocked transport and feature mounts.

## Phase 4: feature lifecycle and demand loading

- `core/feature-loader.js` owns a fixed same-origin manifest for Reading Studio
  and Escape Room (shared Reading module, voice and export helpers), Scanning
  Zone (plus matching helper), Critical Strike, Battlefield and Decoding Lab.
  Assets load on first feature entry, in dependency order. Concurrent requests
  share downloads; failed requests are evicted for retry. Keep manifest asset
  versions up to date when modifying feature scripts.
- `core/feature-lifecycle.js` is the single owner of an active or pending feature
  entry. Contract: `mount(root, options)` synchronously attaches the feature,
  which owns asynchronous activity work; `unmount()` releases listeners,
  timers and other resources. The shell calls `leave()` on navigation, welcome,
  logout or account reset. A stale download cannot mount after a newer route or
  session replaces it. A scoped API callback blocks old-account cleanup requests.
- `refresh()` retries only a failed entry, with the original route options.
  Active attempts are never restarted by the lifecycle manager. The accessible
  loading and retry UI covers download/setup failures; each feature retains
  its existing activity/API error handling.
- Keep shared assets, CSS, profile and classroom modules eager for now, so the
  existing cascade, dashboard, profile rewards and synchronous consumers keep
  working. Standalone QA/demo pages retain their own explicit script lists.
- Initial script bytes decrease by about 233 KB (21.4%, uncompressed static
  script sizes at this revision; excludes CSS, image, network compression and
  runtime data). No backend or database migration, permissions change or
  user-facing route rename.

Test coverage includes real lazy script evaluation, download deduplication,
dependency ordering, retry, exact asset availability, rapid navigation, session
isolation, and existing direct-link/role/assignment/Live Room cases.

### Future phases

1. Incrementally migrate remaining shared/shell views to explicit lifecycle
   contracts; assess native ES modules and a bundler only when measured benefits
   justify the migration.
2. Expand real-browser role/navigation, gameplay and accessibility regression
   coverage to complement server and pure-function tests.

Keep each migration independently testable and reviewable. Run
`npm run check` and `npm test` before merging. A failed test or missing asset is a
blocker; do not remove existing coverage to make a refactor pass.
