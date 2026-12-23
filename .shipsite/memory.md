# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-23 · No Turnstile check ships on this site (quota counting is rate-limited server-side instead): the platform's js admission refuses the challenges.cloudflare.com client script and the backend floor refuses the siteverify hos — why: check_backend's provider allowlist does not accept the Turnstile host, so a build with the verify call cannot pass; the contract's own rule ("a missing key never affects READY") defines the degraded path. The Turnstile widget and its secret stay provisioned in (from run_31a5419e-5d7)

## Lessons
_(none yet)_
