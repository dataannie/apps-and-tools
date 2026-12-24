# Team charter: apps-and-tools

Agreed by Annie on 2026-12-24. Review it on 2027-01-14, or sooner if the team or the project changes.

## Project

| | |
| --- | --- |
| Goal | A personal collection of small, custom productivity apps and tools |
| Success looks like | Not stated |
| Duration | Ongoing |
| Size | Small |
| Risk | None stated. Apps are published to GitHub Pages |
| Constraints | Each app is self-contained and uses the stack that suits it |

## People

| Person | GitHub | Skills and experience | Hours per week | Wants to do more of | Wants to avoid |
| --- | --- | --- | --- | --- | --- |
| Annie | `dataannie` | Not stated | Not stated | Not stated | Not stated |

## Agents

| Agent | Used for | Directed by |
| --- | --- | --- |
| Claude Code | Planning stories and Tasks, implementing them, tests, docs, first-pass review | Annie |

## Roles

Every role has one accountable human. Agents can be responsible for doing the work, never accountable for it.

| Role | Filled by | Accountable | Responsible | Responsibilities |
| --- | --- | --- | --- | --- |
| Product owner | Human | Annie | Annie, agents draft stories | Epics, Features, priorities, sprint scope, accepting stories |
| Developer | Mixed | Annie | Agents implement Tasks | Build apps and tools |
| Code reviewer | Mixed | Annie | Annie, agents do a first pass | Review and merge every pull request |

Scrum master, tech lead and tester are not separate roles in a team of one. Annie holds them, and agents prepare reports and write tests.

## Who decides

| Decision | Decided by | Agents can |
| --- | --- | --- |
| Epics, Features and priorities | Annie | Suggest and draft |
| Sprint scope | Annie | Propose a draft sprint goal |
| Architecture | Annie | Give options with trade-offs |
| Accepting a story as done | Annie | Check acceptance criteria and report |
| Merging pull requests | Annie | Never merge |
| Releases to production | Annie | Prepare release notes and checklists |
| Changing this charter | Annie | Suggest changes |
| Adopting a framework upgrade | Annie | Assess the impact, open the upgrade pull request |

## Delegations

Decisions the humans have explicitly handed to agents. Anything not listed here stays human.

| Decision | Delegated to | Limits | Delegated by | Review on |
| --- | --- | --- | --- | --- |
| Building a requested story without a separate go-ahead (`agent_start: autonomous`) | Claude Code | Annie can say "plan only" for any request. Agents never merge | Annie | 2027-01-14 |

## Ways of working

| Ceremony | When | Who attends | Agent support |
| --- | --- | --- | --- |
| Sprint planning | On demand | Annie | Draft sprint goal, story breakdown into Tasks |
| Daily update | On demand (`/standup`) | Annie | Summary of agent progress and blockers |
| Sprint review | Off | | |
| Retrospective | Off | | |
| Backlog grooming | On demand (`/backlog-grooming`) | Annie | Report of stale, unready, oversized, duplicate and orphaned items |

## Framework upgrades

How this project takes new versions of the scrum-agents framework. The setting lives in `.framework.yml`; see `docs/framework/versioning.md`.

| Setting | Value |
| --- | --- |
| Mode | pinned |
| Who assesses each release | Annie |
| Who decides to upgrade | Annie |

## Gaps and risks

| Gap or risk | Plan |
| --- | --- |
| No CI runs tests on pull requests | Story #17 adds a workflow |
| One person holds every role and reviews every merge | Agents do a first-pass review on each pull request |
