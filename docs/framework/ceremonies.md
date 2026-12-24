# Ceremonies

The framework can support the usual scrum ceremonies for a team of people and agents. Every ceremony is optional and off by default. You switch them on in `/setup`, and a project that never does is unchanged.

The rule is the same for all of them. Agents prepare and humans decide. An agent writes the summary, report or draft, and a person holds the meeting, updates the tickets and makes the calls. Agents never set the Iteration on a story or accept a story as done.

## The ceremonies

| Ceremony | When | What the agent does | What people do |
| --- | --- | --- | --- |
| Standup | On demand, or on set days | Posts a summary: done, planned, blockers, and what is waiting on each person | Update their own tickets on the board, add blockers, escalate |
| Sprint planning | On demand, or before each sprint | Posts the planning prep, proposes a goal and stories, drafts Tasks | The product owner sets the goal and picks the stories |
| Sprint review | On demand, or at the end of each sprint | Builds a slide deck of the finished work, turns feedback into draft backlog items | A person demos the work, stakeholders give feedback, the product owner decides what to keep |
| Retro | After the review | Turns agreed actions into Tasks | The team runs it by hand from a template and agrees the actions |
| Backlog grooming | On demand, or every 2 to 4 sprints | Reports stale, unready, oversized, duplicate and orphaned items, finds issues that could be merged, proposes fixes | The product owner decides each fix, reprioritises and drops items |

## Settings

`/setup` saves these in `.framework.yml`:

| Key | Values | Default |
| --- | --- | --- |
| `ceremony_standup` | `off`, `on-demand` or `scheduled` | `off` |
| `standup_skip_quiet` | `on` or `off` | `off` |
| `ceremony_planning` | `off`, `on-demand` or `scheduled` | `off` |
| `project_number` | The project board's number, for velocity and estimates | empty |
| `ceremony_review` | `off`, `on-demand` or `scheduled` | `off` |
| `review_feedback_url` | A link to a form or document for stakeholder feedback | empty |
| `ceremony_grooming` | `off`, `on-demand` or `scheduled` | `off` |
| `ceremony_retro` | `on` or `off` | `off` |
| `ceremony_timezone` | An IANA timezone name | `Australia/Brisbane` |
| `grooming_every_sprints` | 2 to 4, for scheduled grooming | 4 |

To check a setting from a script, run `python tools/framework.py ceremony standup`. It prints `on` or `off` and exits with 1 when the ceremony is off. `python tools/framework.py ceremony timezone` prints the timezone.

## How each one works

The standup summary goes in one long-running Discussion called 'Daily standup', with one comment per standup. During the standup people update their own tickets on the board. A ticket that needs escalation gets the `escalate` label and a named owner, and stays in the summary until it closes.

The standup has three modes, chosen in `/setup`:

- `off`: no standup.
- `on-demand`: no schedule. Run `/standup` in Claude Code to see the summary and post it, or run the 'Framework standup' workflow from the 'Actions' tab. This suits personal projects and teams that don't work every day.
- `scheduled`: it runs on set days at a set time. The schedule is in `.github/workflows/standup.yml`, which `/setup` writes, for example Tuesday and Thursday at 8:00 in Brisbane:

```yaml
schedule:
  - cron: "0 8 * * 2,4"
    timezone: "Australia/Brisbane"
```

GitHub moves a scheduled run when daylight saving starts or ends. The file belongs to the project, so framework upgrades never change it. It calls the 'Framework standup' workflow, which holds the logic and does come with upgrades. Scheduled runs can start a few minutes late when GitHub is busy.

Each standup counts from the last one posted in the Discussion, so a gap of several days is covered in one comment. With `standup_skip_quiet` on, a run posts nothing when no pull request was merged and no issue or pull request changed since the last standup. The run still starts, but it ends in a few seconds.

Each comment has four parts:

- Done since the last standup: pull requests merged. The first one counts from the previous working day.
- Planned today: draft pull requests and assigned Tasks.
- Blockers: issues labelled `blocked` or `escalate`, and pull requests with no update for 2 days.
- Waiting on humans: a table of who has to review or decide something, with a link to each item.

To set it up, turn on Discussions in the repository settings. The page only works in the desktop web version, so copy the address:

```text
https://github.com/<owner>/<repo>/settings
```

Under 'Features', tick 'Discussions'. The first run creates the discussion in the 'General' category. You can also print a summary without posting it with `python tools/framework.py standup <owner>/<repo>`.

Sprint planning keeps the existing rule that the product owner decides what goes into a sprint. The agent proposes, and the product owner sets the Iteration, the estimates and the Worker. It has the same three modes as the standup:

- `off`: no planning help.
- `on-demand`: the product owner runs `/sprint-planning` in Claude Code when they're ready to plan.
- `scheduled`: the planning prep is posted on a set day and time before each sprint. `/setup` writes the schedule in `.github/workflows/planning.yml`, for example Friday at 15:00 for sprints that start on Monday.

The planning prep goes in a long-running 'Sprint planning' Discussion. It shows:

