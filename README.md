# apps-and-tools

A personal collection of custom, random productivity apps and tools. Some are tiny
scripts, some are full apps. They don't all fit into neat categories, so each
lives in its own folder under `apps/` and is described with **tags** rather than
sorted into category folders.

## Repository layout

```
apps-and-tools/
├── apps/                  # One folder per app/tool, each self-contained
│   └── <app-name>/
│       └── README.md      # What it is, how to run it, status, tags
├── shared/                # Code or assets reused across more than one app
├── templates/
│   └── app-template/      # Starter README to copy for a new app
├── docs/
│   ├── framework/         # Scrum framework guides and agent rules
│   ├── upgrades/          # Guides for major framework upgrades
│   ├── roles.md           # Roles a project can have
│   ├── team-template.md   # Blank team charter
│   ├── ui-guidelines.md   # UI rules and checklist for every app screen
│   └── team.md            # Team charter for this repo
├── tools/
│   └── framework.py       # Commands the framework's skills and workflows use
├── tests/                 # Tests for tools/framework.py
├── .claude/
│   ├── settings.json      # Claude Code plugins enabled for this repo (pstack)
│   └── skills/            # Scrum skills, such as /standup and /sprint-planning
├── .github/workflows/     # Pages deploy, app tests and the framework's workflows
├── .framework.yml         # Scrum framework settings
├── LICENSE                # MIT
├── CLAUDE.md              # Instructions for Claude when working in this repo
└── README.md              # This file: the index of everything
```

## Apps

| App | Description | Status | Tags | Stack |
|-----|-------------|--------|------|-------|
| [baking-calculator](apps/baking-calculator/) | Offline phone PWA for scaling bread recipes, blending flour protein and logging bakes | 🚧 in progress | `web` `cooking` | HTML, JS modules, IndexedDB, service worker |
| [pickleball-planner](apps/pickleball-planner/) | Phone app for pickleball groups to vote on times, RSVP, split court costs and run the rounds | ✅ working | `web` `sports` | HTML, JS modules, Cloudflare Workers, D1 |
| [share-expenses](apps/share-expenses/) | Phone app for a group to track and split shared costs, in any currency | 🚧 in progress | `web` `finance` | HTML, JS modules, Cloudflare Workers, D1 |

**Status key:** 💡 idea · 🚧 in progress · ✅ working · 🗄️ archived

## Live apps

Pushing to `main` publishes the `apps/` folder to GitHub Pages. Each app is at
`https://dataannie.github.io/apps-and-tools/<app-name>/`.

Apps with a `wrangler.jsonc` run on Cloudflare instead, and Pages leaves them out. Each one's
README has its setup steps.

## Ideas backlog

App ideas waiting to be built are [open issues with the `idea` label](https://github.com/dataannie/apps-and-tools/issues?q=is%3Aissue+is%3Aopen+label%3Aidea).

To add one, create an issue with the type Epic and the `idea` label. Use the idea's name as the
title and describe it in a line or two.

## Claude Code plugins

[pstack](https://github.com/cursor/plugins/tree/main/pstack) is enabled for this repo via
`.claude/settings.json`, so any Claude Code session opened here offers to install it.
Its commands are prefixed, e.g. `/pstack:poteto-mode`, `/pstack:how`, `/pstack:unslop`.
Run `/pstack:setup-pstack` once per machine to choose models.

## Adding a new app

1. Pick a short, lowercase, hyphenated name (e.g. `meeting-timer`).
2. Copy the template: `cp -r templates/app-template apps/<app-name>`
3. Fill in `apps/<app-name>/README.md` and build the app inside that folder.
4. Add a row to the **Apps** table above (keep it alphabetical).
5. If the app came from the ideas backlog, remove the `idea` label from its Epic.

Or just ask Claude to do it. `CLAUDE.md` tells it to follow these steps.

## Licence

MIT. See [`LICENSE`](LICENSE).
