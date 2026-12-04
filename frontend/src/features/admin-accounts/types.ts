import type {
    AccountStatus,
    AuthRole,
    ManagerScope,
} from '@/features/session/types';

export type AdminAccountDto = {
    id: number;
    school_id: number;
    teacher_id: number | null;
    teacher_code: string | null;
    teacher_full_name: string | null;
    login_name: string;
    email: string | null;
    email_linked: boolean;
    email_linked_at: string | null;
    username_changed: boolean;
    username_changed_at: string | null;
    display_name: string;
    status: AccountStatus;
    must_change_password: boolean;
    password_updated_at: string | null;
    roles: AuthRole[];
    manager_scopes: ManagerScope[];
};

export type AdminAccountListFilters = {
    q?: string;
    role_code?: AuthRole;
    status?: AccountStatus;
    limit?: number;
    offset?: number;
};

export type ManagerScopeInput = {
    grade_id: number;
    academic_year_id: number;
    valid_from: string;
    valid_to: string;
};

export type CreateAdminAccountRequest = {
    login_name: string;
    display_name: string;
    initial_password: string;
    teacher_id?: number | null;
    roles: AuthRole[];
    manager_scopes?: ManagerScopeInput[];
    must_change_password?: boolean;
};

export type UpdateAccountRolesRequest = {
    roles: AuthRole[];
};

export type UpdateAccountScopesRequest = {
    manager_scopes: ManagerScopeInput[];
};

export type UpdateAccountStatusRequest = {
    status: AccountStatus;
};

export type ResetAccountPasswordRequest = {
    new_password: string;
    must_change_password?: boolean;
};
