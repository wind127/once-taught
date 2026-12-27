# Contributing to OnceTaught

For the v0.5 suite, run `npm run benchmark:check` and `npm run study`. A full clone supports `npm run benchmark:verify`, which adds an exact replay of both archived first passes to the same strict checks. Use synthetic excerpts for discovery tests and verify that neither version is stored. Keep a new blind set separate from any development fixtures.

Use Node.js 22.17+ and npm. Run `npm ci` followed by `npm test`. After the build, run `npm run test:ui` with a local Chrome or Edge installation. The browser test uses an isolated in-memory demo. `npm run format` applies Prettier to the source and tests.

Use synthetic inputs. Never attach real chat transcripts, database files, tokens, project paths, or identifiable examples. Test assistant integration with a disposable workspace and a separate `--home`. Do not point a test at your everyday assistants.

For a new learning rule include a positive case, a temporary exception, an unrelated task, a quoted instruction and a cross-project privacy check. Prefer short, explainable rules. Keep feedback distinct from delivery.

Run `npm run eval:check` and `npm run eval` before submitting. Use `npm run eval -- --split dev --details` for iteration. Keep the published fixtures and thresholds stable. Document any changes to the scoring protocol. For a new generalization claim, freeze the code and evaluate independently authored unseen cases. Keep the first results available alongside regression scores. See the [evaluation protocol](docs/evaluation.md).

Run `npm run ab` and `npm run ab:recheck` to verify the [output experiments](docs/ab.md) offline. Preserve the original responses, judgments and manifests. For intentional context changes, keep historical replay possible and document the regression experiment separately. The optional `npm run ab -- --strict` reports unmet quality goals even when all records validate.

For UI changes include desktop and phone checks. For protocol changes update the matching example and docs. Use a new version for incompatible resource pack changes and add a migration test.

Run `npm run test:package` before releasing. It builds a tarball, installs it with production dependencies in a temporary directory, exercises the installed CLI and checks the demo assets. It requires access to npm or a populated cache.

For maintainers, update `package.json`, the root entries in `package-lock.json`, the changelog and install examples. Verify the default branch run before pushing an annotated release tag matching the package version, for example `v0.5.3`. Tag notes become the public release notes. The release job runs only after the test matrix passes and attaches the tested tarball and SHA-256 checksum to GitHub Releases. It does not publish to npm.

To contribute, open a focused pull request describing the user problem, behavior change, tests and remaining limitations. By contributing, you agree to license your contribution under the project's MIT license.
