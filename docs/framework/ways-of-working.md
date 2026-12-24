# Ways of working

This page covers how the framework runs day to day. It explains who does what, how work items fit together, and how every change is traced from issue to staging. The rules agents follow are in [agent-rules.md](agent-rules.md). To run your first sprint, see [Getting started](getting-started.md).

## Team roles

Agents work like a consultancy and the humans are the client. People make the decisions, review and approve the work, and are accountable for it. Agents brainstorm, advise, do the routine work and act as individual contributors. Every role has a named accountable human, and a decision moves to an agent only when a person explicitly delegates it.

The [role catalogue](../roles.md) lists the roles a project can need, marks each one Human, Agent or Mixed by default, and explains how the structure changes for small, medium and large projects. Each project records its own structure in `docs/team.md`, the team charter, which agents follow.

To configure the framework, open Claude Code in the repo and run `/setup`. It covers the team, framework upgrades, the [release profile](release-profiles.md) and release cadence, and whether agents stop after planning. It saves the choices in `docs/team.md` and `.framework.yml`. To create or revise only the charter, run `/team-setup`, which asks about the project's goals, size and risk, then each person's skills, experience and hours, and proposes:

- the roles the project needs, who fills each one (human, agent or both) and who is accountable
- who makes each decision, and any decisions you choose to delegate to agents, with limits
- gaps and risks, such as missing skills or a review bottleneck

Nothing is saved until you confirm it, and the charter then goes through a pull request like any other change. Run `/setup` again when the team or the project changes.

## Release profiles

How work reaches production depends on the project. A trunk project (personal or small) merges each story's pull request straight to `main`, which deploys. A gated project (medium or large) merges stories into a `release/*` branch that deploys to pre-production. In a gated project, `main` is production and only takes `release/*` or `hotfix/*`. See [Release profiles](release-profiles.md). The rest of this page describes the trunk flow.

## Work items

Every piece of work is a GitHub issue. Issues are linked parent to child with sub-issues:

```text
Epic          A large outcome that spans several features
└── Feature   A capability that delivers part of the epic
    └── User Story   A user-facing slice of value that fits in one sprint
        ├── Task     A piece of work one person or agent can finish
        └── Bug      A defect found against the story
```

Every issue except an Epic needs a parent one level up. GitHub doesn't enforce this, so the framework does three things:

- The agent rules tell agents to set the parent when they create an issue, and to ask you when they can't tell which one.
- A GitHub Action adds the `needs-parent` label to any open Story, Task, Bug or Feature without a parent (or without a type), and removes it once the parent is set. It runs when an issue is opened or edited, and every 6 hours.
- The project's Orphans view lists everything with that label.

Work on the process itself, such as tooling and docs, goes under a "Ways of working" Epic > "Repo setup and docs" Feature.

Before an agent creates a Story, Task or Bug, it searches open and closed issues for the same work. If an open issue already covers it, the agent uses that one. If an open issue covers part of it, or a closed one covers it, the agent asks you what to do. The search compares the words in titles and descriptions, so it can miss the same work described in very different words.

Who creates what:

| Type | Created by | Approved by |
| --- | --- | --- |
| Epic, Feature | Product owner | Product owner |
| User Story | Product owner, or an agent drafting from a feature | No approval to add to the backlog. The product owner decides what goes into a sprint |
| Task, Bug | Anyone, including agents breaking down a story | No approval needed |

## How work flows

Here is how work moves from idea to done, and who does each step:

