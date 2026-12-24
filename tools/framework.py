"""Helpers for framework releases and upgrades.

Run from the repo root, for example ``python tools/framework.py --help``.
The workflows in .github/workflows/framework-*.yml call this script; it uses
only the standard library so it runs on a bare GitHub runner.
"""

from __future__ import annotations

import argparse
import datetime
import difflib
import fnmatch
import itertools
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

MANIFEST = Path("docs/framework/manifest.txt")
CONFIG = Path(".framework.yml")
CHANGELOG = "docs/framework/CHANGELOG.md"
VERSION_FILE = "docs/framework/VERSION"


# --- configuration -----------------------------------------------------------


def read_config(path: Path = CONFIG) -> dict[str, str]:
    """Read the flat ``key: value`` pairs in .framework.yml."""
    config: dict[str, str] = {}
    for line in path.read_text().splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" in line:
            key, value = line.split(":", 1)
            config[key.strip()] = value.strip().strip("\"'")
    return config


def is_framework_repo(repository: str, config: dict[str, str]) -> bool:
    """True when ``repository`` (owner/name) is the framework repo itself."""
    return repository.lower() == config.get("source", "").lower()


# --- manifest ----------------------------------------------------------------


def read_manifest(path: Path = MANIFEST) -> list[str]:
    patterns = []
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            patterns.append(line)
    return patterns


def _segments_match(path: list[str], pattern: list[str]) -> bool:
    if not pattern:
        return not path
    if pattern[0] == "**":
        return any(_segments_match(path[i:], pattern[1:]) for i in range(len(path) + 1))
    return bool(path) and fnmatch.fnmatchcase(path[0], pattern[0]) and _segments_match(path[1:], pattern[1:])


def is_managed(path: str, patterns: list[str]) -> bool:
    """True when ``path`` (relative, with /) is owned by the framework."""
    parts = path.split("/")
    return any(_segments_match(parts, p.split("/")) for p in patterns)


def managed_files(root: Path, patterns: list[str]) -> set[str]:
    """Framework-owned files that exist under ``root``."""
    found = set()
    for file in root.rglob("*"):
        if file.is_file() and ".git" not in file.relative_to(root).parts:
            rel = file.relative_to(root).as_posix()
            if is_managed(rel, patterns):
                found.add(rel)
    return found


# --- versions and the changelog -------------------------------------------------

VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
HEADING_RE = re.compile(r"^## (\S+)")


def parse_version(text: str) -> tuple[int, int, int]:
    match = VERSION_RE.match(text.strip().removeprefix("v"))
    if not match:
        raise ValueError(f"not a version number: {text!r}")
    return tuple(int(n) for n in match.groups())


def bump_kind(old: str, new: str) -> str:
    """'major', 'minor' or 'patch' for a move from ``old`` to ``new``."""
    o, n = parse_version(old), parse_version(new)
    if n <= o:
        raise ValueError(f"{new} is not newer than {old}")
    if n[0] != o[0]:
        return "major"
    if n[1] != o[1]:
        return "minor"
    return "patch"


def changelog_sections(text: str) -> dict[str, str]:
    """Map each ``## <name>`` heading in the changelog to the text under it."""
    sections: dict[str, str] = {}
    name, lines = None, []
    for line in text.splitlines():
        match = HEADING_RE.match(line)
        if match:
            if name:
                sections[name] = "\n".join(lines).strip()
            name, lines = match.group(1), []
        elif name:
            lines.append(line)
    if name:
        sections[name] = "\n".join(lines).strip()
    return sections


def prepare_release(text: str, version: str, today: datetime.date) -> str:
    """Turn the Unreleased section into the section for ``version``."""
    parse_version(version)
    if version in changelog_sections(text):
        raise ValueError(f"The changelog already has {version}")
    if not changelog_sections(text).get("Unreleased"):
        raise ValueError("The changelog has nothing under Unreleased")
    new_heading = f"## Unreleased\n\n## {version} ({today.isoformat()})"
    return re.sub(r"^## Unreleased$", new_heading, text, count=1, flags=re.MULTILINE)


def cmd_release_notes(args: argparse.Namespace) -> int:
    notes = changelog_sections(Path(CHANGELOG).read_text()).get(args.version)
    if not notes:
        print(f"{CHANGELOG} has no section for {args.version}", file=sys.stderr)
        return 1
    print(notes)
    return 0


def cmd_prepare_release(args: argparse.Namespace) -> int:
    old = Path(VERSION_FILE).read_text().strip()
    kind = "first" if old == "0.0.0" else bump_kind(old, args.version)
    changelog = Path(CHANGELOG)
    changelog.write_text(prepare_release(changelog.read_text(), args.version, datetime.date.today()))
    Path(VERSION_FILE).write_text(args.version + "\n")
    print(f"Prepared {args.version} ({kind} release, from {old}). Check the impact block in {CHANGELOG}.")
    return 0


# --- upgrades ----------------------------------------------------------------------


def releases_between(text: str, installed: str, target: str) -> list[tuple[str, str]]:
    """Changelog sections newer than ``installed`` up to ``target``, newest first."""
    low, high = parse_version(installed), parse_version(target)
    found = []
    for heading, body in changelog_sections(text).items():
        try:
            version = parse_version(heading)
        except ValueError:
            continue
        if low < version <= high:
            found.append((heading, body))
    return sorted(found, key=lambda item: parse_version(item[0]), reverse=True)


