# Upgrade to the latest framework version

Use this guide when your project already runs the framework and a new version is out. A project keeps the framework's files as normal files in its own repo. They only change when a human merges an upgrade pull request, so the team always reviews exactly what its agents follow. To release a new version of the framework itself, see [releasing.md](releasing.md).

Your installed version is in [`VERSION`](VERSION). The framework's releases, and what each one changes, are on its [releases page](https://github.com/dataannie/scrum-agents-poc/releases) and in its [changelog](CHANGELOG.md). Until the first numbered release (1.0.0) is out, there's nothing to upgrade to yet.

In the links below, replace `OWNER/REPO` with your project. Pages that are only on the GitHub website, not in the GitHub mobile app, are in code blocks so you can copy them into a desktop browser.

## Before you start (once per project)

The upgrade workflows need a token, because the default `GITHUB_TOKEN` can't read another private repo or change workflow files, and pull requests it opens don't run CI. Skip this if your project already has a `FRAMEWORK_TOKEN` secret that hasn't expired.

1. Create a fine-grained personal access token. Under 'Repository access', choose 'Only select repositories' and pick the framework repo and your project. Give it read and write access to 'Contents', 'Issues', 'Pull requests' and 'Workflows'.

    ```
    https://github.com/settings/personal-access-tokens/new
    ```

    If the framework repo belongs to a different owner than the project, one fine-grained token can't cover both. Make the framework repo public, or use a classic token with the `repo` and `workflow` scopes.

2. Add the token to the project as an Actions secret named `FRAMEWORK_TOKEN`:

    ```
    https://github.com/OWNER/REPO/settings/secrets/actions/new
    ```

3. Note the expiry. Put the token's expiry date in the team's calendar. When it lapses, the weekly check fails and says so on the Actions tab.

4. Give upgrades a parent (optional). Create a User Story such as "Keep the framework up to date" under your Ways of working Epic's "Repo setup and docs" Feature, and put its number in `upgrade_parent` in `.framework.yml`. Upgrade Tasks then get a parent automatically.

## Pinned or tracking

`mode` in `.framework.yml` says how your project hears about new versions. `/setup` asks which fits, and the product owner can change it at any time.

| | Pinned | Tracking |
| --- | --- | --- |
| Suits | Medium and large organisations with a change process | Small and personal projects |
| New patch or minor release | An "Upgrade framework to vX.Y.Z" issue with the impact. Nothing else | The same issue, then an upgrade pull request once the release is `notice_days` old (default 7) |
| New major release | The issue, plus the upgrade guide in `docs/upgrades/` | Same as pinned: a human decides |
| Who starts the upgrade | A human, by running 'Framework upgrade' | The 'Framework check' workflow, after the notice period |
| Who merges | A human | A human |

The 'Framework check' workflow runs every Monday at 07:00 UTC. To check for a new release now, run it by hand:

```
https://github.com/OWNER/REPO/actions/workflows/framework-check.yml
```

## Upgrade steps

1. Assess the upgrade. Open the "Upgrade framework to vX.Y.Z" issue in your repo. Read the 'Ways of working impact' for every release since yours, then work through the issue's checklist. For a major version, also read `docs/upgrades/v<major>.md`.
2. Open the upgrade pull request. In tracking mode it opens itself after the notice period. Otherwise open the 'Framework upgrade' workflow, click 'Run workflow', and enter the version, or leave it empty for the latest. You can skip versions, and the pull request shows the impact of every release in between.

    ```
    https://github.com/OWNER/REPO/actions/workflows/framework-upgrade.yml
    ```

3. Check local edits. The pull request lists any framework files your project had edited. The upgrade overwrites them, so move anything you want to keep into `CLAUDE.md` or another project file before merging.
4. Tell the team, then merge. Tell the team what changes, then review and merge the upgrade pull request. To roll back, revert the pull request.

If you close an upgrade pull request without merging, tracking mode won't reopen it for that version. It opens one again when the next release passes its notice period.

## Getting started after an upgrade

1. Check the version. `docs/framework/VERSION` now shows the new version, and the upgrade issue is closed.
2. Check your project rules. Read the changed [agent rules](agent-rules.md) next to your `CLAUDE.md`. Where a rule in your 'Project rules' section now repeats or contradicts the framework's, tidy it up in a normal Task.
3. Revisit the team charter if decision rights moved. If the release's impact says decisions moved between people and agents, run `/setup` again in Claude Code and merge the updated `docs/team.md`.
4. Carry on. Agents pick up the new rules in their next session. Mention the changes at the next sprint planning or retro, so people know what to expect.

## What the framework owns

[`manifest.txt`](manifest.txt) lists the framework-owned files: the agent rules and framework docs, the skills (`/setup`, `/team-setup` and the ceremony skills), the role catalogue and charter template, the framework workflows and `tools/framework.py`. An upgrade replaces them. Everything else belongs to the project and is never touched, including:

- `CLAUDE.md`. It loads the framework rules with `@docs/framework/agent-rules.md` and holds the project's own rules below that line. Put local rules there, not in the framework files.
- `docs/team.md`, `README.md`, `.claude/settings.json`, `ci.yml`, `deploy.yml` and the product code.
- `.framework.yml`, which says how the project takes upgrades.

## Adopt versioning in a project created before 1.0.0

Projects made from the template before versioning existed have no `VERSION`, so they count as `0.0.0`.

1. Copy these files from the framework repo into the project, unchanged: `tools/framework.py`, `.github/workflows/framework-upgrade.yml` and `.framework.yml`. Set `mode` in `.framework.yml`.
2. Do the [one-off setup](#before-you-start-once-per-project) above.
3. Run 'Framework upgrade' with the latest version. The pull request adds all framework files, and lists those that differ from the project's copies.
4. Before merging, replace the project's `CLAUDE.md` with the framework's (the import line and a Project rules section), and move any rules the project added into that section.
