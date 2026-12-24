# Changelog

Framework releases, newest first. What each version number means, and how to write an entry, is in [versioning.md](versioning.md).

## Upcoming

- 1.0.0: the first numbered release. It packages the framework as it stands, plus versioned releases and upgrades for projects created from it.

## Unreleased

### Ways of working impact
- Who is affected: everyone who maintains the framework; the product owner, reviewers and agents
- What changes: framework changes are released as numbered versions, and every change records its impact on ways of working. Agents open one pull request per User Story instead of one per Task: it closes each Task, refers to the story with `Part of #<story>` without closing it, keeps one commit per Task, and opens as a draft when work starts
- Decision rights: none change. A human still merges every pull request, and the product owner still accepts and closes each story
- Actions for the team: add a changelog line to every framework pull request. Put project-specific agent rules in `CLAUDE.md`, below the framework import. Merge story pull requests with a merge commit, not a squash, so Task commits stay visible; close each story once it's accepted; ask for a story to be split when its pull request is too big to review
- Rollback: not applicable before the first release
- /setup and release profiles, who is affected: team leads and product owners setting up or reconfiguring a project; release managers and tech leads in medium and large projects; agents
- /setup and release profiles, what changes: a new `/setup` skill configures the framework (team, upgrades, release profile and cadence) and can be re-run. Projects can choose a gated release profile: stories merge into `release/*` (pre-production), `main` is production and only takes `release/*` or `hotfix/*`, and hotfixes get back-merge pull requests. Projects that change nothing stay on the trunk profile, which is today's flow
- /setup and release profiles, decision rights: none move to agents. Product owner chooses release content and accepts it in pre-production, the release manager (the tech lead in medium projects) approves production, and a human merges every release, hotfix and back-merge
- /setup and release profiles, actions for the team: run `/setup` to choose a profile. For gated, create the `pre-production` and `production` environments with required reviewers, add a Release field to the project, make `Main source` a required check, and retire or change `deploy.yml` so `main` isn't deployed twice
- /setup and release profiles, rollback: set `release_profile: trunk` in `.framework.yml`

- Ceremonies, who is affected: team leads and product owners; anyone running standups, planning, reviews, retros or grooming; agents
- Ceremonies, what changes: `/setup` can switch on optional ceremonies (standup, planning, review, retro, grooming) and sets a timezone, defaulting to Australia/Brisbane. All are off by default, so nothing changes until a team opts in. Agents prepare summaries and reports, and people decide
- Ceremonies, decision rights: none move to agents. The product owner still sets sprint scope and accepts stories
- Ceremonies, actions for the team: none unless you want ceremonies. Run `/setup` to choose them
- Ceremonies, rollback: set the `ceremony_*` keys in `.framework.yml` to `off`

- Planning and building, who is affected: everyone who asks agents for work; agents
- Planning and building, what changes: agents stop after creating the stories and Tasks, and build a story when a person asks for it. This is the default (`agent_start: plan-only`), and it also applies to existing projects that don't have the setting. Before, an agent could plan and build in one go
- Planning and building, decision rights: a person now decides when an agent starts building a story. With `autonomous`, the agent decides, as before
- Planning and building, actions for the team: ask for each story you want built, for example "implement #40". To keep the earlier behaviour, run `/setup` and choose `autonomous`
- Planning and building, rollback: set `agent_start: autonomous` in `.framework.yml`

- Existing issues, who is affected: product owners and anyone asking agents to plan work; agents
- Existing issues, what changes: agents search open and closed issues before they create a User Story, Task or Bug, and use an open issue that already covers the work
- Existing issues, decision rights: none move to agents. The product owner decides whether to widen a story or reopen a closed issue
- Existing issues, actions for the team: answer when an agent asks about a match
- Existing issues, rollback: revert the upgrade pull request

