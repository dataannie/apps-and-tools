import datetime
import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("framework", ROOT / "tools" / "framework.py")
framework = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(framework)

PATTERNS = ["VERSION", "docs/framework/**", ".github/workflows/framework-*.yml", ".claude/skills/team-setup/**"]


def test_manifest_matching():
    assert framework.is_managed("VERSION", PATTERNS)
    assert framework.is_managed("docs/framework/agent-rules.md", PATTERNS)
    assert framework.is_managed(".github/workflows/framework-check.yml", PATTERNS)
    assert framework.is_managed(".claude/skills/team-setup/SKILL.md", PATTERNS)
    assert not framework.is_managed("docs/team.md", PATTERNS)
    assert not framework.is_managed(".github/workflows/ci.yml", PATTERNS)
    assert not framework.is_managed("src/VERSION", PATTERNS)


def test_repo_manifest_covers_framework_files():
    patterns = framework.read_manifest(ROOT / framework.MANIFEST)
    for path in ["docs/framework/VERSION", "docs/framework/CHANGELOG.md", "docs/framework/agent-rules.md", "tools/framework.py"]:
        assert framework.is_managed(path, patterns), path
    for path in ["CLAUDE.md", "README.md", ".framework.yml", "docs/team.md"]:
        assert not framework.is_managed(path, patterns), path


def test_missing_changelog():
    assert framework.missing_changelog(["src/app/x.py"], PATTERNS) == []
    assert framework.missing_changelog(["VERSION", framework.CHANGELOG], PATTERNS) == []
    assert framework.missing_changelog(["docs/framework/a.md", "src/x.py"], PATTERNS) == ["docs/framework/a.md"]


def test_read_config(tmp_path):
    cfg = tmp_path / ".framework.yml"
    cfg.write_text("# comment\nsource: Owner/Repo  # the repo\nmode: tracking\nnotice_days: 3\n")
    config = framework.read_config(cfg)
    assert config == {"source": "Owner/Repo", "mode": "tracking", "notice_days": "3"}
    assert framework.is_framework_repo("owner/repo", config)
    assert not framework.is_framework_repo("owner/other", config)


def test_ceremony_enabled_defaults_to_off():
    assert not framework.ceremony_enabled({}, "standup")
    assert not framework.ceremony_enabled({"ceremony_standup": "off"}, "standup")
    assert framework.ceremony_enabled({"ceremony_standup": "on"}, "standup")
    assert not framework.ceremony_enabled({"ceremony_standup": "on"}, "retro")


def test_ceremony_mode():
    assert framework.ceremony_mode({}, "standup") == "off"
    assert framework.ceremony_mode({"ceremony_standup": "on"}, "standup") == "scheduled"
    assert framework.ceremony_mode({"ceremony_standup": "scheduled"}, "standup") == "scheduled"
    assert framework.ceremony_mode({"ceremony_standup": "on-demand"}, "standup") == "on-demand"
    assert framework.ceremony_enabled({"ceremony_standup": "on-demand"}, "standup")
    assert framework.ceremony_mode({"ceremony_standup": "sometimes"}, "standup") == "off"


def test_agent_start():
    assert framework.agent_start({}) == "plan-only"
    assert framework.agent_start({"agent_start": ""}) == "plan-only"
    assert framework.agent_start({"agent_start": "plan-only"}) == "plan-only"
    assert framework.agent_start({"agent_start": "Autonomous"}) == "autonomous"
    with pytest.raises(ValueError, match="plan-only or autonomous"):
        framework.agent_start({"agent_start": "sometimes"})


