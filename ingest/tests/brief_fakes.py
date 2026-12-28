"""A stand-in for the Anthropic client: hands back prepared replies and keeps the requests it was sent."""
from anthropic.types.beta import BetaMessage

ENDJIN = "https://endjin.com/blog/testing-ai-changes"
PAGE = "Load time fell from 13.7 seconds to 1.8 seconds. The agent was confidently wrong more than once."


def text(value: str) -> dict:
    return {"type": "text", "text": value}


def opened(url: str, page: str) -> dict:
    document = {"type": "document", "source": {"type": "text", "media_type": "text/plain", "data": page}}
    result = {"type": "web_fetch_result", "url": url, "content": document}
    return {"type": "web_fetch_tool_result", "tool_use_id": "srvtoolu_1", "content": result}


def opened_pdf(url: str) -> dict:
    document = {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": "JVBERi0="}}
    result = {"type": "web_fetch_result", "url": url, "content": document}
    return {"type": "web_fetch_tool_result", "tool_use_id": "srvtoolu_2", "content": result}


def not_opened() -> dict:
    error = {"type": "web_fetch_tool_result_error", "error_code": "url_not_accessible"}
    return {"type": "web_fetch_tool_result", "tool_use_id": "srvtoolu_3", "content": error}


def reply(*content: dict, stop="end_turn", searches=0, model="claude-opus-5-6") -> BetaMessage:
    usage = {
        "input_tokens": 1000, "output_tokens": 1000, "cache_creation_input_tokens": 100_000,
        "cache_read_input_tokens": 1_000_000,
        "server_tool_use": {"web_search_requests": searches, "web_fetch_requests": 0},
    }
    return BetaMessage.model_validate(
        {"id": "msg_1", "type": "message", "role": "assistant", "model": model, "content": list(content),
         "stop_reason": stop, "stop_sequence": None, "usage": usage}
    )


class FakeClient:
    def __init__(self, *replies):
        self.replies, self.requests = list(replies), []
        self.beta = self.messages = self

    def stream(self, **params):
        self.requests.append({**params, "messages": list(params["messages"])})
        self.current = self.replies.pop(0)
        if isinstance(self.current, Exception):
            raise self.current
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def get_final_message(self):
        return self.current
