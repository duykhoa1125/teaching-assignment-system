import type { PillTone } from '../session/role-ui.tsx';
import type {
    AccountStatus,
    AuthRole,
    ManagerScope,
} from '../session/types.ts';
import { ApiError } from '../../shared/api/http.ts';
import type { AdminAccountListFilters, ManagerScopeInput } from './types.ts';

export const ADMIN_ACCOUNT_PAGE_SIZE = 20;
export const LOGIN_NAME_PATTERN = /^[a-z0-9._-]+$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const ALL_AUTH_ROLES: readonly AuthRole[] = [
    'ADMINISTRATOR',
    'ACADEMIC_MANAGER',
    'TEACHER',
];

export const ALL_ACCOUNT_STATUSES: readonly AccountStatus[] = [
    'ACTIVE',
    'LOCKED',
    'DISABLED',
];

export const accountStatusLabels: Record<AccountStatus, string> = {
    ACTIVE: 'Hoạt động',
    LOCKED: 'Tạm khóa',
    DISABLED: 'Vô hiệu hóa',
};

export const accountStatusTones: Record<AccountStatus, PillTone> = {
    ACTIVE: '',
    LOCKED: 'amber',
    DISABLED: 'red',
};

export function buildAdminAccountListFilters(input: {
    q: string;
    roleCode: AuthRole | '';
    status: AccountStatus | '';
    offset: number;
    pageSize?: number;
}): AdminAccountListFilters {
    const pageSize = input.pageSize ?? ADMIN_ACCOUNT_PAGE_SIZE;
    const filters: AdminAccountListFilters = {
        limit: pageSize + 1,
        offset: Math.max(0, input.offset),
    };
    const trimmedQ = input.q.trim();
    if (trimmedQ) filters.q = trimmedQ;
    if (input.roleCode) filters.role_code = input.roleCode;
    if (input.status) filters.status = input.status;
    return filters;
}

export type GroupedManagerScope = {
    key: string;
    label: string;
    valid_from: string;
    valid_to: string | null;
};

/** Merge manager scopes that share the same academic year and validity dates into one concise line. */
export function groupManagerScopes(
    scopes: readonly ManagerScope[],
): GroupedManagerScope[] {
    const groups = new Map<
        string,
        {
            yearCode: string;
            validFrom: string;
            validTo: string | null;
            grades: string[];
        }
    >();

    for (const scope of scopes) {
        const key = `${scope.year_code}::${scope.valid_from}::${scope.valid_to ?? ''}`;
        const existing = groups.get(key);
        const gradeCode = scope.grade_code.trim();
        if (existing) {
            if (gradeCode && !existing.grades.includes(gradeCode)) {
                existing.grades.push(gradeCode);
            }
        } else {
            groups.set(key, {
                yearCode: scope.year_code,
                validFrom: scope.valid_from,
                validTo: scope.valid_to ?? null,
                grades: gradeCode ? [gradeCode] : [],
            });
        }
    }

    return [...groups.entries()].map(([key, group]) => {
        const sortedGrades = [...group.grades].sort((a, b) =>
            a.localeCompare(b, 'vi', { numeric: true }),
        );
        const yearDisplay = group.yearCode.replace(/-/g, '–');
        return {
            key,
            label: `Khối ${sortedGrades.join(', ')} (${yearDisplay})`,
            valid_from: group.validFrom,
            valid_to: group.validTo,
        };
    });
}

export function sliceAdminAccountPage<T>(
    rows: readonly T[],
    pageSize = ADMIN_ACCOUNT_PAGE_SIZE,
): { items: T[]; hasNext: boolean } {
    return {
        items: rows.slice(0, pageSize),
        hasNext: rows.length > pageSize,
    };
}

export function validateScopesForm(
    scopes: readonly ManagerScopeInput[],
): string | null {
    const seenPairs = new Set<string>();
    for (let index = 0; index < scopes.length; index++) {
        const scope = scopes[index];
        if (!scope) continue;
        const rowLabel = `Phạm vi #${index + 1}`;
        if (!Number.isSafeInteger(scope.grade_id) || scope.grade_id <= 0) {
            return `${rowLabel}: vui lòng chọn khối hợp lệ.`;
        }
        if (
            !Number.isSafeInteger(scope.academic_year_id) ||
            scope.academic_year_id <= 0
        ) {
            return `${rowLabel}: vui lòng chọn năm học hợp lệ.`;
        }
        if (
            !ISO_DATE_PATTERN.test(scope.valid_from) ||
            !ISO_DATE_PATTERN.test(scope.valid_to)
        ) {
            return `${rowLabel}: ngày hiệu lực không hợp lệ (DD/MM/YYYY).`;
        }
        if (scope.valid_from > scope.valid_to) {
            return `${rowLabel}: ngày bắt đầu không được lớn hơn ngày kết thúc.`;
        }
        const pairKey = `${scope.grade_id}:${scope.academic_year_id}`;
        if (seenPairs.has(pairKey)) {
            return `${rowLabel}: bị trùng khối và năm học với dòng trước đó.`;
        }
        seenPairs.add(pairKey);
    }
    return null;
}