def test_agent_start_command(tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    config = tmp_path / ".framework.yml"
    config.write_text("mode: pinned\n")
    assert framework.main(["agent-start"]) == 0
    assert capsys.readouterr().out == "plan-only\n"
    config.write_text("agent_start: autonomous  # build straight away\n")
    assert framework.main(["agent-start"]) == 0
    assert capsys.readouterr().out == "autonomous\n"
    config.write_text("agent_start: always\n")
    assert framework.main(["agent-start"]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "always" in captured.err


def _utc(text):
    return datetime.datetime.fromisoformat(text).replace(tzinfo=datetime.timezone.utc)


def test_previous_working_day():
    assert framework.previous_working_day(datetime.date(2026, 12, 14)) == datetime.date(2026, 12, 11)  # Monday
    assert framework.previous_working_day(datetime.date(2026, 12, 15)) == datetime.date(2026, 12, 14)
    assert framework.previous_working_day(datetime.date(2026, 12, 13)) == datetime.date(2026, 12, 11)  # Sunday


def test_standup_since():
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("Australia/Brisbane")
    last = framework.standup_since("2026-12-10T22:00:00Z", datetime.date(2026, 12, 14), tz)
    assert last == _utc("2026-12-10T22:00:00")
    default = framework.standup_since(None, datetime.date(2026, 12, 14), tz)
    assert default == datetime.datetime(2026, 12, 11, tzinfo=tz)


def test_is_quiet():
    assert framework.is_quiet([], 0)
    assert not framework.is_quiet([{"number": 1}], 0)
    assert not framework.is_quiet([], 2)


def _item(number, title, login="annie", **extra):
    return {
        "number": number,
        "title": title,
        "html_url": f"https://example.test/{number}",
        "user": {"login": login},
        "updated_at": "2026-12-14T00:00:00Z",
        **extra,
    }


def test_standup_summary_sections():
    now = _utc("2026-12-14T22:00:00")
    merged = [_item(10, "feat: login")]
    prs = [
        _item(11, "draft work", draft=True),
        _item(12, "ready work", requested_reviewers=[{"login": "reviewer"}]),
        _item(13, "old work", updated_at="2026-12-10T00:00:00Z", draft=True),
    ]
    issues = [
        _item(20, "a task", type={"name": "Task"}, assignees=[{"login": "bot"}]),
        _item(21, "stuck", labels=[{"name": "escalate"}]),
    ]
    text = framework.standup_summary(merged, prs, issues, now, datetime.date(2026, 12, 11))
    assert "Done since 2026-12-11" in text and "#10" in text
    assert "#11" in text and "#20" in text.split("### Blockers")[0]
    assert "#21](https://example.test/21) stuck is escalated" in text
    assert "no update for 4 days" in text
    assert "| @reviewer | Review |" in text
    assert "| @annie | Escalation |" in text


def test_standup_summary_when_empty():
    text = framework.standup_summary([], [], [], _utc("2026-12-14T22:00:00"), datetime.date(2026, 12, 11))
    assert "Nothing merged" in text and "Nothing in progress" in text and "- None" in text
    assert "Nothing is waiting" in text


def _board(number, iteration=None, estimate=None, status="Todo"):
    item = {"content": {"type": "Issue", "number": number}, "status": status}
    if iteration:
        item["iteration"] = {"title": iteration[0], "startDate": iteration[1], "duration": 7}
    if estimate:
        item["estimate"] = estimate
    return item


def test_velocity_averages_the_last_finished_sprints():
    items = [
        _board(1, ("Sprint 1", "2026-11-16"), 8, "Done"),
        _board(2, ("Sprint 2", "2026-11-23"), 3, "Done"),
        _board(3, ("Sprint 2", "2026-11-23"), 5, "In progress"),
        _board(4, ("Sprint 3", "2026-11-30"), 5, "Done"),
        _board(5, ("Sprint 4", "2026-12-07"), 2, "Done"),
        _board(6, ("Sprint 5", "2026-12-14"), 8, "Done"),  # not finished on 14 December
    ]
    today = datetime.date(2026, 12, 14)
    assert framework.velocity(items, today) == round((3 + 5 + 2) / 3, 1)
    assert framework.velocity(items, today, sprints=4) == round((8 + 3 + 5 + 2) / 4, 1)
    assert framework.velocity([], today) is None


def _story(number, body="", tasks=0, labels=()):
    return _item(
        number,
        f"story {number}",
        type={"name": "User Story"},
        body=body,
        sub_issues_summary={"total": tasks},
        labels=[{"name": n} for n in labels],
    )


def test_planning_prep_lists_candidates_and_gaps():
    today = datetime.date(2026, 12, 14)
    issues = [
        _story(1, "Acceptance criteria:\n- works", tasks=2),
        _story(2, "", tasks=0, labels=["needs-parent"]),
        _story(3, "Acceptance criteria", tasks=1),
        _item(4, "a task", type={"name": "Task"}),
    ]
    items = [
        _board(1, estimate=3),
        _board(3, ("Sprint 5", "2026-12-14"), 5),
        _board(9, ("Sprint 4", "2026-12-07"), 4, "Done"),
    ]
    text = framework.planning_prep(issues, items, today)
    assert "Velocity: 4.0 points" in text
    assert "| [#1](https://example.test/1) story 1 | 3 | 2 | Ready |" in text
    assert "acceptance criteria, Tasks, an estimate, a parent" in text
    assert "story 3" not in text  # already in the current sprint
    assert "#4" not in text
    assert "1 of 2 stories need something" in text


def test_planning_prep_without_the_board():
    text = framework.planning_prep([_story(1, "Acceptance criteria", tasks=1)], None, datetime.date(2026, 12, 14))
    assert "couldn't be read" in text and "Velocity" not in text
    assert "| Ready |" in text


def test_acceptance_criteria():
    body = "Intro\n\nAcceptance criteria:\n- first\n* [x] second\n\nNotes after"
    assert framework.acceptance_criteria(body) == ["first", "second"]
    assert framework.acceptance_criteria("## Acceptance criteria\n\n- one\n- two") == ["one", "two"]
    assert framework.acceptance_criteria("nothing here") == []
    assert framework.acceptance_criteria(None) == []


def test_review_deck():
    stories = [_story(40, "Acceptance criteria:\n- users can log in", tasks=2)]
    tasks = {40: [{"state": "closed"}, {"state": "open"}]}
    prs = {40: [{"number": 41}]}
    deck = framework.review_deck(stories, tasks, prs, "Sprint 5", "Reply by email.")
    assert deck.startswith("---\nmarp: true")
    assert "1 story to show" in deck
    assert "- users can log in" in deck
    assert "Tasks done: 1 of 2" in deck
    assert "Story #40, waiting for acceptance, pull requests #41" in deck
    assert deck.rstrip().endswith("Reply by email.")
    assert deck.count("\n---\n") == 4  # front matter end, then three slide breaks


def test_review_deck_shortens_long_criteria():
    body = "Acceptance criteria:\n" + "\n".join(f"- point {i}" for i in range(7))
    deck = framework.review_deck([_story(40, body)], {}, {}, "Sprint 5", "Reply.")
    assert "- point 3" in deck and "- point 4" not in deck and "- and 3 more" in deck


def test_sprint_stories():
    merged = [
        {"number": 12, "body": "Part of #40\nCloses #42"},
        {"number": 11, "body": "part of #40"},
        {"number": 13, "body": "Fixes the build"},
    ]
    closed = [
        _story(50) | {"state_reason": "completed"},
        _story(40) | {"state_reason": "completed"},
        _story(51) | {"state_reason": "not_planned"},
        _item(52, "a task", type={"name": "Task"}),
    ]
    numbers, prs = framework.sprint_stories(merged, closed)
    assert numbers == [40, 50]
    assert [p["number"] for p in prs[40]] == [11, 12]


def test_review_deck_with_nothing_finished():
    deck = framework.review_deck([], {}, {}, "Sprint 5", "Reply by email.")
    assert "0 stories to show" in deck and "No story work was merged" in deck


def test_grooming_due():
    now = _utc("2026-12-14T00:00:00")
    assert framework.grooming_due(None, 4, now)
    assert not framework.grooming_due("2026-11-30T00:00:00Z", 4, now)
    assert framework.grooming_due("2026-11-17T00:00:00Z", 4, now)  # four weeks less a day
    assert framework.grooming_due("2026-11-30T00:00:00Z", 2, now)


def test_grooming_report():
    now = _utc("2026-12-14T00:00:00")
    issues = [
        _story(1, "Acceptance criteria\n- ok", tasks=2),
        _story(2, "", tasks=0, labels=["needs-parent"]) | {"updated_at": "2026-10-01T00:00:00Z"},
        _story(3, "Acceptance criteria", tasks=9) | {"title": "As a user, I can log in"},
        _story(4, "Acceptance criteria", tasks=1) | {"title": "As a user, I can log in."},
        _item(5, "a feature", type={"name": "Feature"}, sub_issues_summary={"total": 2, "completed": 2}),
        _item(6, "an epic", type={"name": "Epic"}, sub_issues_summary={"total": 0}),
        _item(7, "a pr", pull_request={}),
    ]
    items = [_board(1, estimate=8), _board(3, estimate=3)]
    text = framework.grooming_report(issues, items, now)
    assert "6 open issues checked" in text
    stale = text.split("### No update")[1].split("###")[0]
    assert "#2]" in stale and "74 days" in stale and "#1]" not in stale
    assert "#2]" in text.split("### Stories without acceptance criteria")[1].split("###")[0]
    split = text.split("### Worth splitting")[1].split("###")[0]
    assert "(8 points)" in split and "(9 Tasks)" in split
    assert "#4]" in text.split("### Stories without an estimate")[1].split("###")[0]
    assert "(User Story, no parent) and #4 As a user, I can log in. (no parent)" in text.split("### Possible duplicates")[1]
    assert "#2]" in text.split("### Without a parent")[1]
    assert "all children done" in text and "no children" in text
    assert "#7" not in text


def test_grooming_report_when_clean():
    text = framework.grooming_report([_story(1, "Acceptance criteria", tasks=1)], None, _utc("2026-12-14T00:00:00"))
    assert "1 open issues checked, 0 things to look at." in text and "###" not in text
    assert "estimates are left out" in text


CHANGELOG = """# Changelog

## Upcoming

- 2.0.0: something big

## Unreleased

### Changes
- feat: new thing (#9)

## 1.1.0 (2027-01-01)

### Ways of working impact
- What changes: a skill

## 1.0.0 (2026-12-20)

- first
"""


def test_bump_kind():
    assert framework.bump_kind("1.2.3", "2.0.0") == "major"
    assert framework.bump_kind("1.2.3", "1.3.0") == "minor"
    assert framework.bump_kind("1.2.3", "v1.2.4") == "patch"
    with pytest.raises(ValueError):
        framework.bump_kind("1.2.3", "1.2.3")


def test_changelog_sections():
    sections = framework.changelog_sections(CHANGELOG)
    assert list(sections) == ["Upcoming", "Unreleased", "1.1.0", "1.0.0"]
    assert sections["1.1.0"].startswith("### Ways of working impact")
    assert sections["1.0.0"] == "- first"


def test_prepare_release():
    out = framework.prepare_release(CHANGELOG, "1.2.0", datetime.date(2027, 2, 1))
    sections = framework.changelog_sections(out)
    assert list(sections)[:3] == ["Upcoming", "Unreleased", "1.2.0"]
    assert sections["Unreleased"] == ""
    assert sections["1.2.0"] == "### Changes\n- feat: new thing (#9)"
    with pytest.raises(ValueError):
        framework.prepare_release(CHANGELOG, "1.1.0", datetime.date(2027, 2, 1))


def test_releases_between_and_impact():
    assert [v for v, _ in framework.releases_between(CHANGELOG, "1.0.0", "1.1.0")] == ["1.1.0"]
    assert [v for v, _ in framework.releases_between(CHANGELOG, "0.0.0", "1.1.0")] == ["1.1.0", "1.0.0"]
    report = framework.impact_report(CHANGELOG, "1.0.0", "1.1.0")
    assert "(minor)" in report and "#### Ways of working impact" in report
    assert "docs/upgrades/v2.md" in framework.impact_report(CHANGELOG, "1.1.0", "2.0.0")


def _tree(root, files):
    for rel, text in files.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_text(text)
    return root


def test_apply_upgrade(tmp_path):
    manifest = "docs/framework/**\n"
    old = _tree(tmp_path / "old", {"docs/framework/manifest.txt": manifest, "docs/framework/VERSION": "1.0.0", "docs/framework/a.md": "a1", "docs/framework/gone.md": "g"})
    new = _tree(tmp_path / "new", {"docs/framework/manifest.txt": manifest, "docs/framework/VERSION": "1.1.0", "docs/framework/a.md": "a2", "docs/framework/b.md": "b"})
    project = _tree(tmp_path / "project", {
        "docs/framework/manifest.txt": manifest, "docs/framework/VERSION": "1.0.0",
        "docs/framework/a.md": "a1 plus a local edit", "docs/framework/gone.md": "g", "CLAUDE.md": "mine",
    })
    changes = framework.apply_upgrade(project, new, old)
    assert changes == {
        "added": ["docs/framework/b.md"],
        "updated": ["docs/framework/VERSION", "docs/framework/a.md"],
        "removed": ["docs/framework/gone.md"],
        "edited": ["docs/framework/a.md"],
    }
    assert (project / "docs/framework/VERSION").read_text() == "1.1.0"
    assert not (project / "docs/framework/gone.md").exists()
    assert (project / "CLAUDE.md").read_text() == "mine"
    body = framework.upgrade_body("report", changes, exact_old=True)
    assert "were edited in this project" in body and "`docs/framework/a.md`" in body


def test_tracking_target():
    now = datetime.datetime(2027, 1, 20, tzinfo=datetime.timezone.utc)
    releases = [
        {"tagName": "v1.1.0", "publishedAt": "2027-01-01T00:00:00Z"},
        {"tagName": "v1.2.0", "publishedAt": "2027-01-10T00:00:00Z"},
        {"tagName": "v1.3.0", "publishedAt": "2027-01-18T00:00:00Z"},
        {"tagName": "v2.0.0", "publishedAt": "2027-01-02T00:00:00Z"},
    ]
    assert framework.tracking_target("1.0.0", releases, 7, now) == "1.2.0"
    assert framework.tracking_target("1.0.0", releases, 0, now) == "1.3.0"
    assert framework.tracking_target("1.3.0", releases, 7, now) == ""
    assert framework.tracking_target("0.0.0", releases, 7, now) == ""


@pytest.mark.parametrize(
    "profile, base, head, ok",
    [
        ("gated", "main", "release/2027-01", True),
        ("gated", "main", "hotfix/login-crash", True),
        ("gated", "main", "feature/40-login", False),
        ("gated", "main", "release", False),
        ("gated", "release/2027-01", "feature/40-login", True),
        ("trunk", "main", "feature/40-login", True),
    ],
)
def test_main_source(profile, base, head, ok):
    assert (framework.main_source_error(profile, base, head) is None) == ok


def _existing(number, title, kind="Task", state="open", body="", parent=None, **extra):
    url = f"https://api.github.com/repos/o/r/issues/{parent}" if parent else None
    return {"number": number, "title": title, "type": {"name": kind}, "state": state, "body": body, "parent_issue_url": url, **extra}


def test_similar_issues_finds_the_same_work():
    issues = [
        _existing(1, "As a user, I can upload a CSV of transactions", "User Story"),
        _existing(2, "Add dark mode to the settings page"),
        _existing(3, "Send the weekly report", body="Email it to every customer on Monday"),
    ]
    assert [i["number"] for i in framework.similar_issues("As an accountant, I can upload CSV transactions", issues)] == [1]
    assert [i["number"] for i in framework.similar_issues("Email customers the report", issues)] == [3]
    assert framework.similar_issues("Rotate the signing keys", issues) == []
    assert framework.similar_issues("As a user, I can", issues) == []
    assert framework.similar_issues("Rotate the signing keys", []) == []


def test_similar_issues_skips_pull_requests_epics_and_features():
    issues = [
        _existing(1, "Export invoices", "Epic"),
        _existing(2, "Export invoices", "Feature"),
        _existing(3, "Export invoices", pull_request={}),
        _existing(4, "Export invoices", "Bug"),
    ]
    assert [i["number"] for i in framework.similar_issues("Export invoices", issues)] == [4]


def test_similar_issues_shows_at_most_five_with_open_ones_first():
    issues = [_existing(n, "Export invoices", state="closed" if n > 4 else "open") for n in range(1, 9)]
    assert [i["number"] for i in framework.similar_issues("Export invoices", issues)] == [4, 3, 2, 1, 8]


def test_similar_report():
    issues = [
        _existing(1, "Export invoices", parent=9),
        _existing(2, "Export invoices", "Bug", "closed", state_reason="not_planned"),
    ]
    assert framework.similar_report(["Export invoices", "Rotate keys"], issues) == (
        "Export invoices:\n"
        "- #1 Export invoices (Task, open, under #9)\n"
        "- #2 Export invoices (Bug, closed as not planned, no parent)\n"
        "Rotate keys:\n"
        "- no similar issues\n"
    )


def test_all_issues_reads_every_page(monkeypatch):
    pages = {"1": [{"number": n} for n in range(100)], "2": [{"number": 100}]}
    monkeypatch.setattr(framework, "_gh_json", lambda path, **params: pages[params["page"]])
    assert len(framework._all_issues("o/r", "all")) == 101


def test_similar_report_names_a_closed_duplicate():
    issues = [_existing(1, "Export invoices", state="closed", state_reason="duplicate", parent=9)]
    assert "(Task, closed as duplicate, under #9)" in framework.similar_report(["Export invoices"], issues)


def test_possible_duplicates_compares_tasks_and_bugs_of_the_same_type():
    issues = [
        _existing(1, "Export invoices as CSV", parent=9),
        _existing(2, "CSV export of invoices", parent=8),
        _existing(3, "Export invoices as CSV", "Bug"),
        _existing(4, "Exporting invoices as a CSV", "Bug"),
        _existing(5, "Export invoices as CSV", "Feature"),
        _existing(6, "Export invoices as CSV", "Epic"),
        _existing(7, "Export customers as CSV"),
    ]
    assert [(a["number"], b["number"]) for a, b in framework.possible_duplicates(issues)] == [(1, 2), (3, 4)]


def test_grooming_report_shows_the_parents_of_duplicates():
    issues = [
        _existing(1, "Export invoices", parent=9, html_url="u1", updated_at="2026-12-14T00:00:00Z"),
        _existing(2, "Export invoices", parent=8, html_url="u2", updated_at="2026-12-14T00:00:00Z"),
    ]
    text = framework.grooming_report(issues, None, _utc("2026-12-14T00:00:00"))
    assert "(Task, under #9) and #2 Export invoices (under #8)" in text
