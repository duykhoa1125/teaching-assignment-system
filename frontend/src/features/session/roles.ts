import {
    navigation,
    type NavigationItem,
} from '../../app/layouts/navigation.ts';
import type { AppCapabilities } from '../../shared/config/capabilities.ts';
import type { PrototypeIconName } from '../../shared/ui/prototype-glyphs.ts';
import type { AuthAccount, AuthRole, MockSessionRecord } from './types.ts';

export const AUTH_IDLE_MS = 30 * 60 * 1000;
export const AUTH_TOUCH_THROTTLE_MS = 15_000;
export const AUTH_CHECK_INTERVAL_MS = 10_000;

export type RoleDefinition = {
    name: string;
    label: string;
    space: string;
    home: string;
    icon: PrototypeIconName;
    description: string;
    nav: NavigationItem[];
};

const adminNav: NavigationItem[] = [
    { path: '/admin', label: 'Tổng quan quản trị', icon: 'dashboard' },
    { path: '/admin/accounts', label: 'Tài khoản & vai trò', icon: 'user' },
    { path: '/admin/teachers', label: 'Hồ sơ giáo viên', icon: 'teachers' },
    { path: '/admin/catalogs', label: 'Danh mục nhà trường', icon: 'book' },
    { path: '/admin/periods', label: 'Năm học & đợt', icon: 'calendar' },
    { path: '/admin/rules', label: 'Bộ quy tắc', icon: 'rules' },
    { path: '/admin/access', label: 'Phạm vi & quyền', icon: 'access' },
    { path: '/admin/sources', label: 'Nguồn & bí danh', icon: 'compare' },
    { path: '/admin/audit', label: 'Nhật ký quản trị', icon: 'history' },
];

const teacherNav: NavigationItem[] = [
    { path: '/teacher', label: 'Phân công của tôi', icon: 'assignment' },
    { path: '/teacher/load', label: 'Tải giảng dạy', icon: 'balance' },
    { path: '/teacher/feedback', label: 'Phản hồi của tôi', icon: 'feedback' },
];

export const roleDefinitions: Record<AuthRole, RoleDefinition> = {
    ADMINISTRATOR: {
        name: 'Administrator',
        label: 'Quản trị viên',
        space: 'Không gian quản trị',
        home: '/admin',
        icon: 'shield',
        description: 'Tài khoản, danh mục và phạm vi truy cập.',
        nav: adminNav,
    },
    ACADEMIC_MANAGER: {
        name: 'Academic Manager',
        label: 'Quản lý đào tạo',
        space: 'Không gian điều phối',
        home: '/',
        icon: 'assignment',
        description: 'Chuẩn bị, phân công và hoàn thiện phương án.',
        nav: navigation,
    },
    TEACHER: {
        name: 'Teacher',
        label: 'Giáo viên',
        space: 'Không gian cá nhân',
        home: '/teacher',
        icon: 'user',
        description: 'Phân công, tải công tác và phản hồi của bạn.',
        nav: teacherNav,
    },
};

export const specialPageTitles: Record<string, string> = {
    '/login': 'Đăng nhập',
    '/settings': 'Hồ sơ & cài đặt',
    '/forbidden': 'Không đủ quyền truy cập',
    '/no-scope': 'Chưa có phạm vi truy cập',
    '/dev/ui': 'Thư viện giao diện',
    '/teacher/load': 'Tải giảng dạy cá nhân',
};

export const permissionMatrixRows: readonly [
    string,
    boolean,
    boolean,
    boolean,
][] = [
    ['Quản trị tài khoản và vai trò', true, false, false],
    ['Quản trị danh mục và học kỳ', true, false, false],
    ['Chuẩn bị và chỉnh phương án', false, true, false],
    ['Sinh đề xuất và xem tải đội ngũ', false, true, false],
    ['Mở, xử lý phản hồi và xuất đề xuất', false, true, false],
    ['Xem phân công và tải cá nhân', false, false, true],
    ['Gửi và theo dõi phản hồi cá nhân', false, false, true],
];

export const phaseDisplayLabels: Record<string, string> = {
    DRAFT: 'Bản nháp',
    OPEN_FOR_FEEDBACK: 'Đang lấy ý kiến',
    FEEDBACK_PROCESSING: 'Đang xử lý phản hồi',
    READY_TO_EXPORT: 'Sẵn sàng xuất',
    EXPORTED: 'Đã xuất báo cáo',
};

export function isAuthRole(value: unknown): value is AuthRole {
    return (
        value === 'ADMINISTRATOR' ||
        value === 'ACADEMIC_MANAGER' ||
        value === 'TEACHER'
    );
}

export function hasSchoolScope(
    account: Pick<AuthAccount, 'school_id'> | null | undefined,
): boolean {
    return !account || account.school_id > 0;
}

export function resolveMockSchoolLabel(schoolId: number): string {
    if (schoolId === 1) return 'THPT An Hòa';
    if (schoolId === 2) return 'THPT Bình Minh (mẫu)';
    return schoolId > 0 ? `Trường #${schoolId}` : 'Nhà trường';
}

export function isSessionRecordValid(
    session: MockSessionRecord | null | undefined,
    account: AuthAccount | null | undefined,
    now = Date.now(),
): boolean {
    if (!session || !account) return false;
    if (
        account.status !== 'ACTIVE' ||
        !account.roles.includes(session.activeRole)
    ) {
        return false;
    }
    if (
        !Number.isFinite(session.lastActivity) ||
        session.lastActivity > now + 5000 ||
        now - session.lastActivity >= AUTH_IDLE_MS
    ) {
        return false;
    }
    return true;
}

