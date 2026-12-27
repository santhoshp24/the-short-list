from copy import deepcopy
from datetime import date

import pytest

from shortlist.brief.check import check_edition, normalize_url

TODAY = date(2027, 1, 1)
URL = "https://endjin.com/blog/testing-ai-changes"
PAGE = "Load time fell from 13.7 seconds to 1.8 seconds over 1,200 rows. The agent was confidently\nwrong more than once."
FINDING = {
    "section": "fabric",
    "title": "Test the model before an agent changes it",
    "kind": "Implementation article",
    "published": "2026-12-20",
    "summary": "A slow table went from 13.7 seconds to 1.8 seconds.",
    "use": "Save 20 results first.",
    "limits": "One visual. The agent was “confidently wrong more than once.”",
    "test": {"do": "Save 20 results, then let the agent edit.", "pass_if": "All 20 match."},
    "figure": {"value": "1.8 s", "caption": "to load, down from 13.7"},
    "bars": [{"label": "Before", "value": 13.7, "text": "13.7 seconds"}, {"label": "After", "value": 1.8, "text": "1.8 s"}],
    "sources": [{"name": "endjin", "url": URL}],
}


def run(*findings, pages=None, used=(), notice=None):
    pages = {normalize_url(URL): PAGE} if pages is None else pages
    return check_edition({"findings": list(findings), "notice": notice}, pages, set(used), TODAY)


def finding(**changes):
    return {**deepcopy(FINDING), **changes}


def test_a_good_finding_is_kept_whole():
    edition, dropped = run(FINDING)
    assert edition["findings"] == [FINDING] and dropped == []


@pytest.mark.parametrize(
    "changes,reason",
    [
        ({"published": "2026-11-30"}, "date"),
        ({"published": "2027-01-03"}, "date"),
        ({"published": "December"}, "date"),
        ({"limits": " "}, "missing field"),
        ({"section": "news"}, "missing field"),
        ({"test": {"do": "Try it", "pass_if": ""}}, "missing field"),
        ({"sources": []}, "link not opened"),
        ({"sources": [{"name": "Made up", "url": "https://example.com/never-opened"}]}, "link not opened"),
        ({"sources": [{"name": "Not secure", "url": URL.replace("https", "http")}]}, "link not opened"),
        ({"summary": "It was 40 times faster."}, "number not on page"),
        ({"limits": "The author calls it “ready for production”."}, "quote not on page"),
    ],
)
def test_a_finding_that_cannot_be_confirmed_is_dropped(changes, reason):
    edition, dropped = run(finding(**changes))
    assert edition["findings"] == [] and dropped == [reason]


def test_a_link_from_an_earlier_edition_is_dropped():
    assert run(FINDING, used=[normalize_url(URL + "/?utm_source=x")])[1] == ["link used before"]


def test_unopened_extra_source_is_removed_and_finding_stays():
    extra = {"name": "Other", "url": "https://example.com/never-opened"}
    edition, _ = run(finding(sources=[*FINDING["sources"], extra]))
    assert edition["findings"][0]["sources"] == FINDING["sources"]


def test_figure_and_bars_with_unknown_numbers_go_but_the_finding_stays():
    bars = [{"label": "A", "value": 99, "text": "99 s"}, {"label": "B", "value": 1.8, "text": "1.8 s"}]
    edition, _ = run(finding(figure={"value": "86%", "caption": "faster"}, bars=bars))
    assert edition["findings"][0]["figure"] is None and edition["findings"][0]["bars"] is None


def test_bar_length_must_match_its_label():
    bars = [{"label": "Before", "value": 1.8, "text": "13.7 s"}, {"label": "After", "value": 1.8, "text": "1.8 s"}]
    assert run(finding(bars=bars))[0]["findings"][0]["bars"] is None


def test_numbers_match_across_formats():
    assert run(finding(summary="It covered 1200 rows and took 1.80 seconds."))[1] == []


def test_a_page_whose_text_cannot_be_read_backs_no_numbers():
    assert run(FINDING, pages={normalize_url(URL): ""})[1] == ["number not on page"]


def test_limits_on_count():
    pages, many = {}, []
    for i in range(10):
        url = f"https://example.com/{i}"
        pages[normalize_url(url)] = PAGE
        many.append(finding(section="wider" if i < 4 else "fabric", sources=[{"name": "x", "url": url}]))
    edition, dropped = run(*many, pages=pages)
    sections = [f["section"] for f in edition["findings"]]
    assert sections == ["wider"] * 3 + ["fabric"] * 4 and dropped == ["over the limit"] * 3


def test_same_link_twice_in_one_edition():
    assert run(FINDING, FINDING)[1] == ["repeated link"]


def test_notice_needs_an_opened_link_and_a_day_still_to_come():
    notice = {"when": "Mid January", "last_day": "2027-01-15", "text": "The setting turns on.", "sources": FINDING["sources"]}
    assert run(notice=notice)[0]["notice"] == notice
    assert run(notice={**notice, "last_day": "2026-12-31"})[0]["notice"] is None
    assert run(notice={**notice, "sources": [{"name": "x", "url": "https://example.com/a"}]})[0]["notice"] is None


@pytest.mark.parametrize(
    "a,b",
    [
        ("https://www.example.com/a/?utm_source=x#top", "https://example.com/a"),
        ("https://arxiv.org/pdf/2612.00941v2.pdf", "https://arxiv.org/abs/2612.00941"),
        ("https://arxiv.org/html/2612.00941v1", "https://arxiv.org/abs/2612.00941"),
    ],
)
def test_same_page_same_link(a, b):
    assert normalize_url(a) == normalize_url(b)


def test_different_queries_are_different_pages():
    assert normalize_url("https://example.com/p?id=1") != normalize_url("https://example.com/p?id=2")


def test_a_broken_address_is_not_opened():
    assert run(finding(sources=[{"name": "x", "url": "https://[broken"}]))[1] == ["link not opened"]
