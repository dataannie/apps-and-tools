---
name: sprint-planning
description: Help the product owner plan the next sprint. Reads the project board, works out velocity, proposes a sprint goal and the stories that fit, flags stories that aren't ready, and drafts Tasks once the product owner has chosen. Use when the user asks to plan a sprint, prepare sprint planning, or what should go into the next sprint.
---

# Sprint planning

The product owner decides the sprint goal and what goes into the sprint. You prepare the options and do the follow-up work. The ceremony is described in `docs/framework/ceremonies.md`.

Never set Iteration, Estimate or Worker on a story yourself, and never close or accept a story. Those are the product owner's calls. Give them the list and a link to the board instead.

## 1. Check the setting

Run `python tools/framework.py ceremony planning`. If it prints `off`, tell the user sprint planning is off and that `/setup` can switch it on, then stop.

## 2. Gather the data

1. Find the project board. Use the project the repo's issues belong to, for example from `gh project list --owner <owner>`. If there is more than one, ask which.
2. Export it: `gh project item-list <number> --owner <owner> --limit 500 --format json > /tmp/board.json`. If that fails with a missing scope, ask the user to run `gh auth refresh -s project` and try again. If it still fails, carry on without the board and say so.
3. Run `python tools/framework.py planning <owner>/<repo> --project-items /tmp/board.json` (leave out `--project-items` without the board). It prints velocity, the candidate stories and what each one still needs.
4. Read the candidate stories, their parent Features and the open Epics, so the proposal follows the product owner's priorities. Board order in the 'Story Backlog' view is the priority order when nothing else says otherwise.

## 3. Propose

Show the product owner, briefly:

- A proposed sprint goal in one sentence, tied to a Feature or Epic.
- The stories that fit, with estimates, adding up to no more than the velocity. With no velocity yet, suggest a small first sprint and say it's a guess.
- Stories that aren't ready (no acceptance criteria, no estimate, no Tasks, no parent), and what you can do about each: draft criteria, break into Tasks, or suggest a parent.
- Dependencies or risks you can see, such as a story that needs another one first.
- For each story, whether it suits an agent or a person, with a reason. The product owner sets Worker.

Then ask the product owner to decide the goal and the stories.

## 4. Follow up

Once the product owner has decided:

1. For each chosen story without Tasks, check for existing issues first, then create Tasks as typed sub-issues of the story, as the agent rules describe for both.
2. Draft acceptance criteria for any chosen story that lacks them, and show them to the product owner before you edit the story.
3. Record the plan as a comment in the long-running 'Sprint planning' Discussion: the sprint name, the goal, the chosen stories with estimates, and anything left open. Show the comment to the product owner first. Post it with `gh api graphql` (`addDiscussionComment`), or, if the Discussion doesn't exist yet, run the 'Framework planning' workflow once to create it. A Discussion keeps the record without adding an issue that needs a parent.
4. Give the product owner the steps left for them: set Iteration, Estimate and Worker on the chosen stories in the 'Story Backlog' view, and put the goal in the iteration's description. Project settings only work in the desktop web version, so give the project's address as plain text in a code block.