export function roleAllowsPath(role: AuthRole, pathname: string): boolean {
    if (pathname === '/settings') return true;
    return roleDefinitions[role].nav.some((item) => item.path === pathname);
}

const STAGE2_NAV_CAPABILITIES: Partial<Record<string, keyof AppCapabilities>> =
    {
        '/': 'overviewDashboard',
        '/feedback': 'feedbackWorkflow',
        '/history': 'snapshotHistory',
        '/documents': 'documentExport',
        '/sources': 'sourcesManagement',
        '/admin': 'adminOverview',
        '/admin/rules': 'rulesManagement',
        '/admin/access': 'adminOverview',
        '/admin/sources': 'sourcesManagement',
        '/admin/audit': 'auditLog',
        '/teacher/load': 'feedbackWorkflow',
        '/teacher/feedback': 'feedbackWorkflow',
    };

export function filterRoleNavigation(
    role: AuthRole,
    capabilities: AppCapabilities,
): NavigationItem[] {
    const items = roleDefinitions[role].nav;
    if (capabilities.isMockMode) return items;
    return items.filter((item) => {
        const capKey = STAGE2_NAV_CAPABILITIES[item.path];
        return capKey ? Boolean(capabilities[capKey]) : true;
    });
}

export function activeHomePath(
    account: Pick<AuthAccount, 'school_id'> | null | undefined,
    role: AuthRole,
    capabilities?: AppCapabilities,
): string {
    if (account && account.school_id <= 0) return '/no-scope';
    if (capabilities) {
        if (role === 'ADMINISTRATOR') {
            return capabilities.adminOverview ? '/admin' : '/admin/accounts';
        }
        if (role === 'ACADEMIC_MANAGER') {
            return capabilities.overviewDashboard ? '/' : '/assignment';
        }
    }
    return roleDefinitions[role].home;
}

export function inferRoleForPath(pathname: string): AuthRole | null {
    for (const role of [
        'ADMINISTRATOR',
        'ACADEMIC_MANAGER',
        'TEACHER',
    ] as const) {
        if (roleDefinitions[role].nav.some((item) => item.path === pathname)) {
            return role;
        }
    }
    return null;
}

export function rolePageTitle(pathname: string): string {
    if (specialPageTitles[pathname]) return specialPageTitles[pathname];
    for (const role of [
        'ADMINISTRATOR',
        'ACADEMIC_MANAGER',
        'TEACHER',
    ] as const) {
        const match = roleDefinitions[role].nav.find(
            (item) => item.path === pathname,
        );
        if (match) return match.label;
    }
    return 'Không tìm thấy trang';
}

export type RouteAccessOutcome =
    | { status: 'allow' }
    | { status: 'no-scope' }
    | { status: 'forbidden'; requestedTitle: string; requiredRole: AuthRole };

export function evaluateRouteAccess(
    pathname: string,
    role: AuthRole,
    accountHasSchoolScope: boolean,
): RouteAccessOutcome {
    if (
        ['/login', '/dev/ui', '/settings', '/forbidden', '/no-scope'].includes(
            pathname,
        )
    ) {
        return { status: 'allow' };
    }
    if (!accountHasSchoolScope) {
        return { status: 'no-scope' };
    }
    if (!roleAllowsPath(role, pathname)) {
        const requiredRole = inferRoleForPath(pathname);
        if (requiredRole) {
            return {
                status: 'forbidden',
                requestedTitle: rolePageTitle(pathname),
                requiredRole,
            };
        }
    }
    return { status: 'allow' };
}

export function resolveGuardedPageTitle(
    pathname: string,
    role: AuthRole,
    accountHasSchoolScope: boolean,
): string {
    const access = evaluateRouteAccess(pathname, role, accountHasSchoolScope);
    if (access.status === 'no-scope') {
        return rolePageTitle('/no-scope');
    }
    if (access.status === 'forbidden') {
        return rolePageTitle('/forbidden');
    }
    return rolePageTitle(pathname);
}

export function roleSearchDestinations(
    role: AuthRole,
    accountHasSchoolScope: boolean,
    capabilities?: AppCapabilities,
): NavigationItem[] {
    const settingsItem: NavigationItem = {
        path: '/settings',
        label: 'Cài đặt cá nhân',
        icon: 'settings',
    };
    if (!accountHasSchoolScope) return [settingsItem];
    const items = capabilities
        ? filterRoleNavigation(role, capabilities)
        : roleDefinitions[role].nav;
    return [...items, settingsItem];
}

export function accountPortraitSpec(
    account:
        | Pick<AuthAccount, 'user_id' | 'teacher_id' | 'active_role'>
        | null
        | undefined,
): {
    portraitKey: 'manager' | number;
    colorIndex: number;
} {
    if (!account) {
        return { portraitKey: 'manager', colorIndex: 0 };
    }
    if (account.teacher_id !== null && account.teacher_id !== undefined) {
        return {
            portraitKey: account.teacher_id,
            colorIndex: (Math.abs(account.teacher_id) - 1) % 6,
        };
    }
    if (account.active_role === 'ACADEMIC_MANAGER') {
        return { portraitKey: 'manager', colorIndex: 0 };
    }
    const id = Math.max(1, Math.abs(account.user_id));
    return { portraitKey: ((id - 1) % 12) + 1, colorIndex: (id - 1) % 6 };
}
