import { useQuery } from '@tanstack/react-query';
import { sessionApi } from './api';

export const sessionQueryKeys = {
    session: ['auth-session'] as const,
    adminOverview: (contextId: string) =>
        ['admin-overview', contextId] as const,
    teacherOverview: (
        contextId: string,
        teacherId: number,
        releaseId?: string | null,
    ) => ['teacher-overview', contextId, teacherId, releaseId ?? null] as const,
};

export function useAuthSessionQuery(enabled: boolean) {
    return useQuery({
        queryKey: sessionQueryKeys.session,
        queryFn: ({ signal }) => sessionApi.readSession(signal),
        enabled,
        retry: false,
        staleTime: 30_000,
    });
}

export function useAdminOverviewQuery(contextId: string, enabled = true) {
    return useQuery({
        queryKey: sessionQueryKeys.adminOverview(contextId),
        queryFn: ({ signal }) =>
            sessionApi.readAdminOverview(contextId, signal),
        enabled,
    });
}

export function useTeacherPersonalQuery(
    contextId: string,
    teacherId: number | null | undefined,
    enabled = true,
    releaseId?: string | null,
) {
    return useQuery({
        queryKey: sessionQueryKeys.teacherOverview(
            contextId,
            teacherId ?? 0,
            releaseId,
        ),
        queryFn: ({ signal }) =>
            sessionApi.readTeacherOverview(
                {
                    context_id: contextId,
                    teacher_id: teacherId ?? 0,
                    release_id: releaseId || undefined,
                },
                signal,
            ),
        enabled:
            enabled && teacherId !== null && teacherId !== undefined,
    });
}
