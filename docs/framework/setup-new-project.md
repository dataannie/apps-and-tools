# Set up a new project

Use this guide when no code exists yet. You create the repo from the framework's template, so it starts with the agent rules, workflows, CI and a staging deploy already in place. If you already have a repo with code, follow [Add the framework to an existing repo](setup-existing-project.md) instead.

Setup takes about 30 minutes. In the links below, replace `ORG` with your organisation, and `OWNER/REPO` with the new repo.

Several pages are only on the GitHub website, not in the GitHub mobile app. Those links are in code blocks so you can copy them into a desktop browser.

## Before you start

- You need admin rights on the organisation or personal account that will own the repo.
- You need read access to the framework repo, [dataannie/scrum-agents-poc](https://github.com/dataannie/scrum-agents-poc). It is private, so ask its owner to add you if the page doesn't open.
- Have [Claude Code](https://claude.com/claude-code) installed.

## Once per organisation or account

Issue types and issue fields live on the organisation or account, so every repo under it shares them. Skip these two steps if another project under the same owner already uses the framework.

1. Set up the issue types. Open your organisation's settings (or, for a personal account, your own settings), then go to 'Planning' > 'Issue types'. Keep Task, Bug and Feature, and add `Epic` and `User Story`.

    ```
    https://github.com/organizations/ORG/settings
    ```

    For a personal account:

    ```
    https://github.com/settings
    ```

2. Check the issue fields. On the same 'Planning' page, open 'Issue fields' and check that Priority, Effort, Start date and Target date are there.

## Steps for each project

3. Create the repo. Open the framework repo's template page, pick the owner, name the repo, and leave 'Include all branches' off.

    ```
    https://github.com/dataannie/scrum-agents-poc/generate
    ```

    In the new repo, rename the package in `pyproject.toml`. Leave `source` in `.framework.yml` pointing at the framework repo, because that's where upgrades come from.

4. Copy the project board. Open the framework repo's 'Projects' tab, open "Scrum PoC", click '...' (top right) > 'Make a copy', and choose the new owner. The copy keeps fields, views and workflows, but not the items.

    ```
    https://github.com/dataannie/scrum-agents-poc/projects
    ```

    Then, in the new project:
    - In 'Settings' > 'Iteration', set the sprint length and the first sprint's start date.
    - In '...' > 'Workflows' > 'Auto-add to project', select the new repo, set the filter to `is:issue,pr is:open`, and turn it on.

5. Link the repo to the project. In the new repo, open the 'Projects' tab, click 'Link a project' and choose the copy.

    ```
    https://github.com/OWNER/REPO/projects
    ```

6. Create the `needs-parent` label. The orphan check adds it anyway, but creating it first lets you set a colour and a description, such as "Needs a parent issue".

    ```
    https://github.com/OWNER/REPO/labels
    ```

7. Give Claude access. Install the Claude GitHub App on the new repo. An organisation owner may need to approve it. [Install the Claude GitHub App](https://github.com/apps/claude/installations/select_target).

8. Create the Ways of working Epic. In the new repo, create an Epic "Ways of working" with a Feature "Repo setup and docs" under it. Process, tooling and docs work goes there. See [Create a work item with a parent](getting-started.md#create-a-work-item-with-a-parent).

9. Set up framework upgrades. Do the [one-off token setup](upgrading.md#before-you-start-once-per-project), so the project hears about new framework releases. You can also create a User Story such as "Keep the framework up to date" under the Repo setup and docs Feature. Put its number in `upgrade_parent` in `.framework.yml`, and upgrade Tasks get a parent automatically.

10. Agree the team. Open Claude Code in the new repo and run `/setup`. It asks about the project's goals, size and people. It also asks whether the project pins its framework version or tracks new releases, and which [release profile](release-profiles.md) and cadence it uses. Confirm the proposed setup, then review and merge the pull request that adds `docs/team.md` and updates `.framework.yml`. For the gated profile, it also gives you the GitHub steps for environments and the Release field.

### Check that it works

Create a test User Story with a Task under it, then ask Claude Code to implement the Story, for example "implement #2". Review and merge its pull request. The Task should close, move to Done on the board and get a "Deployed to staging" comment. The Story should get the same comment.

## Getting started

1. Replace the placeholder. `src/app/` is a placeholder with one smoke test. Replace it with your product code when the first real Task needs it, and keep at least one test so CI and the staging deploy have work to do. If your product isn't Python, update `ci.yml` and `deploy.yml`, and describe your stack under 'Project rules' in `CLAUDE.md`. Both workflows belong to your project, and upgrades never change them.
2. Write the first Epic and Feature. The product owner captures what the product should do as an Epic, with Features under it.
3. Run your first sprint. Follow [Getting started](getting-started.md) from step 2. You have an agent draft stories, plan the sprint, hand Tasks to agents and review what comes back.
4. Edit the README. The README came from the template and now belongs to your project. Rewrite it to describe your product, and keep a link to the framework docs in `docs/framework/`.
