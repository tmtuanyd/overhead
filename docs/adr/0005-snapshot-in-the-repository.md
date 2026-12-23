# 5. Commit a dated snapshot of the data

**Status:** accepted

## Context

A visitor may arrive while CelesTrak is down or refusing the host's shared address. Tests need fixed data. CelesTrak should not be contacted by every developer, build and test run.

## Options

1. **No fallback, show an error.** Honest and useless.
2. **Keep the last good answer in the cache only.** Already done, for a day. It does not help on a first deployment or with tests.
3. **Commit a snapshot.**

## Decision

Option 3. `data/snapshot` holds CelesTrak's own CSV files, compressed and otherwise untouched, read by the same parser as live data, so the tests also exercise that path. Space-Track, the origin of the data, approves redistribution of these element sets with citation; the wording is quoted in [CREDITS.md](../../CREDITS.md).

It also holds the members of the smaller groups, such as weather satellites. They change rarely, so taking them from the snapshot saves five requests a refresh.

The interface always says when the snapshot is in use and how old it is, and warns separately when its age makes positions unreliable.

## Costs

- About 1 MB is added to the repository's history at each refresh.
- A satellite launched after the snapshot appears in its orbit but not in its group.

`npm run snapshot` refreshes it, within the same rules.

## Revisit when

Object storage is available, or the snapshot is refreshed more than a few times a year.
