# Changelog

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