def impact_report(text: str, installed: str, target: str) -> str:
    """Markdown with every release's notes between two versions."""
    kind = "first install" if installed == "0.0.0" else bump_kind(installed, target)
    lines = [f"**v{installed} → v{target}** ({kind})", ""]
    if kind == "major":
        major = parse_version(target)[0]
        lines += [f"This is a major upgrade. Read `docs/upgrades/v{major}.md` in the new version before you decide.", ""]
    for version, body in releases_between(text, installed, target):
        lines += [f"### v{version}", "", re.sub(r"^### ", "#### ", body, flags=re.MULTILINE), ""]
    return "\n".join(lines).strip() + "\n"


def _same(a: Path, b: Path) -> bool:
    return a.is_file() and b.is_file() and a.read_bytes() == b.read_bytes()


def apply_upgrade(project: Path, new: Path, old: Path | None) -> dict[str, list[str]]:
    """Replace the framework-owned files in ``project`` with those in ``new``.

    ``old`` is the framework at the installed version, used to spot files the
    project edited locally. Without it, every changed file is reported as
    possibly edited. Returns lists of added, updated, removed and edited files.
    """
    new_patterns = read_manifest(new / MANIFEST)
    old_patterns = read_manifest(project / MANIFEST) if (project / MANIFEST).exists() else []
    incoming = managed_files(new, new_patterns)
    current = managed_files(project, old_patterns + new_patterns)
    result: dict[str, list[str]] = {"added": [], "updated": [], "removed": [], "edited": []}

    for rel in sorted(current):
        mine = project / rel
        if old is None:
            edited = rel in incoming and not _same(mine, new / rel)
        else:
            edited = not _same(mine, old / rel)
        if edited and rel not in (VERSION_FILE, CHANGELOG):
            result["edited"].append(rel)
        if rel not in incoming:
            mine.unlink()
            result["removed"].append(rel)

    for rel in sorted(incoming):
        target = project / rel
        if target.exists() and _same(target, new / rel):
            continue
        result["updated" if target.exists() else "added"].append(rel)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(new / rel, target)
    return result


def upgrade_body(report: str, changes: dict[str, list[str]], exact_old: bool) -> str:
    lines = ["## Ways of working impact", "", report, "## Files", ""]
    for key, label in [("added", "Added"), ("updated", "Updated"), ("removed", "Removed")]:
        if changes[key]:
            lines.append(f"- {label}: " + ", ".join(f"`{f}`" for f in changes[key]))
    if changes["edited"]:
        why = "were edited in this project" if exact_old else "differ from the new version and may have local edits"
        lines += [
            "",
            f"**Check these:** the following framework files {why}. This upgrade overwrites them. "
            "Move anything you want to keep into `CLAUDE.md` or another project-owned file before merging.",
            "",
        ]
        lines += [f"- `{f}`" for f in changes["edited"]]
    lines += [
        "",
        "## Before merging",
        "",
        "- [ ] Read the impact above and agree any changes to how the team works",
        "- [ ] Tell the team what changes, if anything",
        "- [ ] Do any manual steps in the upgrade guide (major upgrades only)",
        "",
        "Nothing changes in this project until this pull request is merged. To roll back, revert it.",
    ]
    return "\n".join(lines) + "\n"


def tracking_target(installed: str, releases: list[dict], notice_days: int, now: datetime.datetime) -> str:
    """The newest release a tracking project should get an upgrade PR for, or ''.

    Only minor and patch releases within the installed major qualify, and only
    once they have been published for ``notice_days``. A first install
    (0.0.0) and majors are left to a human, as in pinned mode.
    """
    if installed == "0.0.0":
        return ""
    current = parse_version(installed)
    best = ""
    for release in releases:
        try:
            version = parse_version(release["tagName"])
        except ValueError:
            continue
        published = datetime.datetime.fromisoformat(release["publishedAt"].replace("Z", "+00:00"))
        if (
            version[0] == current[0]
            and version > current
            and now - published >= datetime.timedelta(days=notice_days)
            and (not best or version > parse_version(best))
        ):
            best = ".".join(map(str, version))
    return best


def cmd_tracking_target(args: argparse.Namespace) -> int:
    releases = json.load(sys.stdin)
    now = datetime.datetime.now(datetime.timezone.utc)
    print(tracking_target(args.installed, releases, args.notice_days, now))
    return 0


def cmd_kind(args: argparse.Namespace) -> int:
    print("first install" if args.installed == "0.0.0" else bump_kind(args.installed, args.target))
    return 0


def cmd_impact(args: argparse.Namespace) -> int:
    print(impact_report(Path(args.changelog).read_text(), args.installed, args.target), end="")
    return 0


def cmd_upgrade(args: argparse.Namespace) -> int:
    new = Path(args.new)
    old = Path(args.old) if args.old else None
    installed = Path(VERSION_FILE).read_text().strip() if Path(VERSION_FILE).exists() else "0.0.0"
    target = (new / VERSION_FILE).read_text().strip()
    report = impact_report((new / CHANGELOG).read_text(), installed, target)
    changes = apply_upgrade(Path("."), new, old)
    Path(args.body).write_text(upgrade_body(report, changes, exact_old=old is not None))
    print(f"Upgraded framework files from v{installed} to v{target}.")
    for key, files in changes.items():
        print(f"  {key}: {len(files)}")
    return 0


