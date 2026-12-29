# CLAUDE.md

@docs/framework/agent-rules.md

## Project rules

Rules for this repo only go below. Framework upgrades never change this file.

### Code

This section replaces the framework's Code section. Apps are not Python by default. Each app lives in `apps/<app-name>/` and uses its own stack. Run an app's tests with that app's own test command, for example `npm test` in `apps/baking-calculator/`. Commit messages follow the framework's conventional commit format with the Task number, for example `feat: add reset icon (#42)`.

Work that comes up after a story's first pull request has merged goes in a new
User Story or Bug, grouped into one pull request where possible. Ask Annie before
adding a story to a closed Feature.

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
- Unbuilt app ideas are Epics with the `idea` label, not empty app folders.

## Keeping the README up to date (required)

The root `README.md` is the index of the whole repo. **Whenever you add, rename,
remove, or materially change an app, update `README.md` in the same change:**

1. Add/update its row in the **Apps** table, kept in alphabetical order:
   `| [app-name](apps/app-name/) | one-line description | status | tags | stack |`
2. Use the status key: 💡 idea · 🚧 in progress · ✅ working · 🗄️ archived.
3. Tags are short lowercase backticked words (`cli`, `web`, `automation`,
   `finance`, `writing`, ...). Reuse existing tags before inventing new ones.
4. If the repo layout changes, update the **Repository layout** tree too.

## App ideas

When the user shares an idea for a new app without asking for it to be built,
create an Epic with the `idea` label. Sharing the idea is the approval for that
Epic. Search for an existing issue first. The title is the idea's name, and the
body is a short description with suggested tags. Don't add Features, Stories or
Tasks until the user asks to plan or build it.

When an idea is built, remove the `idea` label, plan the work under the same
Epic and add the app to the README table.

An idea for an existing app is a User Story under that app's Feature.

## Per-app README

Keep each app's `README.md` accurate: status, tags, stack, how to run it, and any
configuration. The status and tags there must match the root README row.

## UI guidelines

When you create or change any app screen, follow `docs/ui-guidelines.md` and
run its "Before shipping" list. An app keeps its own colours, fonts and size
values in its own folder.

- Keep screens compact and uncluttered. Leave out cards, labels and icons the
  screen works without.
- Match how the app already does the same thing: position, size, colour and
  wording. Make a change everywhere the same control appears, including full
  screen and each type of user's view.
- Use soft, colourblind-friendly colours that still stand out. When a new colour
  is needed, show two or three options in the mockup.
- Each field opens the right keyboard. The keyboard's Next or tick moves to the
  next field, and the last one saves or continues.
- Text size and styling stay the same between the steps of one flow.
- Popups and sheets close when the background is tapped.
- Collapsible sections show their default state in the mockup.

## Speed and data

- Respond to every tap straight away. Show what the app already has, then update
  it. If there's nothing to show yet, show a loading indicator.
- Load a screen in as few trips to the server and database as possible. Combine
  reads, and never run one query per row.
- Read only the rows the screen needs, and index the columns used to find them.
- Store each fact once. Keep a copy only when it must not change later, such as
  the price at the time of a session, and note why.
- Have the database refuse data that doesn't belong, such as rows that mix two
  groups.
- Don't drop or rebuild a table that others link to, because the linked rows can
  be deleted with it.
- Before asking Annie to test, load each changed screen with about six months of
  sample data. Report the trips and rows read, and check they fit the hosting
  plan's free limits.

## Conventions

- Never commit secrets. Use `.env` files (gitignored) and document required
  variables with a `.env.example`.
- Prefer zero-build or minimal-setup options (a single HTML file, a single Python
  script) unless the app clearly needs more.
- Include clear "How to run" steps so any app can be picked up months later.
