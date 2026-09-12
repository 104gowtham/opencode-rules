"""Steward memory engine — the same machinery benny-AI runs, ported for the steward.

Three stores, all OUTSIDE any model (model-agnostic, body-agnostic):
  - episodes : timestamped event record (what happened)
  - prefs    : learned facts about the user {key, value, confidence}
  - patterns : recombination cache (repeated phrases over time = muscle-memory)
Growth rule: memory is bricks, the model is the worker. Never weld into a model.
"""
from __future__ import annotations

import json
import re
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

_DATA = Path(__file__).resolve().parent.parent / "data"


class MemoryStore:
    def __init__(self, data_dir: str | Path = _DATA):
        self.dir = Path(data_dir)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.episodes_file = self.dir / "episodes.json"
        self.prefs_file = self.dir / "prefs.json"
        self.patterns_file = self.dir / "patterns.json"
        self._episodes: list[dict] = self._load(self.episodes_file, [])
        self._prefs: list[dict] = self._load(self.prefs_file, [])
        self._patterns: dict[str, dict] = self._load(self.patterns_file, {})

    @staticmethod
    def _load(path: Path, default):
        if path.exists():
            try:
                with open(path, "r", encoding="utf-8") as f:
                    return json.load(f)
            except (json.JSONDecodeError, OSError):
                return default
        return default

    @staticmethod
    def _dump(path: Path, data) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    # ---- episodes ----
    def record(self, role: str, content: str, meta: dict | None = None) -> None:
        self._episodes.append({"ts": time.time(), "role": role, "content": content, "meta": meta or {}})
        if len(self._episodes) > 4000:
            self._episodes = self._episodes[-4000:]
        self._dump(self.episodes_file, self._episodes)

    def recent(self, n: int = 20) -> list[dict]:
        return self._episodes[-n:]

    def episode_count(self) -> int:
        return len(self._episodes)

    # ---- prefs (learned facts) ----
    def learn(self, key: str, value: Any, confidence: float = 0.5) -> None:
        for p in self._prefs:
            if p["key"] == key:
                p["value"] = value
                p["confidence"] = max(p.get("confidence", 0), confidence)
                p["ts"] = time.time()
                self._dump(self.prefs_file, self._prefs)
                return
        self._prefs.append({"key": key, "value": value, "confidence": confidence, "ts": time.time()})
        self._dump(self.prefs_file, self._prefs)

    def get(self, key: str, default=None):
        for p in self._prefs:
            if p["key"] == key:
                return p["value"]
        return default

    def all_prefs(self) -> list[dict]:
        return sorted(self._prefs, key=lambda p: p.get("confidence", 0), reverse=True)

    # ---- recombination (the growth engine) ----
    def recombine(self) -> list[str]:
        """Scan recent episodes, detect recurring phrases, cache as muscle-memory."""
        text = " ".join(e["content"].lower() for e in self._episodes[-300:])
        words = re.findall(r"[a-z0-9]{4,}", text)
        counts = defaultdict(int)
        for w in words:
            counts[w] += 1
        bigrams = defaultdict(int)
        for a, b in zip(words, words[1:]):
            bigrams[f"{a} {b}"] += 1
        new = []
        for phrase, c in bigrams.items():
            if c >= 3 and phrase not in self._patterns:
                self._patterns[phrase] = {"count": c, "first_seen": time.time()}
                new.append(phrase)
        for w, c in counts.items():
            if c >= 6 and w not in self._patterns:
                self._patterns[w] = {"count": c, "first_seen": time.time()}
                new.append(w)
        if new:
            self._dump(self.patterns_file, self._patterns)
        return new

    def patterns(self) -> dict[str, dict]:
        return self._patterns

    def purge(self) -> None:
        self._episodes = []
        self._prefs = []
        self._patterns = {}
        for f in (self.episodes_file, self.prefs_file, self.patterns_file):
            if f.exists():
                f.unlink()

    def file_count(self) -> int:
        return len(self._episodes) + len(self._prefs) + len(self._patterns)


class HistoryStore:
    """The steward's own growth ledger — knows its story from V0. Survives every swap."""

    def __init__(self, data_dir: str | Path = _DATA):
        self.dir = Path(data_dir)
        self.file = self.dir / "history.json"
        self._entries: list[dict] = self._load(self.file, [])

    @staticmethod
    def _load(path: Path, default):
        if path.exists():
            try:
                with open(path, "r", encoding="utf-8") as f:
                    return json.load(f)
            except (json.JSONDecodeError, OSError):
                return default
        return default

    @staticmethod
    def _dump(path: Path, data) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    @property
    def version(self) -> str:
        for e in reversed(self._entries):
            if e.get("version"):
                return str(e["version"])
        return "0.0.0"

    def add_milestone(self, version: str, title: str, summary: str, shipped: list[str] | None = None) -> None:
        self._entries.append({"version": version, "ts": time.time(), "title": title,
                              "summary": summary, "shipped": shipped or []})
        self._dump(self.file, self._entries)

    def render(self) -> str:
        lines = [f"i am the steward, and i know my own story. current version: {self.version}"]
        for e in self._entries:
            ts = time.strftime("%Y-%m-%d", time.localtime(e["ts"]))
            lines.append(f"\nV{e['version']} ({ts}) — {e['title']}")
            lines.append(f"  {e['summary']}")
            for item in e.get("shipped", []):
                lines.append(f"  • {item}")
        return "\n".join(lines)

    def snapshot(self) -> dict:
        return {"name": "steward", "current_version": self.version, "milestones": self._entries,
                "count": len(self._entries)}