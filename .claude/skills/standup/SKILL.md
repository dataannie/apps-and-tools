---
name: standup
description: Run the daily standup on demand. Prints the standup summary (done, planned, blockers, waiting on humans) and can post it to the project's 'Daily standup' Discussion. Use when the user asks for a standup, a standup summary, or what happened since the last standup.
---

# Standup on demand

The standup ceremony is described in `docs/framework/ceremonies.md`. This skill runs it now, whatever the schedule.

1. Check the setting with `python tools/framework.py ceremony standup`. If it prints `off`, tell the user the standup is off and that `/setup` can switch it on, then stop.
2. Print the summary with `python tools/framework.py standup <owner>/<repo>`, using the repo from `git remote get-url origin`. It counts from the start of the previous working day. If the user names a starting point, such as "since Tuesday", pass it with `--since` as an ISO 8601 date and time.
3. Show the summary to the user. Lead with the 'Waiting on humans' table, because that is what they can act on now.
4. Ask whether to post it to the 'Daily standup' Discussion. If they say yes, start the workflow:

   ```bash
   gh api -X POST repos/<owner>/<repo>/actions/workflows/framework-standup.yml/dispatches -f ref=main
   ```

   The workflow posts its own summary, counted from the last standup in the Discussion, so it can differ a little from the one you showed.

If the workflow fails because Discussions are off, tell the user to turn them on. The page only works in the desktop web version, so give it as plain text in a code block: `https://github.com/<owner>/<repo>/settings`, then tick 'Discussions' under 'Features'.

People update their own tickets during the standup. Don't change Status, Iteration or Worker on their tickets yourself. You can add the `escalate` label to an item when the user asks.
