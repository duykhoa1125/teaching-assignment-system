import {
    keepPreviousData,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { teachersApi } from './api';
import { invalidatePlanQueries } from '../workspace/invalidate-plan-queries';
import type {
    TeacherFilters,
    TeacherRecordKind,
    TeacherRecordRequestByKind,
    TeacherRequest,
} from './types';

export const teacherQueryKeys = {
    all: ['teachers'] as const,
    lists: () => ['teachers', 'list'] as const,
    list: (filters: TeacherFilters) => ['teachers', 'list', filters] as const,
    details: () => ['teachers', 'detail'] as const,
    detail: (id: number) => ['teachers', 'detail', id] as const,
    profile: (id: number, semesterId: number) =>
        ['teachers', 'profile', id, semesterId] as const,
    schools: ['schools'] as const,
    departments: (schoolId?: number) =>
        ['teachers', 'departments', schoolId ?? 'all'] as const,
    ruleDefinitions: ['teachers', 'rule-definitions'] as const,
};

export function useSchoolsQuery() {
    return useQuery({
        queryKey: teacherQueryKeys.schools,
        queryFn: ({ signal }) => teachersApi.schools(signal),
    });
}

export function useDepartmentsQuery(
    schoolId: number | undefined,
    enabled = true,
) {
    return useQuery({
        queryKey: teacherQueryKeys.departments(schoolId),
        queryFn: ({ signal }) => teachersApi.departments(schoolId, signal),
        enabled,
    });
}

export function useRuleDefinitionsQuery(enabled = true) {
    return useQuery({
        queryKey: teacherQueryKeys.ruleDefinitions,
        queryFn: ({ signal }) => teachersApi.ruleDefinitions(undefined, signal),
        enabled,
    });
}

export function useTeachersListQuery(filters: TeacherFilters) {
    return useQuery({
        queryKey: teacherQueryKeys.list(filters),
        queryFn: ({ signal }) => teachersApi.list(filters, signal),
        placeholderData: keepPreviousData,
    });
}

export function useTeacherDetailQuery(id: number | null) {
    return useQuery({
        queryKey: teacherQueryKeys.detail(id ?? 0),
        queryFn: ({ signal }) => teachersApi.detail(id!, signal),
        enabled: id !== null,
    });
}

export function useTeacherProfileQuery(
    id: number | null,
    semesterId: number | null,
) {
    return useQuery({
        queryKey: teacherQueryKeys.profile(id ?? 0, semesterId ?? 0),
        queryFn: ({ signal }) => teachersApi.profile(id!, semesterId!, signal),
        enabled: id !== null && semesterId !== null && semesterId > 0,
    });
}

export function useSaveTeacherMutation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id?: number;
            payload: TeacherRequest;
        }) =>
            id === undefined
                ? teachersApi.create(payload)
                : teachersApi.update(id, payload),
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: teacherQueryKeys.all,
            });
            await invalidatePlanQueries(queryClient);
        },
    });
}

export function useDeleteTeacherMutation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => teachersApi.remove(id),
        onSuccess: async (_, deletedId) => {
            queryClient.removeQueries({
                queryKey: teacherQueryKeys.detail(deletedId),
            });
            await queryClient.invalidateQueries({
                queryKey: teacherQueryKeys.lists(),
            });
            await invalidatePlanQueries(queryClient);
        },
    });
}

type SaveRecordArgs<K extends TeacherRecordKind = TeacherRecordKind> = {
    kind: K;
    id?: number;
    payload: TeacherRecordRequestByKind[K];
};

export function useSaveTeacherRecordMutation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ kind, id, payload }: SaveRecordArgs) =>
            id === undefined
                ? teachersApi.createRecord(kind, payload)
                : teachersApi.updateRecord(kind, id, payload),
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: teacherQueryKeys.all,
            });
            await invalidatePlanQueries(queryClient);
        },
    });
}

export function useDeleteTeacherRecordMutation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ kind, id }: { kind: TeacherRecordKind; id: number }) =>
            teachersApi.deleteRecord(kind, id),
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: teacherQueryKeys.all,
            });
            await invalidatePlanQueries(queryClient);
        },
    });
}
