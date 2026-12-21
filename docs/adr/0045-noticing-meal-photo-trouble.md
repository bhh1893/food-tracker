---
status: accepted
---

# Noticing Meal Photo trouble: one weekly pull check, `ops-status`, and no alerting stack in v1

Meal Photos add new ways to fail quietly: storage filling, a stuck orphan sweep, an `api` pod killed for memory, a dead Drive token. This decides how the owner notices each before a User does. Decided in [Noticing Meal Photo trouble before a User does](https://github.com/bhh1893/health-tracker/issues/319), on the map [Health Tracker v1: Meal Photos](https://github.com/bhh1893/health-tracker/issues/292). Builds on ADR 0036 to 0043 and amends ADR 0011, ADR 0039 and ADR 0043.

**Amended by ADR 0046:** Meal Photos moved to Google Drive, so there is no bucket and no host copy. The storage check reads the 50 GiB cap from Postgres, the host copy disk gate is gone, and the sweep doubles as the Drive token's heartbeat. The edits are inline below.

## Context

- No metrics or alerting stack exists (ADR 0027, ADR 0030). The only push channel is GitHub's failed-workflow email, and its one scheduled workflow, the public probe (ADR 0014), runs on GitHub's runners and cannot see Garage, CronJobs or pods.
- `backup-status` runs weekly on the dev VM, already uses `kubectl`, and sits beside Garage. ADR 0039 added the photo copy's age to it so "the weekly check stays one command".
- The slowest-to-notice harm is storage filling: about 40 days for one bad account at 1.3 GB a day, against the 50 GiB cap (ADR 0043, ADR 0046).
- The cluster has no metrics-server, so nothing records how close a pod runs to its memory limit. Kubernetes does keep the last termination reason (`OOMKilled`).

## Decision

**Pull only.** One weekly check, no alerting stack in v1. Revisit the first time a weekly check comes too late for something.

**`backup-status` becomes `ops-status`**, no alias. Each section prints its own line and the script exits 1 if any section fails. It keeps every check ADR 0011 gave it (the photo copy check from ADR 0039 is gone with the host copy, ADR 0046), and adds:

| Signal | `ops-status` |
| --- | --- |
| Meal Photo storage nearing its cap | Prints used / cap from `SELECT sum(bytes) FROM meal_photos` every run; fails above **25 GiB**, half the 50 GiB cap (ADR 0046). Half leaves about 19 days at the worst-case rate between weekly looks. |
| Orphan sweep failing or braked, or the Drive token dead | Fails if the latest Job failed (a brake trip exits non-zero, ADR 0039; a revoked or expired Drive token fails every run, ADR 0046), the CronJob is **suspended** (named as the cause, e.g. after an interrupted `restore-data`), or the last success is over **3 hours** old. |
| `api` killed for memory | Prints each `api` pod's restart count; fails if any pod's `lastState.terminated.reason` is `OOMKilled`. |

**Failed uploads:** `api` logs one warning line per photo `429`, `503` and `507`, with the User's `(issuer, sub)` and `CF-Connecting-IP`, shaped like ADR 0027's. Read when investigating; nothing counts them.

**Accepted blind spots for v1:**

- Counts and rates of failed uploads.
- `api` memory approaching 384Mi before it is killed. ADR 0043's build check is the measured margin; revisit if an OOM is ever seen.
- An `OOMKilled` hidden by a later restart for another reason: `lastState` keeps only the latest.

## Considered Options

- **Push alerts (Prometheus + Alertmanager, or a small ntfy server).** Would also cover the backups and tunnel signals ADR 0011 and ADR 0030 left without alerts. Rejected for v1: a new stateful service that needs its own "is the alerter alive?" check, for harms a weekly look already catches in time.
- **A growth-rate check on the bucket** (more than X GB since last week). Catches a bad account sooner. Rejected: it needs last week's number stored somewhere, and that state can go stale or missing. Printing used / quota every run shows the trend without it.
- **Keeping the name `backup-status` or adding a second script.** Rejected: a name that says less than the script does, or a second command to remember, breaks "one command".
- **metrics-server for memory headroom.** Rejected: it keeps no history, so it only helps while someone is watching.

## Consequences

- **Amends ADR 0011:** `backup-status` is renamed `ops-status`; runbooks change with it.
- **Amends ADR 0043:** closes "nothing warns before storage fills"; the first sign is now `ops-status` at 25 GiB, not a User's `507`.
- The owner's normal use reaches 25 GiB in about 3.5 years, after which `ops-status` fails until the cap is raised. That is intended.
- Freshness is only as good as the weekly habit.
- **Verify at build:**
  - With the line lowered below the current sum, `ops-status` fails on the storage section and prints used / cap.
  - A sweep run forced past its brake fails `ops-status`; suspending the CronJob fails it naming "suspended".
  - An `api` pod OOM-killed in a test (limit lowered) fails `ops-status`.
  - With the Drive token revoked, the next sweep run fails and `ops-status` fails on the sweep section.
  - A photo `503` and `507` each produce one warning line with `(issuer, sub)`.
