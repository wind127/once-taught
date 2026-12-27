# Changelog

## [0.5.3](https://github.com/wind127/once-taught/releases/tag/v0.5.3) · 2026-12-26

- Updated the workspace layout, reuse feedback log, impact charts and README previews.

## 0.5.2 · 2026-12-12

- First prebuilt GitHub Release for the 0.5.1 fixes below. The earlier tag passed tests, then the release tool rejected the combination of repository and tag-note options. The workflow now reads the verified tag into a notes file. Application behavior and data formats are unchanged from 0.5.1.

## 0.5.1 · 2026-12-12

- **Review previously exported packs before sharing.** Earlier CLI exports with `--examples` could include excerpts from other projects' global methods. Re-export to a new filename. The CLI now includes examples only from the named workspace, or from standalone resources if no workspace is specified. The browser requires a single source project for examples.
- Preserve tags, domain order, multiline checks and ratings when editing an unrelated field. Detect changes to the subject of a method within a domain. Repeated observations after a merge prefer the active copy. Restoring a historical version respects concurrent edits.
- Correct per-domain recall for paired tasks. Each domain has 68 opportunities. Aggregate scores and frozen predictions are unchanged. CI now checks the published regression floors and replays both historical engines.
- Added [installation, backup and rollback instructions](docs/install.md) and a clean install test for the prebuilt package. Database schema 4 and pack formats v1 and v2 are unchanged. Stop older processes and update all clients together.

## 0.5.0 · 2026-12-12

- Compare drafts locally in **改稿提炼**, with `discover FILE.json`, or via the new MCP tool `discover_edits`. Suggestions contain predefined methods and checks. New discoveries require review and remain in their project. Try [an example](examples/edit.json).
- Compare similar methods, combine compatible checks, resolve conflicts and set inclusive expiration dates. Each decision is versioned and reversible. See [lifecycle rules](docs/lifecycle.md).
- Repeated correction marks can lower a method’s ranking in its own domain. The offline trial calculator can measure known-error recurrence independently from correction counts.
- Improved compound requests, source-to-output conversions and turn-wide opt-outs. A recognized request to skip history now covers the entire hook ticket, even after the assistant shortens its query.
- Added [1,410 benchmark cases and a 180-day simulation](docs/benchmark-v5.md), [120 independently written validation cases](docs/validation.md) and [64 new cross-model answers](docs/study.md). Frozen first passes remain available. The second unseen set missed precision, transfer and interference targets.
- The database remains at schema 4. Back up the entire data directory with older processes stopped. Restart connected assistants to refresh tools. Once you set expiration dates, use v0.5 or later on every connected host. Earlier binaries do not enforce expiry. Packs preserve reusable methods and omit dates, votes and private history.

## 0.4.0 · 2026-12-12

- Multi-output requests can draw on different methods within the three-result limit. Each recommendation shows the relevant task domain. A request to skip prior preferences takes precedence.
- **使用效果** shows deliveries, helpfulness and repeated corrections over 7 days, 14 days or the full history. Negative feedback can prompt a scope review. A method changes only when you edit, limit or pause it.
- Votes now affect the domain in which the method was used. One turn can have separate deliveries for the same method in different domains. Changing inferred applicability expires old feedback even if the method text stays the same.
- Added an [offline paired-trial calculator](docs/trial.md) and an [output evaluation](docs/ab.md) with 64 model responses, two blinded judging rounds and executable checks for eight functions. A failed voiceover prompted an audience check and a [separate retest](docs/recheck.md).
- Stop earlier versions and back up the entire data folder before upgrading. Schema 4 expires old tool tickets and links verifiable historical votes to their delivery records. Older entries with no domain stay uncategorized. Existing v1 and v2 resource packs are supported. Votes, trial counts and reviews stay local.

## 0.3.0 · 2026-12-12

- Added 15 bilingual task domains, literal custom aliases and per-resource acceptance criteria across the library, hooks, MCP, preview and portable packs. Try the [multi-task examples](examples/multitask.json).
- Split the handling of enduring preferences, individual choices and corrections to particular drafts. A detected opt-out or sensitive turn also blocks MCP observations for that turn.
- Added [repeatable evaluation](docs/evaluation.md) with 455 synthetic prompts, baseline and frozen first-pass comparisons, per-domain scores, 21 scenario checks and CI thresholds. Remaining errors include missed corrections containing quotes.
- v2 packs preserve task labels and checks. Legacy v1 packs remain readable and exports without the new fields stay on v1.
- Before upgrading, stop previous instances and back up the entire data directory. The first start migrates the database to schema 3, rebuilds search indexes and expires old tickets. Earlier resources, decisions, counts and history remain available. Use new delivery events for feedback because the validation digest now includes scope, domains and checks.

## 0.2.0 · 2026-12-12

First public release. Improvements over the local 0.1.0 prototype follow.

- A request to write about code now favors writing guidance. Visual suggestions distinguish product photography, portrait photography and illustration. More temporary, quoted and third-party statements are excluded from learning.
- A model can add evidence to a suggestion. An unrelated correction in the same turn cannot make the suggestion permanent.
- Teaching a method no longer counts as reusing it. Repeat tool lookups share one delivery and one vote per turn. The dashboard counts deliveries across the full log.
- Disconnect preserves user additions, comments and line endings in more configuration layouts. The installer still refuses conflicting settings.
- Repaired image previews recover in place. The mobile interface preserves import drafts, shows errors near the save action and returns to the list when the current selection disappears.
- The first run rebuilds the v1 search index and expires v1 tool tickets. Stop older instances before upgrading. Existing text, decisions, images and historical logs are retained, including any previous overcounts.

See [learning examples](docs/learning.md), [workspace setup](docs/connections.md) and [the contribution guide](CONTRIBUTING.md).
