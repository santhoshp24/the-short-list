"""Fetch every source once and print whether it works. Usage: uv run python scripts/check_sources.py"""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shortlist.fetchers import fetch_source, load_sources, make_client  # noqa: E402


def main() -> int:
    since = datetime.now(timezone.utc) - timedelta(days=7)
    failed = 0
    with make_client() as client:
        for cfg in load_sources(Path(__file__).resolve().parents[1] / "sources.yaml"):
            res = fetch_source(cfg, client, since)
            status = "ok  " if res.error is None and res.articles else "FAIL"
            failed += status == "FAIL"
            print(f"{cfg.id:22} {status} {len(res.articles):4}  {res.error or ''}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