# --- changelog check -------------------------------------------------------------


def missing_changelog(changed: list[str], patterns: list[str]) -> list[str]:
    """Framework files changed without a changelog entry, or [] if all is well."""
    if CHANGELOG in changed:
        return []
    return sorted(f for f in changed if is_managed(f, patterns))


def changed_files(base: str) -> list[str]:
    out = subprocess.run(
        ["git", "diff", "--name-only", f"{base}...HEAD"], check=True, capture_output=True, text=True
    ).stdout
    return [line for line in out.splitlines() if line]


def cmd_check_changelog(args: argparse.Namespace) -> int:
    missing = missing_changelog(changed_files(args.base), read_manifest())
    if not missing:
        print("OK: no framework files changed, or the changelog has an entry.")
        return 0
    print(f"These framework files changed, but {CHANGELOG} has no entry for them:")
    for f in missing:
        print(f"  {f}")
    print("Add a line under 'Unreleased' in it, and update its impact block.")
    print("See docs/framework/versioning.md.")
    return 1


GATED_MAIN_SOURCES = ("release/", "hotfix/")


def main_source_error(profile: str, base: str, head: str) -> str | None:
    """Why a pull request into ``base`` from ``head`` breaks the release profile.

    Only the gated profile restricts ``main``: it takes merges from
    ``release/*`` and ``hotfix/*`` only. Returns None when the pull request is fine.
    """
    if profile != "gated" or base != "main":
        return None
    if head.startswith(GATED_MAIN_SOURCES):
        return None
    return (
        f"main only accepts pull requests from release/* or hotfix/* branches in the "
        f"gated release profile, not from '{head}'. Open the pull request against the "
        f"open release/* branch instead."
    )


def cmd_check_main_source(args: argparse.Namespace) -> int:
    error = main_source_error(read_config().get("release_profile", "trunk"), args.base, args.head)
    if error:
        print(error, file=sys.stderr)
        return 1
    return 0


def cmd_config(args: argparse.Namespace) -> int:
    print(read_config().get(args.key, args.default))
    return 0


CEREMONIES = ("standup", "planning", "review", "retro", "grooming")
DEFAULT_TIMEZONE = "Australia/Brisbane"


def ceremony_mode(config: dict[str, str], name: str) -> str:
    """``off``, ``on-demand`` or ``scheduled``. ``on`` means scheduled; a missing or unknown value means off."""
    value = config.get(f"ceremony_{name}", "off").lower()
    if value in ("on", "true", "yes", "scheduled"):
        return "scheduled"
    if value in ("on-demand", "on_demand", "manual"):
        return "on-demand"
    return "off"


def ceremony_enabled(config: dict[str, str], name: str) -> bool:
    """True when the ceremony is on demand or scheduled."""
    return ceremony_mode(config, name) != "off"


def cmd_ceremony(args: argparse.Namespace) -> int:
    config = read_config()
    if args.name == "timezone":
        print(config.get("ceremony_timezone", DEFAULT_TIMEZONE))
        return 0
    print(ceremony_mode(config, args.name))
    return 0 if ceremony_enabled(config, args.name) else 1


AGENT_STARTS = ("plan-only", "autonomous")


def agent_start(config: dict[str, str]) -> str:
    """``plan-only`` or ``autonomous``. A missing or empty value means plan-only; anything else is an error."""
    value = config.get("agent_start", "").lower() or "plan-only"
    if value not in AGENT_STARTS:
        raise ValueError(f"agent_start in {CONFIG} is '{value}'; use {' or '.join(AGENT_STARTS)}")
    return value


def cmd_agent_start(args: argparse.Namespace) -> int:
    try:
        print(agent_start(read_config()))
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


# --- standup -----------------------------------------------------------------

STALE_DAYS = 2


def previous_working_day(day: datetime.date) -> datetime.date:
    """The working day before ``day``: Friday for a Monday, otherwise the day before."""
    back = {0: 3, 6: 2}.get(day.weekday(), 1)
    return day - datetime.timedelta(days=back)


def _link(item: dict) -> str:
    return f"[#{item['number']}]({item['html_url']}) {item['title']}"


def _who(item: dict) -> str:
    return ", ".join(f"@{u['login']}" for u in item.get("assignees") or []) or f"@{item['user']['login']}"


def _age_days(item: dict, now: datetime.datetime) -> int:
    updated = datetime.datetime.fromisoformat(item["updated_at"].replace("Z", "+00:00"))
    return (now - updated).days


