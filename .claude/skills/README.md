# Claude Code skills

These skills are copied unchanged from [Jeffallan/claude-skills](https://github.com/Jeffallan/claude-skills)
(commit `06f89ec`, `plugin/skills/`), MIT License, see `LICENSE-claude-skills`.
Some reference files are themselves adapted from obra/superpowers (MIT), as noted inside them.

| Skill | Why it is here |
|-------|----------------|
| `javascript-pro` | The app is plain JavaScript (Electron main + canvas renderer): async patterns, browser APIs, Node APIs, performance and memory |
| `debugging-wizard` | Reproduce, isolate and fix bugs (pen lag, rendering, saving) one hypothesis at a time |
| `test-master` | Plan and write tests, avoid testing anti-patterns |
| `playwright-expert` | Drive the app in a browser/Electron for E2E checks and screenshots |
| `code-reviewer` | Structured review before merging a change |

## Project rules win

These skills are generic. Where they conflict with how BAM Board is built, follow the project:

- `main.js` and `preload.js` are CommonJS and the renderer uses plain `<script>` files. Do not convert them to ESM or TypeScript because a skill says "ESM only".
- There is no Jest setup; add a test framework only when a change needs it, not to hit a coverage number.
- Pen latency is the top priority. Measure before and after any change to drawing code.
