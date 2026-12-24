# Team charter: <project name>

<!--
This is the template the /team-setup interview fills in and saves as docs/team.md.
You can also fill it in by hand. Roles and defaults are explained in docs/roles.md.
-->

Agreed by <name> on <date>. Review it on <date>, or sooner if the team or the project changes.

## Project

| | |
| --- | --- |
| Goal | <one sentence: what this project achieves> |
| Success looks like | <how you'll know it worked, ideally measurable> |
| Duration | <start date to target date, or number of sprints> |
| Size | <Small, Medium or Large, from docs/roles.md> |
| Risk | <for example: personal data, live users, payments, none of these> |
| Constraints | <deadlines, budget, technology, compliance> |

## People

| Person | GitHub | Skills and experience | Hours per week | Wants to do more of | Wants to avoid |
| --- | --- | --- | --- | --- | --- |
| <name> | `<login>` | <skills> | <hours> | <preferences> | <preferences> |

## Agents

| Agent | Used for | Directed by |
| --- | --- | --- |
| Claude Code | <for example: implementing Tasks, tests, docs, first-pass review> | <name> |

## Roles

Every role has one accountable human. Agents can be responsible for doing the work, never accountable for it.

| Role | Filled by | Accountable | Responsible | Responsibilities |
| --- | --- | --- | --- | --- |
| Product owner | Human | <name> | <name>, agents draft stories | <what this person owns on this project> |
| Scrum master | Mixed | <name> | <name>, agents prepare reports | <...> |
| Tech lead | Human | <name> | <name>, agents advise | <...> |
| Developer | Mixed | <name> | <names>, agents implement Tasks | <...> |
| Code reviewer | Mixed | <name> | <name>, agents do a first pass | <...> |
| Tester | Mixed | <name> | agents write tests, <name> signs off | <...> |

## Who decides

| Decision | Decided by | Agents can |
| --- | --- | --- |
| Epics, Features and priorities | <name> | Suggest and draft |
| Sprint scope | <name> | Propose a draft sprint goal |
| Architecture | <name> | Give options with trade-offs |
| Accepting a story as done | <name> | Check acceptance criteria and report |
| Merging pull requests | <name or names> | Never merge |
| Releases to production | <name> | Prepare release notes and checklists |
| Changing this charter | <name> | Suggest changes |
| Adopting a framework upgrade | <name> | Assess the impact, open the upgrade pull request |

## Delegations

Decisions the humans have explicitly handed to agents. Anything not listed here stays human.

| Decision | Delegated to | Limits | Delegated by | Review on |
| --- | --- | --- | --- | --- |
| <none yet> | | | | |

## Ways of working

| Ceremony | When | Who attends | Agent support |
| --- | --- | --- | --- |
| Sprint planning | <day, time> | <names> | Draft sprint goal, story breakdown into Tasks |
| Daily update | <async or meeting> | <names> | Summary of agent progress and blockers |
| Sprint review | <day, time> | <names> | Demo notes, what changed this sprint |
| Retrospective | <day, time> | <names> | Data on cycle time, review wait time, rework |

## Framework upgrades

How this project takes new versions of the scrum-agents framework. The setting lives in `.framework.yml`; see `docs/framework/versioning.md`.

| Setting | Value |
| --- | --- |
| Mode | <pinned or tracking> |
| Notice period (tracking only) | <days, default 7> |
| Who assesses each release | <name> |
| Who decides to upgrade | <name> |

## Gaps and risks

| Gap or risk | Plan |
| --- | --- |
| <for example: nobody with security experience> | <for example: agent security scan on every PR, <name> accountable, get an external review before launch> |
