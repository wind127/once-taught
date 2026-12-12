# OnceTaught

[简体中文](README.zh-CN.md) · [What changed](CHANGELOG.md) · [CI](https://github.com/wind127/once-taught/actions/workflows/ci.yml) · MIT

**Teach one assistant a better way to do something. Use it again in the other.**

You ask for softer side light and more space for a headline on a coffee poster. Next week you ask a different assistant for a teapot poster. OnceTaught offers the lighting and layout guidance, leaving the coffee and the original work behind.

![OnceTaught showing a choice between two product photographs](docs/preview.png)

## Try it offline

With Node.js 22.17+ and npm, run these commands in the repository root. Installation needs access to the npm registry. The running demo uses no network services or model keys.

~~~sh
git clone https://github.com/wind127/once-taught.git
cd once-taught
npm ci
npm run build
npm run demo
~~~

If you downloaded a ZIP, extract it and start at the `npm ci` step. Open [the demo](http://127.0.0.1:4273). The current interface is in Simplified Chinese. Choose **试试自动复用 → 双助手演示 → 运行演示**. Edit the first request, then check which guidance reaches the second assistant. This runs the local learning and retrieval code with simulated turns. Restarting the demo resets it.

## Use your own library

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

- Explicit long-term preferences can be used immediately. The same correction in two independent sessions activates a rule. One-off requests are skipped. A choice alone stays pending.
- The local matcher uses short Chinese and English patterns, SQLite FTS5 and task tags. It may miss paraphrases or subtle exceptions. An assistant that can see both versions can contribute observations through MCP. OnceTaught has no separate vision or generation model.
- The hook supplies up to three matching methods per turn. Current instructions take priority. Delivery and positive user feedback are counted separately.
- Teaching a method does not count as reusing it. Fetching it repeatedly in the same turn counts once. Your own evaluation can change that turn’s vote.
- Review prompts, methods, lessons, aesthetic preferences, habits, workflows and examples. Compare revisions, use `{{subject}}` in templates, revert edits, and disable rules.
- [Import a sample](examples/writing.json) or move selected resources between machines using [JSON or Markdown](docs/format.md). Imports start pending. Text examples are opt-in. Photos and local paths stay out of the pack.

## Privacy and limits

The default data directory is `~/.once-taught`. Override it with `ONCE_TAUGHT_HOME` or `--home` consistently. No telemetry or chat-history scan. The local database, revisions and copied media are **not encrypted**. Redaction is best effort. Do not include secrets. Personal preferences can travel between enabled projects. Project examples remain scoped. Any guidance supplied to an assistant is subject to that assistant’s model and data policies.

The local UI binds to loopback and is intended for a trusted single-user device. Do not expose the port. Check absolute paths in project settings before committing them. A failed hook should let your original task continue. An assistant may skip a tool or decline to follow a preference.

## Development

- `npm test` builds the application, then runs isolated storage, learning, HTTP, adapter, hook and MCP tests.
- `npm run test:ui` drives a local browser after building. It defaults to Edge on Windows and Chrome elsewhere. Override with `OT_BROWSER`.
- See [architecture](docs/architecture.md), [learning rules](docs/learning.md), [MCP](docs/mcp.md) and [contributing](CONTRIBUTING.md).

[MIT license](LICENSE). The demo photos are AI-generated illustrations of a fictional preference. Your library stays yours.
