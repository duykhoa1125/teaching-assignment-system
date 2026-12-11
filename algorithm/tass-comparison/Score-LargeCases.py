"""Compare paired benchmark runs with the independent fixture optima."""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path


OBJECTIVES = ("Z", "L1", "M", "experience", "change")
ALGORITHMS = {"CP_SAT", "GREEDY", "GENETIC"}


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def score_trial(rows, expected):
    if len(rows) != len(ALGORITHMS) or {row["algorithm"] for row in rows} != ALGORITHMS:
        raise ValueError("Each trial must have one row per algorithm")
    if len({(row["inputHash"], row["seed"], row["budgetSeconds"]) for row in rows}) != 1:
        raise ValueError("The compared algorithms must share input hash, seed, and budget")

    optimum = tuple(int(expected[name]) for name in OBJECTIVES)
    vectors = {}
    for row in rows:
        if row["valid"].lower() != "true":
            continue
        vector = tuple(json.loads(row["objectiveVector"]))
        if len(vector) != len(OBJECTIVES) or any(type(value) is not int for value in vector):
            raise ValueError(f"Invalid objective vector for {row['algorithm']}")
        if vector < optimum:
            raise ValueError(f"Result {vector} improved on the independent reference {optimum}")
        if row["status"] == "OPTIMAL" and vector != optimum:
            raise ValueError(f"Reported optimum {vector} differs from the independent reference {optimum}")
        vectors[row["algorithm"]] = vector

    best = min(vectors.values(), default=None)
    for row in rows:
        vector = vectors.get(row["algorithm"])
        first = None if vector is None else next(
            (i for i, (actual, target) in enumerate(zip(vector, optimum)) if actual != target), None
        )
        gap = None if first is None else vector[first] - optimum[first]
        if first in (1, 2):
            gap /= int(expected["scale"])
        yield {
            "dataset": row["dataset"], "trial": row["trial"], "algorithm": row["algorithm"],
            "seed": row["seed"], "budgetSeconds": row["budgetSeconds"], "status": row["status"],
            "valid": vector is not None, "hitReference": vector == optimum,
            "jointOrSoloBestInTrial": vector is not None and vector == best,
            "expectedVector": json.dumps(optimum),
            "objectiveVector": json.dumps(vector) if vector is not None else None,
            "coverageGapComponents": vector[0] - optimum[0] if vector is not None else None,
            "firstDifferentObjective": OBJECTIVES[first] if first is not None else None,
            "firstGap": gap,
            "firstGapUnit": ("periods/week" if first in (1, 2) else
                             {0: "components", 3: "penalty points", 4: "changed components"}.get(first)),
            "coverageProof": row["coverageProof"], "softProof": row["softProof"],
            "wallSeconds": row["wallSeconds"], "budgetExceeded": row["budgetExceeded"],
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("expected_vectors", type=Path)
    parser.add_argument("run_directory", type=Path)
    options = parser.parse_args()
    expected = {row["dataset"]: row for row in read_csv(options.expected_vectors)}
    trials = defaultdict(list)
    for row in read_csv(options.run_directory / "runs.csv"):
        trials[row["dataset"], row["trial"]].append(row)
    if not trials:
        parser.error("runs.csv has no benchmark rows")

    scores = []
    for (dataset, trial), rows in trials.items():
        if dataset not in expected:
            parser.error(f"No known reference vector for {dataset}")
        try:
            scores.extend(score_trial(rows, expected[dataset]))
        except ValueError as error:
            parser.error(f"{dataset}, trial {trial}: {error}")

    destination = options.run_directory / "accuracy.csv"
    with destination.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(scores[0]))
        writer.writeheader()
        writer.writerows(scores)
    print(f"Scored {len(scores)} runs across {len(trials)} paired trials: {destination}")


if __name__ == "__main__":
    main()