export type CreateAccountValidationErrors = {
    loginName?: string;
    displayName?: string;
    initialPassword?: string;
    roles?: string;
    managerScopes?: string;
};

export function validateCreateAccountForm(input: {
    loginName: string;
    displayName: string;
    initialPassword: string;
    roles: readonly AuthRole[];
    managerScopes: readonly ManagerScopeInput[];
}): CreateAccountValidationErrors {
    const errors: CreateAccountValidationErrors = {};
    const normalizedLogin = input.loginName.trim().toLowerCase();
    if (!normalizedLogin) {
        errors.loginName = 'Vui lòng nhập tên đăng nhập.';
    } else if (normalizedLogin.length < 3 || normalizedLogin.length > 100) {
        errors.loginName = 'Tên đăng nhập phải dài từ 3 đến 100 ký tự.';
    } else if (!LOGIN_NAME_PATTERN.test(normalizedLogin)) {
        errors.loginName =
            'Chỉ được dùng chữ thường a–z, số 0–9 và ký tự ., _, -.';
    }

    const trimmedDisplay = input.displayName.trim();
    if (!trimmedDisplay) {
        errors.displayName = 'Vui lòng nhập họ tên hiển thị.';
    } else if (trimmedDisplay.length > 150) {
        errors.displayName = 'Tên hiển thị không được vượt quá 150 ký tự.';
    }

    if (!input.initialPassword || !input.initialPassword.trim()) {
        errors.initialPassword = 'Vui lòng nhập mật khẩu khởi tạo.';
    } else if (
        input.initialPassword.length < 8 ||
        input.initialPassword.length > 128
    ) {
        errors.initialPassword =
            'Mật khẩu khởi tạo phải dài từ 8 đến 128 ký tự.';
    }

    if (input.roles.length === 0) {
        errors.roles = 'Cần chọn ít nhất một vai trò cho tài khoản.';
    }

    if (input.managerScopes.length > 0) {
        const scopeError = validateScopesForm(input.managerScopes);
        if (scopeError) {
            errors.managerScopes = scopeError;
        }
    }

    return errors;
}

export function validateRolesForm(
    roles: readonly AuthRole[],
    isSelf: boolean,
): string | null {
    if (roles.length === 0) {
        return 'Tài khoản phải có ít nhất một vai trò.';
    }
    if (isSelf && !roles.includes('ADMINISTRATOR')) {
        return 'Không thể tự gỡ vai trò Quản trị viên khỏi chính tài khoản đang đăng nhập.';
    }
    return null;
}

export type ResetPasswordValidationErrors = {
    newPassword?: string;
    confirmPassword?: string;
};

export function validateResetPasswordForm(
    newPassword: string,
    confirmPassword: string,
): ResetPasswordValidationErrors {
    const errors: ResetPasswordValidationErrors = {};
    if (!newPassword || !newPassword.trim()) {
        errors.newPassword = 'Vui lòng nhập mật khẩu mới.';
    } else if (newPassword.length < 8 || newPassword.length > 128) {
        errors.newPassword = 'Mật khẩu mới phải dài từ 8 đến 128 ký tự.';
    }
    if (!confirmPassword) {
        errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
    } else if (confirmPassword !== newPassword) {
        errors.confirmPassword = 'Xác nhận mật khẩu chưa khớp.';
    }
    return errors;
}

export function formatAdminAccountApiError(error: unknown): string {
    if (error instanceof ApiError) {
        switch (error.code) {
            case 'DUPLICATE_RESOURCE':
                return (
                    error.message ||
                    'Tên đăng nhập hoặc hồ sơ giáo viên đã được gán cho tài khoản khác.'
                );
            case 'SELF_ADMIN_ROLE_REQUIRED':
                return 'Không thể tự gỡ vai trò Quản trị viên khỏi chính tài khoản của bạn.';
            case 'SELF_STATUS_CHANGE_FORBIDDEN':
                return 'Không thể tự khóa hoặc vô hiệu hóa chính tài khoản đang đăng nhập.';
            case 'INVALID_TEACHER':
                return 'Hồ sơ giáo viên được chọn không tồn tại hoặc không thuộc cùng trường.';
            case 'INVALID_SCOPE':
                return (
                    error.message ||
                    'Phạm vi khối/năm học hoặc ngày hiệu lực nằm ngoài phạm vi năm học hợp lệ.'
                );
            case 'ACCESS_DENIED':
                return 'Bạn chỉ được quản lý các tài khoản thuộc cùng đơn vị trường.';
            case 'RESOURCE_NOT_FOUND':
                return 'Không tìm thấy tài khoản yêu cầu.';
            case 'INVALID_REQUEST':
                return error.message || 'Dữ liệu gửi lên chưa hợp lệ.';
            default:
                return error.message || 'Thao tác quản trị tài khoản thất bại.';
        }
    }
    if (error instanceof Error && error.message.trim()) {
        return error.message;
    }
    return 'Thao tác quản trị tài khoản thất bại.';
}
