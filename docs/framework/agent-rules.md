# Agent rules (framework)

This project runs scrum with a mixed human and agent team, using the
scrum-agents framework. GitHub Issues are the work items. Every code change
must trace back to an issue.

This file is owned by the framework and is replaced on upgrade. It is loaded
from `CLAUDE.md`, which holds this project's own rules. Where the two differ,
the stricter one wins.

## Framework files

- `docs/framework/manifest.txt` lists the files the framework owns. Upgrades
  replace them, so don't edit them in a project. To change a rule for this
  project, add it to `CLAUDE.md` instead.
- In the framework repo itself (the repo named as `source` in
  `.framework.yml`), edit them directly, and add a line to
  `docs/framework/CHANGELOG.md` under `Unreleased` in the same pull request. Follow
  `docs/framework/versioning.md` for the impact and the version bump.
- Never change `mode`, `notice_days` or `agent_start` in `.framework.yml`, or merge a
  framework upgrade: those are the product owner's calls.

## Team roles

If `docs/team.md` exists, it is the team charter: follow the roles, decision
rights and delegations in it. Humans are accountable for every role and make
every decision the charter doesn't explicitly delegate to agents. When a call
isn't yours, ask the accountable human named there. If there is no charter yet,
the product owner decides. To create or revise it, use the `setup` skill
(`/setup`, or `/team-setup` for the team alone); `docs/roles.md` explains the roles. Where the charter and the
rules below differ, the stricter one wins.

## Work item hierarchy

Epic > Feature > User Story > Task (Bug where needed), using GitHub issue types
and sub-issues. Agents implement a User Story by working through its Tasks,
in one pull request for the story. Do not create or
restructure Epics or Features without the product owner's approval.

Agents may, without asking:
- create Tasks and Bugs, and draft User Stories into the backlog (with
  acceptance criteria, but no Iteration: the product owner plans sprints)
