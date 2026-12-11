"""Generate deterministic tass-solver/2 snapshots with known objective vectors."""

import argparse
import csv
import json
import random
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path


SCHOOL = "BENCHMARK-SCHOOL"
SEMESTER = "2026-HK1"
PERIOD = {"startsOn": "2026-09-01", "endsOn": "2027-01-15"}
WEEKLY_UNIT = "PERIODS_PER_WEEK"
SCALE = 100
GRADES = {"THCS": (7, 8, 9), "THPT": (10, 11, 12)}
GRADE_WEIGHTS = {"9": 3, "12": 3, "other": 1}
SUBJECTS = {
    "THCS": ("MATH", "SCIENCE", "LITERATURE", "ENGLISH"),
    "THPT": ("MATH", "PHYSICS", "LITERATURE", "ENGLISH"),
}
SOURCE = "Synthetic large benchmark"


def periods(cents):
    return cents // SCALE if cents % SCALE == 0 else cents / SCALE


@dataclass
class Teacher:
    id: str
    level: str
    subjects: tuple[str, ...]
    slack: int


@dataclass
class Demand:
    id: str
    class_number: int
    grade: int
    level: str
    subject: str
    kind: str
    cents: int
    reference_teacher: str | None
    penalties: dict[str, int] = field(default_factory=dict)

    @property
    def class_id(self):
        return f"C{self.grade:02d}-{self.class_number:03d}"


@dataclass
class Case:
    name: str
    min_unassigned: int = 0
    min_experience: int = 0
    teachers: list[Teacher] = field(default_factory=list)
    demands: list[Demand] = field(default_factory=list)
    locked: set[str] = field(default_factory=set)
    previous_overrides: dict[str, str] = field(default_factory=dict)

    def add_teacher(self, level, subjects, slack=0):
        teacher_id = f"GV-{len(self.teachers) + 1:03d}"
        self.teachers.append(Teacher(teacher_id, level, subjects, slack))
        return teacher_id

    def add_demand(self, class_number, grade, level, subject, kind, cents, owner, penalties=None):
        demand_id = f"D{len(self.demands) + 1:05d}"
        self.demands.append(Demand(demand_id, class_number, grade, level, subject, kind,
                                   cents, owner, penalties or {}))


def add_school_demands(case, per_subject, per_teacher, slack, cross_every, seed):
    rng = random.Random(seed)
    lengths = {
        "STANDARD": (175, 200, 225, 250) if per_teacher <= 6 else (150, 175, 200),
        "ENRICHMENT": (50, 75, 100, 125, 150),
        "SPECIALIZED_TOPIC": (100, 125, 150, 175),
    }
    for level, subjects in SUBJECTS.items():
        for subject_index, subject in enumerate(subjects):
            adjacent = subjects[(subject_index + 1) % len(subjects)]
            owners = [case.add_teacher(level, (subject, adjacent) if i % cross_every == 0 else (subject,), slack)
                      for i in range(per_subject)]
            remaining = per_subject * per_teacher
            class_number = 1
            while remaining:
                grade = GRADES[level][(class_number - 1) % len(GRADES[level])]
                types = ["STANDARD"]
                if class_number % 2 == 0:
                    types.append("ENRICHMENT")
                if class_number % 3 == 0:
                    types.append("SPECIALIZED_TOPIC")
                for kind in types[:remaining]:
                    owner = owners[(per_subject * per_teacher - remaining) % per_subject]
                    case.add_demand(class_number, grade, level, subject, kind, rng.choice(lengths[kind]), owner)
                    remaining -= 1
                class_number += 1


def packing_trap():
    case = Case("02-packing-trap-240", min_experience=48)
    for block in range(48):
        level, grade = ("THCS", 8) if block % 2 == 0 else ("THPT", 11)
        subject = f"LAB-{block + 1:02d}"
        first = case.add_teacher(level, (subject,))
        second = case.add_teacher(level, (subject,))
        for index, cents in enumerate((200, 200, 200, 300, 300)):
            owner = first if index < 3 else second
            # An early local preference favors splitting the three 2-period components.
            if index == 1:
                penalties = {first: 1, second: 0}
            else:
                other = second if owner == first else first
                penalties = {owner: 0, other: 3}
            case.add_demand(index + 1, grade, level, subject, "STANDARD", cents, owner, penalties)
    return case


def add_shortage(case):
    geography = [case.add_teacher("THPT", ("GEOGRAPHY",)) for _ in range(4)]
    for index in range(15):
        teacher = geography[index % len(geography)] if index < 12 else None
        case.add_demand(index + 1, 12, "THPT", "GEOGRAPHY", "STANDARD", 200, teacher)
    for index in range(6):
        case.add_demand(index + 1, 9, "THCS", "MUSIC", "STANDARD", 125, None)


