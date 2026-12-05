import { apiRequest } from '@/shared/api/http';
import type {
    AdminOverviewResponse,
    AuthSessionResponse,
    ChangePasswordRequest,
    ChangeUsernameRequest,
    CsrfTokenResponse,
    LinkEmailRequest,
    LoginRequest,
    SelectRoleRequest,
    TeacherPersonalOverviewResponse,
} from './types';

export const sessionApi = {
    csrf: (signal?: AbortSignal) =>
        apiRequest<CsrfTokenResponse>('/auth/csrf', { signal }),
    login: (payload: LoginRequest, signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/login', {
            method: 'POST',
            json: payload,
            signal,
        }),
    readSession: (signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/session', { signal }),
    selectRole: (payload: SelectRoleRequest, signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/select-role', {
            method: 'POST',
            json: payload,
            signal,
        }),
    linkEmail: (payload: LinkEmailRequest, signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/link-email', {
            method: 'POST',
            json: payload,
            signal,
        }),
    changeUsername: (payload: ChangeUsernameRequest, signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/change-username', {
            method: 'POST',
            json: payload,
            signal,
        }),
    changePassword: (payload: ChangePasswordRequest, signal?: AbortSignal) =>
        apiRequest<AuthSessionResponse>('/auth/change-password', {
            method: 'POST',
            json: payload,
            signal,
        }),
    logout: (signal?: AbortSignal) =>
        apiRequest<void>('/auth/logout', {
            method: 'POST',
            signal,
        }),

    // Stage 2 aggregate dashboards (mock-only until dedicated backend endpoints exist).
    readAdminOverview: (contextId: string, signal?: AbortSignal) =>
        apiRequest<AdminOverviewResponse>('/mock/admin/overview', {
            query: { context_id: contextId },
            signal,
        }),
    readTeacherOverview: (
        query: {
            context_id: string;
            teacher_id: number;
            release_id?: string;
        },
        signal?: AbortSignal,
    ) =>
        apiRequest<TeacherPersonalOverviewResponse>('/mock/teacher/overview', {
            query,
            signal,
        }),
};
