"""Plain data passed between the fetch, group and store steps."""
from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Article:
    source_id: str
    url: str
    headline: str
    snippet: str
    published_at: datetime
    image_url: str | None = None


@dataclass(frozen=True)
class SourceConfig:
    id: str
    name: str
    kind: str  # rss | guardian | currents | hn
    url: str
    default_topic: str
    paywalled: bool = False
    query: str | None = None


@dataclass
class SourceResult:
    source_id: str
    articles: list[Article]
    error: str | None = None
