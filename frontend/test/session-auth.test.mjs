import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test, { after, before, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    activeHomePath,
    AUTH_IDLE_MS,
    evaluateRouteAccess,
    hasSchoolScope,
    inferRoleForPath,
    isSessionRecordValid,
    resolveGuardedPageTitle,
    roleAllowsPath,
    roleSearchDestinations,
} from '../src/features/session/roles.ts';
import {
    clearActiveToasts,
    subscribeToastClear,
} from '../src/shared/ui/toast-bus.ts';
import {
    clearStoredSession,
    readStoredContextId,
    readStoredSession,
    resetMockClientSession,
    subscribeMockReset,
    writeStoredContextId,
    writeStoredSession,
} from '../src/features/session/storage.ts';
import { DEMO_LOGIN_PASSWORD } from '../src/mocks/fixtures/accounts.ts';
import { mockServer } from '../src/mocks/node.ts';
import { mockStore } from '../src/mocks/store.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testDir, '..');
const base = 'http://tass.test/api';

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem(key) {
            return map.has(key) ? map.get(key) : null;
        },
        setItem(key, value) {
            map.set(key, String(value));
        },
        removeItem(key) {
            map.delete(key);
        },
        clear() {
            map.clear();
        },
    };
}

let hadWindow = false;
let previousWindow;

before(() => {
    hadWindow = 'window' in globalThis;
    previousWindow = globalThis.window;
    globalThis.window = { sessionStorage: createMemoryStorage() };
    mockServer.listen({ onUnhandledRequest: 'error' });
});

beforeEach(() => {
    globalThis.window.sessionStorage.clear();
    mockStore.reset();
    mockServer.resetHandlers();
});

after(() => {
    mockStore.reset();
    mockServer.close();
    if (hadWindow) {
        globalThis.window = previousWindow;
    } else {
        delete globalThis.window;
    }
});

test('session feature, csrf module, and role/auth pages never import src/mocks or lucide-react', () => {
    const files = [
        'src/shared/api/csrf.ts',
        'src/features/session/types.ts',
        'src/features/session/roles.ts',
        'src/features/session/storage.ts',
        'src/features/session/api.ts',
        'src/features/session/queries.ts',
        'src/features/session/use-session.ts',
        'src/features/session/session-context.tsx',
        'src/features/session/role-ui.tsx',
        'src/features/session/account-security.ts',
        'src/features/session/account-security-section.tsx',
        'src/pages/auth/login-page.tsx',
        'src/pages/access/forbidden-page.tsx',
        'src/pages/access/no-scope-page.tsx',
        'src/pages/settings/settings-page.tsx',
        'src/pages/admin/admin-pages.tsx',
        'src/pages/teacher/teacher-pages.tsx',
    ];

    for (const rel of files) {
        const source = readFileSync(resolve(frontendDir, rel), 'utf8');
        assert.equal(
            source.includes('mocks/'),
            false,
            `${rel} must not import src/mocks`,
        );
        assert.equal(
            source.includes('lucide-react'),
            false,
            `${rel} must not import lucide-react`,
        );
    }
});

test('session role routing helpers enforce canonical role boundaries, scope, and search destinations', () => {
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/admin'), true);
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/admin/accounts'), true);
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/admin/access'), true);
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/'), false);
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/teacher'), false);
    assert.equal(roleAllowsPath('ADMINISTRATOR', '/settings'), true);

    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/'), true);
    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/teachers'), true);
    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/assignment'), true);
    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/admin/accounts'), false);
    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/teacher'), false);
    assert.equal(roleAllowsPath('ACADEMIC_MANAGER', '/settings'), true);

    assert.equal(roleAllowsPath('TEACHER', '/teacher'), true);
    assert.equal(roleAllowsPath('TEACHER', '/teacher/load'), true);
    assert.equal(roleAllowsPath('TEACHER', '/teacher/feedback'), true);
    assert.equal(roleAllowsPath('TEACHER', '/teachers'), false);
    assert.equal(roleAllowsPath('TEACHER', '/admin'), false);
    assert.equal(roleAllowsPath('TEACHER', '/settings'), true);

    assert.equal(inferRoleForPath('/admin/accounts'), 'ADMINISTRATOR');
    assert.equal(inferRoleForPath('/teachers'), 'ACADEMIC_MANAGER');
    assert.equal(inferRoleForPath('/teacher/load'), 'TEACHER');
    assert.equal(inferRoleForPath('/unknown-route'), null);

    assert.equal(hasSchoolScope({ school_id: 1 }), true);
    assert.equal(hasSchoolScope({ school_id: 0 }), false);
    assert.equal(activeHomePath({ school_id: 1 }, 'ADMINISTRATOR'), '/admin');
    assert.equal(activeHomePath({ school_id: 1 }, 'ACADEMIC_MANAGER'), '/');
    assert.equal(activeHomePath({ school_id: 1 }, 'TEACHER'), '/teacher');
    assert.equal(
        activeHomePath({ school_id: 0 }, 'ACADEMIC_MANAGER'),
        '/no-scope',
    );

    const unscopedDest = roleSearchDestinations('ACADEMIC_MANAGER', false);
    assert.deepEqual(
        unscopedDest.map((d) => d.path),
        ['/settings'],
    );
    const adminDest = roleSearchDestinations('ADMINISTRATOR', true);
    assert.equal(
        adminDest.some((d) => d.path === '/admin/accounts'),
        true,
    );
    assert.equal(
        adminDest.some((d) => d.path === '/settings'),
        true,
    );
    assert.equal(
        adminDest.some((d) => d.path === '/teachers'),
        false,
    );

    assert.deepEqual(evaluateRouteAccess('/teachers', 'TEACHER', true), {
        status: 'forbidden',
        requestedTitle: 'Hồ sơ & năng lực',
        requiredRole: 'ACADEMIC_MANAGER',
    });
    assert.deepEqual(
        evaluateRouteAccess('/teachers', 'ACADEMIC_MANAGER', false),
        {
            status: 'no-scope',
        },
    );
    assert.deepEqual(evaluateRouteAccess('/dev/ui', 'TEACHER', false), {
        status: 'allow',
    });
    assert.equal(
        resolveGuardedPageTitle('/teachers', 'TEACHER', true),
        'Không đủ quyền truy cập',
    );
    assert.equal(
        resolveGuardedPageTitle('/teachers', 'ACADEMIC_MANAGER', false),
        'Chưa có phạm vi truy cập',
    );
    assert.equal(
        resolveGuardedPageTitle('/settings', 'ACADEMIC_MANAGER', false),
        'Hồ sơ & cài đặt',
    );
    assert.equal(
        resolveGuardedPageTitle('/dev/ui', 'TEACHER', false),
        'Thư viện giao diện',
    );
});

