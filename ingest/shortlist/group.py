"""Group articles into stories by meaning: an article joins the closest recent story, or starts a new one."""
import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from shortlist.models import Article


@dataclass
class StoryRef:
    id: str
    centroid: list[float]
    last_updated: datetime


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def assign_stories(
    items: list[tuple[Article, list[float]]],
    recent: list[StoryRef],
    now: datetime,
    threshold: float = 0.82,
    window_hours: int = 36,
) -> list[tuple[Article, str]]:
    """Return each article with a story id; ids starting with "new:" are stories to create."""
    cutoff = now - timedelta(hours=window_hours)
    candidates = [s for s in recent if s.last_updated >= cutoff]
    out: list[tuple[Article, str]] = []
    new_count = 0
    for article, emb in items:
        best, best_score = None, threshold
        for s in candidates:
            score = _cosine(emb, s.centroid)
            if score >= best_score:
                best, best_score = s, score
        if best is None:
            best = StoryRef(f"new:{new_count}", list(emb), now)
            new_count += 1
            candidates.append(best)
        out.append((article, best.id))
    return out
