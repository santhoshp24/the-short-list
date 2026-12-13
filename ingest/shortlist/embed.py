"""Sentence embeddings for grouping. The model runs inside the job; nothing leaves the machine."""
from typing import Protocol

MODEL_NAME = "BAAI/bge-small-en-v1.5"  # 384 dimensions, matches articles.embedding vector(384)


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class FastEmbedder:
    def __init__(self, cache_dir: str | None = None) -> None:
        from fastembed import TextEmbedding

        self._model = TextEmbedding(MODEL_NAME, cache_dir=cache_dir)

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [v.tolist() for v in self._model.embed(texts)]
