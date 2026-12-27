import inspect
import json
from datetime import date

import anthropic
import pytest

from shortlist.brief.research import DEFAULT_FOCUS, EDITION_SCHEMA, TOOLS, BriefError, Spend, research, write_up
from tests.brief_fakes import ENDJIN, PAGE, FakeClient, not_opened, opened, opened_pdf, reply, text
from tests.conftest import ROOT

TODAY = date(2027, 1, 1)


def ask(client, focus="My focus", covered=()):
    spend = Spend()
    return *research(client, "claude-opus-5-6", focus, list(covered), TODAY, spend), spend


def test_a_paused_run_carries_on_with_everything_so_far():
    first = reply(text("Notes one. "), opened(ENDJIN, PAGE), not_opened(), stop="pause_turn", searches=3)
    client = FakeClient(first, reply(opened_pdf("https://arxiv.org/pdf/2612.1v1"), text("Notes two."), searches=2))
    notes, pages, spend = ask(client)
    assert notes == "Notes one. Notes two."
    assert pages == {ENDJIN: PAGE, "https://arxiv.org/abs/2612.1": ""}
    assert spend.searches == 5
    second = client.requests[1]
    assert second["tools"] == TOOLS
    assert [m["role"] for m in second["messages"]] == ["user", "assistant"]
    assert second["messages"][1]["content"] == first.content


def test_request_carries_focus_dates_and_covered_links():
    client = FakeClient(reply(text("Notes")))
    ask(client, covered=["https://a.com/1"])
    request = client.requests[0]["messages"][0]["content"]
    for part in ("My focus", "2026-12-04", "2027-01-01", "https://a.com/1"):
        assert part in request


def test_empty_focus_uses_the_default():
    client = FakeClient(reply(text("Notes")))
    ask(client, focus="  ")
    assert DEFAULT_FOCUS in client.requests[0]["messages"][0]["content"]


def test_app_shows_the_same_default_focus():
    assert DEFAULT_FOCUS in (ROOT / "web" / "lib" / "brief" / "focus.ts").read_text()


@pytest.mark.parametrize("stop", ["refusal", "max_tokens", "model_context_window_exceeded"])
def test_research_that_stops_early_fails(stop):
    with pytest.raises(BriefError, match=stop):
        ask(FakeClient(reply(text("Half"), stop=stop)))


def test_research_cannot_pause_for_ever():
    client = FakeClient(*[reply(text("x"), stop="pause_turn") for _ in range(20)])
    with pytest.raises(BriefError, match="too many steps"):
        ask(client)
    assert len(client.requests) == 9


def test_spend_counts_tokens_and_searches():
    _, _, spend = ask(FakeClient(reply(text("Notes"), searches=10)))
    # 1k input 0.004 + 100k cache write 0.50 + 1M cache read 0.20 + 1k output 0.02 + 10 searches 0.10
    assert spend.usd == pytest.approx(0.824)


def test_write_up_has_no_web_tools_and_a_fixed_format():
    client = FakeClient(reply(text('{"findings": [], "notice": null}')))
    assert write_up(client, "claude-opus-5-6", "The notes", Spend()) == {"findings": [], "notice": None}
    request = client.requests[0]
    assert "tools" not in request and "The notes" in request["messages"][0]["content"]
    assert request["output_config"]["format"]["schema"] == EDITION_SCHEMA


def test_write_up_asks_once_more_when_the_format_is_missed():
    good = reply(text(json.dumps({"findings": [], "notice": None})))
    assert write_up(FakeClient(reply(stop="schema_enforcement_failed"), good), "m", "n", Spend())["findings"] == []
    with pytest.raises(BriefError):
        write_up(FakeClient(reply(text("{")), reply(stop="schema_enforcement_failed")), "m", "n", Spend())


def test_write_up_that_is_cut_off_fails():
    with pytest.raises(BriefError, match="max_tokens"):
        write_up(FakeClient(reply(text('{"findings": ['), stop="max_tokens")), "m", "n", Spend())


def test_every_request_field_exists_in_the_real_client():
    client = FakeClient(reply(text("Notes")), reply(text("{}")))
    ask(client)
    write_up(client, "m", "n", Spend())
    known = inspect.signature(anthropic.Anthropic(api_key="x").beta.messages.stream).parameters
    for request in client.requests:
        assert set(request) <= set(known)
