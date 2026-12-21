---
status: accepted
---

# Remove Exercise: the app tracks Meals only, taken out in three deploys

The owner uses the app for Meals and is done logging strength exercises. The Exercise side costs about 3,300 lines of its own, a Meals | Exercise toggle on three tabs, and tests, patching and security review for code nobody uses. It is removed completely: screens, endpoints, tables and data. No other User relies on it.

## Shape

- **Three deploys, consumers first,** each live before the next starts:
  1. `web` drops every Exercise screen and stops calling the endpoints.
  2. `api` drops the Exercise Catalog and Exercise Entry operations and every query on their tables.
  3. A migration drops `exercise_entries`, then `exercises`, at least **7 days** after step 2 is live.
- **Why step 3 cannot ride with step 2:** migrations run before the new `api` rolls out (ADR 0016), so the old pods would still be querying tables that no longer exist.
- **No export.** The logged Sets are not worth keeping. The 7 days are the time to change our mind; after the drop, the data lasts only as long as the 7 days of backups (ADR 0011).
- **One exception to ADR 0006's "within v1 only additive changes".** That rule protects clients we do not control, and `web` is the only client of these operations. They leave v1 without a `/api/v2`. The rule stands for everything else.
- **Old URLs are not redirected.** `/exercise` and `/profile/exercises` show Not Found. This ends ADR 0031's promise for Exercise URLs only; `/search` and `/dashboards` keep redirecting. History and Visuals ignore leftover `tab`, `id` and `name` parameters and open on Meals.
- **Language.** Entry, Exercise Entry, Session and Exercise Catalog leave the glossary. Food Entry keeps its name: renaming it would touch the API and the database for no gain.
- **Order.** The removal goes before the Meal Photos build, and its `web` step before any redesign, so both start from the simpler screens.

## Considered Options

- **Hide the screens, keep the API and tables.** Rejected: quick to reverse, but unused code would still need tests, patches and an owner. Git history is the way back.
- **Ship `/api/v2` without Exercise.** Rejected: two API versions running side by side to protect a client that does not exist.
- **Remove everything in one deploy.** Rejected: the rollout would break old `api` pods, and the one irreversible step would ship with the least time to notice a mistake.

## Consequences

- Bringing Exercise back means restoring code from git and starting with empty tables. The migration's downgrade recreates the tables, not the rows.
- A phone holding an old copy of `web` gets `404` on its Exercise screens after step 2, until it reloads.
- A restore from a backup taken before the drop brings the tables back; the migrations must then run forward again before the restored database matches the code.
- ADR 0002, 0006, 0008, 0012 (indexes), 0013, 0024, 0031, 0032, 0033, 0035 and 0044 describe Exercise as it was built. Their Exercise parts no longer apply once the matching step ships.