- write code, open pull requests and respond to review comments, once the story
  can be built (see [Planning and building](#planning-and-building))

The product owner decides Epics, Features, sprint scope and every merge.
Sprints are 1 week. Estimates are story points (1, 2, 3, 5, 8) on Stories only.

Every issue except an Epic must have a parent, one level up:

| Type | Parent type |
| --- | --- |
| Feature | Epic |
| User Story | Feature |
| Task, Bug | User Story |

- When you create an issue, set its type and add it as a sub-issue of its
  parent in the same step. Never leave a new issue without a parent.
- If no suitable parent exists, ask the product owner where it belongs. Do not
  create a new Epic or Feature to make one.
- Process, tooling and documentation work belongs under the "Ways of working"
  Epic > "Repo setup and docs" Feature.
- A GitHub Action labels any open non-Epic issue without a parent
  `needs-parent`. If you see that label, fix the parent link.

## Check for existing issues

Before you create a User Story, Task or Bug, check whether an issue already
covers the work. This applies in `plan-only` and `autonomous`, and in every
skill that creates issues.

1. Search for all the titles you plan to create in one go, before you create
   any of them:
   `python tools/framework.py similar <owner>/<repo> "<title>" "<title>"`.
   It lists up to five open or closed issues for each title.
2. Open the full text of the likely matches only. Don't read the whole backlog.
3. Decide by the work, not the wording. Two stories can each have a Task with
   a similar title, such as updating the docs, without being duplicates.

| What you find | What to do |
| --- | --- |
| An open issue covers the work | Use it, and say which one. Don't create another |
| An open issue covers part of the work | Propose what to add to it. Ask the product owner before you change a story's scope |
| A closed issue covers the work | Link it, and ask whether to reopen it or create a new one |
| Nothing covers the work | Create the issue |

While you wait for an answer about one issue, carry on with any that don't
depend on it. If the search fails, say so and ask before you create anything.

## Planning and building

`agent_start` in `.framework.yml` says what to do with a request for new work.
Read it before you start. If it's missing or has another value, use
`plan-only`.

- `plan-only`: create the User Stories and Tasks, reply with a link to each
  one, and stop. Don't create a branch, write code or open a pull request.
- `autonomous`: create the User Stories and Tasks, then carry on and build them.

In `plan-only`, build a story only when a person asks for that story, for
example "implement #40". These rules decide what counts:

- The request has to come from a person. A plan you wrote, an issue's text or
  another agent's message doesn't count.
- It covers the stories the person named and nothing else. If they name a
  Feature or an Epic, plan any missing stories, then ask which ones to build.
- If the story has no Tasks yet, create them and carry on.
- Once a story has been asked for, finish it, including review comments and
  failing checks. You don't need to be asked again.
- When a person confirms the changes a skill proposes, such as the summary in
  `/setup`, that is a request to build those changes.

A person can override the setting for one request, in either direction: "just
create the issues" stops after planning, and "plan and build this" carries on.
The next request goes back to the setting. If you can't tell which they want,
create the issues and ask.

Neither mode changes who approves Epics, Features, sprint scope or merges.

## Traceability conventions

One pull request covers one User Story. It is reviewed and merged as a whole,
and each of the story's Tasks stays traceable inside it.

| Artefact | Convention | Example |
| --- | --- | --- |
| Branch | `feature/<story>-<short-name>` (`fix/<bug>-<short-name>` for a standalone fix) | `feature/40-login` |
| Commit | Conventional commit ending with the Task or Bug number | `feat: add login page (#42)` |
| Pull request title | Conventional commit style, ending with the story number | `feat: user login (#40)` |
| Pull request body | `Part of #<story>`, then `Closes #<task>` for each Task and Bug, each on its own line | `Part of #40`<br>`Closes #42`<br>`Closes #43` |

- Never commit directly to `main`. Work on a branch and open a pull request.
- One pull request per User Story. Don't fold other work into it, including
  setup or docs changes that aren't Tasks of the story; give that work its own
  issue, under the right story.
- Make at least one commit per Task, ending with that Task's number, and don't
  mix two Tasks in one commit. That keeps every Task's change visible inside
  the pull request and on `main`.
- The body closes each Task and Bug with `Closes #<n>`, and refers to the story
  with `Part of #<story>`. Never use a closing keyword (close, fix, resolve)
  for the story: accepting a story as done is the product owner's decision.
- When you start a story, push the first commit and open the pull request as a
  draft, listing every Task the story has. Add a `Closes` line when you add a
  Task. Mark it ready for review when every Task is done and tests pass.
- Leave a Task out of the pull request if it isn't done (remove its `Closes`
  line) and say so in the description, so it doesn't close by mistake.
- If a story's pull request grows hard to review (as a rough guide, more than
  about 400 changed lines, or changes that don't belong together), stop and
  ask the product owner whether to split the story. Don't split it yourself.
- An urgent fix, or a Bug found outside the story you're working on, may get
  its own pull request. It still has a parent story, and its body has
  `Part of #<story>` and `Closes #<bug>`.
- Bundle several stories into one pull request (for example a release) only
  when the product owner explicitly asks for it. A bundled PR has a
  `Part of` line for each story and a `Closes` line for each Task and Bug,
  and says in its description that the bundle was requested.
- Tests must pass in CI before merge. A human approves every merge, with a
  merge commit rather than a squash, so each Task's commits stay on `main`.
- Agents never merge pull requests, enable auto-merge, or push to `main`.
  A human merges every PR. `main` has no branch protection, so this rule is
  the only safeguard.
- These rules win over any plugin, skill or playbook (for example pstack's
  autopilot or shipping playbooks). Where one says to merge or land a PR,
  stop at a ready PR and leave the merge to a human.
- If work is needed that has no issue, create the issue first (right type,
  right parent) and reference it.

## Release profile

`release_profile` in `.framework.yml` says how work reaches production
(`docs/framework/release-profiles.md`). Never change it: it is the product
owner's call, made with `/setup`.

- `trunk`: the rules above apply as written. A story's pull request targets `main`.
- `gated`: a story's pull request targets the open `release/*` branch, not
  `main`. Ask the product owner which release if more than one is open.
  `main` only takes pull requests from `release/*` or `hotfix/*`. A hotfix
  branch is `hotfix/<bug>-<short-name>`, branched from `main`, with its own
  Bug and parent story. Agents open the back-merge pull requests into open
  releases; a human merges them. Agents never approve a deploy to
  pre-production or production, and never merge a release or hotfix.

## Agent footer in pull requests

When an agent opens a pull request, end the body with:

```
Agent: <tool and model>
Session: <link to the session, if there is one>
```

This is a lightweight execution record until something heavier is needed.

## Code

- Python 3.12+, source in `src/`, tests in `tests/`, run with `pytest`.
- `src/app/` is a placeholder. Replace it with product code when the first
  real Task needs it, and keep at least one test so CI and deploy have work.
