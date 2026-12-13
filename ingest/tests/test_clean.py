from shortlist.clean import canonical_url, clean_text, is_safe_url


def test_clean_text_strips_tags_scripts_and_entities():
    assert clean_text("<p>Rates &amp; <b>bonds</b></p><script>x()</script>", 500) == "Rates & bonds"


def test_clean_text_collapses_whitespace():
    assert clean_text("a\n\n  b", 500) == "a b"


def test_clean_text_cuts_at_word_boundary_with_ellipsis():
    out = clean_text("one two three four five six", 14)
    assert len(out) <= 14
    assert out == "one two three…"


def test_clean_text_handles_none_and_empty():
    assert clean_text("", 10) == ""
    assert clean_text(None, 10) == ""


def test_canonical_url_drops_tracking_and_fragment_and_lowercases_host():
    assert canonical_url("https://Example.com/a?utm_source=x&id=7&fbclid=y#top") == "https://example.com/a?id=7"


def test_canonical_url_rejects_http_and_javascript():
    assert canonical_url("http://example.com/a") is None
    assert canonical_url("javascript:alert(1)") is None
    assert canonical_url("") is None


def test_is_safe_url():
    assert is_safe_url("https://x.com/i.jpg")
    assert not is_safe_url("data:image/png;base64,AA")
    assert not is_safe_url("http://x.com/i.jpg")


def test_clean_text_strips_nul_and_control_characters():
    assert clean_text("a\x00b\x07c\td", 500) == "abc d"


def test_canonical_url_rejects_control_characters():
    assert canonical_url("https://x.com/a\x00b") is None
