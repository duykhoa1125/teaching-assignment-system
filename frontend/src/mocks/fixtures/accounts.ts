import type {
    AuthAccount,
    AuthRole,
    ManagerScope,
} from '../../features/session/types.ts';

export const DEMO_LOGIN_PASSWORD = 'demo2026';

const AN_HOA_SCOPES: ManagerScope[] = [
    {
        id: 1,
        grade_id: 10,
        grade_code: '10',
        grade_name: 'Khối 10',
        academic_year_id: 1,
        year_code: '2026-2027',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 2,
        grade_id: 11,
        grade_code: '11',
        grade_name: 'Khối 11',
        academic_year_id: 1,
        year_code: '2026-2027',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 3,
        grade_id: 12,
        grade_code: '12',
        grade_name: 'Khối 12',
        academic_year_id: 1,
        year_code: '2026-2027',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
];

function buildAccount(input: {
    user_id: number;
    school_id: number;
    teacher_id: number | null;
    login_name: string;
    display_name: string;
    roles: AuthRole[];
    email?: string | null;
    email_linked_at?: string | null;
    status?: 'ACTIVE' | 'LOCKED' | 'DISABLED';
    manager_scopes?: ManagerScope[];
}): AuthAccount {
    const email = input.email ?? null;
    const emailLinked = email !== null;
    return {
        user_id: input.user_id,
        school_id: input.school_id,
        teacher_id: input.teacher_id,
        login_name: input.login_name,
        email,
        email_linked: emailLinked,
        email_linked_at: emailLinked
            ? (input.email_linked_at ?? '2026-08-01T08:00:00Z')
            : null,
        can_change_username: true,
        username_changed_at: null,
        can_change_password: emailLinked,
        display_name: input.display_name,
        status: input.status ?? 'ACTIVE',
        must_change_password: false,
        password_updated_at: null,
        roles: input.roles,
        active_role: input.roles[0] ?? 'TEACHER',
        manager_scopes: input.manager_scopes ?? [],
    };
}

export const demoAccounts: AuthAccount[] = [
    buildAccount({
        user_id: 1,
        school_id: 1,
        teacher_id: null,
        login_name: 'quantri.anhoa',
        display_name: 'Lê Hải An',
        email: 'lehaian@thpt-anhoa.edu.vn',
        email_linked_at: '2026-08-01T08:00:00Z',
        roles: ['ADMINISTRATOR'],
    }),
    buildAccount({
        user_id: 2,
        school_id: 1,
        teacher_id: null,
        login_name: 'quanly.anhoa',
        display_name: 'Nguyễn Minh Khoa',
        email: 'minhkhoa@thpt-anhoa.edu.vn',
        email_linked_at: '2026-08-01T08:15:00Z',
        roles: ['ACADEMIC_MANAGER'],
        manager_scopes: AN_HOA_SCOPES,
    }),
    buildAccount({
        user_id: 3,
        school_id: 1,
        teacher_id: 101,
        login_name: 'gv.minhan',
        display_name: 'Nguyễn Minh An',
        roles: ['TEACHER'],
    }),
    buildAccount({
        user_id: 4,
        school_id: 1,
        teacher_id: null,
        login_name: 'kiemnhiem.anhoa',
        display_name: 'Nguyễn Minh Khoa',
        roles: ['ADMINISTRATOR', 'ACADEMIC_MANAGER'],
        manager_scopes: AN_HOA_SCOPES,
    }),
    buildAccount({
        user_id: 5,
        school_id: 1,
        teacher_id: 105,
        login_name: 'tamkhoa.anhoa',
        display_name: 'Võ Thanh Bình',
        roles: ['TEACHER'],
        status: 'LOCKED',
    }),
    buildAccount({
        user_id: 6,
        school_id: 0,
        teacher_id: null,
        login_name: 'chuaphamvi.anhoa',
        display_name: 'Lê Bình Minh',
        roles: ['ACADEMIC_MANAGER'],
    }),
    buildAccount({
        user_id: 7,
        school_id: 2,
        teacher_id: 201,
        login_name: 'gv.binhminh',
        display_name: 'Bùi Quang Huy',
        roles: ['TEACHER'],
    }),
];