def add_locks_and_previous(case):
    case.locked.update(demand.id for index, demand in enumerate(case.demands, 1) if index % 7 == 0)
    by_qualification_and_length = defaultdict(list)
    for demand in case.demands:
        if demand.id not in case.locked:
            by_qualification_and_length[demand.level, demand.subject, demand.cents].append(demand)

    # Swapping equal-length components between qualified teachers preserves the old plan's loads.
    for candidates in by_qualification_and_length.values():
        for first, second in zip(candidates[::2], candidates[1::2]):
            if first.reference_teacher == second.reference_teacher:
                continue
            case.previous_overrides[first.id] = second.reference_teacher
            case.previous_overrides[second.id] = first.reference_teacher
            if len(case.previous_overrides) == 96:
                return
    raise ValueError("The replan fixture needs 48 disjoint, unlocked swaps")


def build_cases():
    balanced = Case("01-balanced-160")
    add_school_demands(balanced, per_subject=4, per_teacher=5, slack=250, cross_every=3, seed=3701)
    tight = Case("03-tight-288")
    add_school_demands(tight, per_subject=6, per_teacher=6, slack=25, cross_every=2, seed=3703)
    shortage = Case("04-shortage-261", min_unassigned=9)
    add_school_demands(shortage, per_subject=6, per_teacher=5, slack=0, cross_every=3, seed=3704)
    add_shortage(shortage)
    replan = Case("05-locked-replan-512")
    add_school_demands(replan, per_subject=8, per_teacher=8, slack=25, cross_every=2, seed=3705)
    add_locks_and_previous(replan)
    return balanced, packing_trap(), tight, shortage, replan


def teacher_input(teacher, case, loads, coefficients):
    base = (19 if teacher.level == "THCS" else 17) * SCALE
    number = int(teacher.id.removeprefix("GV-"))
    spare_before_extras = base - loads[teacher.id]
    if spare_before_extras < 0:
        raise ValueError(f"Reference teaching load exceeds target for {teacher.id}")
    use_extras = teacher.subjects[0] in SUBJECTS[teacher.level]
    reduction = min(spare_before_extras, (number % 4) * 50) if use_extras else 0
    converted = min(spare_before_extras - reduction, (number % 3) * 25) if use_extras else 0
    fixed_outside = spare_before_extras - reduction - converted
    penalties = {
        demand.id: demand.penalties.get(teacher.id, 0 if teacher.id == demand.reference_teacher
                                       else 1 + (number + int(demand.id[1:])) % 9)
        for demand in case.demands if teacher.level == demand.level and demand.subject in teacher.subjects
    }
    return {
        "id": teacher.id,
        "name": f"Synthetic teacher {teacher.id}",
        "employments": [{"schoolId": SCHOOL, "semesterId": SEMESTER, **PERIOD,
                         "status": "ACTIVE", "source": SOURCE}],
        "qualifications": [{"subjectId": subject, "levelId": teacher.level, **PERIOD,
                            "verified": True, "source": SOURCE} for subject in teacher.subjects],
        "workload": {"base": periods(base), "reduction": periods(reduction),
                     "fixedOutside": periods(fixed_outside), "converted": periods(converted),
                     "targetApplicable": True, "source": SOURCE,
                     "selectedBaseline": f"BASE-{teacher.id}",
                     "outsideDemandIds": [f"OUTSIDE-{teacher.id}"] if fixed_outside else []},
        "experiencePenalties": penalties,
        "hardChecks": [
            {"id": "WEEKLY", "ruleId": "BR-06", "period": "WEEKLY", "calculationPeriod": SEMESTER,
             "unit": WEEKLY_UNIT, "dataStatus": "PASS", "fixed": periods(fixed_outside + reduction),
             "converted": periods(converted), "coefficients": coefficients,
             "limit": periods(base + teacher.slack), "missingData": [], "source": SOURCE},
            {"id": "ANNUAL", "ruleId": "BR-06", "period": "ANNUAL", "calculationPeriod": "2026-2027",
             "unit": "OVERTIME_HOURS", "dataStatus": "INSUFFICIENT_DATA", "fixed": None,
             "converted": None, "coefficients": {}, "limit": None,
             "missingData": ["Annual workload is outside this synthetic experiment"], "source": SOURCE},
        ],
    }