1. Capture (human). The product owner writes the idea as an Epic or Feature.
2. Refine (human, agent can help). Break the Feature into User Stories with acceptance criteria. An agent can add draft stories straight to the backlog, and the product owner edits them before they go into a sprint.
3. Plan the sprint (human). Sprints are 1 week. Set the Iteration field on the stories you'll take into the sprint and give each an Estimate in story points (1, 2, 3, 5 or 8). Tasks aren't estimated.
4. Break down (agent or human). Split each story into Tasks. An agent can create these as sub-issues with the right type.
5. Assign (human). Decide which stories go to an agent and which to a person. Set the Worker field to match.
6. Build (agent or human). By default an agent waits until a person asks for the story, for example "implement #40". See [Planning and building](#planning-and-building). One pull request covers one User Story. Work on a branch named after the story, make at least one commit per Task ending with the Task number, and open the pull request as a draft when work starts. Its description says `Part of #<story>` and `Closes #<task>` for each Task, so merging closes the Tasks but leaves the story for the product owner to accept. An urgent fix can have its own pull request, still under a story. The product owner has to ask for several stories to be bundled, for example in a release.
7. Check (automatic). CI runs the tests on the pull request.
8. Review and merge (human). A human reviews every pull request and is the only one who merges.
9. Done (automatic, then human). Merging closes the story's Tasks, the project moves them to Done, and the story's progress updates. The product owner closes the story once its acceptance criteria are met.

The product owner approves new Epics and Features, what goes into a sprint, and every merge. Agents can draft Stories and create Tasks and Bugs without asking. Whether they also start building without asking depends on `agent_start`.

## Planning and building

Planning and building are separate steps, so a person can review the stories and Tasks before any code is written. `agent_start` in `.framework.yml` decides whether an agent stops between them:

- `plan-only` is the default. The agent creates the stories and Tasks, links them and stops. It builds a story when a person asks for that story.
- `autonomous` lets the agent carry on and build what it planned. The first review is then the pull request.

You can override the setting in a single request, for example "just create the issues" or "plan and build this". A human merges every pull request in both. Agents follow this by convention, as GitHub doesn't enforce it.

The product owner chooses the setting, and `/setup` asks for it.

## Tracing work from issue to code

Every code change traces back to an issue through these conventions, which are the same as in the [agent rules](agent-rules.md):

| Item | Convention | Example |
| --- | --- | --- |
| Branch | `feature/<story>-<short-name>`, or `fix/<bug>-` for a standalone fix | `feature/40-login` |
| Commit | Conventional commit ending with the Task or Bug number | `feat: add login page (#42)` |
| Pull request title | Conventional commit style, ending with the story number | `feat: user login (#40)` |
| Pull request body | `Part of #<story>`, then `Closes #<task>` for each Task, each on its own line | `Part of #40`, `Closes #42`, `Closes #43` |
| Agent pull request | Ends with an `Agent:` and `Session:` footer | `Agent: Claude Code (Claude Opus 5.5)` |

With these in place, each Task's 'Development' panel lists the story's pull request, and commits that mention `#42` show in that Task's timeline. Merging the pull request closes the Tasks. The story links to the pull request through `Part of #40`, but stays open until the product owner accepts it. In the template, every merge to `main` is then deployed to staging:

1. The 'Deploy to staging' workflow runs the tests again, builds the package, and publishes it to the `staging` environment (for now, as a downloadable build on the workflow run).
2. GitHub records a deployment against the merged commit. The repo's 'Deployments' page and the pull request both show it.
3. The workflow comments on every issue the pull request closed, and on the story it is part of, with a link to the deployment run. That gives each issue a direct "reached staging" note, like the Deployment panel on an Azure DevOps work item.

The full trace runs from issue to branch, commits, pull request, merge commit and staging deployment.

## Framework versions

The framework is released as numbered versions, so projects don't change underneath their teams. The version says how much the ways of working change. A major changes what people or agents must do, or who decides. A minor adds something optional. A patch fixes something. Every release says who is affected, what changes and what the team has to do. See [versioning](versioning.md) and the [changelog](CHANGELOG.md).

Each project chooses in `.framework.yml` whether it pins its version or tracks new releases. Either way the upgrade is a pull request that a human reviews and merges, and reverting it rolls back. Projects keep their own agent rules in `CLAUDE.md`, which upgrades never touch. See [Upgrade to the latest version](upgrading.md).

## Azure DevOps equivalents

| Azure DevOps | GitHub |
| --- | --- |
| Work item type | Issue type |
| Parent/child link | Sub-issue |
| Work item fields | Issue fields, plus Project fields such as Iteration |
| Iteration path | Iteration field on the Project |
| Backlogs and boards | Project views |
| `AB#123` in a commit | `#123` in a commit |
| Teams, security groups and process roles | The team charter, `docs/team.md` (agents follow it by convention) |
| Wiki | The README and Markdown files in the repo |
| Pipelines and environments | GitHub Actions and environments |
| Process template, upgraded by re-importing a new version | Framework version in `docs/framework/VERSION`, upgraded through a reviewed pull request |
| Inherited process changes that apply to every project at once | Not used on purpose: tracking mode is the closest, with notice and a human merge |

## Known limits

- The GitHub Android app can't change an issue's type. Use a browser instead.
- The project's hierarchy view can't create sub-issues inline yet. Create them from the parent issue.
- To move an issue to another repo, use 'Transfer issue' in the web UI.
