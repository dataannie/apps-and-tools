# Add the framework to an existing repo

Use this guide when your project already has a GitHub repo with code, and you want to run it with this framework. You add the framework's files to the repo through a pull request, set up the issue types and project board, and bring your existing issues into the work item hierarchy. If no code exists yet, [set up a new project](setup-new-project.md) from the template instead.

In the links below, replace `ORG` with your organisation, and `OWNER/REPO` with your repo. Pages that are only on the GitHub website, not in the GitHub mobile app, are in code blocks so you can copy them into a desktop browser.

## What changes in your repo

The framework adds its own files and leaves yours alone:

| Added | What it is |
| --- | --- |
| `docs/framework/`, `docs/upgrades/`, `docs/roles.md`, `docs/team-template.md` | Agent rules, setup and upgrade docs, the role catalogue and charter template |
| `.claude/skills/` (`setup`, `team-setup`, `standup`, `sprint-planning`, `sprint-review`, `backlog-grooming`) | The `/setup` skill, the `/team-setup` interview it uses, and the skills for the optional ceremonies |
| `.github/workflows/needs-parent.yml` | Labels issues that have no parent |
| `.github/workflows/framework-*.yml` | Framework release checks and upgrades |
| `tools/framework.py`, `tests/test_framework_tool.py` | The script those workflows run, and its tests |
| `.framework.yml` | How your project takes framework upgrades |
| `CLAUDE.md` | Loads the agent rules. If you already have one, you add one line to it |

[`manifest.txt`](manifest.txt) is the exact list of framework-owned files. Upgrades replace those and never touch anything else, so your code, CI, deploy workflows and README stay yours.

The framework doesn't add CI or a deploy workflow to an existing repo. The template's `ci.yml` and `deploy.yml` are examples you can borrow from (see step 9).

## Before you start

