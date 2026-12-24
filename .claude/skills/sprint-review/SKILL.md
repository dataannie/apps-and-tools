---
name: sprint-review
description: Prepare the sprint review and handle what comes back. Builds a short slide deck of the stories with work merged in the sprint, for a person to demo to stakeholders who may not have a GitHub account, and turns stakeholder feedback from any channel into draft backlog items. Use when the user asks for a sprint review, demo slides, a sprint summary for stakeholders, or to process review feedback.
---

# Sprint review

A person runs the review and demos the work. You prepare the deck and, afterwards, turn feedback into backlog items. The ceremony is described in `docs/framework/ceremonies.md`.

Never close, accept or reprioritise a story, and never set Iteration. Those are the product owner's calls.

## 1. Check the setting

Run `python tools/framework.py ceremony review`. If it prints `off`, tell the user the sprint review is off and that `/setup` can switch it on, then stop.

## 2. Build the deck

1. Ask for the first day of the sprint if the user hasn't said, and suggest 7 days ago.
2. Run `python tools/framework.py review <owner>/<repo> --since <YYYY-MM-DD> --label "<sprint name>" > sprint-review.md`. It makes a Marp slide deck: a title, a list of what was finished, one slide per story with its acceptance criteria and pull requests, and a feedback slide.
3. Rewrite the story slides for stakeholders: say what each story lets someone do, in plain words, in no more than four short points. Keep the story and pull request numbers at the bottom. Leave out internal detail such as commit conventions, unless the audience is the team itself.
4. Add a speaker note to each story slide (`<!-- ... -->`) with what to show in the demo, taken from the acceptance criteria.
5. Show the deck to the user and change it until they're happy. Then render it with `npx --yes @marp-team/marp-cli@4 sprint-review.md --pptx` (or `--pdf`) and tell them where the file is. If Chrome isn't installed, suggest running the 'Framework review' workflow from the 'Actions' tab instead, which renders both.

Don't commit the deck to the repo. It's a handout, not project code.

## 3. Turn feedback into backlog items

Stakeholders give feedback however suits them: a form, email, chat or notes from the meeting. Ask the user to paste it in or give you the file, such as a form export.

1. Group the feedback into distinct points. Quote each one briefly, without names unless the user wants them kept.
2. Check the points against existing issues, as the agent rules describe under 'Check for existing issues'. Then, for each point, propose one of:
   - a new User Story, drafted with acceptance criteria, under the Feature it belongs to
   - a Bug, under the story it was found against
   - a comment on an existing issue, when it adds to work already in the backlog
   - reopening a closed issue, or a new one that links to it, when finished or dropped work comes up again
   - no action, with a reason (for example, already done or out of scope)
3. Show the whole list to the user and let them change it. When they confirm, create the items with the right type and parent in the same step, as the agent rules require, add the `feedback` label, and leave Iteration empty. If you can't tell the parent, ask. Don't create Epics or Features.
4. If the 'Sprint review' Discussion exists, add a short comment that lists what came back and the issues it became.
