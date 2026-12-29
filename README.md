# OnceTaught

**English** · [简体中文](README.zh-CN.md) · [Quick start](#one-click-setup-prompt) · [Try the demo](#try-it-offline) · [Connect your assistants](#use-your-own-library) · [Evaluation](#evaluation)

**“Leave the right side clear for the headline.” Tell Codex once. Reuse it in Claude Code.**

If you switch AI assistants between drafts, save the correction, a good example and the projects it applies to in one local library. OnceTaught finds the rule again when a similar request comes up.

[![The local library keeps the original coffee poster beside the approved version, with the cup moved left to leave room for a headline. Click to see the rule applied to a tea poster.](docs/preview.png)](docs/poster-handoff.png)

Compare the full-size AI-generated [first draft](web/public/coffee-before.png) and [approved layout](web/public/coffee-after.png). [See the same rule reach Claude Code](docs/poster-handoff.png) when the demo changes the brief from coffee to **tea**.

<a id="one-click-setup-prompt"></a>

## Quick start

Paste into a local coding assistant. No model key or connection to Codex or Claude Code is required to start.

```text
Install https://github.com/wind127/once-taught locally, preserve my library and return its URL after checking that it opens.
```

### Personal setup

Use a stable installation folder and the existing private library (`ONCE_TAUGHT_HOME`, otherwise `~/.once-taught`). For a fresh install, use Git, Node.js 22.17+ and npm. Keep local edits when reusing a checkout.

```sh
git clone https://github.com/wind127/once-taught.git
cd once-taught
npm ci
npm run build
npm start
```

Verify the [personal library](http://127.0.0.1:4272) opens and preserves resources after a restart. Only save a real correction the user approves. Return the URL, data path and restart command. Stop with `Ctrl+C` and run `npm start` in the same folder next time.

## Try it offline

**Language in source builds.** Select **English** in the toolbar or in a dialog. Use **Import → Conversation excerpt → Extract rules → Import for review**, read the rule and choose **Enable**. Check a matching task under **Try reuse → Preview matches**. Switching keeps your drafts and original rules. Sample text and some other panels remain Chinese. The prebuilt 0.5.3 package predates this option.

**Optional demo.** After building, run `npm run demo` and open [the separate demo library](http://127.0.0.1:4273). In the Chinese UI, choose **试试自动复用 → 双助手演示 → 绘图 → 运行演示**. Look for the rule about leaving the right side clear. The simulation uses the real matcher without a model. Restarting resets its in-memory samples.

<details>
<summary>Use the prebuilt release instead</summary>

Download the tarball and `SHA256SUMS` from [GitHub Releases](https://github.com/wind127/once-taught/releases/latest), [verify the checksum](docs/install.md), then run these commands in a fresh directory containing the tarball.

~~~sh
npm install --prefix . --ignore-scripts ./once-taught-0.5.3.tgz
npx --no-install once-taught serve
~~~

**Using the tarball?** In the installation folder, use `npx --no-install once-taught serve` for `npm start` and `npx --no-install once-taught serve --demo` for `npm run demo`. For any `node dist/cli.js` command below, use `npx --no-install once-taught` instead. Development and evaluation require the source tree.

To preview the meeting example in a second terminal, run this from that same installation folder. The bundled [sample edit](examples/edit.json) adds an owner and a deadline to a follow-up item.

~~~sh
npx --no-install once-taught discover node_modules/once-taught/examples/edit.json
~~~

Look for `"code": "owner"` in the result. The suggestion asks who is responsible and when the item is due.

</details>

<details>
<summary>See examples for coding, meetings, video editing and other tasks</summary>

Tell Codex to reproduce bugs with a failing test before fixing them. Next week, when you open another bug in Claude Code, OnceTaught can supply that method along with your review criteria. For example, ask for the same test result before and after the fix.

| Task | Reusable method | A check you can verify |
| --- | --- | --- |
| Analysis and spreadsheets | Decide whether each row represents an order or a line item | The summary identifies the deduplication key |
| Meetings | Separate decisions from proposals | Open questions have an owner or an explicit gap |
| Audio and video | Anchor editing suggestions to the source material | Each change includes timecodes |
| Teaching | Let learners attempt a problem before giving hints | The final exercise uses a different setting |
| Photography | Use soft side light and space for a headline | The headline area stays clear when the subject changes |

The matcher recognizes [15 task domains](docs/learning.md) in English and Chinese. Define your own with “From now on, for [Field Notes], preserve the original timestamps.” Mention “field notes” in a later request or add aliases in the editor. [Seven sample workflows](examples/multitask.json) are ready to import.

</details>

## Use your own library

<details>
<summary>Connect only approved projects and check that each hook works</summary>

1. For automatic reuse, confirm only missing details about the trusted workspace and chosen assistants. Follow [connection steps](#use-your-own-library) for those assistants only. Preserve existing hooks and MCP settings. A hook reads submitted prompts and suggestions can reach the assistant’s model. Skip unapproved projects.
2. Check that `doctor` reports both `configured` and `registered` as `true`. Restart the assistant and review its permissions. Report any remaining approval separately from library readiness.

</details>

Run `npm start` and open [the private library](http://127.0.0.1:4272). The browser is for reviewing and curating resources. Hooks and MCP work even when the browser and server are closed.

To opt in, replace `../studio` with a trusted workspace. Each command changes settings in that project only. Review the [exact files and compatibility notes](docs/connections.md) before connecting. Use a narrow workspace since child folders are included.

~~~sh
node dist/cli.js connect codex --workspace "../studio"
node dist/cli.js connect claude --workspace "../studio"
node dist/cli.js doctor codex --workspace "../studio"
node dist/cli.js doctor claude --workspace "../studio"
~~~

Restart each assistant and review hook and MCP permissions. Try “From now on, start product descriptions with a concrete event.” In a new session with the other assistant, request a product description and provide an event. Review the suggestions under **复用记录**. To stop, run the same commands with `disconnect` in place of `connect` and restart the assistants. Saved resources stay local.

## What gets learned

![Choose which changes to keep from a before-and-after comparison of a sample notice](docs/discovery.png)

Try **改稿提炼 → 填入示例 → 提炼经验** in the demo. Select the changes you want and click **存入待确认**. Activate a candidate after you review it. The comparison saves only suggested methods and checks from a fixed catalog. The excerpts stay out of the database.

From the **source checkout**, try the [meeting edit](examples/edit.json) with `node dist/cli.js discover examples/edit.json`. With the tarball, use the bundled example command under “Use the prebuilt release instead” above. Both return `"code": "owner"`.

The comparison recognizes changes such as a new deadline and owner, numbered steps, timecodes and test assertions. It needs two related text excerpts. A connected assistant can supply them with `discover_edits`. Availability depends on which versions the host can see. [Review similar methods, choose between conflicts or set an end date](docs/lifecycle.md). An expired rule stays in your library and stops appearing in suggestions.

- Explicit long-term preferences can be used immediately. The same correction in two independent sessions activates a rule. One-off requests are skipped. A choice alone stays pending.
- The local matcher uses short Chinese and English patterns, SQLite FTS5 and task tags. It may miss paraphrases or subtle exceptions. An assistant that can see both versions can contribute observations through MCP. OnceTaught has no separate vision or generation model.
- Ask for both a slide deck and a spreadsheet. The hook tries to cover each requested output within a three-method budget. Current instructions take priority.
- Teaching a method does not count as reusing it. Repeated lookups of the same version within a turn count once per domain. Votes for spreadsheets can change the ranking for spreadsheets without penalizing presentations.
- Review prompts, methods, lessons, aesthetic preferences, habits, workflows and examples. Compare revisions, use `{{subject}}` in templates, revert edits, and disable rules.
- [Import a sample](examples/writing.json) or move selected resources between machines using [JSON or Markdown](docs/format.md). Imports start pending. Text examples are opt-in. Photos and local paths stay out of the pack.

## See what worked

In **复用记录**, mark whether a method helped and whether you had to repeat a correction. An unanswered question stays unknown. Open **使用效果** for the last 7 days, 14 days or all time. If the same method helps with one task and keeps failing in another, review its scope or pause it.

![Local feedback by task domain with suggestions for review using synthetic data](docs/impact.png)

Before upgrading, stop old processes and back up the whole data directory. Version 0.5 keeps the v0.4 database format. Earlier versions upgrade to schema 4. Update every connected client because v0.4 can still deliver expired resources. Check any packs exported with `--examples` before v0.5.1 for excerpts from other projects before sharing. See the [upgrade notes](docs/install.md).

## Privacy and limits

The default data directory is `~/.once-taught`. Override it with `ONCE_TAUGHT_HOME` or `--home` consistently. No telemetry or chat-history scan. The local database, revisions and copied media are **not encrypted**. Redaction is best effort. Do not include secrets. Personal preferences can travel between enabled projects. Project examples remain scoped. Any guidance supplied to an assistant is subject to that assistant’s model and data policies.

The local UI binds to loopback and is intended for a trusted single-user device. Do not expose the port. Check absolute paths in project settings before committing them. A failed hook should let your original task continue. An assistant may skip a tool or decline to follow a preference.

## Evaluation

**v0.5 added 1,530 synthetic cases.** On a second, independently authored set of 120 unseen prompts, retrieval precision was **79.8%** and 91 prompts had exactly the right domains. After tuning, 119/120 matched on those same prompts. The first score is the better guide to generalization. See [validation](docs/validation.md), [the 1,410-case benchmark and 180-day simulation](docs/benchmark-v5.md) and [the cross-model study](docs/study.md).

Two models each won 10 of 14 paired comparisons with guidance derived from revisions. The same eight tasks improved for both. Both preserved objective requirements, while only one reached the 90% preference target. Feedback was simulated and actual user rework is still unmeasured.

Run `npm run benchmark:check` and `npm run study` to recompute results locally. A full clone also supports `npm run benchmark:verify` to replay both historical engines and enforce the same regression checks. No API keys are required.

<details>
<summary>Earlier comparisons</summary>

**Do the outputs improve?** For 32 synthetic prompts across 12 domains, the same model produced answers with and without retrieved preferences. In two label-blind judging rounds, the assisted answer won 24 of 27 applicable pairs, tied twice and lost once. The other five prompts tested irrelevant or explicitly declined guidance. Preference checks rose from 20% to 100%, while objective requirements fell from 108/108 to 106/108. One voiceover put an essential fact only in a production cue. Read [the answers and judgments](docs/outcome-cases.md) and [the separate follow-up](docs/recheck.md).

Run `npm run ab` and `npm run ab:recheck` to replay retrieval and recompute the [model scores](docs/outcomes.md) offline. Judges and generators share a model family. These scores cover scripts and other written deliverables. Actual user rework is unmeasured. A [local paired trial](docs/trial.md) and `node dist/cli.js trial examples/trial.json` are available to measure it.

**Is the right guidance selected?** Run `npm run eval` after installing dependencies. Four suites contain 455 distinct synthetic inputs and 21 scenario checks. On the final unseen set, the top suggestion was relevant for 49 of 51 positive queries. Learning decisions were correct for 46 of 62 turns. The matcher missed many one-off critiques. After fixes, the same set scored 51/51 and 56/62.

See the [baseline, first blind scores and regression results](docs/benchmark.md) and [evaluation protocol](docs/evaluation.md). With a full Git clone, `npm run eval:report` reproduces the comparison using pinned historical engines.

</details>

## Development

- `npm test` builds the application, then runs isolated storage, learning, HTTP, adapter, hook and MCP tests.
- `npm run test:ui` drives a local browser after building. It defaults to Edge on Windows and Chrome elsewhere. Override with `OT_BROWSER`.
- See [architecture](docs/architecture.md), [learning rules](docs/learning.md), [MCP](docs/mcp.md) and [contributing](CONTRIBUTING.md).

[Changelog](CHANGELOG.md) · [CI](https://github.com/wind127/once-taught/actions/workflows/ci.yml) · [MIT license](LICENSE)

![privacy](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square) ![stack](https://img.shields.io/badge/stack-TypeScript%20%7C%20MCP-3265bc?style=flat-square) [![release](https://img.shields.io/badge/release-v0.5.3-2b7a4b?style=flat-square)](https://github.com/wind127/once-taught/releases/tag/v0.5.3) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE) [![CI](https://github.com/wind127/once-taught/actions/workflows/ci.yml/badge.svg)](https://github.com/wind127/once-taught/actions/workflows/ci.yml)
