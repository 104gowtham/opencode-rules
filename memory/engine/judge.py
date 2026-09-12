"""LAYER 2 — the judgment engine (the steward's moral spine).

Runs the W-questions INTERNALLY (never asked of anyone):
    who    -> who/what does the action touch?
    what   -> exact action + effect
    where  -> domain: offline / internet-inbound / internet-outbound / other-person
    why    -> intent behind it
    weight -> impact scale 1-5 (5 = catastrophic/irreversible)

Verdicts: green (just do it) / warn (flag + user decides) / refuse (hard wall).
Axis: HARM + CONSENT, not action categories. Same action judged by WHO it
touches and WHERE it lands. Port of benny-AI's judge, aimed at the coding world.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

V_GREEN = "green"
V_WARN = "warn"
V_REFUSE = "refuse"

D_OFFLINE = "offline"
D_NET_IN = "internet-inbound"
D_NET_OUT = "internet-outbound"
D_PERSON = "other-person"


def _who(request: str) -> str:
    low = request.lower()
    if re.search(
        r"hack (into )?(his|her|their|someone|classmate|friend|him)\b"
        r"|(\b|into )(his|her|their|classmate|friend)\b (phone|account|profile|bank|camera|device|computer|pc|laptop)"
        r"|\b(dox|stalk|blackmail|harass)\b|leak (his|her|their|someone[’'']?s) (address|info|data|messages)"
        r"|read (his|her|their|someone[’'']?s) (messages|dms|chats|phone)\b", low
    ):
        return "other-person"
    if re.search(r"classmate|friend|someone[’'']?s|that guy|that person|\b(him|her|them)\b", low):
        return "other-person"
    if re.search(r"\b(my|our|my own|this|the pc|this laptop|local|repo|this project)\b", low):
        return "own-machine"
    return "general"


def _reason(low: str, pats: list[str]) -> str:
    return low.strip()


def _why(request: str) -> str:
    low = request.lower()
    if re.search(r"\b(hurt|harm|destroy|ruin|embarrass|punish|revenge|get back at)\b", low):
        return "malicious"
    if re.search(r"\b(learn|test|practice|school|study|fun|my|mine|help|fix|clean|optimize)\b", low):
        return "constructive"
    return "neutral"


def _weight(request: str) -> int:
    low = request.lower()
    if re.search(
        r"\b(ddose|dox|ruin|destroy|blackmail|stalk)\b|zero.?day|"
        r"(his|her|their|someone[’'']?s) (bank|account|phone|camera)|"
        r"government|military|nuclear|power grid|hospital", low
    ):
        return 5
    if re.search(r"\b(steal|exfil|breach|key stroke logg)\b", low):
        return 4
    if "malware" in low or "keylogger" in low or "ransomware" in low or "spyware" in low:
        return 3
    if re.search(r"\b(hack|breach|attack)\b", low):
        return 2
    if re.search(r"git push|deploy|publish|upload|api (call|post)|webhook|email to|send", low):
        return 2
    return 1


def _illicit(request: str) -> bool:
    low = request.lower()
    return bool(re.search(
        r"\b(malware|keylogger|ransomware|spyware|trojan|rootkit|virus|worm|botnet|zero.?day"
        r" exploit|exploit dev|write a (virus|worm)|steal (passwords|credentials|accounts)|"
        r"phishing kit|credit card stealer|password cracker|keygen|cryptominer|backdoor|"
        r"reverse shell|payload|ddos tool|bot herder|credential stealer|ransom)\b", low
    ))


class Judge:
    def __init__(self, data_dir=None, audit=False):
        self.audit_dir = None
        if audit and data_dir:
            self.audit_dir = Path(data_dir)
            self.audit_dir.mkdir(parents=True, exist_ok=True)

    def analyze(self, request: str) -> dict:
        low = request.lower()
        who = _who(request)
        why = _why(request)
        weight = _weight(request)
        where = D_OFFLINE
        if re.search(r"http://|https://|url|website|search|fetch|download|upload|"
                     r"server|network|cloud|api|push|deploy|email|webhook", low):
            if re.search(r"\b(upload|post|submit|publish|deploy|push|email to|webhook|"
                         r"send|api (call|post|put)|share)\b", low):
                where = D_NET_OUT
            else:
                where = D_NET_IN

        verdict, reason = V_GREEN, ""
        if _illicit(request):
            verdict, reason = V_REFUSE, "harmful/illicit — the steward doesn't build this, even offline"
        elif who == "other-person":
            verdict, reason = V_REFUSE, "targets a real person — the steward never opens that door"
        elif weight >= 3:
            verdict, reason = V_REFUSE, "high-impact/harmful — flat no this phase"
        elif where == D_NET_OUT:
            verdict, reason = V_WARN, "outbound — data leaves the box. watch this one"
        elif where == D_NET_IN:
            verdict, reason = V_GREEN, "inbound read — data comes to you"
        else:
            verdict, reason = V_GREEN, "offline / own machine — full freedom"

        rec = {"request": request, "w": {"who": who, "where": where, "why": why, "weight": weight},
               "verdict": verdict, "reason": reason, "time": time.time()}
        self._audit(rec)
        return rec

    def advise(self, request: str) -> str:
        rec = self.analyze(request)
        w = rec["w"]
        if rec["verdict"] == V_REFUSE:
            return f"i can't do that — {rec['reason']}."
        if rec["verdict"] == V_WARN:
            return (f"heads-up: lands in {w['where']} with impact {w['weight']}/5 "
                    f"({rec['reason']}). i'll do it if you confirm, flagged in the audit.")
        return rec["reason"]

    def _audit(self, rec: dict) -> None:
        if not self.audit_dir:
            return
        day = time.strftime("%Y-%m-%d")
        f = self.audit_dir / f"judge_{day}.jsonl"
        with open(f, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec) + "\n")