test('clearActiveToasts notifies subscribers and fires on resetMockClientSession', () => {
    let clears = 0;
    const unsubscribe = subscribeToastClear(() => {
        clears += 1;
    });
    clearActiveToasts();
    assert.equal(clears, 1);
    resetMockClientSession();
    assert.equal(clears, 2);
    unsubscribe();
    clearActiveToasts();
    assert.equal(clears, 2);
});

test('isSessionRecordValid checks canonical status, assigned roles, and idle window', () => {
    const now = Date.UTC(2026, 9, 15, 10, 0, 0);
    const activeAccount = {
        user_id: 2,
        school_id: 1,
        teacher_id: null,
        login_name: 'quanly@tass.demo',
        email: null,
        email_linked: false,
        email_linked_at: null,
        can_change_username: true,
        username_changed_at: null,
        can_change_password: false,
        display_name: 'Nguyễn Minh Khoa',
        status: 'ACTIVE',
        must_change_password: false,
        password_updated_at: null,
        roles: ['ACADEMIC_MANAGER'],
        active_role: 'ACADEMIC_MANAGER',
        manager_scopes: [],
    };

    assert.equal(
        isSessionRecordValid(
            {
                userId: 2,
                activeRole: 'ACADEMIC_MANAGER',
                lastActivity: now - 1000,
            },
            activeAccount,
            now,
        ),
        true,
    );
    assert.equal(
        isSessionRecordValid(
            {
                userId: 2,
                activeRole: 'ACADEMIC_MANAGER',
                lastActivity: now - AUTH_IDLE_MS,
            },
            activeAccount,
            now,
        ),
        false,
    );
    assert.equal(
        isSessionRecordValid(
            { userId: 2, activeRole: 'ADMINISTRATOR', lastActivity: now },
            activeAccount,
            now,
        ),
        false,
    );
    assert.equal(
        isSessionRecordValid(
            { userId: 2, activeRole: 'ACADEMIC_MANAGER', lastActivity: now },
            { ...activeAccount, status: 'LOCKED' },
            now,
        ),
        false,
    );
});

test('session storage roundtrips canonical session meta, contextId, and mock reset subscription', () => {
    assert.equal(readStoredSession(), null);
    assert.equal(readStoredContextId(), 'hk1');

    const record = {
        userId: 4,
        activeRole: 'ADMINISTRATOR',
        lastActivity: 1700000000000,
    };
    assert.equal(writeStoredSession(record), true);
    assert.deepEqual(readStoredSession(), record);

    assert.equal(writeStoredContextId('thcs-demo'), true);
    assert.equal(readStoredContextId(), 'thcs-demo');

    globalThis.window.sessionStorage.setItem(
        'tass-demo-context-v1',
        'invalid-ctx',
    );
    assert.equal(readStoredContextId(), 'hk1');

    writeStoredContextId('hk2');
    let notified = 0;
    const unsubscribe = subscribeMockReset(() => {
        notified += 1;
    });
    resetMockClientSession();
    assert.equal(notified, 1);
    assert.equal(readStoredSession(), null);
    assert.equal(readStoredContextId(), 'hk1');

    writeStoredSession(record);
    clearStoredSession();
    assert.equal(readStoredSession(), null);
    unsubscribe();
});

