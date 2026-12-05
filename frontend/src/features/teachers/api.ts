import { apiRequest } from '@/shared/api/http';
import type {
    Department,
    RuleDefinitionOption,
    School,
    Teacher,
    TeacherFilters,
    TeacherProfile,
    TeacherRecordDtoByKind,
    TeacherRecordKind,
    TeacherRecordRequestByKind,
    TeacherRequest,
} from './types';

const TEACHER_RECORD_PATHS: Record<TeacherRecordKind, string> = {
    employment: '/teacher-employments',
    qualification: '/teaching-qualifications',
    experience: '/teaching-experiences',
    workload_basis: '/teacher-workload-bases',
    duty: '/teacher-duties',
};

export const teachersApi = {
    list: (filters: TeacherFilters = {}, signal?: AbortSignal) =>
        apiRequest<Teacher[]>('/teachers', { query: filters, signal }),
    detail: (id: number, signal?: AbortSignal) =>
        apiRequest<Teacher>(`/teachers/${id}`, { signal }),
    profile: (id: number, semesterId: number, signal?: AbortSignal) =>
        apiRequest<TeacherProfile>(`/teachers/${id}/profile`, {
            query: { semester_id: semesterId },
            signal,
        }),
    create: (json: TeacherRequest) =>
        apiRequest<Teacher>('/teachers', { method: 'POST', json }),
    update: (id: number, json: TeacherRequest) =>
        apiRequest<Teacher>(`/teachers/${id}`, { method: 'PUT', json }),
    remove: (id: number) =>
        apiRequest<void>(`/teachers/${id}`, { method: 'DELETE' }),
    schools: (signal?: AbortSignal) =>
        apiRequest<School[]>('/schools', { query: { limit: 100 }, signal }),
    departments: (schoolId?: number, signal?: AbortSignal) =>
        apiRequest<Department[]>('/departments', {
            query: { school_id: schoolId, limit: 100, offset: 0 },
            signal,
        }),
    ruleDefinitions: (ruleSetVersionId?: number, signal?: AbortSignal) =>
        apiRequest<RuleDefinitionOption[]>('/rule-definitions', {
            query: { rule_set_version_id: ruleSetVersionId },
            signal,
        }),
    createRecord: <K extends TeacherRecordKind>(
        kind: K,
        json: TeacherRecordRequestByKind[K],
    ) =>
        apiRequest<TeacherRecordDtoByKind[K]>(TEACHER_RECORD_PATHS[kind], {
            method: 'POST',
            json,
        }),
    updateRecord: <K extends TeacherRecordKind>(
        kind: K,
        id: number,
        json: TeacherRecordRequestByKind[K],
    ) =>
        apiRequest<TeacherRecordDtoByKind[K]>(
            `${TEACHER_RECORD_PATHS[kind]}/${id}`,
            {
                method: 'PUT',
                json,
            },
        ),
    deleteRecord: (kind: TeacherRecordKind, id: number) =>
        apiRequest<void>(`${TEACHER_RECORD_PATHS[kind]}/${id}`, {
            method: 'DELETE',
        }),
};
