# Framework versions

This starter kit is released as numbered versions, so projects created from it can stay on a version they know and upgrade when they choose. The number says how much a team's ways of working change, not how much code changed.

## What the number means

| Bump | Means | Example | What a team has to do |
| --- | --- | --- | --- |
| Major (2.0.0) | Changes what people or agents must do, or who decides | Agents may merge docs-only pull requests; a new required setup step | Decide whether to adopt it, using the upgrade guide in `docs/upgrades/` |
| Minor (1.3.0) | Adds something optional. Existing behaviour is unchanged unless the team opts in | A new skill; a new optional workflow | Read the impact note when reviewing the upgrade |
| Patch (1.2.1) | Fixes or clarifies, with no change in behaviour | A wording fix; a workflow bug fix | Skim the upgrade |

Two rules decide borderline cases:

- Anything that loosens a human control is major, however small the diff. That covers an agent gaining a decision right, a review or approval step being removed, or a check being turned off.
- When in doubt, pick the bigger bump. A team can always take a minor release quickly, but a hidden process change in a patch breaks trust in the numbers.

[`VERSION`](VERSION) holds the current version. `0.0.0` means nothing has been released yet.

## The changelog

[`CHANGELOG.md`](CHANGELOG.md) has one section per release, newest first, under an `Unreleased` section that collects changes as they merge. Every framework pull request adds its line to `Unreleased` in the same pull request.

Both files live in `docs/framework/`, not the repo root, so a project's own `CHANGELOG.md` and version never clash with the framework's.

Each release section starts with a 'Ways of working impact' block, written before the release is cut:

```markdown
## 1.3.0 (2027-01-10)

### Ways of working impact
- Who is affected: Scrum master, agents
- What changes: Agents can post a sprint summary on request with /sprint-report
- Decision rights: none change
- Actions for the team: none required; try /sprint-report at the next review
- Rollback: revert the upgrade pull request

### Changes
- feat: add /sprint-report skill (#52)
```

The upgrade issues and pull requests in each project copy this block, so whoever assesses the upgrade reads the impact first and the change list second.

A major release also adds `docs/upgrades/v<major>.md` with the steps to adopt it, any manual GitHub settings (with links), and what to tell the team.

## Announcing majors early

A planned major goes into an `Upcoming` section of the changelog at least one release before it ships. Teams on a pinned version can then plan their assessment before the release arrives.