def standup_summary(
    merged: list[dict], open_prs: list[dict], issues: list[dict], now: datetime.datetime, since: object
) -> str:
    """The standup comment. Inputs are the lists the GitHub REST API returns."""
    tasks = [i for i in issues if "pull_request" not in i]
    labelled = lambda item, name: any(label["name"] == name for label in item.get("labels") or [])
    ready = [p for p in open_prs if not p.get("draft")]
    drafts = [p for p in open_prs if p.get("draft")]

    lines = [f"## Standup for {now.date().isoformat()}", "", f"### Done since {since}"]
    lines += [f"- {_link(p)} merged" for p in merged] or ["- Nothing merged"]

    lines += ["", "### Planned today"]
    planned = [f"- {_link(p)} (draft pull request, {_who(p)})" for p in drafts]
    planned += [
        f"- {_link(t)} ({_who(t)})" for t in tasks if (t.get("type") or {}).get("name") == "Task" and t.get("assignees")
    ]
    lines += planned or ["- Nothing in progress"]

    stale = [p for p in open_prs if _age_days(p, now) >= STALE_DAYS]
    blocked = [i for i in tasks if labelled(i, "blocked") or labelled(i, "escalate")]
    lines += ["", "### Blockers"]
    lines += [f"- {_link(i)} is {'escalated' if labelled(i, 'escalate') else 'blocked'}" for i in blocked]
    lines += [f"- {_link(p)} has had no update for {_age_days(p, now)} days" for p in stale]
    if not blocked and not stale:
        lines.append("- None")

    lines += ["", "### Waiting on humans", "", "| Who | Waiting on | Item |", "| --- | --- | --- |"]
    rows = []
    for p in ready:
        reviewers = [f"@{u['login']}" for u in p.get("requested_reviewers") or []] or [_who(p)]
        rows += [f"| {r} | Review | {_link(p)} |" for r in reviewers]
    rows += [f"| {_who(i)} | Escalation | {_link(i)} |" for i in tasks if labelled(i, "escalate")]
    lines += rows or ["| Nobody | Nothing is waiting | |"]
    return "\n".join(lines) + "\n"


