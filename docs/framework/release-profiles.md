# Release profiles

A release profile sets how finished work reaches production. You pick one when you run `/setup`, and it's saved as `release_profile` in `.framework.yml`. Run `/setup` again to change it.

| | Trunk | Gated |
| --- | --- | --- |
| Best for | Personal and small projects, no live users at risk | Medium and large projects, and any project with live users, personal data or payments |
| Branches | `feature/*` into `main` | `feature/*` into `release/*`, then `release/*` into `main`; `hotfix/*` for urgent fixes |
| Deploys | Every merge to `main` goes to staging, as today | `release/*` goes to pre-production, `main` goes to production, each behind a human approval |
| Release cadence | `continuous` | `sprint`, `feature` or `on-demand` |
| Human gates | Review and merge each story | Review and merge each story, accept the release in pre-production, approve production |

Both profiles keep every rule in the [agent rules](agent-rules.md): one pull request per User Story, Tasks closed by the pull request, agents never merge.

## Trunk

This is the flow in [Ways of working](ways-of-working.md). A story's branch `feature/<story>-<name>` merges to `main`, and the merge deploys. You need nothing else.

## Gated

```text
feature/40-login ─┐
feature/41-reset ─┼─► release/2027-01 ──► (pre-production) ──► main ──► (production)
feature/42-audit ─┘          ▲                                  ▲
                             │ back-merge                       │
                             └──────────── hotfix/urgent-bug ───┘
```

- `feature/*`: one branch and one pull request per User Story, as before, but the pull request targets the open `release/*` branch instead of `main`. Keep it short, so a story fits in a sprint.
- `release/<name>`: the bundle for one release, for example `release/2027-01` or `release/sprint-12`. It is the integration branch. Pushing to it deploys to 'pre-production', after the people required by the `pre-production` environment approve. The release branch is the staging point, and the approval controls the deploy. You don't need a throwaway branch to hold features back from an automatic deploy.
- `main`: production. It only accepts merges from `release/*` or `hotfix/*`, and a human merges them. A `Main source` check fails any other pull request into `main`. A push to `main` deploys to 'production', after the `production` approval.
- `hotfix/<name>`: branches from `main`, fixes the problem, and goes back to `main` through a pull request. It has a parent story and a Bug like any other change.

### Release names

Name the branch by the cadence: `release/<year>-<month>` or `release/sprint-<n>` for `sprint`, `release/<feature-name>` for `feature`, and `release/<year>-<month>-<day>` for `on-demand`.

### The release pull request

When a `release/*` branch is ready, open a pull request from it into `main`. A workflow comments on it with every story and Task in the release, read from the pull requests merged into the branch, so the product owner can see what is shipping. The pull request doesn't close any story. Stories stay open until the product owner accepts them.

### Hotfixes flow back

A hotfix on `main` that doesn't reach the open release branch is lost at the next release. When a `hotfix/*` pull request merges, a workflow opens a pull request from `main` into each open `release/*` branch on the same day. A human merges each back-merge once the hotfix has proven stable. Feature branches pick the fix up when they next update from their release branch.

### Roles and decisions

| Decision | Who | Why |
| --- | --- | --- |
| What goes into a release | Product owner, with the tech lead advising on what is technically ready | The product owner owns priorities and value |
| Accepting the release in pre-production | Product owner | "It is what we wanted" |
| Approving the release to production | Release manager. In a Medium project, the tech lead holds this role | "It is safe to ship": go or no-go on timing and risk, separate from product value |
| Merging a release or hotfix pull request into `main` | A human, the release manager | Agents never merge |
| Merging a hotfix back-merge pull request | A human, once the hotfix is stable | Agents open them, people merge |

No role here can be delegated to an agent on a project with live users, personal data or payments. See [roles](../roles.md).

### Tracing releases

A 'Release' field on the GitHub Project (text or single select) records which release each story belongs to. Set it when a story's pull request is opened against a `release/*` branch. The release pull request summary lists the same stories, so the board and the pull request agree.

### Manual GitHub steps

The workflows don't need secrets, but GitHub needs these set up once per repository. `/setup` gives you the exact links for your repository.

1. Create the environments. Create `pre-production` and `production` under Settings > Environments, and add the people from the table above as required reviewers. Without reviewers the deploys run with no human approval.
2. Add the release field. Add a `Release` field to the GitHub Project.
3. Add the required check. Add the `Main source` check as a required status check on `main`, if your plan supports branch rules. Without it, the check still fails visibly but doesn't block the merge.

### What the framework does not do

The starter kit's `deploy.yml` deploys every push to `main` to staging. When you move to the gated profile, delete it or change it to run on `release/*`, so `main` isn't deployed twice.

The deploy jobs build the package and publish it as a run artifact, like the staging deploy does in the starter kit. Replace the publish step with your real deployment. The framework supplies the branch rules, approvals and back-merge pull requests.
