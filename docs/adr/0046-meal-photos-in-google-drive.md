---
status: accepted
---

# Meal Photos live in the owner's Google Drive, reached by `api` over plain HTTP

Meal Photo bytes live in one folder in the owner's Google Drive, on the owner's Google One plan. `api` reaches it through the Drive REST API over plain HTTPS, using an OAuth refresh token for the owner's account. All Drive code sits in one `photo_store` module behind a small interface, a written exception to "provider specifics only in IaC". Drive is the only copy, and its 30-day trash is the undo. Garage keeps only the database backups. Decided in [Meal Photos on Google Drive instead of Garage](https://github.com/bhh1893/health-tracker/issues/322), on the map [Health Tracker v1: Meal Photos](https://github.com/bhh1893/health-tracker/issues/292). It supersedes ADR 0036 and ADR 0039, and amends ADR 0015, 0030, 0037, 0038, 0040, 0043 and 0045.

## Context

- The owner does not want photo bytes on the PC: ADR 0036 put them on the dev VM and ADR 0039 copied them to the Windows host, so every photo sat on the PC's disk twice.
- The owner pays for a 200 GB Google One plan, shared with Gmail and the rest of the account.
- No photo storage code existed yet, so this changed a plan, not a running system.
- Facts checked 2026-12-13 against Google's and rclone's docs:
  - `drive.file` is a non-sensitive scope: an app sees only files it created.
  - A client in "Testing" gets refresh tokens that die after 7 days. A **Personal mode** client, or an External client published "In production" with only non-sensitive scopes, needs no Google review and has no 7-day expiry.
  - A refresh token still dies after 6 months unused, when revoked, or when a 101st is issued for the same client and account.
  - A service account cannot own files in a personal (non-Workspace) Drive.
  - Drive has no S3-compatible API.
  - `files.delete` skips the trash. The trash empties after 30 days and still counts against storage.
  - File names are not unique; file IDs are.
  - Rate limits are per-minute quota units (1,000,000 per project, 325,000 per user) and do not matter at this size. A full account answers `403 storageQuotaExceeded`.
  - `rclone serve s3` can front Drive, but is marked experimental.
  - Latency figures are anecdotal only: about 250 ms per small read, about 2 file creations a second.

## Shape

### Storage

- **One visible folder** in the owner's My Drive, `health-tracker-meal-photos`, holding every User's photos flat. It is not the hidden app-data folder, because files there cannot be trashed. The consent script creates it and prints its ID: under `drive.file`, `api` cannot see a folder made by hand.
- **File names** are `<photo_id>-original`, `<photo_id>-view.jpg` and `<photo_id>-thumb.jpg`. Names are for a human browsing the folder and for finding an original before its row exists (below). Identity is the **Drive file ID**.
- **All three objects are still stored** (ADR 0040): the original, the 2048 px view and the 512 px thumbnail.
- **"Visible means saved" stands** (ADR 0036): `api` answers success only after Drive has acknowledged every file the request writes.
- **Degradation:** with Google or the home internet down, photo upload and viewing fail while Meals keep working, and the client shows a placeholder. If the home internet is down, the tunnel is too, so the only new failure is Google itself.

### The interface and the written exception

- `api` code depends on one port, `photo_store`, with `put`, `get`, `trash`, `untrash`, `find_by_name` and `list`. A port is the interface; an adapter is one implementation of it.
- **The Drive adapter** speaks the Drive REST API v3 through `httpx2`, already the repo's HTTP client in tests: multipart upload (every object is under 5 MB except some originals, which use resumable upload), `files.get?alt=media` streamed back, and `files.update` with `trashed=true` to remove. It does not use `google-api-python-client` or `google-auth`, so "no provider SDKs" still holds.
- **The written exception:** `CLAUDE.md` says provider specifics live only in IaC. This adapter is the one place a vendor's own API lives in service code. It is allowed because Drive has no portable protocol, and it is fenced: no other module imports it, and the folder ID, client ID and token come from env vars. Moving to a cloud means writing an S3 adapter for the same port and copying the folder across. No caller changes.

### OAuth

