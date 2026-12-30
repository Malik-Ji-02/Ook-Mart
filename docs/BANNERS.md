# Customer advertising banners

## Scope and preflight

The project was clean at commit `67ed093` before the banner draft. The customer hero lives in `CustomerDiscoverPage`, with copy in the English and Hindi dictionaries, `.hero-photo` in `src/index.css`, a live shop count from the app's shop directory, and decorative pagination dots. The fallback retains that markup and styling. The former image URL is now bundled as `public/images/ook-home-hero.jpg` from the existing Unsplash URL, photo `1609842947419-ba4f04d5d60f`. Its licence needs owner review. The count is hidden when zero. The native AdMob slot remains unchanged.

## Operation

Run `npm run db:migrate` against the intended database, then `npm run dev`. In the admin web console open Advertising banners. Add an image or a video with a poster, provide alt text, choose an optional action and IST schedule, and save. The customer home shows live banners in order. Deactivating or deleting the last live banner restores the welcome hero. Admin deletion requires recent password verification.

Files are stored under `HOME_BANNER_DIR` or `.local/banners` by default. Use a private, durable shared volume in production. Media URLs use unguessable UUID keys and support byte ranges. The app's SSE hub and rate limiter are single-process. Multiple instances require shared event and rate-limit infrastructure.

## Implementation

Migration 024 creates banner and daily statistics tables and initializes rotation settings without creating demo banners. Admin routes are under `/api/admin/banners`, customer routes under `/api/public/banners`, and media under `/media/banners/:key`. Images are re-encoded with Sharp. Multipart uploads stream to temporary files through Busboy. A bounded container parser checks MP4 H.264 and WebM dimensions and duration. A sweeper emits schedule changes and removes soft-deleted records and files after seven days.

The carousel uses the existing authenticated SSE connection, with periodic refresh as a recovery path. Views are recorded once per browser session using session storage after one second at least half visible. Clicks are counted without storing user identifiers. External links require confirmation.

## Screenshots

See `docs/screens/bn1-b4/`. The fallback before and after show the same welcome hero, including its local produce photo and database-derived shop count. The customer carousel screenshot shows the sponsored label, image, action, and navigation. The admin screenshots show the banner settings and add form. The original hero was captured from an isolated checkout of `67ed093` with the same photo bytes bundled locally and matching Chrome settings. The 446×318 hero comparison against the new fallback has zero differing pixels. The carousel artwork is a synthetic test fixture.

The intended differences are the advertising carousel when a live banner exists and the new admin module. The fallback remains the intended existing hero. No unrelated layout changes are intended.

## Verification and remaining work

The combined banner implementation was checked against `ookmart_test` only. No development or production database was reset. Oracle configuration was absent, so Oracle verification is pending.

- Passed: both TypeScript checks, web and native builds, database migrations and schema lint, seed, billing, API, catalog, i18n, UI unit tests, billing load test, CSS classes, SQL and secrets checks.
- Passed: the full UI audit, including seven new banner checks at 1280, 1024 and 390 pixels for admin and at 360 pixels for English and Hindi customer states.
- Passed: focused banner smoke tests, image and WebM upload tests, concurrent counters, scheduling, reorder and real SSE propagation. The API propagation tests also passed independently.
- The full smoke suite failed in existing role and workflow tests. The customer greeting failure also reproduces on the original commit, whose greeting is already “Welcome” while the test expects “Good morning”. Other smoke failures have not all been individually isolated.
- The full propagation suite failed the existing shopkeeper delivery-toggle test. The same failure reproduces on the original commit.
- `check:ui` still fails on 85 legacy files with 1,221 occurrences. The original commit reports 85 files and 1,222 occurrences. The allowlist and tests were not weakened.
- The repository has no `check:no-mocks` or `test:data-reality` scripts. Snapshot-update commands were not run.

Real H.264 uploads, very large video files, all browser autoplay and data-saver combinations, native devices, multi-instance deployment and production traffic remain unverified. The video fixture exercises a short WebM. Full rejection and schedule-boundary matrices remain to be expanded. The checkpoint is not a full release sign-off while legacy gates remain red.

## Admin banner fixes

The configured project database was missing migration 024. It has been applied without resetting existing data. The shared modal now keeps focus while its close callback changes, and unexpected banner API errors return a readable message while details are logged server-side.

Run `npm run db:migrate` after pulling on another environment, then start the app with `npm run dev`. Open the admin dashboard and select Advertising banners.

Verification passed with `npm run typecheck` and all three Chrome banner smoke tests, including typing, image upload, editing and Escape handling. The migration status reports zero pending migrations.

Video upload through the browser and other deployments were not retested in this fix. No outstanding questions.
