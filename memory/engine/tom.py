"""tom.py — command-line door to the steward's memory engine.

Usage:
  python engine/tom.py note "text" [--meta key=value]
  python engine/tom.py learn "key = value" [--conf 0.9]
  python engine/tom.py grow              # run recombination, print new patterns
  python engine/tom.py story             # render own history (V0 -> now)
  python engine/tom.py status            # store sizes + top prefs + pattern count
  python engine/tom.py judge "request"   # run the W-question judgment, audit it
  python engine/tom.py milestone "V0.2.0" "title" "summary" --shipped "a,b,c"
  python engine/tom.py purge             # hard wipe (episodes/prefs/patterns only)
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from tomstore import MemoryStore, HistoryStore  # noqa: E402
from judge import Judge  # noqa: E402


def cmd_note(mem: MemoryStore, args):
    mem.record("note", args.text)
    new = mem.recombine()
    print(f"noted. episodes={mem.episode_count()}")
    if new:
        print(f"recombination found {len(new)} pattern(s): {', '.join(new[:5])}")


def cmd_learn(mem: MemoryStore, args):
    seg = args.text
    if "=" not in seg:
        print("usage: learn \"key = value\"")
        return 1
    k, v = seg.split("=", 1)
    mem.learn(k.strip(), v.strip(), confidence=args.conf)
    print(f"learned: {k.strip()} = {v.strip()} (conf {args.conf})")
    return 0


def cmd_grow(mem: MemoryStore, args):
    new = mem.recombine()
    if new:
        print(f"grown: {len(new)} new pattern(s):")
        for p in new:
            print(f"  - {p}")
    else:
        print("no new patterns yet — keep feeding episodes.")


def cmd_story(hist: HistoryStore, args):
    print(hist.render())


def cmd_status(mem: MemoryStore, hist: HistoryStore):
    prefs = mem.all_prefs()
    top = prefs[:5]
    print(f"episodes: {mem.episode_count()}")
    print(f"prefs:    {len(prefs)}")
    for p in top:
        print(f"  {p['key']} = {p['value']} (conf {p.get('confidence', 0)})")
    print(f"patterns: {len(mem.patterns())}")
    print(f"version:  {hist.version}")


def cmd_judge(judge: Judge, args):
    rec = judge.analyze(args.text)
    print(json_dumps_min(rec))
    if rec["verdict"] != "green":
        print(judge.advise(args.text))


def cmd_milestone(hist: HistoryStore, args):
    shipped = [s.strip() for s in args.shipped.split(",")] if args.shipped else []
    summary = " ".join(args.summary) if args.summary else ""
    hist.add_milestone(args.version, args.title, summary, shipped)
    print(f"milestone V{args.version} written — current version {hist.version}")
    print(hist.render())


def json_dumps_min(d) -> str:
    import json
    return json.dumps(d, ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser(description="steward memory engine")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name, help_ in (("note", "record an episode"), ("learn", "learn a fact (k = v)"),
                        ("grow", "run recombination"), ("story", "render own history"),
                        ("status", "store sizes"), ("judge", "judge a request"),
                        ("milestone", "append a version milestone"), ("purge", "hard wipe")):
        p = sub.add_parser(name, help=help_)
        if name in ("note", "learn", "judge"):
            p.add_argument("text", nargs="*")
        if name == "milestone":
            p.add_argument("version")
            p.add_argument("title")
            p.add_argument("summary", nargs="*")
            p.add_argument("--shipped", default=None)
        if name == "learn":
            p.add_argument("--conf", type=float, default=0.7)
    args = ap.parse_args()

    mem = MemoryStore()
    hist = HistoryStore()
    judge = Judge(data_dir=Path(__file__).resolve().parent.parent / "data" / "audit", audit=True)
    if hasattr(args, "text"):
        args.text = " ".join(args.text)

    if args.cmd == "note":
        return cmd_note(mem, args)
    if args.cmd == "learn":
        return cmd_learn(mem, args)
    if args.cmd == "grow":
        return cmd_grow(mem, args)
    if args.cmd == "story":
        return cmd_story(hist, args)
    if args.cmd == "status":
        return cmd_status(mem, hist)
    if args.cmd == "judge":
        return cmd_judge(judge, args)
    if args.cmd == "milestone":
        return cmd_milestone(hist, args)
    if args.cmd == "purge":
        mem.purge()
        print("memory purged (episodes/prefs/patterns). story stays.")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())