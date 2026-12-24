# Roles for a mixed human and agent team

This is the catalogue the `/team-setup` interview draws on. It lists the roles a scrum project can need, who usually fills each one, and how the structure changes with project size. The result for a specific project lives in `docs/team.md`.

## The principle

Think of the agents as a consultancy. They brainstorm, advise, do the routine work and supply individual contributors. The humans are the client. They make the decisions, review and approve the work, and are accountable for it.

The principle gives four rules:

1. Every role has a named human who is Accountable. An agent can be Responsible (does the work) or Consulted (gives advice), never Accountable.
2. Decisions stay human unless explicitly delegated. A delegation is written in the team charter with who delegated it, what it covers, its limits and when it's reviewed. Nothing is delegated by default.
3. Agents propose and humans approve. Agents can create drafts, Tasks, Bugs and pull requests on their own, because none of those change anything until a human accepts them.
4. Agents say when they are unsure. When a call needs judgement the charter doesn't cover, an agent asks the accountable human instead of guessing.

## Who fills a role

| Marking | Meaning |
| --- | --- |
| Human | A person does the work and makes the calls. Agents may help on request |
| Mixed | Agents do much of the work; a person directs it, reviews it and makes the calls |
| Agent | Agents do the work end to end; a person reviews the output and stays accountable |

Even an Agent role has an accountable human. "Agent" says who does the work, not who owns it.

## Decisions reserved for humans

Unless the charter delegates one, these always need a human:

- Product vision, goals and priorities
- Creating or changing Epics and Features
- What goes into a sprint
- Architecture and technology choices that are hard to reverse
- Accepting a story as done (acceptance criteria met)
- Approving and merging every pull request
- Releases to production (and, in the gated profile, accepting a release in pre-production), and anything that touches production data
- Security, privacy and compliance exceptions
- Spending money, and commitments to people outside the team
- Changing the team structure, roles or delegations

## Role catalogue

| Role | Default | Human holds | Agents provide |
| --- | --- | --- | --- |
| Sponsor / stakeholder | Human | Funding, goals, final say on scope and dates | Status summaries, demo notes |
| Product owner | Human | Vision, backlog priority, Epics and Features, sprint scope, accepting stories | Drafting stories and acceptance criteria, splitting features, research, competitor and user analysis |
| Scrum master / delivery lead | Mixed | Running ceremonies, removing blockers, team health, process changes | Sprint reports, burndown and flow metrics, orphan and stale-issue checks, retro prompts, meeting notes |
| Tech lead / architect | Human | Architecture decisions, technical standards, technical risk | Design options with trade-offs, decision records (ADRs), spikes and prototypes, dependency research |
| Developer | Mixed | Owning a component, reviewing and merging, hard or sensitive changes | Implementing Tasks and Bugs, refactoring, writing tests, opening pull requests |
| Code reviewer | Mixed | Approving every pull request | A first-pass review for bugs, style and convention breaks before the human review |
| Tester / QA | Mixed | Test strategy, signing off acceptance | Test plans, automated tests, exploratory test scripts, bug reports with repro steps |
| UX / designer | Human or Mixed | Design decisions, user research with real users | Wireframe drafts, copy, accessibility checks, design options |
| DevOps / platform | Mixed | Production access, environments, cost, incident decisions | CI and deploy workflows, infrastructure as code, monitoring setup, runbooks |
| Security reviewer | Mixed | Risk acceptance, security exceptions, access decisions | Dependency and code scanning, threat model drafts, security review of pull requests |
| Business analyst / researcher | Agent | Checking findings, deciding what matters | Requirements analysis, research, process maps, summaries of documents |
| Technical writer | Agent | Reviewing docs for accuracy and tone | README, how-to guides, release notes, API docs |
| Release manager | Human | Go / no-go for a release to production, release timing. In a Medium project the tech lead holds this role | Release notes, change lists, checklists, back-merge pull requests for hotfixes |
| Data / domain expert | Human | Domain rules, data meaning, compliance in the domain | Data profiling, drafting domain rules for the expert to check |

A role marked Human here can still become Mixed if the team asks for it, and a Mixed role can lean further to agents if the team is comfortable. What can't change without an explicit delegation is who decides.

## Sizing

Pick the size from the number of humans and how long the project runs. When a project sits between two sizes, choose the smaller one and grow later.

### Small: 1 to 2 people, or a few weeks

- One person is product owner, scrum master and reviewer. If there's a second, they take tech lead and reviewer.
- Agents do most of the building, testing, docs and research.
- Keep ceremonies light: a 15-minute planning at the start of the week, an async daily update from agents, a short review and retro at the end.
- Use the trunk release profile ([release profiles](framework/release-profiles.md)), unless the project is high-risk.
- Main risk: the one human becomes a review bottleneck. Keep Tasks and pull requests small.

### Medium: 3 to 7 people, a few months

- A dedicated product owner and a tech lead. The scrum master can be part-time or shared with another role.
- Humans own components or areas; agents work as individual contributors on Tasks within them.
- Every pull request has a named human reviewer, ideally the owner of that area.
- Full scrum ceremonies, with agents preparing the inputs (draft sprint goal, metrics, retro data).
- Use the gated release profile ([release profiles](framework/release-profiles.md)). The tech lead is the release manager.

### Large: 8 or more people, or several teams

- Split into teams of 3 to 7 people, each with its own product owner (or a product owner with area owners) and scrum master.
- A chief product owner or product manager owns the overall backlog, and a release manager owns releases.
- Use the gated release profile ([release profiles](framework/release-profiles.md)).
- A scrum of scrums (or similar) coordinates teams. Agents can prepare the cross-team dependency list for it.
- Agents are attached to a team, not shared loosely, so each agent's work has a clear accountable human.
- Expect more formal decision records and security review.

### Risk raises the bar

Whatever the size, a project that handles personal or regulated data, has live users, or moves money needs:

- A named security reviewer (human accountable).
- Two human approvals for changes in sensitive areas, if the team can staff it.
- No delegation of production releases or data access to agents.

## Azure DevOps comparison

| Azure DevOps | Here |
| --- | --- |
| Team (with its own backlog and area path) | A team in the charter, with its own Project view filtered by label or assignee |
| Security groups and permissions | The decision rights and delegations in the charter. GitHub permissions on a private repo can't enforce them, so agents follow the charter by convention |
| Assigned To | The issue assignee, plus the Project's 'Worker' field (Human or Agent) |
| Process template roles (Product Owner, Scrum Master) | The role catalogue above |
