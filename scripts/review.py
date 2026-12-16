"""Route evidence-backed reviews. No publishing, wallet access or network calls."""
import argparse
import json
from pathlib import Path

TRACKS = {
    "engineering": (
        ["product", "architecture", "implementation", "verification", "audit", "acceptance"],
        {"safety": 40, "completeness": 20, "originality": 20, "reproduction": 20},
        96,
    ),
    "design": (
        ["usability", "hierarchy", "visuals", "interaction", "accessibility", "acceptance"],
        {"clarity": 25, "consistency": 25, "mobile": 20, "accessibility": 15, "onboarding": 15},
        93,
    ),
}
PANEL = {"technical": 40, "appeal": 20, "creativity": 20, "documentation": 20}


def blank():
    return {name: {
        "stages": {stage: {"owner": "", "evidence": ""} for stage in stages},
        "rounds": [],
        "next_review": {"revision": "", "reviewer": "", "scores": dict.fromkeys(criteria),
                        "feedback": "", "return_to": None},
    } for name, (stages, criteria, _) in TRACKS.items()} | {"panel": []}


def total(scores, limits):
    if not isinstance(scores, dict) or scores.keys() != limits.keys():
        raise ValueError(f"Use exactly the rubric {limits}")
    for key, maximum in limits.items():
        if type(scores[key]) is not int or not 0 <= scores[key] <= maximum:
            raise ValueError(f"{key} must be an integer from 0 to {maximum}")
    return sum(scores.values())


def filled(row, *keys):
    return isinstance(row, dict) and all(
        isinstance(row.get(key), str) and row[key].strip() for key in keys
    )


def route(book):
    results = {}
    for name, (stages, limits, target) in TRACKS.items():
        track = book[name]
        for stage in stages:
            if not filled(track["stages"].get(stage), "owner", "evidence"):
                return results, f"{name}/{stage} needs an owner and evidence"
        history = track["rounds"]
        if not history:
            return results, f"{name}/acceptance needs independent review"
        results[name] = []
        for review in history:
            if not filled(review, "reviewer", "revision", "feedback"):
                raise ValueError("Every review needs a reviewer, revision and feedback")
            if review["reviewer"].strip().casefold() == track["stages"][stages[2]]["owner"].strip().casefold():
                raise ValueError("The implementer cannot sign off their own work")
            if review["return_to"] is not None and review["return_to"] not in stages:
                raise ValueError(f"Unknown return stage for {name}")
            results[name].append(total(review["scores"], limits))
        last = history[-1]
        if last["return_to"] or results[name][-1] < target:
            owner = last["return_to"] or stages[0]
            return results, f"{name}/{owner} needs another iteration. {last['feedback']}"
    if not book["panel"]:
        return results, "competition review needs a fresh walkthrough"
    results["panel"] = []
    for item in book["panel"]:
        if not filled(item, "reviewer", "revision", "evidence", "feedback"):
            raise ValueError("The panel needs supporting evidence and feedback")
        results["panel"].append(total(item["scores"], PANEL))
        if item["return_to"] is not None and item["return_to"] not in TRACKS:
            raise ValueError("Route product feedback to engineering or design")
    latest = book["panel"][-1]
    if latest["return_to"]:
        return results, f"{latest['return_to']} needs another iteration. {latest['feedback']}"
    return results, None


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", nargs="?", type=Path, help="omit to print a blank review")
    args = parser.parse_args()
    if not args.report:
        print(json.dumps(blank(), indent=2))
    else:
        try:
            scores, next_step = route(json.loads(args.report.read_text(encoding="utf-8")))
        except (KeyError, TypeError, ValueError, OSError, AttributeError) as error:
            parser.error(str(error))
        print(json.dumps({"history": scores, "next": next_step or "external evidence review",
                          "win_probability": None}, indent=2, ensure_ascii=False))
        raise SystemExit(1 if next_step else 0)
