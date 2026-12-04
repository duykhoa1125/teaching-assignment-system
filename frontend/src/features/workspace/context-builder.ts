import type {
    AcademicYear,
    AssignmentRound,
    Semester,
} from '../catalogs/types.ts';
import type { ManagerScope } from '../session/types.ts';
import type { School } from '../teachers/types.ts';
import type { WorkspaceContext } from './types.ts';

export type ContextUrlParams = {
    schoolId?: number;
    yearId?: number;
    semesterId?: number;
    roundId?: number;
    contextId?: string;
};

function parsePositiveId(raw: string | null): number | undefined {
    if (!raw || !/^[1-9]\d*$/.test(raw)) return undefined;
    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function parseContextUrlParams(search: string): ContextUrlParams {
    const params = new URLSearchParams(search);
    const contextId = params.get('context_id')?.trim() || undefined;
    return {
        schoolId: parsePositiveId(params.get('school_id')),
        yearId: parsePositiveId(params.get('year_id')),
        semesterId: parsePositiveId(params.get('semester_id')),
        roundId: parsePositiveId(params.get('round_id')),
        contextId,
    };
}

export function buildRealWorkspaceContexts(input: {
    schools: readonly School[];
    academicYears: readonly AcademicYear[];
    semesters: readonly Semester[];
    rounds: readonly AssignmentRound[];
    schoolId: number;
    managerScopes?: readonly ManagerScope[];
}): WorkspaceContext[] {
    if (input.schoolId <= 0) return [];
    const school = input.schools.find((item) => item.id === input.schoolId);
    const schoolName = school?.name ?? `Trường #${input.schoolId}`;

    const scopedYearIds = new Set(
        (input.managerScopes ?? []).map((scope) => scope.academic_year_id),
    );
    const schoolYears = input.academicYears
        .filter((year) => year.school_id === input.schoolId)
        .slice()
        .sort((a, b) => {
            const aInScope = scopedYearIds.has(a.id) ? 0 : 1;
            const bInScope = scopedYearIds.has(b.id) ? 0 : 1;
            if (aInScope !== bInScope) return aInScope - bInScope;
            return b.starts_on.localeCompare(a.starts_on) || b.id - a.id;
        });

    if (schoolYears.length === 0) {
        return [
            {
                id: `school-${input.schoolId}`,
                label: 'Chưa có năm học',
                round: 'CHƯA CÓ ĐỢT',
                school: schoolName,
                assigned: 0,
                total: 0,
                feedback: 0,
                school_id: input.schoolId,
            },
        ];
    }

    const contexts: WorkspaceContext[] = [];
    for (const year of schoolYears) {
        const yearSemesters = input.semesters
            .filter((semester) => semester.academic_year_id === year.id)
            .slice()
            .sort((a, b) => a.semester_no - b.semester_no || a.id - b.id);

        for (const semester of yearSemesters) {
            const semesterRounds = input.rounds
                .filter((round) => round.semester_id === semester.id)
                .slice()
                .sort((a, b) => b.id - a.id);

            const semesterLabel = `HK${semester.semester_no} · ${year.year_code}`;
            if (semesterRounds.length === 0) {
                contexts.push({
                    id: `semester-${semester.id}`,
                    label: semesterLabel,
                    round: 'Chưa có đợt',
                    school: schoolName,
                    assigned: 0,
                    total: 0,
                    feedback: 0,
                    school_id: input.schoolId,
                    academic_year_id: year.id,
                    semester_id: semester.id,
                });
                continue;
            }

            for (const round of semesterRounds) {
                contexts.push({
                    id: `round-${round.id}`,
                    label: semesterLabel,
                    round: round.round_code,
                    school: schoolName,
                    assigned: 0,
                    total: 0,
                    feedback: 0,
                    school_id: input.schoolId,
                    academic_year_id: year.id,
                    semester_id: semester.id,
                    round_id: round.id,
                });
            }
        }
    }

    if (contexts.length === 0) {
        const firstYear = schoolYears[0]!;
        return [
            {
                id: `school-${input.schoolId}`,
                label: `Năm học ${firstYear.year_code} · Chưa có học kỳ`,
                round: 'CHƯA CÓ ĐỢT',
                school: schoolName,
                assigned: 0,
                total: 0,
                feedback: 0,
                school_id: input.schoolId,
                academic_year_id: firstYear.id,
            },
        ];
    }

    return contexts;
}

export function resolveActiveWorkspaceContext(
    contexts: readonly WorkspaceContext[],
    selectedContextId: string,
    urlParams: ContextUrlParams,
): WorkspaceContext | undefined {
    if (contexts.length === 0) return undefined;
    if (urlParams.roundId !== undefined) {
        const byRound = contexts.find(
            (ctx) => ctx.round_id === urlParams.roundId,
        );
        if (byRound) return byRound;
    }
    if (urlParams.semesterId !== undefined) {
        const bySemester = contexts.find(
            (ctx) => ctx.semester_id === urlParams.semesterId,
        );
        if (bySemester) return bySemester;
    }
    if (urlParams.yearId !== undefined) {
        const byYear = contexts.find(
            (ctx) => ctx.academic_year_id === urlParams.yearId,
        );
        if (byYear) return byYear;
    }
    if (selectedContextId) {
        const byId = contexts.find((ctx) => ctx.id === selectedContextId);
        if (byId) return byId;
    }
    if (urlParams.contextId) {
        const byUrlContext = contexts.find(
            (ctx) => ctx.id === urlParams.contextId,
        );
        if (byUrlContext) return byUrlContext;
    }
    return contexts[0];
}

export function applyContextToSearchParams(
    currentSearch: string,
    context: WorkspaceContext,
): string {
    const params = new URLSearchParams(currentSearch);
    if (context.school_id !== undefined) {
        params.set('school_id', String(context.school_id));
    }
    if (context.academic_year_id !== undefined) {
        params.set('year_id', String(context.academic_year_id));
    } else {
        params.delete('year_id');
    }
    if (context.semester_id !== undefined) {
        params.set('semester_id', String(context.semester_id));
    } else {
        params.delete('semester_id');
    }
    if (context.round_id !== undefined) {
        params.set('round_id', String(context.round_id));
    } else {
        params.delete('round_id');
    }
    params.set('context_id', context.id);
    params.delete('version_id');
    params.delete('run_id');
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
}
