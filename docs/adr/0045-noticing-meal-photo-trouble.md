---
status: accepted
---

# Noticing Meal Photo trouble: one weekly pull check, `ops-status`, and no alerting stack in v1

Meal Photos add new ways to fail quietly: a filling bucket, a stuck orphan sweep, an `api` pod killed for memory, a full disk under the host copy. This decides how the owner notices each before a User does. Decided in [Noticing Meal Photo trouble before a User does](https://github.com/bhh1893/health-tracker/issues/319), on the map [Health Tracker v1: Meal Photos](https://github.com/bhh1893/health-tracker/issues/292). Builds on ADR 0036 to 0043 and amends ADR 0011, ADR 0039 and ADR 0043.

## Context

- No metrics or alerting stack exists (ADR 0027, ADR 0030). The only push channel is GitHub's failed-workflow email, and its one scheduled workflow, the public probe (ADR 0014), runs on GitHub's runners and cannot see Garage, CronJobs or pods.
- `backup-status` runs weekly on the dev VM, already uses `kubectl`, and sits beside Garage. ADR 0039 added the photo copy's age to it so "the weekly check stays one command".
- The slowest-to-notice harm is the bucket filling: about 15 days for one bad account at 1.3 GB a day, against a 20 GiB quota (ADR 0043).
- The cluster has no metrics-server, so nothing records how close a pod runs to its memory limit. Kubernetes does keep the last termination reason (`OOMKilled`).

## Decision

**Pull only.** One weekly check, no alerting stack in v1. Revisit the first time a weekly check comes too late for something.

**`backup-status` becomes `ops-status`**, no alias. Each section prints its own line and the script exits 1 if any section fails. It keeps every check ADR 0011 and ADR 0039 gave it, and adds:

| Signal | `ops-status` |
| --- | --- |
| `meal-photos` nearing its quota | Prints used / quota from `garage bucket info` every run; fails above **10 GiB** used. Half the quota leaves at least 9.1 GB, a week at the worst-case rate, between weekly looks. |
| Orphan sweep failing or braked | Fails if the latest Job failed (a brake trip exits non-zero, ADR 0039), the CronJob is **suspended** (named as the cause, e.g. after an interrupted `restore-data`), or the last success is over **3 hours** old. |
| `api` killed for memory | Prints each `api` pod's restart count; fails if any pod's `lastState.terminated.reason` is `OOMKilled`. |

**Host copy disk:** the hourly host copy task checks free space on the PC and does not touch `photo-copy-ok` below **35 GB** free (the 31 GB budget of ADR 0043 plus margin), logging why. The existing 36-hour staleness check then fails `ops-status`. No separate PC-side check.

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
- **Amends ADR 0039:** the host copy task gates `photo-copy-ok` on 35 GB free.
- **Amends ADR 0043:** closes "nothing warns before the bucket fills"; the first sign is now `ops-status` at 10 GiB, not a User's `507`.
- The owner's normal use reaches 10 GiB in about 18 months, after which `ops-status` fails until the volume grows or the quota is raised. That is intended.
- Freshness is only as good as the weekly habit.
- **Verify at build:**
  - With a test bucket holding more than the line (or the line lowered), `ops-status` fails on the bucket section and prints used / quota.
  - A sweep run forced past its brake fails `ops-status`; suspending the CronJob fails it naming "suspended".
  - An `api` pod OOM-killed in a test (limit lowered) fails `ops-status`.
  - The host task run with the free-space threshold above the actual free space leaves `photo-copy-ok` untouched and logs why.
  - A photo `503` and `507` each produce one warning line with `(issuer, sub)`.
