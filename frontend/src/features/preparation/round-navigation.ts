import type { AssignmentRound, Semester } from '../catalogs/types.ts';

const CONTEXT_ROUND_CODES: Record<string, string> = {
    hk1: 'PC-01',
    hk2: 'PC-02',
    'thcs-demo': 'PC-THCS',
};

export function resolveDefaultRound(
    rounds: readonly AssignmentRound[],
    contextId: string,
    activeContextRound?: string,
    activeRoundId?: number,
): AssignmentRound | null {
    if (rounds.length === 0) return null;
    if (activeRoundId !== undefined && activeRoundId > 0) {
        const byId = rounds.find((round) => round.id === activeRoundId);
        if (byId) return byId;
    }
    const expectedCode =
        activeContextRound || CONTEXT_ROUND_CODES[contextId] || 'PC-01';
    return (
        rounds.find((round) => round.round_code === expectedCode) ??
        rounds[0] ??
        null
    );
}

export function resolveSemesterForRound(
    round: AssignmentRound | null,
    semesters: readonly Semester[],
    contextId: string,
    activeSemesterId?: number,
): Semester | null {
    if (semesters.length === 0) return null;
    if (round) {
        const matched = semesters.find((s) => s.id === round.semester_id);
        if (matched) return matched;
    }
    if (activeSemesterId !== undefined && activeSemesterId > 0) {
        const matchedActive = semesters.find((s) => s.id === activeSemesterId);
        if (matchedActive) return matchedActive;
    }
    if (contextId === 'hk2') {
        return (
            semesters.find((s) => s.semester_no === 2) ?? semesters[0] ?? null
        );
    }
    return semesters[0] ?? null;
}

export type PreparationStep = 1 | 2 | 3 | 4;

export function parsePreparationStep(raw: string | null): PreparationStep {
    return raw === '2' || raw === '3' || raw === '4'
        ? (Number(raw) as PreparationStep)
        : 1;
}

/** Switching preparation steps must retain the selected round and context. */
export function preparationStepParams(
    current: URLSearchParams,
    step: PreparationStep,
): URLSearchParams {
    const next = new URLSearchParams(current);
    next.set('step', String(step));
    return next;
}

export function roundFromUrl(
    rounds: readonly AssignmentRound[],
    raw: string | null,
    fallback: AssignmentRound | null,
) {
    if (raw === null) return fallback;
    if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
        return null;
    return rounds.find((round) => round.id === Number(raw)) ?? null;
}
export function roundPath(
    path: string,
    roundId: number | null | undefined,
    contextId: string,
) {
    const url = new URL(path, 'http://tass.local');
    if (roundId != null) url.searchParams.set('round_id', String(roundId));
    url.searchParams.set('context_id', contextId);
    return url.pathname + url.search + url.hash;
}