def snapshot_for(case):
    scopes = {}
    demands = []
    loads = Counter()
    reference = {}
    for demand in case.demands:
        key = demand.class_id, demand.subject
        scope = scopes.setdefault(key, {"classId": demand.class_id, "className": demand.class_id,
                                       "subjectId": demand.subject, "subjectName": demand.subject,
                                       "gradeId": str(demand.grade), "levelId": demand.level,
                                       "requiredTypes": [], "status": "APPLICABLE", "confirmationSource": SOURCE})
        scope["requiredTypes"].append(demand.kind)
        demands.append({"id": demand.id, "classId": demand.class_id, "subjectId": demand.subject,
                        "semesterId": SEMESTER, "type": demand.kind, "periods": periods(demand.cents),
                        "source": SOURCE, **PERIOD})
        reference[demand.id] = demand.reference_teacher
        if demand.reference_teacher is not None:
            loads[demand.reference_teacher] += demand.cents

    coefficients = {demand["id"]: demand["periods"] for demand in demands}
    teachers = [teacher_input(teacher, case, loads, coefficients) for teacher in case.teachers]
    penalty_by_teacher = {teacher["id"]: teacher["experiencePenalties"] for teacher in teachers}
    reference_experience = sum(
        GRADE_WEIGHTS.get(str(demand.grade), GRADE_WEIGHTS["other"])
        * penalty_by_teacher[demand.reference_teacher][demand.id]
        for demand in case.demands if demand.reference_teacher is not None
    )
    if sum(owner is None for owner in reference.values()) != case.min_unassigned:
        raise ValueError(f"Coverage oracle mismatch for {case.name}")
    if reference_experience != case.min_experience:
        raise ValueError(f"Experience oracle mismatch for {case.name}")

    previous = reference | case.previous_overrides
    locks = [{"demandId": demand_id, "teacherId": reference[demand_id], "lockedBy": "BENCHMARK-MANAGER",
              "lockedAt": "2026-09-01T08:00:00+07:00", "reason": "Preserve synthetic approved assignment"}
             for demand_id in sorted(case.locked)]
    snapshot = {
        "schemaVersion": "tass-solver/2",
        "identity": {"schoolId": SCHOOL, "semesterId": SEMESTER, "roundId": case.name,
                     "planId": f"PLAN-{case.name}", "versionId": "V1", "baseRevision": 0,
                     "snapshotId": f"SNAP-{case.name}", "sourceRevisionToken": f"TOKEN-{case.name}",
                     "ruleSetVersion": "BENCHMARK-LARGE-1", "optimizationConfigVersion": "LEX5-LARGE-1"},
        "period": PERIOD,
        "normalization": {"integerScale": SCALE, "unit": WEEKLY_UNIT, "basis": "FIXED_WEEKLY", "roundingRule": "EXACT"},
        "config": {"coverageMode": "COMPONENTS", "deviationBasis": "T", "preservePolicy": "PENALIZE_CHANGES",
                   "loadWeight": 1, "experienceWeight": 1, "changeWeight": 1,
                   "totalSeconds": 10, "phaseOneSeconds": 4, "phaseTwoSeconds": 6, "workers": 1, "seed": 42,
                   "stageSeconds": {"Z": 4, "L1": 2.5, "M": 1, "experience": 1.5, "change": 1},
                   "gradeWeights": GRADE_WEIGHTS, "decisionSource": SOURCE, "demoAssumptions": True},
        "scopes": list(scopes.values()), "demands": demands, "teachers": teachers,
        "previousAssignments": [{"demandId": demand_id, "teacherId": owner} for demand_id, owner in previous.items()],
        "previousSource": "Synthetic previous draft in the same round",
        "prechecks": [{"ruleId": rule, "status": "PASS" if rule in {"BR-04", "BR-17"} else "NOT_APPLICABLE",
                       "source": SOURCE, "explanation": "Benchmark uses synthetic workload inputs and rules"}
                      for rule in ("BR-04", "BR-16", "BR-17", "BR-18", "BR-19", "BR-20", "BR-21")],
        "hardCheckInventorySource": SOURCE,
        "lockedAssignments": locks,
    }
    expected = {
        "dataset": f"{case.name}.json", "teachers": len(teachers), "classes": len({d.class_id for d in case.demands}),
        "groups": len(scopes), "demands": len(demands), "candidatePairs": sum(map(len, penalty_by_teacher.values())),
        "locks": len(locks), "scale": SCALE, "Z": case.min_unassigned, "L1": 0, "M": 0,
        "experience": case.min_experience, "change": len(case.previous_overrides),
    }
    return snapshot, expected, reference


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parent / "results" / "large-cases")
    options = parser.parse_args()
    output = options.output.resolve()
    if output.exists():
        parser.error(f"Choose a new output directory: {output}")

    snapshots = [snapshot_for(case) for case in build_cases()]
    fixtures = output / "fixtures"
    fixtures.mkdir(parents=True)
    expected_rows = []
    reference_plans = {}
    for snapshot, expected, reference in snapshots:
        name = expected["dataset"]
        (fixtures / name).write_text(json.dumps(snapshot, separators=(",", ":")) + "\n", encoding="utf-8")
        expected_rows.append(expected)
        reference_plans[name] = reference
        print(f"{name}: {expected['teachers']} teachers, {expected['demands']} demands, {expected['locks']} locks")

    with (output / "expected-vectors.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(expected_rows[0]))
        writer.writeheader()
        writer.writerows(expected_rows)
    (output / "reference-assignments.json").write_text(json.dumps(reference_plans, indent=2) + "\n", encoding="utf-8")
    print(f"Fixtures and independent references saved to {output}")


if __name__ == "__main__":
    main()
