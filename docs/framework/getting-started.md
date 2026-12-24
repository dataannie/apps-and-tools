# Getting started

This guide takes a team through its first sprint once the framework is set up, whether you [started a new project](setup-new-project.md) or [added it to an existing repo](setup-existing-project.md). The how-tos at the end cover the GitHub steps people do most often. For the thinking behind each step, see [Ways of working](ways-of-working.md).

## Your first sprint

Sprints are 1 week. Who does each step is in brackets.

1. Agree the team (team lead). If you didn't run `/setup` during setup, open Claude Code in the repo and run it now. It asks about the team, framework upgrades, release profile and release cadence, and whether agents stop after planning. It proposes who does what, people or agents, and saves your answers once you confirm: the team in `docs/team.md`, the rest in `.framework.yml`. Agents follow them. Run `/setup` again when the project changes. With the gated release profile, stories merge into a `release/*` branch and the release reaches production through two approvals. See [Release profiles](release-profiles.md).
2. Capture the goal (product owner). Create an Epic for the outcome you're after, and Features under it for the capabilities that deliver it. See [Create a work item with a parent](#create-a-work-item-with-a-parent).
3. Draft the stories (agent, then product owner). Ask Claude Code to break a Feature into User Stories, for example "draft user stories with acceptance criteria for #12". It checks for existing issues that cover the same work, then adds the new ones to the backlog under the Feature. Edit them until you're happy with them.
4. Plan the sprint (product owner). Choose the stories for this sprint, set their Iteration and give each an Estimate in story points (1, 2, 3, 5 or 8). See [Plan a sprint](#plan-a-sprint).
5. Break down the stories (agent or human). Ask Claude Code, for example "break #40 into tasks". It creates them as Task sub-issues under the story.
6. Assign the work (team lead). Decide which stories go to an agent and which to a person, and set the 'Worker' field on the board to match.
7. Build (agent or human). Hand each agent story to Claude Code, for example "implement #40". It creates a branch, opens a draft pull request for the story, commits each Task in turn, and marks the pull request ready when every Task is done. See [Hand a story to Claude Code](#hand-a-story-to-claude-code).
8. Review and merge (human). CI runs the tests on each pull request. A person reviews it, asks for changes if needed, and merges. Agents never merge. See [Review and merge a pull request](#review-and-merge-a-pull-request).
9. Check it reached staging, then accept the story (product owner). Merging closes the story's Tasks, moves them to Done and deploys to staging. Each Task and the story get a "Deployed to staging" comment. The product owner closes the story once its acceptance criteria are met.
10. Close the sprint (team). At the review and retro, check the Sprint Board and the Orphans view, which should be empty. Add any rule you want agents to follow from now on under 'Project rules' in `CLAUDE.md`.

## How-tos

### Create a work item with a parent

1. Open the parent issue (for example the Feature).
2. Scroll to the bottom of its description and click 'Create sub-issue'.
3. Type the title, set 'Type' (for example User Story), and click 'Create'. Tick 'Create more sub-issues' to add several in a row.

To start a new Epic, click 'New issue' on the repo's Issues tab and set 'Type' to Epic. The GitHub Android app can't set an issue's type, so use a browser for this.

To link an issue that already exists, use the arrow next to 'Create sub-issue' and choose 'Add existing issue'.

### Plan a sprint

1. Open the project's 'Story Backlog' view.
2. Set 'Iteration' to the coming sprint on the stories you're taking in, and fill in 'Estimate' in story points (1, 2, 3, 5 or 8).
3. The 'Sprint Board' view shows only the current sprint (`iteration:@current`).

### Check whether an issue already exists

Agents do this before they create a Story, Task or Bug. To check yourself, put the title you have in mind in quotes. You need the [GitHub CLI](https://cli.github.com/), signed in:

```
python tools/framework.py similar OWNER/REPO "Export invoices as CSV"
```

It lists up to five open or closed issues with similar wording, each with its type, state and parent. You can search for several titles at once.

### Choose when agents start building

`agent_start` in `.framework.yml` sets what happens when you ask for new work. `/setup` asks for it, and you can change it by running `/setup` again.

| Setting | What the agent does | Your first review |
| --- | --- | --- |
| `plan-only` (default) | Creates the stories and Tasks, then stops. Builds a story when you ask for it, for example "implement #40" | The issues |
| `autonomous` | Creates the stories and Tasks, then builds them | The pull request |

To do something different for one request, say so:

- "Just create the issues" stops after planning.
- "Plan and build this" carries on to the pull request.

### Hand a story to Claude Code

Open Claude Code in the repo and ask it to work on the story by number, for example "implement #40". It reads `CLAUDE.md`, creates the branch, opens a draft pull request, commits each Task in turn, and marks the pull request ready for review when every Task is done. You review and merge. One pull request covers the whole story. An urgent fix can still get its own.

You can also ask it to break a story into tasks, for example "break #40 into tasks". It creates them as typed sub-issues under the story.

### Review and merge a pull request

1. Open the pull request and check that it says `Part of #<story>`, has a `Closes #<task>` line for each Task, and that CI passed.
2. Read the changes and leave comments if anything needs fixing. The 'Commits' tab shows each Task's change on its own. If an agent opened it, ask it to address your comments. If it's too big to review comfortably, ask for the story to be split.
3. When you're happy, choose 'Create a merge commit' (not squash, which would fold the Task commits into one) and click 'Merge pull request'. The Tasks close and move to Done.
4. Check the story against its acceptance criteria, and close it when it's accepted.

### Find things in the project

| View | Use it for |
| --- | --- |
| Backlog | All open work. Turn on 'View' > 'Show hierarchy' to see Epic > Task as a tree |
| Orphans | Issues labelled `needs-parent`. Should be empty; check it at sprint planning |
| Sprint Board | This sprint's work by Status |
| Roadmap | Epics and Features on a timeline, using Start and Target date |
| Story Backlog | Open stories grouped by sprint |