- **Client:** a separate Google OAuth client for Drive, in **Personal mode**, scope `drive.file` only. The sign-in client of ADR 0021 stays as it is, since other Users sign in with it. Verify at build that Personal mode behaves as documented. If not, use an External client published "In production" with only `drive.file`.
- **First consent:** a one-off script in `iac/scripts/` runs on the Windows host. It opens the consent screen in the owner's browser, catches the redirect on `localhost`, and prints the refresh token once. Like the old `show-token`, this is a deliberate exception to scripts never printing secrets, run by hand, never through Claude.
- **Storage of the secret:** the owner pastes the refresh token and the Drive client secret into `~/.config/health-tracker/drive-refresh-token` and `drive-client-secret` with the hidden-prompt command from ADR 0015. `apply-secrets` puts both into one Secret, `drive`, read by `api` as env vars. `apply-secrets` stops if either file is missing.
- **In each pod:** `api` swaps the refresh token for an access token (about one hour) with one `POST` to `oauth2.googleapis.com/token`, holds it in memory only, and refreshes it shortly before it expires.
- **Rotation:** only on suspected exposure. Revoke the app at the Google account's third-party access page, rerun the consent script, paste, `apply-secrets`, restart `api`.
- **A dead token** (revoked, 6 months unused) makes every photo call `503` while Meals keep working. The runbook says: rerun consent.

### Writes, deletes and the sweep

- **Upload stays bytes first** (ADR 0038, ADR 0040), with Drive in Garage's place:
  1. `PUT .../original` uploads `<photo_id>-original`. It writes no row.
  2. `PUT .../photos/{photo_id}` finds the original by name (`409 photo-original-missing` if none), decodes and re-encodes, uploads the view and the thumbnail in parallel, then inserts the row under ADR 0038's lock.
- **The row stores the three Drive file IDs** (`original_file_id`, `view_file_id`, `thumb_file_id`) and their byte total (`bytes`). Nothing is derived from a key any more.
- **Retries:** a repeat of step 2 checks for a row first and answers `200` or `409 photo-id-taken` by `upload_sha256`, as before. If `api` dies after uploading and before the row, the retry uploads fresh copies and the first ones become orphans. A repeat of step 1 adds a second original with the same name; step 2 takes the newest.
- **Deletes stay row first:** `DELETE` on a photo or a Meal commits the row delete, then **trashes** the files best effort. Nothing calls `files.delete`.
- **Sweep:** the hourly CronJob lists the folder and trashes every file whose **Drive ID is on no row** and that is older than 1 hour. Matching by ID, not name, also catches a duplicate original whose photo did get a row. Listing costs 100 quota units per 1,000 files.
- **Brake:** a run that would trash more than 100 files (about 33 photos) trashes none and exits non-zero. `restore-data` suspends the sweep and resumes it after the photo step, as ADR 0039 set up.

### Backup and restore

- **Drive is the only copy.** Google's storage is more durable than the PC's disk, and the 30-day trash undoes deletes. There is no host copy, no scheduled task, no `photo-backup` key and no `restore-photos.ps1`, and `ops-status` (ADR 0045) has no photo copy check.
- **Postgres still decides which photos exist** (ADR 0039). After `restore-data`, a restore step on the dev VM, run by `rebuild-cluster.ps1` like the old one:
  1. **Untrash** every file a row points to that sits in Drive's trash.
  2. Delete each row with any file gone for good (purged after 30 days, or deleted by hand), printing its Meal ID and photo ID.
  3. Resume the sweep. Files with no row become orphans and are trashed within about two hours.
- **Drill (acceptance for the build ticket):** add photo A, note the time, remove A, add photo B, `restore-data --at` that time, run the photo step: A shows again, B goes on a manual sweep run, nothing is reported as dangling.

### Limits

- **A 50 GiB cap on all photos, counted in Postgres** (`PHOTO_STORAGE_MAX_BYTES`): step 2 sums `bytes` over `meal_photos` under the same lock as the 10-photo recount and refuses past the cap. About three years of the owner's use, leaving 150 GB for Gmail and Drive. It stops one account from filling the storage the owner's Gmail depends on.
- **Full:** past the cap, or when Drive answers `403 storageQuotaExceeded`, `api` answers the existing `507 photo-storage-full` (ADR 0043).
- **Byte caps, the 60-a-day upload rate, upload slots and the decode limit stay** as ADR 0043 set them.

### Network

