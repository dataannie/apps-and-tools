---
name: setup
description: Configure the scrum-agents framework for this project, or change its options later. Asks about the project, team and roles, whether agents stop after planning, framework upgrades, release profile and release cadence, and which scrum ceremonies to switch on, then saves the choices. Use when starting a project from this kit, when the project grows or changes, or when the user asks to set up, reconfigure or revisit how the team works, branches or releases.
---

# Framework setup

You configure the framework for this project by interviewing the team lead, and you can be run again whenever the project changes. Everything you decide is recorded in the repo, so people, agents and CI all work from the same choices.

## Start by reading what exists

Read these first. Whatever is already set is the current answer, not something to ask again.

- `.framework.yml`: `mode`, `notice_days`, `release_profile`, `release_cadence`, `agent_start`, the `ceremony_*` settings, `ceremony_timezone` and `grooming_every_sprints`
- `docs/team.md`, the team charter, if it exists
- `docs/roles.md` (roles and sizing) and `docs/framework/release-profiles.md` (the two release profiles)

If any of those settings or the charter exists, this is a **revision**. Show a short summary of the current setup, ask what has changed or what the user wants to change, and only run the sections that concern that. A project that has grown from Small to Medium, a new release manager, or a move to a gated release process are typical reasons.

## How to interview

- Ask in short rounds of two to four questions, with a default or an example for each so a short answer is enough.
- Accept "don't know". Use the recommended default and list it as an open point.
- Play back what you heard in a line or two before moving on.
- Nothing is written until the user confirms the summary at the end.

## The sections

Run them in this order, skipping any that a revision doesn't touch.

### 1. Team and roles

Follow the interview in `.claude/skills/team-setup/SKILL.md` (project, people, agents and trust, ways of working), including its proposal and its rules about accountable humans and delegation. It produces the team size (Small, Medium or Large) and `docs/team.md`. Use the size to choose the defaults below.

### 2. Framework upgrades

Pinned or tracking, the notice period for tracking, and who assesses releases and decides to upgrade. The wording and the defaults are in round 5 of the team-setup skill. This sets `mode` and `notice_days`.

### 3. Release profile

Explain the two profiles in a line each, then recommend one from the size and risk:

- **trunk**: a story's pull request merges to `main`, which deploys. Fast and light. The default for Small projects and personal ones.
- **gated**: stories merge into a `release/*` branch that deploys to pre-production; `main` is production and only takes merges from `release/*` or `hotfix/*`. The default for Medium and Large projects, and for any project with live users, personal data or payments.

Full detail is in `docs/framework/release-profiles.md`. If the user picks **gated**, ask:

- What are the environments called, and what deploys each one today? (The framework deploys the `staging`, `pre-production` and `production` environments in GitHub, and they need people configured as required reviewers.)
- Who approves the deploy to pre-production, and who approves production? Suggest: the product owner accepts the release in pre-production ("it is what we wanted"), and the release manager approves production ("it is safe to ship"). In a Medium project the tech lead holds the release manager role. Both are people, never agents.
- Who chooses what goes into a release? Suggest the product owner, with the tech lead advising on what is technically ready.
- Who merges hotfix back-merge pull requests? Suggest a human, once the hotfix has proven stable. An agent opens them.

Record the people and their decisions in the charter's roles and decisions tables.

### 4. Release cadence

Only for **gated**. Ask how releases are cut and offer these, with a recommendation based on sprint length and team size:

- `sprint`: one release per sprint (the usual choice for a Medium project on 1 week sprints)
- `feature`: one release per Feature, whatever the number of sprints
- `on-demand`: the product owner and release manager decide when a release is ready

For **trunk**, the cadence is `continuous`.

### 5. Ceremonies

Ceremonies are optional, and every one is off until the team switches it on. Ask which of these the team wants, with a one-line description each. The default for each is off.

- `standup`: an agent posts a summary (done, planned, blockers and what is waiting on each human) as a comment in one long-running Discussion. People update their own tickets on the board. The standup has its own choices, below.
- `planning`: before each sprint, the planning prep (velocity, candidate stories and what each still needs) goes to a 'Sprint planning' Discussion, and `/sprint-planning` proposes a goal and stories and drafts Tasks. The product owner still decides what goes into the sprint. It has its own choices, below.
- `review`: at the end of the sprint, an agent builds a short slide deck (PDF and PowerPoint) of the finished work for a person to demo to stakeholders, who don't need a GitHub account. `/sprint-review` turns their feedback into backlog items. It has its own choices, below.
- `retro`: a manual ceremony for now. The team runs it with the template in `docs/framework/templates/retro.md`, and agents only turn agreed actions into Tasks.
- `grooming`: a backlog report (stale, unready, oversized, duplicate and orphaned items) goes to a 'Backlog grooming' Discussion, and `/backlog-grooming` proposes a fix for each and looks for issues that could be merged. The product owner decides. It has its own choices, below.

Also ask:

- Which timezone should schedules use? The default is `Australia/Brisbane`.
- For the standup, how should it run? Offer these:
  - `off`: no standup.
  - `on-demand`: no schedule. Someone runs it with `/standup` in Claude Code or from the 'Actions' tab. A good fit for personal projects and teams that don't work every day.
  - `scheduled`: it runs on set days at a set time. Ask which days (default Monday to Friday, or for example Tuesday and Thursday) and what time (default 8:00 in that timezone).
