import { apiRequest } from '@/shared/api/http';
import type {
    AdminAccountDto,
    AdminAccountListFilters,
    CreateAdminAccountRequest,
    ResetAccountPasswordRequest,
    UpdateAccountRolesRequest,
    UpdateAccountScopesRequest,
    UpdateAccountStatusRequest,
} from './types';

export const adminAccountsApi = {
    list: (filters: AdminAccountListFilters = {}, signal?: AbortSignal) =>
        apiRequest<AdminAccountDto[]>('/admin/accounts', {
            query: filters,
            signal,
        }),
    detail: (id: number, signal?: AbortSignal) =>
        apiRequest<AdminAccountDto>(`/admin/accounts/${id}`, { signal }),
    create: (payload: CreateAdminAccountRequest, signal?: AbortSignal) =>
        apiRequest<AdminAccountDto>('/admin/accounts', {
            method: 'POST',
            json: payload,
            signal,
        }),
    updateRoles: (
        id: number,
        payload: UpdateAccountRolesRequest,
        signal?: AbortSignal,
    ) =>
        apiRequest<AdminAccountDto>(`/admin/accounts/${id}/roles`, {
            method: 'PUT',
            json: payload,
            signal,
        }),
    updateScopes: (
        id: number,
        payload: UpdateAccountScopesRequest,
        signal?: AbortSignal,
    ) =>
        apiRequest<AdminAccountDto>(`/admin/accounts/${id}/scopes`, {
            method: 'PUT',
            json: payload,
            signal,
        }),
    updateStatus: (
        id: number,
        payload: UpdateAccountStatusRequest,
        signal?: AbortSignal,
    ) =>
        apiRequest<AdminAccountDto>(`/admin/accounts/${id}/status`, {
            method: 'PATCH',
            json: payload,
            signal,
        }),
    resetPassword: (
        id: number,
        payload: ResetAccountPasswordRequest,
        signal?: AbortSignal,
    ) =>
        apiRequest<AdminAccountDto>(`/admin/accounts/${id}/reset-password`, {
            method: 'POST',
            json: payload,
            signal,
        }),
};
