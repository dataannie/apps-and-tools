# CLAUDE.md

@docs/framework/agent-rules.md

## Project rules

Rules for this repo only go below. Framework upgrades never change this file.

### Code

This section replaces the framework's Code section. Apps are not Python by default. Each app lives in `apps/<app-name>/` and uses its own stack. Run an app's tests with that app's own test command, for example `npm test` in `apps/baking-calculator/`. Commit messages follow the framework's conventional commit format with the Task number, for example `feat: add reset icon (#42)`.

Guidance for Claude when working in this repository.

## What this repo is

A personal grab-bag of small, custom productivity apps and tools. Apps are
unrelated to each other, use whatever stack suits them, and are often quick
"vibe coded" builds. Favour simple, working, easy-to-run solutions over
heavy architecture.

## Structure rules

- **Every app lives in its own folder: `apps/<app-name>/`.** Names are lowercase
  and hyphenated (e.g. `apps/habit-tracker/`).
- **Do not create category folders** (e.g. `apps/finance/...`). Apps are grouped by
  tags in the README index instead, since many won't fit one bucket.
- Each app is **self-contained**: its own dependencies (`package.json`,
  `requirements.txt`, etc.), its own `README.md`, and no imports from other apps.
- Code genuinely reused by two or more apps goes in `shared/`. Don't put
  something there speculatively.
- New app READMEs start from `templates/app-template/README.md`.
- Unbuilt ideas go in `ideas/IDEAS.md`, not as empty app folders.

## Keeping the README up to date (required)

The root `README.md` is the index of the whole repo. **Whenever you add, rename,
remove, or materially change an app, update `README.md` in the same change:**

1. Add/update its row in the **Apps** table, kept in alphabetical order:
   `| [app-name](apps/app-name/) | one-line description | status | tags | stack |`
2. Use the status key: 💡 idea · 🚧 in progress · ✅ working · 🗄️ archived.
3. Tags are short lowercase backticked words (`cli`, `web`, `automation`,
   `finance`, `writing`, ...). Reuse existing tags before inventing new ones.
4. Remove the `_None yet_` placeholder row once the first app exists.
5. If the repo layout changes, update the **Repository layout** tree too.

When the user shares a new idea without asking for it to be built, add it to
`ideas/IDEAS.md` using the format in that file. When an idea is built, remove it
from `IDEAS.md` and add it to the README table.

## Per-app README

Keep each app's `README.md` accurate: status, tags, stack, how to run it, and any
configuration. The status and tags there must match the root README row.

## Conventions

- Never commit secrets. Use `.env` files (gitignored) and document required
  variables with a `.env.example`.
- Prefer zero-build or minimal-setup options (a single HTML file, a single Python
  script) unless the app clearly needs more.
- Include clear "How to run" steps so any app can be picked up months later.
- Commit messages: short imperative summary, e.g. `Add pomodoro-timer app`.