- For an on-demand or scheduled standup, should it skip posting when nothing has changed on the board since the last standup? The default is yes for scheduled, since it avoids empty posts on quiet days.
- For sprint planning, how should it run? `off`, `on-demand` (the product owner runs `/sprint-planning` when they're ready to plan) or `scheduled` (the prep is posted on a set day and time before each sprint, default Friday 15:00 for sprints that start on Monday).
- For on-demand or scheduled planning, what is the project board's number (from its address, `.../projects/<number>`)? It's used for velocity and estimates. A scheduled run also needs a `FRAMEWORK_TOKEN` secret that can read the project; without one, the prep leaves velocity and estimates out.
- For the sprint review, how should it run? `off`, `on-demand` (someone runs `/sprint-review` or the 'Framework review' workflow) or `scheduled` (the deck is built on a set day and time at the end of each sprint, default Friday 9:00).
- For an on-demand or scheduled review, where should stakeholders send feedback? A link to a form or a shared document goes on the last slide (`review_feedback_url`). With no link, the slide asks them to reply to the presenter.
- For backlog grooming, how should it run? `off`, `on-demand` (the product owner runs `/backlog-grooming` when they want to tidy up) or `scheduled` (the report is posted every 2 to 4 sprints). For scheduled, ask how many sprints between reports (default 4) and which day and time (default Wednesday 9:00).

Skip the timezone and grooming questions when no ceremony is on. A team that wants none of them can say so and nothing changes.

### 6. Planning and building

Ask what an agent should do when someone asks for new work, and offer these:

- `plan-only`: it creates the User Stories and Tasks, then stops so a person can review them. It builds a story when a person asks for it, for example "implement #40". Recommend this one for every project.
- `autonomous`: it creates the User Stories and Tasks and carries on to build them. The first review is then the pull request. It can suit a small project where one person plans and reviews everything.

Mention that a request can override the setting, for example "just create the issues" or "plan and build this", and that a human merges every pull request in both. This sets `agent_start`.

## Propose and confirm

Show one summary: size, roles (from section 1), upgrade mode, release profile and cadence, whether agents stop after planning, which ceremonies are on, the timezone, the people who approve each release gate, and any open points or risks. Ask the user to confirm or change it.

## Save it

When the user confirms:

1. Set `release_profile` (`trunk` or `gated`) and `release_cadence` (`continuous`, `sprint`, `feature` or `on-demand`) in `.framework.yml`, together with `mode` and `notice_days`. Set `agent_start` to `plan-only` or `autonomous`, and add the key if the file doesn't have it yet. Set `ceremony_standup` to `off`, `on-demand` or `scheduled`, and `standup_skip_quiet` to `on` or `off`. Set `ceremony_planning` to `off`, `on-demand` or `scheduled`, and `project_number` to the board's number. Set `ceremony_review` to `off`, `on-demand` or `scheduled`, and `review_feedback_url` to the feedback link or leave it empty. Set `ceremony_grooming` to `off`, `on-demand` or `scheduled`. Set `ceremony_retro` to `on` or `off`, and set `ceremony_timezone` and `grooming_every_sprints`. Leave `source` and `upgrade_parent` alone unless asked. Never invent any other key that isn't there.
2. Save the charter as `docs/team.md` using `docs/team-template.md`, adding the release gates and decisions from section 3.
3. If `ceremony_standup` is `scheduled`, copy `docs/framework/templates/standup.yml` to `.github/workflows/standup.yml`, with the cron set to the chosen time and days (`"0 8 * * 1-5"` for 8:00 Monday to Friday, `"0 8 * * 2,4"` for Tuesday and Thursday) and `timezone` set to `ceremony_timezone`. Otherwise delete `.github/workflows/standup.yml` if it exists. Then, if the standup isn't off, tell the user to turn on Discussions, because the standup posts to one. Give the page as a code block of plain text, since it only works in the desktop web version: `https://github.com/<owner>/<repo>/settings`, under 'Features', tick 'Discussions'. The first run creates the 'Daily standup' discussion in the 'General' category.
   Do the same for planning: if `ceremony_planning` is `scheduled`, copy `docs/framework/templates/planning.yml` to `.github/workflows/planning.yml` with the chosen day, time and timezone (`"0 15 * * 5"` for Friday 15:00), and otherwise delete it. If planning isn't off, the 'Sprint planning' Discussion needs Discussions on too. For a scheduled run with velocity, tell the user to give `FRAMEWORK_TOKEN` read access to projects, with a link to `docs/framework/upgrading.md`, where the token is set up.
   Do the same for the review: if `ceremony_review` is `scheduled`, copy `docs/framework/templates/review.yml` to `.github/workflows/review.yml` with the chosen day, time and timezone (`"0 9 * * 5"` for Friday 9:00), and otherwise delete it.
   Do the same for grooming: if `ceremony_grooming` is `scheduled`, copy `docs/framework/templates/grooming.yml` to `.github/workflows/grooming.yml` with the chosen day, time and timezone (`"0 9 * * 3"` for Wednesday 9:00), and otherwise delete it. It runs weekly, and posts only when the last report is `grooming_every_sprints` weeks old.
4. If the profile is **gated**, give the user the manual GitHub steps from `docs/framework/release-profiles.md` (create the `pre-production` and `production` environments with required reviewers, add the Release field to the project, and require the `Main source` check). Give each one a direct link. A page that only works in the desktop web version, such as project fields or settings, goes in a code block as plain text so it doesn't open in the GitHub app.
5. Follow `CLAUDE.md`: this is documentation work, so it needs a Task under the "Ways of working" Epic > "Repo setup and docs" Feature, a branch, commits ending with the Task number, and a pull request. A human merges it.

## After setup

Agents follow `docs/team.md` and read `release_profile` from `.framework.yml` to know which branches to use, and `agent_start` to know whether to stop after planning. Run this skill again when anything changes. Agents never change `mode`, `notice_days`, `release_profile` or `agent_start` themselves: those are the product owner's calls.
