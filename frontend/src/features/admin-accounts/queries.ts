import {
    keepPreviousData,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { adminAccountsApi } from './api';
import type {
    AdminAccountListFilters,
    CreateAdminAccountRequest,
    ResetAccountPasswordRequest,
    UpdateAccountRolesRequest,
    UpdateAccountScopesRequest,
    UpdateAccountStatusRequest,
} from './types';

export const adminAccountQueryKeys = {
    all: ['admin-accounts'] as const,
    lists: () => ['admin-accounts', 'list'] as const,
    list: (filters: AdminAccountListFilters) =>
        ['admin-accounts', 'list', filters] as const,
    detail: (id: number) => ['admin-accounts', 'detail', id] as const,
};

export function useAdminAccountsListQuery(
    filters: AdminAccountListFilters,
    enabled = true,
) {
    return useQuery({
        queryKey: adminAccountQueryKeys.list(filters),
        queryFn: ({ signal }) => adminAccountsApi.list(filters, signal),
        placeholderData: keepPreviousData,
        enabled,
    });
}

function useInvalidateAdminAccounts() {
    const queryClient = useQueryClient();
    return async () => {
        await Promise.all([
            queryClient.invalidateQueries({
                queryKey: adminAccountQueryKeys.all,
            }),
            queryClient.invalidateQueries({
                queryKey: ['admin-overview'],
            }),
        ]);
    };
}

export function useCreateAdminAccountMutation() {
    const invalidate = useInvalidateAdminAccounts();
    return useMutation({
        mutationFn: (payload: CreateAdminAccountRequest) =>
            adminAccountsApi.create(payload),
        onSuccess: invalidate,
    });
}

export function useUpdateAccountRolesMutation() {
    const invalidate = useInvalidateAdminAccounts();
    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: number;
            payload: UpdateAccountRolesRequest;
        }) => adminAccountsApi.updateRoles(id, payload),
        onSuccess: invalidate,
    });
}

export function useUpdateAccountScopesMutation() {
    const invalidate = useInvalidateAdminAccounts();
    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: number;
            payload: UpdateAccountScopesRequest;
        }) => adminAccountsApi.updateScopes(id, payload),
        onSuccess: invalidate,
    });
}

export function useUpdateAccountStatusMutation() {
    const invalidate = useInvalidateAdminAccounts();
    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: number;
            payload: UpdateAccountStatusRequest;
        }) => adminAccountsApi.updateStatus(id, payload),
        onSuccess: invalidate,
    });
}

export function useResetAccountPasswordMutation() {
    const invalidate = useInvalidateAdminAccounts();
    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: number;
            payload: ResetAccountPasswordRequest;
        }) => adminAccountsApi.resetPassword(id, payload),
        onSuccess: invalidate,
    });
}