def _gh_json(path: str, **params: str) -> object:
    cmd = ["gh", "api", "-X", "GET", path]
    for key, value in params.items():
        cmd += ["-f", f"{key}={value}"]
    out = subprocess.run(cmd, check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def _all_issues(repository: str, state: str) -> list[dict]:
    """Every issue (and pull request) in ``state``: open, closed or all."""
    issues: list[dict] = []
    for page in itertools.count(1):
        batch = _gh_json(f"repos/{repository}/issues", state=state, per_page="100", page=str(page))
        issues += batch
        if len(batch) < 100:
            return issues


QUIET_EXIT = 3


def standup_since(last: str | None, today: datetime.date, tz: datetime.tzinfo) -> datetime.datetime:
    """Where the standup counts from: the last standup, or else the start of the previous working day."""
    if last:
        return datetime.datetime.fromisoformat(last.replace("Z", "+00:00"))
    return datetime.datetime.combine(previous_working_day(today), datetime.time(), tz)


def is_quiet(merged: list[dict], updated_count: int) -> bool:
    """Nothing merged and no issue or pull request updated since the last standup."""
    return not merged and updated_count == 0


def cmd_standup(args: argparse.Namespace) -> int:
    from zoneinfo import ZoneInfo

    config = read_config()
    tz = ZoneInfo(config.get("ceremony_timezone", DEFAULT_TIMEZONE))
    now = datetime.datetime.now(datetime.timezone.utc)
    since = standup_since(args.since, now.astimezone(tz).date(), tz)
    stamp = since.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    repo = args.repository
    found = _gh_json("search/issues", q=f"repo:{repo} is:pr is:merged merged:>={stamp}", per_page="100")
    # The issues endpoint covers pull requests too, filtered by last update.
    updated = _gh_json(f"repos/{repo}/issues", state="all", since=stamp, per_page="1")
    if args.skip_quiet and is_quiet(found["items"], len(updated)):
        print(f"Nothing has changed since {stamp}, so there is no standup to post.", file=sys.stderr)
        return QUIET_EXIT
    open_prs = _gh_json(f"repos/{repo}/pulls", state="open", per_page="100")
    issues = _gh_json(f"repos/{repo}/issues", state="open", per_page="100")
    label = since.astimezone(tz).strftime("%Y-%m-%d %H:%M")
    print(standup_summary(found["items"], open_prs, issues, now, label), end="")
    return 0


# --- sprint planning ---------------------------------------------------------

VELOCITY_SPRINTS = 3


def _iteration_end(iteration: dict) -> datetime.date:
    start = datetime.date.fromisoformat(iteration["startDate"])
    return start + datetime.timedelta(days=int(iteration.get("duration", 7)))


def velocity(items: list[dict], today: datetime.date, sprints: int = VELOCITY_SPRINTS) -> float | None:
    """Average story points done per finished sprint, over the last ``sprints`` sprints.

    ``items`` is the ``items`` list from ``gh project item-list --format json``.
    Returns None when no sprint has finished yet.
    """
    done: dict[str, float] = {}
    starts: dict[str, str] = {}
    for item in items:
        iteration = item.get("iteration")
        if not iteration or _iteration_end(iteration) > today:
            continue
        title = iteration["title"]
        starts[title] = iteration["startDate"]
        done.setdefault(title, 0.0)
        if str(item.get("status", "")).lower() == "done" and item.get("estimate"):
            done[title] += float(item["estimate"])
    recent = sorted(starts, key=starts.get)[-sprints:]
    if not recent:
        return None
    return round(sum(done[t] for t in recent) / len(recent), 1)


def _has_criteria(body: str | None) -> bool:
    return "acceptance criteria" in (body or "").lower()


def planning_prep(issues: list[dict], items: list[dict] | None, today: datetime.date) -> str:
    """The planning prep: velocity, candidate stories and the gaps to fix before planning.

    ``issues`` are open issues from the REST API. ``items`` is the project board export, or
    None when the board can't be read; then velocity, estimates and sprints are left out.
    """
    board = {}
    for item in items or []:
        content = item.get("content") or {}
        if content.get("type") == "Issue":
            board[content.get("number")] = item
    stories = [
        i for i in issues if "pull_request" not in i and (i.get("type") or {}).get("name") == "User Story"
    ]

    def in_sprint(story: dict) -> bool:
        iteration = (board.get(story["number"]) or {}).get("iteration")
        return bool(iteration) and _iteration_end(iteration) > today

    candidates = [s for s in stories if not in_sprint(s)]
    lines = ["## Sprint planning prep", ""]
    if items is None:
        lines += ["The project board couldn't be read, so velocity, estimates and sprints are left out.", ""]
    else:
        v = velocity(items, today)
        lines += [f"Velocity: {v} points a sprint over the last {VELOCITY_SPRINTS} finished sprints." if v is not None
                  else "Velocity: no finished sprints yet.", ""]

    lines += ["### Candidate stories", "", "| Story | Estimate | Tasks | Needs |", "| --- | --- | --- | --- |"]
    attention = 0
    for story in candidates:
        needs = []
        if not _has_criteria(story.get("body")):
            needs.append("acceptance criteria")
        tasks = (story.get("sub_issues_summary") or {}).get("total", 0)
        if not tasks:
            needs.append("Tasks")
        estimate = (board.get(story["number"]) or {}).get("estimate")
        if items is not None and not estimate:
            needs.append("an estimate")
        if any(label["name"] == "needs-parent" for label in story.get("labels") or []):
            needs.append("a parent")
        attention += bool(needs)
        shown = "" if items is None else (str(estimate) if estimate else "-")
        lines.append(f"| {_link(story)} | {shown} | {tasks} | {', '.join(needs) or 'Ready'} |")
    if not candidates:
        lines.append("| No open stories outside the current sprint | | | |")
    lines += ["", f"{attention} of {len(candidates)} stories need something before they can go into a sprint."]
    return "\n".join(lines) + "\n"


def cmd_planning(args: argparse.Namespace) -> int:
    from zoneinfo import ZoneInfo

    config = read_config()
    today = datetime.datetime.now(ZoneInfo(config.get("ceremony_timezone", DEFAULT_TIMEZONE))).date()
    issues = _gh_json(f"repos/{args.repository}/issues", state="open", per_page="100")
    items = None
    if args.project_items:
        items = json.loads(Path(args.project_items).read_text()).get("items", [])
    print(planning_prep(issues, items, today), end="")
    return 0


# --- sprint review -----------------------------------------------------------

REVIEW_DAYS = 7
REVIEW_POINTS = 4  # acceptance criteria shown on a slide before 'and N more'


def acceptance_criteria(body: str | None) -> list[str]:
    """The bullet points under an 'Acceptance criteria' line in an issue body."""
    lines = (body or "").splitlines()
    for i, line in enumerate(lines):
        if "acceptance criteria" in line.lower():
            found = []
            for item in lines[i + 1 :]:
                item = item.strip()
                if item.startswith(("- ", "* ")):
                    found.append(re.sub(r"^[-*]\s+(\[[ xX]\]\s+)?", "", item))
                elif item or found:
                    break
            return found
    return []


def review_deck(
    stories: list[dict],
    tasks: dict[int, list[dict]],
    prs: dict[int, list[dict]],
    label: str,
    feedback: str,
) -> str:
    """A Marp slide deck for the sprint review: one slide per finished story, then feedback."""
    slides = [
        "---\nmarp: true\ntheme: default\npaginate: true\nstyle: |\n  section { font-size: 24px; }\n---\n\n"
        f"# Sprint review\n\n{label}\n\n{len(stories)} {'story' if len(stories) == 1 else 'stories'} to show"
    ]
    if stories:
        slides.append("## What we finished\n\n" + "\n".join(f"- {s['title']}" for s in stories))
    else:
        slides.append("## What we finished\n\nNo story work was merged in this sprint.")
    for story in stories:
        n = story["number"]
        parts = [f"## {story['title']}", ""]
        criteria = acceptance_criteria(story.get("body"))
        if criteria:
            shown = [f"- {c}" for c in criteria[:REVIEW_POINTS]]
            if len(criteria) > REVIEW_POINTS:
                shown.append(f"- and {len(criteria) - REVIEW_POINTS} more")
            parts += ["What it does:", ""] + shown + [""]
        done = [t for t in tasks.get(n, []) if t.get("state") == "closed"]
        if done:
            parts.append(f"Tasks done: {len(done)} of {len(tasks[n])}")
        links = ", ".join(f"#{p['number']}" for p in prs.get(n, []))
        status = "accepted" if story.get("state") == "closed" else "waiting for acceptance"
        parts.append(f"Story #{n}, {status}" + (f", pull requests {links}" if links else ""))
        parts.append("\n<!-- Presenter: show it working here. -->")
        slides.append("\n".join(parts))
    slides.append("## Your feedback\n\n" + feedback)
    return "\n\n---\n\n".join(slides) + "\n"


PART_OF = re.compile(r"\bpart of\s+#(\d+)", re.IGNORECASE)


def sprint_stories(merged: list[dict], closed: list[dict]) -> tuple[list[int], dict[int, list[dict]]]:
    """Stories with work merged in the sprint, or accepted (closed) in it, and each one's merged pull requests."""
    prs: dict[int, list[dict]] = {}
    for pr in sorted(merged, key=lambda p: p["number"]):
        for number in {int(n) for n in PART_OF.findall(pr.get("body") or "")}:
            prs.setdefault(number, []).append(pr)
    numbers = list(prs)
    numbers += [
        i["number"]
        for i in closed
        if "pull_request" not in i
        and (i.get("type") or {}).get("name") == "User Story"
        and i.get("state_reason") != "not_planned"
        and i["number"] not in prs
    ]
    return numbers, prs


def cmd_review(args: argparse.Namespace) -> int:
    from zoneinfo import ZoneInfo

    config = read_config()
    today = datetime.datetime.now(ZoneInfo(config.get("ceremony_timezone", DEFAULT_TIMEZONE))).date()
    since = datetime.date.fromisoformat(args.since) if args.since else today - datetime.timedelta(days=REVIEW_DAYS)
    repo = args.repository
    stamp = since.isoformat()
    merged = _gh_json("search/issues", q=f"repo:{repo} is:pr is:merged merged:>={stamp}", per_page="100")["items"]
    closed = [
        i for i in _gh_json(f"repos/{repo}/issues", state="closed", since=stamp + "T00:00:00Z", per_page="100")
        if (i.get("closed_at") or "")[:10] >= stamp
    ]
    numbers, prs = sprint_stories(merged, closed)
    found = [_gh_json(f"repos/{repo}/issues/{n}") for n in numbers]
    stories = [i for i in found if (i.get("type") or {}).get("name") == "User Story"]
    tasks = {s["number"]: _gh_json(f"repos/{repo}/issues/{s['number']}/sub_issues") for s in stories}
    url = config.get("review_feedback_url", "")
    feedback = (
        f"Tell us what you think, and what you'd like next:\n\n{url}" if url
        else "Tell us what you think, and what you'd like next. Reply to the presenter by email or chat."
    )
    label = args.label or f"{since.isoformat()} to {today.isoformat()}"
    print(review_deck(stories, tasks, prs, label, feedback), end="")
    return 0


# --- backlog grooming --------------------------------------------------------

GROOMING_STALE_DAYS = 30
SPLIT_POINTS = 8  # the largest estimate; a story this size is worth splitting
SPLIT_TASKS = 8
DUPLICATE_RATIO = 0.85  # how alike two titles are, letter by letter
DUPLICATE_WORDS = 0.8  # the share of distinctive words two titles have in common, in any order
GROOMED_TYPES = ("User Story", "Task", "Bug")


def _type(issue: dict) -> str:
    return (issue.get("type") or {}).get("name", "")


def grooming_due(last: str | None, every_sprints: int, now: datetime.datetime) -> bool:
    """True when there's no earlier report, or the last one is at least ``every_sprints`` weeks old (less a day)."""
    if not last:
        return True
    then = datetime.datetime.fromisoformat(last.replace("Z", "+00:00"))
    return now - then >= datetime.timedelta(weeks=every_sprints) - datetime.timedelta(days=1)


def _parent(issue: dict) -> str:
    """'under #12', or 'no parent'."""
    number = (issue.get("parent_issue_url") or "").rsplit("/", 1)[-1]
    return f"under #{number}" if number else "no parent"


def _same_title(a: str, b: str) -> bool:
    """True when two titles are nearly the same text, or use nearly the same words in another order."""
    words, others = _title_words(a), _title_words(b)
    if words and len(words & others) / len(words | others) >= DUPLICATE_WORDS:
        return True
    return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio() >= DUPLICATE_RATIO


def possible_duplicates(issues: list[dict]) -> list[tuple[dict, dict]]:
    """Pairs of User Stories, Tasks or Bugs of the same type with matching titles."""
    pairs = []
    for kind in GROOMED_TYPES:
        same_type = [i for i in issues if _type(i) == kind]
        pairs += [(a, b) for a, b in itertools.combinations(same_type, 2) if _same_title(a["title"], b["title"])]
    return pairs


def grooming_report(issues: list[dict], items: list[dict] | None, now: datetime.datetime) -> str:
    """The backlog grooming report. ``issues`` are open issues from the REST API, ``items`` the board export or None."""
    issues = [i for i in issues if "pull_request" not in i]
    estimates = {
        (item.get("content") or {}).get("number"): item.get("estimate")
        for item in items or []
        if (item.get("content") or {}).get("type") == "Issue"
    }
    stories = [i for i in issues if _type(i) == "User Story"]
    sections: list[tuple[str, list[str]]] = []

    stale = [i for i in issues if _type(i) not in ("Epic", "Feature") and _age_days(i, now) >= GROOMING_STALE_DAYS]
    sections.append((
        f"No update for {GROOMING_STALE_DAYS} days or more",
        [f"- {_link(i)} ({_type(i) or 'no type'}, {_age_days(i, now)} days)" for i in stale],
    ))
    sections.append((
        "Stories without acceptance criteria",
        [f"- {_link(s)}" for s in stories if not _has_criteria(s.get("body"))],
    ))
    sections.append((
        "Stories without Tasks",
        [f"- {_link(s)}" for s in stories if not (s.get("sub_issues_summary") or {}).get("total")],
    ))
    big = []
    for s in stories:
        estimate = estimates.get(s["number"])
        tasks = (s.get("sub_issues_summary") or {}).get("total", 0)
        if estimate and float(estimate) >= SPLIT_POINTS:
            big.append(f"- {_link(s)} ({estimate} points)")
        elif tasks > SPLIT_TASKS:
            big.append(f"- {_link(s)} ({tasks} Tasks)")
    sections.append(("Worth splitting", big))
    if items is not None:
        sections.append(("Stories without an estimate", [f"- {_link(s)}" for s in stories if not estimates.get(s["number"])]))
    sections.append((
        "Possible duplicates",
        [
            f"- {_link(a)} ({_type(a)}, {_parent(a)}) and #{b['number']} {b['title']} ({_parent(b)})"
            for a, b in possible_duplicates(issues)
        ],
    ))
    sections.append((
        "Without a parent",
        [f"- {_link(i)}" for i in issues if any(label["name"] == "needs-parent" for label in i.get("labels") or [])],
    ))
    empty = []
    for i in issues:
        if _type(i) not in ("Epic", "Feature"):
            continue
        summary = i.get("sub_issues_summary") or {}
        if not summary.get("total"):
            empty.append(f"- {_link(i)} ({_type(i)}, no children)")
        elif summary.get("completed") == summary.get("total"):
            empty.append(f"- {_link(i)} ({_type(i)}, all children done)")
    sections.append(("Epics and Features with no open work", empty))

    lines = ["## Backlog grooming report", ""]
    if items is None:
        lines += ["The project board couldn't be read, so estimates are left out.", ""]
    found = sum(len(entries) for _, entries in sections)
    lines.append(f"{len(issues)} open issues checked, {found} {'thing' if found == 1 else 'things'} to look at.")
    for title, entries in sections:
        if entries:
            lines += ["", f"### {title}", ""] + entries
    return "\n".join(lines) + "\n"


def cmd_grooming(args: argparse.Namespace) -> int:
    config = read_config()
    now = datetime.datetime.now(datetime.timezone.utc)
    if args.last is not None:
        every = int(config.get("grooming_every_sprints", "4") or 4)
        if not grooming_due(args.last or None, every, now):
            print(f"The last report is less than {every} sprints old, so there is nothing to post.", file=sys.stderr)
            return QUIET_EXIT
    issues = _all_issues(args.repository, "open")
    items = json.loads(Path(args.project_items).read_text()).get("items", []) if args.project_items else None
    print(grooming_report(issues, items, now), end="")
    return 0


# --- similar issues ----------------------------------------------------------

SIMILAR_LIMIT = 5
SIMILAR_SCORE = 0.35  # the share of a title's distinctive words an issue has to contain
BODY_WEIGHT = 0.5  # a word in the description counts for less than one in the title
STOPWORDS = frozenset(
    "a an and any are as at be before by can do does each for from get has have i if in into is it its me my new no not "
    "of on one or our so than that the their them then they this to up use want was we when where which who will with "
    "you your".split()
)


def _words(text: str) -> set[str]:
    """The distinctive words in ``text``, with common endings removed so 'issues' matches 'issue'."""
    words = set()
    for word in re.findall(r"[a-z0-9]+", text.lower()):
        if word in STOPWORDS:
            continue
        for ending in ("ing", "ed", "es", "s", "e"):
            if word.endswith(ending) and not word.endswith("ss") and len(word) - len(ending) >= 3:
                word = word[: -len(ending)]
                break
        words.add(word)
    return words


def _title_words(title: str) -> set[str]:
    """The words in a title, without a story's 'As a <role>,' opening."""
    return _words(re.sub(r"^as an? [^,]+,", "", title.strip(), flags=re.IGNORECASE))


def similar_issues(title: str, issues: list[dict], limit: int = SIMILAR_LIMIT) -> list[dict]:
    """The issues closest to a proposed ``title``, best match first. Rare words count for more than common ones."""
    wanted = _title_words(title)
    candidates = [
        (issue, _title_words(issue["title"]), _words(issue.get("body") or ""))
        for issue in issues
        if "pull_request" not in issue and _type(issue) not in ("Epic", "Feature")
    ]
    weight = {
        word: math.log(1 + len(candidates) / (1 + sum(word in names or word in body for _, names, body in candidates)))
        for word in wanted
    }
    total = sum(weight.values())
    if not total:
        return []
    scored = []
    for issue, names, body in candidates:
        found = sum(weight[w] * (1 if w in names else BODY_WEIGHT if w in body else 0) for w in wanted)
        if found / total >= SIMILAR_SCORE:
            scored.append((found / total, issue))
    scored.sort(key=lambda pair: (-pair[0], pair[1]["state"] != "open", -pair[1]["number"]))
    return [issue for _, issue in scored[:limit]]


def similar_report(titles: list[str], issues: list[dict]) -> str:
    lines = []
    for title in titles:
        lines.append(f"{title}:")
        for issue in similar_issues(title, issues):
            state = issue["state"]
            if state == "closed" and issue.get("state_reason") in ("not_planned", "duplicate"):
                state = f"closed as {issue['state_reason'].replace('_', ' ')}"
            lines.append(f"- #{issue['number']} {issue['title']} ({_type(issue) or 'no type'}, {state}, {_parent(issue)})")
        if lines[-1] == f"{title}:":
            lines.append("- no similar issues")
    return "\n".join(lines) + "\n"


def cmd_similar(args: argparse.Namespace) -> int:
    print(similar_report(args.titles, _all_issues(args.repository, "all")), end="")
    return 0


def cmd_newer(args: argparse.Namespace) -> int:
    return 0 if parse_version(args.target) > parse_version(args.installed) else 1


def cmd_is_framework_repo(args: argparse.Namespace) -> int:
    print("true" if is_framework_repo(args.repository, read_config()) else "false")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(required=True)

    p = sub.add_parser("check-changelog", help="fail if framework files changed without a changelog entry")
    p.add_argument("base", help="the commit or branch the pull request merges into")
    p.set_defaults(func=cmd_check_changelog)

    p = sub.add_parser("is-framework-repo", help="print true if REPOSITORY is the framework source")
    p.add_argument("repository", help="owner/name, for example $GITHUB_REPOSITORY")
    p.set_defaults(func=cmd_is_framework_repo)

    p = sub.add_parser("check-main-source", help="fail if a pull request into main breaks the gated release profile")
    p.add_argument("base")
    p.add_argument("head")
    p.set_defaults(func=cmd_check_main_source)

    p = sub.add_parser("config", help="print a setting from .framework.yml")
    p.add_argument("key")
    p.add_argument("--default", default="")
    p.set_defaults(func=cmd_config)

    p = sub.add_parser("ceremony", help="print off, on-demand or scheduled for a ceremony (exit 1 when off), or the timezone")
    p.add_argument("name", choices=[*CEREMONIES, "timezone"])
    p.set_defaults(func=cmd_ceremony)

    p = sub.add_parser("agent-start", help="print plan-only or autonomous (exit 1 when the setting isn't valid)")
    p.set_defaults(func=cmd_agent_start)

    p = sub.add_parser("standup", help="print the standup summary for REPOSITORY (needs gh and GH_TOKEN)")
    p.add_argument("repository", help="owner/name")
    p.add_argument("--since", help="when the last standup was posted (ISO 8601); default: the previous working day")
    p.add_argument("--skip-quiet", action="store_true", help=f"exit {QUIET_EXIT} without output when nothing changed")
    p.set_defaults(func=cmd_standup)

    p = sub.add_parser("planning", help="print the sprint planning prep for REPOSITORY (needs gh and GH_TOKEN)")
    p.add_argument("repository", help="owner/name")
    p.add_argument("--project-items", help="a file from 'gh project item-list --format json', for velocity and estimates")
    p.set_defaults(func=cmd_planning)

    p = sub.add_parser("review", help="print a Marp slide deck of the stories finished in the sprint (needs gh)")
    p.add_argument("repository", help="owner/name")
    p.add_argument("--since", help=f"first day of the sprint (YYYY-MM-DD); default: {REVIEW_DAYS} days ago")
    p.add_argument("--label", help="the sprint's name for the title slide")
    p.set_defaults(func=cmd_review)

    p = sub.add_parser("grooming", help="print the backlog grooming report for REPOSITORY (needs gh)")
    p.add_argument("repository", help="owner/name")
    p.add_argument("--project-items", help="a file from 'gh project item-list --format json', for estimates")
    p.add_argument(
        "--last",
        help=f"when the last report was posted (ISO 8601, or empty for never); exit {QUIET_EXIT} if the next isn't due",
    )
    p.set_defaults(func=cmd_grooming)

    p = sub.add_parser("similar", help=f"print up to {SIMILAR_LIMIT} existing issues like each proposed TITLE (needs gh)")
    p.add_argument("repository", help="owner/name")
    p.add_argument("titles", nargs="+", metavar="title", help="the title of an issue you're about to create, in quotes")
    p.set_defaults(func=cmd_similar)

    p = sub.add_parser("newer", help="exit 0 if TARGET is newer than INSTALLED, else 1")
    p.add_argument("installed")
    p.add_argument("target")
    p.set_defaults(func=cmd_newer)

    p = sub.add_parser("release-notes", help="print the changelog section for a version")
    p.add_argument("version")
    p.set_defaults(func=cmd_release_notes)

    p = sub.add_parser("prepare-release", help="set the version and move Unreleased under it in the changelog")
    p.add_argument("version")
    p.set_defaults(func=cmd_prepare_release)

    p = sub.add_parser("impact", help="print the impact of every release between two versions")
    p.add_argument("installed")
    p.add_argument("target")
    p.add_argument("--changelog", default=CHANGELOG, help="the changelog of the target version")
    p.set_defaults(func=cmd_impact)

    p = sub.add_parser("kind", help="print major, minor, patch or 'first install' for an upgrade")
    p.add_argument("installed")
    p.add_argument("target")
    p.set_defaults(func=cmd_kind)

    p = sub.add_parser("tracking-target", help="read releases JSON on stdin, print the version a tracking project upgrades to")
    p.add_argument("installed")
    p.add_argument("notice_days", type=int)
    p.set_defaults(func=cmd_tracking_target)

    p = sub.add_parser("upgrade", help="replace framework files with a new version's, run from the project root")
    p.add_argument("--new", required=True, help="checkout of the framework at the target version")
    p.add_argument("--old", help="checkout of the framework at the installed version, if it exists")
    p.add_argument("--body", required=True, help="where to write the pull request body")
    p.set_defaults(func=cmd_upgrade)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