- Velocity: the average story points done in the last 3 finished sprints.
- Candidate stories: open stories that aren't in the current sprint, with their estimate and number of Tasks.
- What each story still needs before it can go into a sprint: acceptance criteria, Tasks, an estimate or a parent.

`/sprint-planning` builds on the prep. It proposes a one-sentence sprint goal and the stories that fit the velocity, says which stories suit an agent or a person, and flags dependencies. Once the product owner has chosen, it drafts Tasks and acceptance criteria where they're missing, and records the plan in the Discussion. The product owner then sets Iteration, Estimate and Worker in the 'Story Backlog' view, and puts the goal in the iteration's description.

Velocity and estimates come from the project board, so they need `project_number` set. In Claude Code, your own `gh` login reads the board, and may need `gh auth refresh -s project` once. A scheduled run reads it with the `FRAMEWORK_TOKEN` secret, which needs read access to projects. Without it, the prep leaves velocity and estimates out. You can print the prep yourself with `python tools/framework.py planning <owner>/<repo>`.

Stakeholders may not have a GitHub or Azure DevOps account, so the sprint review works outside GitHub. It has the same three modes as the standup:

- `off`: no review help.
- `on-demand`: run `/sprint-review` in Claude Code, or the 'Framework review' workflow from the 'Actions' tab.
- `scheduled`: the deck is built on a set day and time at the end of each sprint. `/setup` writes the schedule in `.github/workflows/review.yml`, for example Friday at 9:00.

The deck covers every story with work merged in the sprint, whether or not the product owner has accepted it yet. It has a title slide, a list of what was finished, one slide per story with its acceptance criteria and pull requests, and a last slide that asks for feedback. The workflow renders it as PDF and PowerPoint and keeps the files for 30 days. The 'Sprint review' Discussion gets a link to them. A person edits the deck if needed, demos the work and shares the file.

`/sprint-review` does the same with more care. It rewrites each story slide in plain words for stakeholders and adds speaker notes on what to show.

Feedback comes back through whatever the stakeholders already use. Put a form or document link in `review_feedback_url` and it goes on the last slide. Without one, the slide asks people to reply to the presenter. Afterwards, give the feedback to `/sprint-review` as pasted text or a file. It proposes a new story, a Bug, a comment on an existing issue, or no action for each point. Once you confirm, it creates them under the right parents with the `feedback` label and no Iteration, so the product owner decides when they're done.

The deck is built with [Marp](https://marp.app/). To build it yourself, run `python tools/framework.py review <owner>/<repo> --since <first day of the sprint> > sprint-review.md`, then `npx @marp-team/marp-cli sprint-review.md --pptx`.

Backlog grooming has the same three modes:

- `off`: no grooming help.
- `on-demand`: the product owner runs `/backlog-grooming` in Claude Code when they want to tidy up.
- `scheduled`: the report is posted every `grooming_every_sprints` sprints. GitHub can't schedule every few weeks, so `.github/workflows/grooming.yml` runs once a week and posts only when the last report is old enough. The other weeks, the run ends in a few seconds.

The report goes in a long-running 'Backlog grooming' Discussion and lists:

- Issues with no update for 30 days or more.
- Stories without acceptance criteria, or without Tasks.
- Stories worth splitting: an estimate of 8 points, or more than 8 Tasks.
- Stories without an estimate, when the board can be read.
- Stories, Tasks and Bugs with very similar titles, which may be duplicates. Each one is shown with its parent.
- Issues without a parent.
- Epics and Features with no children, or with every child done.

`/backlog-grooming` goes through the report with the product owner and proposes one action for each item, such as drafting criteria, splitting a story or closing a stale issue. It only does what the product owner approves, and never changes Epics or Features, Iteration, estimates or priority. Estimates need the board, as for sprint planning. You can print the report yourself with `python tools/framework.py grooming <owner>/<repo>`.

Each time it runs, `/backlog-grooming` also reads every open Story, Task and Bug to find the same work described in different words. The posted report can't do this, because it only compares titles. For each match, it proposes which issue to keep, what to move into it and which to close. Once the product owner approves a merge, it moves the acceptance criteria and open Tasks and Bugs to the kept issue, then closes the other as a duplicate with a link. Reading the whole backlog uses more tokens as the backlog grows.

The retro is a placeholder for now: a manual ceremony with a template, and nothing runs on its own. Switching `ceremony_retro` on records that the team holds one.

To run it, copy [`templates/retro.md`](templates/retro.md) into wherever the team keeps notes, such as a Discussion, a shared document or a whiteboard. It asks what went well, what could be better, how working with agents went, and what to do about it. Each agreed action gets an owner and becomes a Task under a "Ways of working" story, which an agent can create. At the next retro, check last sprint's actions first.

GitHub has no retro board like the Azure DevOps Retrospectives extension, so anonymous feedback and voting need a separate tool if the team wants them. Later releases may add agent help, such as preparing data from the sprint, grouping the team's notes into themes, or drafting the actions.

## What exists today

The settings, the `/setup` questions, the `ceremony` command, the standup, sprint planning, the sprint review and backlog grooming are in place. The retro is manual, with a template. Each ceremony checks its setting and does nothing when it is off.
