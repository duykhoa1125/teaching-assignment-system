import { teachers as fixtureTeachers, schools } from './fixtures/index.ts';
import {
    DEMO_LOGIN_PASSWORD,
    demoAccounts as fixtureAccounts,
} from './fixtures/accounts.ts';
import type {
    AuthAccount,
    AuthRole,
} from '../features/session/types.ts';
import { isMockScenario, type MockScenario } from './scenarios/index.ts';
import type { Teacher, TeacherRequest } from '../features/teachers/types.ts';
import { MockError } from './mock-error.ts';
import { preparationStore } from './preparation-store.ts';
import { assignmentStore } from './assignment-store.ts';
import { governanceStore } from './governance-store.ts';
import {
    readMockSection,
    writeMockSection,
    clearMockPersistence,
} from './persistence.ts';

export { MockError };
const ROLE_PRIORITY: readonly AuthRole[] = [
    'ADMINISTRATOR',
    'ACADEMIC_MANAGER',
    'TEACHER',
];

type StoredMockAuth = { userId: number; activeRole: AuthRole };

const savedDirectory = readMockSection<{
    teachers: Teacher[];
    nextId: number;
    scenario: MockScenario;
}>('directory');
let data = savedDirectory?.teachers ?? structuredClone(fixtureTeachers);
let nextId =
    savedDirectory?.nextId ??
    Math.max(...fixtureTeachers.map((teacher) => teacher.id)) + 1;
let scenario: MockScenario = savedDirectory?.scenario ?? 'normal';
let generation = 0;
let activeAuth: StoredMockAuth | null = readMockSection<StoredMockAuth>('auth');

function persistDirectory() {
    writeMockSection('directory', { teachers: data, nextId, scenario });
}
function persistAuth(next: StoredMockAuth | null) {
    activeAuth = next;
    writeMockSection('auth', next ?? undefined);
}
function pickDefaultRole(roles: readonly AuthRole[]): AuthRole {
    for (const preferred of ROLE_PRIORITY) {
        if (roles.includes(preferred)) return preferred;
    }
    return roles[0] ?? 'TEACHER';
}

export const mockStore = {
    get generation() {
        return generation;
    },
    get scenario() {
        return scenario;
    },
    setScenario(value: string) {
        if (!isMockScenario(value))
            throw new Error(`Scenario không hợp lệ: ${value}`);
        scenario = value;
        assignmentStore.configureScenario(value);
        governanceStore.reset();
        generation++;
        persistDirectory();
    },
    reset() {
        clearMockPersistence();
        data = structuredClone(fixtureTeachers);
        nextId = Math.max(...data.map((teacher) => teacher.id)) + 1;
        preparationStore.reset();
        assignmentStore.reset();
        governanceStore.reset();
        activeAuth = null;
        scenario = 'normal';
        generation++;
        persistDirectory();
    },
    list() {
        return structuredClone(data);
    },
    detail(id: number) {
        const teacher = data.find((item) => item.id === id);
        if (!teacher)
            throw new MockError(
                404,
                'RESOURCE_NOT_FOUND',
                'Không tìm thấy giáo viên.',
            );
        return structuredClone(teacher);
    },
    save(input: TeacherRequest, id?: number) {
        const previous = id === undefined ? undefined : this.detail(id);
        if (!schools.some((school) => school.id === input.school_id))
            throw new MockError(
                409,
                'REFERENCE_CONFLICT',
                'Trường được chọn không tồn tại.',
            );
        if (
            data.some(
                (teacher) =>
                    teacher.id !== id &&
                    teacher.school_id === input.school_id &&
                    teacher.teacher_code === input.teacher_code,
            )
        )
            throw new MockError(
                409,
                'DUPLICATE_RESOURCE',
                'Mã giáo viên đã tồn tại trong trường.',
            );
        const teacher: Teacher = { id: id ?? nextId++, ...input };
        if (id === undefined) data.push(teacher);
        else data = data.map((item) => (item.id === id ? teacher : item));
        preparationStore.touchSchoolSource(input.school_id);
        if (previous && previous.school_id !== input.school_id)
            preparationStore.touchSchoolSource(previous.school_id);
        persistDirectory();
        return structuredClone(teacher);
    },
    remove(id: number) {
        this.detail(id);
        if (scenario === 'reference')
            throw new MockError(
                409,
                'REFERENCE_CONFLICT',
                'Kịch bản mẫu: giáo viên đang được tham chiếu.',
            );
        data = data.filter((teacher) => teacher.id !== id);
        preparationStore.touchSchoolSource();
        persistDirectory();
    },
    listAccounts(): AuthAccount[] {
        return structuredClone(fixtureAccounts);
    },
    authenticate(login: string, password: string): AuthAccount {
        const normalized = login.trim().toLowerCase();
        if (!normalized || !password) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Nhập tài khoản và mật khẩu demo để tiếp tục.',
            );
        }
        const account = fixtureAccounts.find(
            (item) =>
                item.login_name.toLowerCase() === normalized ||
                (item.email && item.email.toLowerCase() === normalized),
        );
        if (!account || password !== DEMO_LOGIN_PASSWORD) {
            throw new MockError(
                401,
                'INVALID_CREDENTIALS',
                'Tên đăng nhập hoặc mật khẩu không đúng.',
            );
        }
        if (account.status === 'LOCKED') {
            throw new MockError(
                403,
                'ACCOUNT_LOCKED',
                'Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.',
            );
        }
        if (account.status !== 'ACTIVE') {
            throw new MockError(
                403,
                'ACCOUNT_DISABLED',
                'Tài khoản chưa được kích hoạt hoặc đã bị vô hiệu hóa.',
            );
        }
        const defaultRole = pickDefaultRole(account.roles);
        persistAuth({ userId: account.user_id, activeRole: defaultRole });
        return {
            ...structuredClone(account),
            active_role: defaultRole,
        };
    },
    readActiveSession(): AuthAccount {
        if (!activeAuth) {
            throw new MockError(
                401,
                'AUTHENTICATION_REQUIRED',
                'Cần đăng nhập để truy cập tài nguyên này.',
            );
        }
        const account = fixtureAccounts.find(
            (item) => item.user_id === activeAuth?.userId,
        );
        if (!account || account.status !== 'ACTIVE') {
            persistAuth(null);
            throw new MockError(
                401,
                'AUTHENTICATION_REQUIRED',
                'Tài khoản không còn hoạt động; vui lòng đăng nhập lại.',
            );
        }
        const resolvedRole = account.roles.includes(activeAuth.activeRole)
            ? activeAuth.activeRole
            : pickDefaultRole(account.roles);
        return {
            ...structuredClone(account),
            active_role: resolvedRole,
        };
    },
    selectActiveRole(roleCode: AuthRole): AuthAccount {
        const current = this.readActiveSession();
        if (!current.roles.includes(roleCode)) {
            throw new MockError(
                403,
                'ROLE_NOT_ASSIGNED',
                'Tài khoản không được cấp vai trò này.',
            );
        }
        persistAuth({ userId: current.user_id, activeRole: roleCode });
        return {
            ...current,
            active_role: roleCode,
        };
    },
    logoutSession() {
        persistAuth(null);
    },
};
