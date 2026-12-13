import math
from datetime import datetime, timedelta, timezone

from shortlist.group import StoryRef, assign_stories
from shortlist.models import Article

NOW = datetime(2026, 12, 13, 12, 0, tzinfo=timezone.utc)


def vec(cos: float) -> list[float]:
    """Unit vector whose cosine with [1, 0, 0] is `cos`."""
    return [cos, math.sqrt(1 - cos * cos), 0.0]


def art(n: int) -> Article:
    return Article("src", f"https://x.com/{n}", f"Headline {n}", "", NOW)


def story(sid: str, hours_ago: float) -> StoryRef:
    return StoryRef(id=sid, centroid=[1.0, 0.0, 0.0], last_updated=NOW - timedelta(hours=hours_ago))


def test_similar_article_joins_recent_story():
    out = assign_stories([(art(1), vec(0.9))], [story("s1", 2)], NOW)
    assert out == [(art(1), "s1")]


def test_dissimilar_article_starts_new_story():
    out = assign_stories([(art(1), vec(0.5))], [story("s1", 2)], NOW)
    assert out[0][1].startswith("new:")


def test_story_older_than_window_is_not_joined():
    out = assign_stories([(art(1), vec(0.9))], [story("s1", 40)], NOW)
    assert out[0][1].startswith("new:")


def test_two_new_similar_articles_share_a_new_story():
    a, b = [0.0, 0.0, 1.0], [0.0, 0.3122, 0.95]
    out = assign_stories([(art(1), a), (art(2), b)], [], NOW)
    assert out[0][1] == out[1][1] and out[0][1].startswith("new:")


def test_best_match_wins():
    s_far = StoryRef("far", vec(0.85), NOW)
    s_near = StoryRef("near", [1.0, 0.0, 0.0], NOW)
    out = assign_stories([(art(1), [1.0, 0.0, 0.0])], [s_far, s_near], NOW)
    assert out[0][1] == "near"


def test_threshold_is_configurable():
    out = assign_stories([(art(1), vec(0.9))], [story("s1", 2)], NOW, threshold=0.95)
    assert out[0][1].startswith("new:")