- You need admin rights on the repo, and on the organisation or personal account that owns it.
- You need read access to the framework repo, [dataannie/scrum-agents-poc](https://github.com/dataannie/scrum-agents-poc). It is private, so ask its owner to add you if the page doesn't open.
- Have [Claude Code](https://claude.com/claude-code) installed, and Python 3.12 on your machine for step 4.
- Check that nothing in your repo already lives at the paths in the table above. If something does, rename yours first.

## Once per organisation or account

Skip these if another project under the same owner already uses the framework.

1. Set up the issue types. Open your organisation's settings (or, for a personal account, your own settings), then go to 'Planning' > 'Issue types'. Keep Task, Bug and Feature, and add `Epic` and `User Story`. If your organisation already has its own issue types, map them to these five before going on.

    ```
    https://github.com/organizations/ORG/settings
    ```

    For a personal account:

    ```
    https://github.com/settings
    ```

2. Check the issue fields. On the same 'Planning' page, open 'Issue fields' and check that Priority, Effort, Start date and Target date are there.

## Steps for this repo

3. Make a branch. Clone your repo, or pull the latest `main`, and make a branch for the setup, for example `feature/add-scrum-framework`. Don't add the framework straight to `main`.

4. Copy in the framework files. Clone the framework next to your repo and run its upgrade command from your repo's root. It copies every framework-owned file and writes a summary you can paste into the pull request.

    ```sh
    git clone https://github.com/dataannie/scrum-agents-poc.git ../scrum-framework
    python ../scrum-framework/tools/framework.py upgrade --new ../scrum-framework --body ../framework-pr.md
    cp ../scrum-framework/.framework.yml .
    ```

    Once the framework has a numbered release, add `--branch v1.0.0` (or the latest version) to the `git clone`, so you start from a release rather than work in progress. See the [releases page](https://github.com/dataannie/scrum-agents-poc/releases).

5. Choose how you take upgrades. In `.framework.yml`, leave `source` as the framework repo and set `mode`. Use `pinned` if new releases should wait until someone assesses them. Use `tracking` if you want upgrade pull requests automatically after a notice period, which suits small teams. [Pinned or tracking](upgrading.md#pinned-or-tracking) compares them. `/setup` asks this too, so you can change it in step 11.

6. Add the agent rules to `CLAUDE.md`.
    - If your repo has no `CLAUDE.md`, copy the framework's: `cp ../scrum-framework/CLAUDE.md .`
    - If it has one, put `@docs/framework/agent-rules.md` on its own line near the top, then a `## Project rules` heading above your existing content. Your rules then sit below the framework's, and upgrades never touch this file.

    The framework rules end with a 'Code' section written for the template's Python layout (`src/`, `tests/`, `pytest`). Under 'Project rules', describe your own language, layout and test command, and say that they replace the framework's Code section.

7. Open the pull request. Commit, push the branch and open a pull request, pasting `../framework-pr.md` into its description. Check that your CI passes, then merge. If your project doesn't use Python, `tests/test_framework_tool.py` won't run in your CI. The framework workflows run it on their own Python.

8. Copy the project board and link it. Open the framework repo's 'Projects' tab, open "Scrum PoC", click '...' (top right) > 'Make a copy', and choose your repo's owner.

    ```
    https://github.com/dataannie/scrum-agents-poc/projects
    ```

    Then, in the new project:
    - In 'Settings' > 'Iteration', set the sprint length and the first sprint's start date.
    - In '...' > 'Workflows' > 'Auto-add to project', select your repo, set the filter to `is:issue,pr is:open`, and turn it on. This adds new issues only. Step 10 brings in the existing ones.

    Finally, in your repo's 'Projects' tab, click 'Link a project' and choose the copy.

    ```
    https://github.com/OWNER/REPO/projects
    ```

9. Check CI and deployment. Tests must pass in CI before a human merges, so make sure your CI runs on every pull request. If you want each issue to get a "Deployed to staging" comment, as in the template, copy the 'Note the deployment on the issues it closes' step from the template's [`deploy.yml`](../../.github/workflows/deploy.yml) into your own deploy workflow.

10. Bring in your existing issues.
    - Create the `needs-parent` label, with a description such as "Needs a parent issue":

        ```
        https://github.com/OWNER/REPO/labels
        ```

    - Create an Epic "Ways of working" with a Feature "Repo setup and docs" under it, for process and tooling work.
    - Add your open issues to the project board. On the board, click '+ Add item', type `#` and pick the repo, then select the issues to add.
    - Give each open issue a type and a parent. Within 6 hours the orphan check labels every issue still missing one `needs-parent`, and the board's Orphans view lists them. To label them straight away, run 'Flag issues without a parent' from the Actions tab:

        ```
        https://github.com/OWNER/REPO/actions/workflows/needs-parent.yml
        ```

    Claude Code can do most of this for you. See Getting started below.

11. Set up framework upgrades and agree the team.
    - Do the [one-off token setup](upgrading.md#before-you-start-once-per-project), so the project hears about new framework releases.
    - Install the Claude GitHub App on the repo, if it isn't there yet. An organisation owner may need to approve it. [Install the Claude GitHub App](https://github.com/apps/claude/installations/select_target).
    - Open Claude Code in the repo and run `/setup`. It asks about the project's goals, size and people, whether to pin or track framework versions, and which [release profile](release-profiles.md) and cadence to use. It then proposes who does what. Confirm it, then review and merge the pull request that adds `docs/team.md` and updates `.framework.yml`.

## Getting started

An existing project already has work in flight, so start by fitting that work into the hierarchy, then run sprints as normal.

1. Sort the backlog. The product owner names the Epics and Features the product already has. Then ask Claude Code to place the rest, for example: "Give every open issue without a type a type and a parent under these Features. Ask me about any you can't place." Agents create and parent Tasks and Bugs, and draft Stories, but leave Epics and Features to the product owner. Aim for an empty Orphans view.
2. Let work in progress finish. Open branches and pull requests can merge as they are. New work follows the [traceability conventions](ways-of-working.md#tracing-work-from-issue-to-code): one pull request per User Story on a branch `feature/<story>-<name>`, the Task number in each commit, and `Part of #<story>` plus `Closes #<task>` for each Task in the pull request.
3. Run your first sprint. Follow [Getting started](getting-started.md) from step 3. You plan the sprint, hand Tasks to agents and review what comes back.
