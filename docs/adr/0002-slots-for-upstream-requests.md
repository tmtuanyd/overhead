# 2. Decide upstream requests by two-hour slots

**Status:** accepted

## Context

CelesTrak is free and run on one person's budget. It updates every two hours, answers 403 to a second download of the same data, asks software to stop after any response other than 200, and firewalls clients that do not. A serverless site has many short-lived instances that know nothing of each other, all likely to ask at once.

## Options

1. **`fetch` with `revalidate`.** The least code. But an error is not cached, so every visitor during an outage causes another request, which is exactly what gets a client blocked. Its entries are also limited to 2 MB, and the CSV is 2.5 MB.
2. **A scheduled job that writes to storage.** The cleanest separation. It needs a scheduler and a store, which this project promised to do without.
3. **Record what happened in each two-hour slot** in the shared data cache, failures included, and derive permission to ask from the record.

## Decision

Option 3, in [elements-service.ts](../../src/server/elements-service.ts):

- A slot is used at most once. A failure uses it up.
- A slot is skipped if the one before it was used. Without this rule, a request at 13:59 and another at 14:01 would both be allowed. With it, two requests are always at least two hours apart.
- Old slots are the store of last good data. Looking one up can never cause a download, because only the current slot may reach the network.

The service is given its cache, clock and downloader, so tests run two simulated days of traffic in milliseconds.

The cache is `unstable_cache`. The newer `use cache` keeps entries in memory by default, and its key can change with a deployment, so each release could cost CelesTrak a download. Entries are gzipped to stay under 2 MB: about 1.1 MB now.

## Costs

- With steady traffic, data is refreshed every four hours, not two. The elements behind it change two or three times a day.
- A failure waits up to four hours for another try. Visitors see older data, clearly dated.
- The data cache has no lock between instances. Two that find an unused slot in the same second can both ask. The second would get a 403 and fall back; its record could replace the good one for that slot. Rare, harmless to the visitor, and it corrects itself at the next slot.
- `unstable_cache` may be replaced in a later Next.js. It is used in one file, behind a one-function interface.

## Revisit when

The catalogue nears 30,000 objects, where a packed entry would reach 2 MB, or the site needs data fresher than four hours. Then option 2.