- **Egress:** `api` gets its first CiliumNetworkPolicy for egress. Once a policy has an egress section, Cilium drops everything it does not list, for the whole pod, including the oauth2-proxy sidecar (ADR 0021). So it allows cluster DNS (with the `dns` rule `toFQDNs` needs), Postgres on 5432, and on 443 `www.googleapis.com` and `oauth2.googleapis.com` (Drive, and the sidecar's token and key endpoints) plus `accounts.google.com` (the sidecar's OIDC discovery at start). Without the last one, sign-in breaks at the next pod start.
- **Timeouts:** each Drive call has an 8 s timeout. The view and thumbnail upload in parallel, so step 2 fits Envoy's 15 s.
- **Errors:** a timeout, a Drive `5xx` or a rate-limit answer (`403 userRateLimitExceeded`, `429`) becomes `503`. `api` does not retry; the client's Retry does (ADR 0042).
- **Latency (acceptance for the build ticket):** from the owner's phone on Wi-Fi, median upload of one photo under 3 s and median thumbnail load under 800 ms. If it fails, the next step is caching thumbnails in `api`, not returning to Garage.

### Tests and local development

- Unit and API tests use an in-memory fake of `photo_store`.
- The Drive adapter is tested against recorded HTTP responses with `httpx2`'s built-in `MockTransport`. `respx` supports only `httpx`.
- CI never holds the token and never calls Drive.
- **A canary command, run by hand** after a rebuild, a token rotation or an adapter change: put, get and trash a small file in the folder. It is not in the smoke Job, because a Google outage would then fail deploys and `rebuild-cluster` while Meals still work, and the smoke Job mounts no Secret (ADR 0014). The hourly sweep is the token's automatic heartbeat (ADR 0045). A broken upload that leaves listing intact is found by using the app.

## Considered Options

- **Stay on Garage.** Works today, needs no OAuth, and keeps the S3 contract with no exception. Rejected: the bytes stay on the PC twice, the dev VM volume has to grow, and the only off-dev-VM copy shares the PC's disk.
- **Garage as the store, Drive as the backup copy.** Rejected: it adds a cloud and keeps every piece of local machinery.
- **`rclone serve s3` on the dev VM in front of Drive.** `api` would keep speaking S3 and the "provider specifics only in IaC" rule would hold. Rejected: the command is marked experimental, it writes refreshed tokens back to a config file Kubernetes mounts read-only, and the dev VM stays in every photo's path.
- **Google's Python client library.** Rejected: a provider SDK, and the four calls `api` needs plus a token refresh are a few dozen lines of `httpx2`.
- **Google Photos.** Rejected: the Library API has no delete for media items, which breaks hard deletes (ADR 0002).
- **Google Cloud Storage.** It speaks S3, so no exception would be needed. Rejected: a separate paid product that cannot use the Google One storage.
- **A service account.** Rejected: it cannot own files in a personal Drive.
- **The hidden app-data folder.** Hidden from the owner's Drive view. Rejected: its files cannot be trashed, and the trash is the undo.
- **Permanent delete with `files.delete`.** Rejected: Drive is the only copy, so a mistake could not be undone.
- **Drive's pre-generated file IDs (`files.generateIds`).** A retried upload would answer `409` instead of making a duplicate. Rejected: `api` would have to record the IDs before uploading, a row-first write, to save a rare orphan the sweep already handles.

## Consequences

- **Supersedes ADR 0036 and ADR 0039.** Their amendments are reversed: the dev VM holds no unique user data again (ADR 0009), and Garage serves one bucket with one key (ADR 0011). `restore-data` still suspends and resumes the sweep, and `rebuild-cluster.ps1` runs the photo step above.
- **Amends ADR 0015:** a new Secret, `drive`, from two hand-entered files.
- **Amends ADR 0037, 0038, 0040 and 0043** in place, and ADR 0030's Meal Photos section and incident table.
- **Amends ADR 0045:** `ops-status` checks the Postgres sum against the 50 GiB cap (fails above 25 GiB) instead of the bucket, the host copy disk gate is gone, and the hourly sweep is the Drive token's heartbeat: a dead token fails it, so `ops-status` catches it within a week.
- Every User's photos sit in the owner's personal Google account. The approval line to invitees (ADR 0043) now names Google Drive. If Google suspends the owner's account, every photo goes with it.
- A removed photo sits in the owner's Drive trash for 30 days. The owner could see it. Acceptable because the owner can already see every photo.
- Google is now in the request path for photos, and Google's terms apply to the files.
- Drive encrypts at rest with Google's keys. That closes ADR 0036's "no encryption at rest" exposure on the dev VM, and Google can read the files.
- The dev VM volume grow from ADR 0043 is no longer needed for photos.
- **Verify at build:** Personal mode gives a refresh token with no 7-day expiry; a resumable upload of a 20 MiB original fits the 8 s per-call timeout on the home uplink, or the original upload gets its own longer timeout; `api` can read `storageQuotaExceeded` apart from rate-limit `403`s by the error's `reason`.