test('MSW canonical auth, session, admin, and teacher handlers honor contracts and scenarios', async () => {
    // 0. CSRF token
    const csrfRes = await fetch(`${base}/auth/csrf`);
    assert.equal(csrfRes.status, 200);
    const csrfBody = await csrfRes.json();
    assert.equal(csrfBody.header_name, 'X-XSRF-TOKEN');
    assert.ok(csrfBody.token);

    // 1. Unauthenticated session -> 401
    const anonSession = await fetch(`${base}/auth/session`);
    assert.equal(anonSession.status, 401);

    // 2. Wrong password -> 401 INVALID_CREDENTIALS
    const badLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quanly@tass.demo',
            password: 'wrong-password',
        }),
    });
    assert.equal(badLogin.status, 401);
    assert.equal((await badLogin.json()).code, 'INVALID_CREDENTIALS');

    // 3. Manager login -> AuthSessionResponse
    const managerLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quanly@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(managerLogin.status, 200);
    const managerBody = await managerLogin.json();
    assert.equal(managerBody.user_id, 2);
    assert.equal(managerBody.active_role, 'ACADEMIC_MANAGER');

    // 4. Dual-role login -> defaults to ADMINISTRATOR, then select-role switches to ACADEMIC_MANAGER
    const dualLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'kiemnhiem@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(dualLogin.status, 200);
    const dualBody = await dualLogin.json();
    assert.deepEqual(dualBody.roles, ['ADMINISTRATOR', 'ACADEMIC_MANAGER']);
    assert.equal(dualBody.active_role, 'ADMINISTRATOR');

    const selectManager = await fetch(`${base}/auth/select-role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role_code: 'ACADEMIC_MANAGER' }),
    });
    assert.equal(selectManager.status, 200);
    assert.equal((await selectManager.json()).active_role, 'ACADEMIC_MANAGER');

    // Session endpoint reflects selected role
    const currentSession = await fetch(`${base}/auth/session`);
    assert.equal(currentSession.status, 200);
    const sessionBody = await currentSession.json();
    assert.equal(sessionBody.user_id, 4);
    assert.equal(sessionBody.active_role, 'ACADEMIC_MANAGER');

    // Unassigned role -> 403 ROLE_NOT_ASSIGNED
    const forbiddenSelect = await fetch(`${base}/auth/select-role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role_code: 'TEACHER' }),
    });
    assert.equal(forbiddenSelect.status, 403);
    assert.equal((await forbiddenSelect.json()).code, 'ROLE_NOT_ASSIGNED');

    // 5. Locked login -> 403 ACCOUNT_LOCKED
    const lockedLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'tamkhoa@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(lockedLogin.status, 403);
    assert.equal((await lockedLogin.json()).code, 'ACCOUNT_LOCKED');

    // 6. Admin overview counts canonical roles
    const adminOverview = await fetch(
        `${base}/mock/admin/overview?context_id=hk1`,
    );
    assert.equal(adminOverview.status, 200);
    const adminBody = await adminOverview.json();
    assert.equal(adminBody.accounts.length, 7);
    assert.equal(adminBody.stats.accounts_total, 7);
    assert.equal(adminBody.stats.accounts_active, 6);
    assert.equal(adminBody.stats.accounts_locked, 1);
    assert.equal(adminBody.role_counts.ADMINISTRATOR, 2);

    // 7. Teacher IDs match the directory/snapshot, scoped to the correct school.
    const missingTeacherHk1 = await fetch(
        `${base}/mock/teacher/overview?context_id=hk1&teacher_id=201`,
    );
    assert.equal(missingTeacherHk1.status, 200);
    assert.equal((await missingTeacherHk1.json()).teacher, null);

    const presentTeacherThcs = await fetch(
        `${base}/mock/teacher/overview?context_id=thcs-demo&teacher_id=201`,
    );
    assert.equal(presentTeacherThcs.status, 200);
    const thcsBody = await presentTeacherThcs.json();
    assert.equal(thcsBody.teacher.id, 201);
    assert.equal(thcsBody.context_id, 'thcs-demo');

    // 8. Logout -> 204 and clears active mock session
    const logoutRes = await fetch(`${base}/auth/logout`, {
        method: 'POST',
    });
    assert.equal(logoutRes.status, 204);
    assert.equal((await fetch(`${base}/auth/session`)).status, 401);

    // 9. Scenario unavailable -> 503
    mockStore.setScenario('unavailable');
    const errRes = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quanly@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(errRes.status, 503);

    // 10. Scenario empty -> admin teachers_count becomes 0
    mockStore.setScenario('empty');
    const emptyAdmin = await fetch(
        `${base}/mock/admin/overview?context_id=hk1`,
    );
    assert.equal(emptyAdmin.status, 200);
    assert.equal((await emptyAdmin.json()).stats.teachers_count, 0);
});