- Duplicates and merges, who is affected: product owners who run backlog grooming; agents
- Duplicates and merges, what changes: the grooming report also compares Tasks and Bugs, and `/backlog-grooming` reads the open issues to find overlaps and propose merges. Nothing changes when grooming is off
- Duplicates and merges, decision rights: none move to agents. The product owner approves each merge and closure
- Duplicates and merges, actions for the team: none required; decide on the proposed merges at the next grooming session
- Duplicates and merges, rollback: set `ceremony_grooming: off` in `.framework.yml`, or revert the upgrade pull request

### Changes
- docs: add a versioning policy, VERSION and CHANGELOG (#41)
- feat: list framework-owned files, record the upgrade mode in .framework.yml, and move the agent rules out of CLAUDE.md so projects can keep their own rules there (#44)
- ci: fail a framework pull request that has no changelog entry (#42)
- feat: tag and publish a GitHub Release when a merge changes VERSION (#43)
- feat: /team-setup asks how the project takes framework upgrades, pinned or tracking, and records it in the charter and .framework.yml (#45)
- feat: a Framework upgrade workflow opens a pull request that moves a project to a chosen version, with the impact of every release in between and a list of local edits it would overwrite (#47)
- feat: a weekly Framework check workflow opens an issue with the impact of each new release; in tracking mode it opens the upgrade pull request after the notice period (#46)
- docs: explain releasing and upgrading, the token setup, and how older projects adopt versioning (#48)
- docs: restructure the README around three setup paths (new project, existing repo, upgrade), each with a step-by-step guide and a getting started section; move ways of working and how-tos into docs/framework (#57)
- docs: agents open one pull request per User Story that closes its Tasks and refers to the story, instead of one per Task (#60)
- feat: the staging deployment comment also goes on the story a pull request is part of (#61)
- feat: a /setup skill configures the whole framework and can be re-run; release_profile and release_cadence are recorded in .framework.yml (#64)
- docs: describe the trunk and gated release profiles, release decisions and manual steps (#65)
- ci: a Main source check fails pull requests into main that don't come from release/* or hotfix/* in the gated profile (#66)
- feat: gated profile workflows for pre-production and production deploys, a release summary and hotfix back-merge pull requests (#67)
- docs: point the setup guides, README and agent rules at /setup and the release profiles (#68)
- docs: rewrite the README and framework docs in one plain style, with numbered setup steps, single-quoted UI names and no bold labels (#70)
- feat: ceremony settings in .framework.yml, a `ceremony` command in the framework tool, and a ceremonies section in /setup, all off by default (#76)
- docs: describe the optional ceremonies and their settings (#84)
- feat: a standup ceremony that posts a summary to a Discussion. It can be off, on demand (`/standup` or the 'Actions' tab) or scheduled on chosen days in the team's timezone through a project-owned `standup.yml`, and can skip days when nothing changed (#77)
- feat: a sprint planning ceremony. The planning prep (velocity, candidate stories and gaps) goes to a 'Sprint planning' Discussion on demand or on a schedule, and a `/sprint-planning` skill proposes a goal and stories and drafts Tasks. The product owner still sets sprint scope (#78)
- feat: a sprint review ceremony. A slide deck of the sprint's finished work is built as PDF and PowerPoint for stakeholders without a GitHub account, on demand or on a schedule, and a `/sprint-review` skill polishes it and turns feedback from any channel into draft backlog items (#79)
- feat: a backlog grooming ceremony. A report of stale, unready, oversized, duplicate and orphaned items goes to a 'Backlog grooming' Discussion on demand or every 2 to 4 sprints, and a `/backlog-grooming` skill proposes a fix for each that the product owner approves (#81)
- docs: a placeholder retro ceremony, run by hand from a template, with agreed actions becoming Tasks (#80)
- feat: an `agent_start` setting, `plan-only` or `autonomous`, decides whether agents stop after creating stories and Tasks or carry on to build. `/setup` asks for it, and a request can override it (#108)
- feat: a `similar` command in the framework tool lists up to five existing issues like a proposed title, and agents check it before they create a User Story, Task or Bug (#112)
- feat: backlog grooming checks Tasks and Bugs for duplicates as well as stories, finds overlapping issues with different wording, and proposes merges for the product owner to approve (#116)
- docs: the setup and upgrade guides list every framework-owned skill (#125)
