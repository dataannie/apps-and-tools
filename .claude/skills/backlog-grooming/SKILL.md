---
name: backlog-grooming
description: Help the product owner groom the backlog. Reports stale, unready, oversized, duplicate and orphaned items, looks for issues that overlap and could be merged, proposes a fix for each (draft criteria, splits, merges, closures, parents), and applies the ones the product owner approves. Use when the user asks to groom, refine, tidy or review the backlog.
---

# Backlog grooming

The product owner decides what stays in the backlog, its priority, and every change to Epics and Features. You find the problems, propose fixes and do the work they approve. The ceremony is described in `docs/framework/ceremonies.md`.

## 1. Check the setting

Run `python tools/framework.py ceremony grooming`. If it prints `off`, tell the user grooming is off and that `/setup` can switch it on, then stop.

## 2. Get the report

1. If `project_number` is set in `.framework.yml`, export the board: `gh project item-list <number> --owner <owner> --limit 500 --format json > /tmp/board.json`. If that fails with a missing scope, ask the user to run `gh auth refresh -s project`. Without the board, carry on and say estimates are left out.
2. Run `python tools/framework.py grooming <owner>/<repo> --project-items /tmp/board.json` (leave out `--project-items` without the board).
3. Read the issues it lists, so your proposals are about their content and not only their titles.

## 3. Look for overlaps

Do this every time, even if the report lists no possible duplicates. The report only compares titles, so it misses the same work described in different words.

1. Read every open User Story, Task and Bug in full:

   ```
   gh api --paginate "repos/<owner>/<repo>/issues?state=open&per_page=100" --jq '.[] | select(.pull_request == null and (.type.name // "" | IN("User Story", "Task", "Bug"))) | "## #\(.number) \(.title)\n\(.type.name), parent \(.parent_issue_url // "none")\n\(.body // "")\n"'
   ```

2. Compare what each one asks for, including its acceptance criteria. Compare issues of the same type, and check whether a Task or Bug repeats work in another story.
3. Sort what you find, together with the report's possible duplicates:
   - Duplicate: both ask for the same work.
   - Overlap: they share some of the work, and would be easier to build as one.
   - Separate: the titles are alike but the work isn't, such as two stories that each have a Task to update the docs. Leave these out.

## 4. Propose

Go through the report with the product owner one section at a time, starting with whatever blocks the next sprint. For each item, propose one action and say why:

- Stale: keep it (and say what would move it), merge it into another issue, or close it as not planned.
- No acceptance criteria: draft them from the story and its parent Feature.
- No Tasks: draft the Tasks.
- Worth splitting: draft two or more smaller stories, each with acceptance criteria, under the same Feature.
- No estimate: suggest one in story points (1, 2, 3, 5 or 8), with a reason. The product owner sets it.
- Duplicates and overlaps: say what they share, which one to keep, what to move into it (acceptance criteria, open Tasks and Bugs, useful detail) and which to close. Keep the one that's further along, such as one in the current sprint or with an open pull request. If a merged story would be too big for one sprint, suggest moving only the shared part.
- No parent: suggest the parent, one level up.
- Epics and Features with no open work: suggest closing it, or the stories it still needs. Only the product owner changes Epics and Features.

Keep the list short enough to decide on in one sitting. If it's long, propose the ten that matter most first.

## 5. Apply what's approved

Do only what the product owner has approved, item by item:

- Before you create a Task or story, check for existing issues, as the agent rules describe.
- Edit story bodies to add acceptance criteria, create Tasks and new stories with the right type and parent in the same step, and link parents.
- Close an issue only when the product owner has said to close that issue, with a short comment that says why. Use 'not planned' for anything dropped.
- Merge two issues only when the product owner has approved that merge, using the steps below.
- Don't set Iteration, Estimate or priority. List them for the product owner to set on the board.

To merge an issue into the one you're keeping:

1. Check for an open pull request that refers to the issue you're closing. If there is one, stop and ask the product owner.
2. Add the acceptance criteria and detail it has that the kept issue doesn't. Keep what is already there.
3. Move its open Tasks and Bugs to the kept story: `gh api -X POST repos/<owner>/<repo>/issues/<kept>/sub_issues -F sub_issue_id=<id> -F replace_parent=true`. The id is the issue's `id`, not its number. Leave closed ones where they are.
4. Check that the kept issue has everything, then comment on the other one with `Merged into #<kept>` and what moved.
5. Close it as a duplicate: `gh api -X PATCH repos/<owner>/<repo>/issues/<number> -f state=closed -f state_reason=duplicate`.
6. Tell the product owner if the kept story now needs a new estimate.

When you're done, add a comment to the 'Backlog grooming' Discussion, if it exists, listing what changed with links.
