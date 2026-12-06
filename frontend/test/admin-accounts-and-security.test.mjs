import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test, { after, before, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    buildAdminAccountListFilters,
    formatAdminAccountApiError,
    groupManagerScopes,
    sliceAdminAccountPage,
    validateCreateAccountForm,
    validateResetPasswordForm,
    validateRolesForm,
    validateScopesForm,
} from '../src/features/admin-accounts/model.ts';
import {
    formatSecurityApiError,
    validateChangePassword,
    validateChangeUsername,
    validateLinkEmail,
} from '../src/features/session/account-security.ts';
import { ApiError } from '../src/shared/api/http.ts';
import {
    DEMO_LOGIN_PASSWORD,
    demoAccounts,
} from '../src/mocks/fixtures/accounts.ts';
import {
    USERNAME_PATTERN,
    EMAIL_PATTERN,
} from '../src/features/session/account-security.ts';
import { mockServer } from '../src/mocks/node.ts';
import { mockStore } from '../src/mocks/store.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testDir, '..');
const base = 'http://tass.test/api';

before(() => {
    mockServer.listen({ onUnhandledRequest: 'error' });
});

beforeEach(() => {
    mockStore.reset();
    mockServer.resetHandlers();
});

after(() => {
    mockStore.reset();
    mockServer.close();
});

test('admin-accounts feature modules never import src/mocks or lucide-react', () => {
    const featureDir = resolve(frontendDir, 'src/features/admin-accounts');
    const files = readdirSync(featureDir).filter(
        (name) => name.endsWith('.ts') || name.endsWith('.tsx'),
    );
    assert.ok(files.length >= 9);

    for (const file of files) {
        const source = readFileSync(resolve(featureDir, file), 'utf8');
        assert.equal(
            source.includes('mocks/'),
            false,
            `${file} must not import src/mocks`,
        );
        assert.equal(
            source.includes('lucide-react'),
            false,
            `${file} must not import lucide-react`,
        );
    }
});

test('demoAccounts fixtures obey backend login_name/email contracts and cover linked and unlinked states', () => {
    const logins = new Set();
    let linkedCount = 0;
    let unlinkedCount = 0;

    for (const acc of demoAccounts) {
        assert.match(acc.login_name, USERNAME_PATTERN);
        assert.equal(acc.login_name.includes('@'), false);
        assert.equal(logins.has(acc.login_name), false);
        logins.add(acc.login_name);

        if (acc.email_linked) {
            linkedCount++;
            assert.ok(acc.email);
            assert.match(acc.email, EMAIL_PATTERN);
            assert.ok(acc.email_linked_at);
            assert.equal(acc.can_change_password, true);
        } else {
            unlinkedCount++;
            assert.equal(acc.email, null);
            assert.equal(acc.email_linked_at, null);
            assert.equal(acc.can_change_password, false);
        }
    }

    assert.ok(linkedCount >= 1);
    assert.ok(unlinkedCount >= 1);
});

test('account-security validators enforce backend username, email, password rules and map API errors', () => {
    assert.ok(validateChangeUsername('ab', 'gv.a'));
    assert.ok(validateChangeUsername('Invalid Name!', 'gv.a'));
    assert.ok(validateChangeUsername('GV.A', 'gv.a'));
    assert.equal(validateChangeUsername('gv.nguyen.a', 'gv.a'), null);

    assert.ok(validateLinkEmail(''));
    assert.ok(validateLinkEmail('not-an-email'));
    assert.ok(validateLinkEmail('bad@localhost'));
    assert.ok(validateLinkEmail('invalid dot@school.edu.vn'));
    assert.equal(validateLinkEmail('teacher@school.edu.vn'), null);

    const badPass = validateChangePassword({
        currentPassword: 'old-password',
        newPassword: 'short',
        confirmPassword: 'other',
    });
    assert.ok(badPass.newPassword);
    assert.ok(badPass.confirmPassword);

    const samePass = validateChangePassword({
        currentPassword: 'Password123',
        newPassword: 'Password123',
        confirmPassword: 'Password123',
    });
    assert.ok(samePass.newPassword);

    assert.deepEqual(
        validateChangePassword({
            currentPassword: 'Password123',
            newPassword: 'Password456',
            confirmPassword: 'Password456',
        }),
        {},
    );

    assert.match(
        formatSecurityApiError(
            new ApiError(422, 'EMAIL_LINK_REQUIRED', 'Link email first'),
        ),
        /email cá nhân/i,
    );
    assert.match(
        formatSecurityApiError(
            new ApiError(409, 'USERNAME_ALREADY_CHANGED', 'Already changed'),
        ),
        /1 lần/i,
    );
});

test('admin-accounts model validators, filters, pagination and error mapping', () => {
    assert.deepEqual(
        buildAdminAccountListFilters({
            q: '  khoa ',
            roleCode: 'ACADEMIC_MANAGER',
            status: 'ACTIVE',
            offset: 20,
        }),
        {
            q: 'khoa',
            role_code: 'ACADEMIC_MANAGER',
            status: 'ACTIVE',
            limit: 21,
            offset: 20,
        },
    );

    const paged = sliceAdminAccountPage([1, 2, 3], 2);
    assert.deepEqual(paged, { items: [1, 2], hasNext: true });

    const invalidCreate = validateCreateAccountForm({
        loginName: 'A',
        displayName: '   ',
        initialPassword: '123',
        roles: [],
        managerScopes: [
            {
                grade_id: 10,
                academic_year_id: 1,
                valid_from: '2027-08-01',
                valid_to: '2026-08-01',
            },
        ],
    });
    assert.ok(invalidCreate.loginName);
    assert.ok(invalidCreate.displayName);
    assert.ok(invalidCreate.initialPassword);
    assert.ok(invalidCreate.roles);

    const dupScopeErr = validateScopesForm([
        {
            grade_id: 10,
            academic_year_id: 1,
            valid_from: '2026-08-01',
            valid_to: '2027-07-31',
        },
        {
            grade_id: 10,
            academic_year_id: 1,
            valid_from: '2026-09-01',
            valid_to: '2027-06-30',
        },
    ]);
    assert.ok(dupScopeErr);
    assert.equal(
        validateScopesForm([
            {
                grade_id: 10,
                academic_year_id: 1,
                valid_from: '2026-08-01',
                valid_to: '2027-07-31',
            },
        ]),
        null,
    );

    assert.ok(validateRolesForm(['ACADEMIC_MANAGER'], true));
    assert.equal(
        validateRolesForm(['ADMINISTRATOR', 'ACADEMIC_MANAGER'], true),
        null,
    );

    const badReset = validateResetPasswordForm('short', 'mismatch');
    assert.ok(badReset.newPassword);
    assert.ok(badReset.confirmPassword);

    assert.match(
        formatAdminAccountApiError(
            new ApiError(409, 'SELF_STATUS_CHANGE_FORBIDDEN', 'Self lock'),
        ),
        /tự khóa/i,
    );
});

test('MSW self-service security enforces 1-time username/email and email-gated password change', async () => {
    const loginRes = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'gv.minhan',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(loginRes.status, 200);
    const session = await loginRes.json();
    assert.equal(session.can_change_username, true);
    assert.equal(session.email_linked, false);
    assert.equal(session.can_change_password, false);

    // Password change blocked before email linking -> 422 EMAIL_LINK_REQUIRED
    const blockedPass = await fetch(`${base}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            current_password: DEMO_LOGIN_PASSWORD,
            new_password: 'NewPassword!2026',
        }),
    });
    assert.equal(blockedPass.status, 422);
    assert.equal((await blockedPass.json()).code, 'EMAIL_LINK_REQUIRED');

    // Same username change -> 400 INVALID_REQUEST (does not consume 1-time rename)
    const sameRename = await fetch(`${base}/auth/change-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_username: 'gv.minhan' }),
    });
    assert.equal(sameRename.status, 400);
    assert.equal((await sameRename.json()).code, 'INVALID_REQUEST');

    // Username change succeeds ONCE before email linking
    const renamedRes = await fetch(`${base}/auth/change-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_username: 'gv.minh.an' }),
    });
    assert.equal(renamedRes.status, 200);
    const renamed = await renamedRes.json();
    assert.equal(renamed.login_name, 'gv.minh.an');
    assert.equal(renamed.can_change_username, false);
    assert.ok(renamed.username_changed_at);

    // Second username change -> 409 USERNAME_ALREADY_CHANGED
    const secondRename = await fetch(`${base}/auth/change-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_username: 'gv.minh.an.2' }),
    });
    assert.equal(secondRename.status, 409);
    assert.equal((await secondRename.json()).code, 'USERNAME_ALREADY_CHANGED');

    // Link email succeeds ONCE and unlocks password change
    const linkedRes = await fetch(`${base}/auth/link-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'MinhAn@School.EDU.VN' }),
    });
    assert.equal(linkedRes.status, 200);
    const linked = await linkedRes.json();
    assert.equal(linked.email, 'minhan@school.edu.vn');
    assert.equal(linked.email_linked, true);
    assert.equal(linked.can_change_password, true);

    // Second link-email -> 409 EMAIL_ALREADY_LINKED
    const secondLink = await fetch(`${base}/auth/link-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'other@school.edu.vn' }),
    });
    assert.equal(secondLink.status, 409);
    assert.equal((await secondLink.json()).code, 'EMAIL_ALREADY_LINKED');

    // Wrong current password -> 400 INVALID_CURRENT_PASSWORD
    const wrongPass = await fetch(`${base}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            current_password: 'wrong',
            new_password: 'NewPassword!2026',
        }),
    });
    assert.equal(wrongPass.status, 400);
    assert.equal((await wrongPass.json()).code, 'INVALID_CURRENT_PASSWORD');

    // Password change succeeds and new login via linked email + new password works
    const changedPass = await fetch(`${base}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            current_password: DEMO_LOGIN_PASSWORD,
            new_password: 'NewPassword!2026',
        }),
    });
    assert.equal(changedPass.status, 200);
    assert.equal((await changedPass.json()).must_change_password, false);

    await fetch(`${base}/auth/logout`, { method: 'POST' });
    const reLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'minhan@school.edu.vn',
            password: 'NewPassword!2026',
        }),
    });
    assert.equal(reLogin.status, 200);
    assert.equal((await reLogin.json()).login_name, 'gv.minh.an');
});

test('MSW /api/admin/accounts enforces RBAC, school isolation, no-email create, roles, scopes, status & reset password', async () => {
    // Non-admin -> 403 ACCESS_DENIED
    await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quanly.anhoa',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    const forbiddenList = await fetch(`${base}/admin/accounts`);
    assert.equal(forbiddenList.status, 403);
    assert.equal((await forbiddenList.json()).code, 'ACCESS_DENIED');

    // Login as school_id=1 Administrator (user_id=1) — works with both username and linked email
    const adminLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quantri.anhoa',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(adminLogin.status, 200);
    const adminSession = await adminLogin.json();
    assert.equal(adminSession.email_linked, true);
    assert.equal(adminSession.can_change_password, true);

    // List isolates to school_id=1 (accounts 1..5) and excludes school_id=0 (6) and school_id=2 (7)
    const listRes = await fetch(`${base}/admin/accounts?limit=20&offset=0`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.length, 5);
    assert.ok(listBody.every((item) => item.school_id === 1));

    // Accessing school_id=2 account -> 403 ACCESS_DENIED
    const otherSchool = await fetch(`${base}/admin/accounts/7`);
    assert.equal(otherSchool.status, 403);
    assert.equal((await otherSchool.json()).code, 'ACCESS_DENIED');

    // Sending email on POST /admin/accounts -> 400 INVALID_REQUEST
    const rejectEmailCreate = await fetch(`${base}/admin/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login_name: 'new.user',
            display_name: 'Người dùng mới',
            initial_password: 'Password!2026',
            email: 'should-reject@school.edu.vn',
            roles: ['TEACHER'],
        }),
    });
    assert.equal(rejectEmailCreate.status, 400);
    assert.equal((await rejectEmailCreate.json()).code, 'INVALID_REQUEST');

    // Create valid account -> 201 + Location
    const createRes = await fetch(`${base}/admin/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login_name: 'gv.tran.ha',
            display_name: 'Trần Thu Hà',
            initial_password: 'InitPassword!2026',
            teacher_id: 102,
            roles: ['ACADEMIC_MANAGER', 'TEACHER'],
            manager_scopes: [
                {
                    grade_id: 10,
                    academic_year_id: 1,
                    valid_from: '2026-08-01',
                    valid_to: '2027-07-31',
                },
            ],
            must_change_password: true,
        }),
    });
    assert.equal(createRes.status, 201);
    assert.ok(
        createRes.headers.get('Location')?.startsWith('/api/admin/accounts/'),
    );
    const created = await createRes.json();
    assert.equal(created.login_name, 'gv.tran.ha');
    assert.equal(created.email, null);
    assert.equal(created.email_linked, false);
    assert.equal(created.teacher_code, 'GV002');
    assert.equal(created.manager_scopes.length, 1);

    // Self-demotion & self-lock blocked with 409
    const selfDemote = await fetch(`${base}/admin/accounts/1/roles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roles: ['ACADEMIC_MANAGER'] }),
    });
    assert.equal(selfDemote.status, 409);
    assert.equal((await selfDemote.json()).code, 'SELF_ADMIN_ROLE_REQUIRED');

    const selfLock = await fetch(`${base}/admin/accounts/1/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'LOCKED' }),
    });
    assert.equal(selfLock.status, 409);
    assert.equal((await selfLock.json()).code, 'SELF_STATUS_CHANGE_FORBIDDEN');

    // Invalid scope range outside academic year -> 422 INVALID_SCOPE
    const badScope = await fetch(
        `${base}/admin/accounts/${created.id}/scopes`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                manager_scopes: [
                    {
                        grade_id: 10,
                        academic_year_id: 1,
                        valid_from: '2025-01-01',
                        valid_to: '2025-12-31',
                    },
                ],
            }),
        },
    );
    assert.equal(badScope.status, 422);
    assert.equal((await badScope.json()).code, 'INVALID_SCOPE');

    // Valid roles/scopes/reset-password/status updates
    const updatedRoles = await fetch(
        `${base}/admin/accounts/${created.id}/roles`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roles: ['TEACHER'] }),
        },
    );
    assert.equal(updatedRoles.status, 200);
    assert.deepEqual((await updatedRoles.json()).roles, ['TEACHER']);

    const clearedScopes = await fetch(
        `${base}/admin/accounts/${created.id}/scopes`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ manager_scopes: [] }),
        },
    );
    assert.equal(clearedScopes.status, 200);
    assert.equal((await clearedScopes.json()).manager_scopes.length, 0);

    // Reset password works even when email_linked=false
    const resetRes = await fetch(
        `${base}/admin/accounts/${created.id}/reset-password`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                new_password: 'ResetPassword!2026',
                must_change_password: false,
            }),
        },
    );
    assert.equal(resetRes.status, 200);
    assert.equal((await resetRes.json()).must_change_password, false);

    // Status update + login verify
    const statusRes = await fetch(
        `${base}/admin/accounts/${created.id}/status`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'DISABLED' }),
        },
    );
    assert.equal(statusRes.status, 200);
    assert.equal((await statusRes.json()).status, 'DISABLED');

    await fetch(`${base}/auth/logout`, { method: 'POST' });
    const disabledLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'gv.tran.ha',
            password: 'ResetPassword!2026',
        }),
    });
    assert.equal(disabledLogin.status, 403);
    assert.equal((await disabledLogin.json()).code, 'ACCOUNT_DISABLED');
});

test('groupManagerScopes merges grades sharing year and validity dates and splits differing ranges', () => {
    const grouped = groupManagerScopes([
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
            id: 4,
            grade_id: 9,
            grade_code: '9',
            grade_name: 'Khối 9',
            academic_year_id: 2,
            year_code: '2026-2027',
            valid_from: '2026-09-01',
            valid_to: '2027-06-30',
        },
    ]);

    assert.equal(grouped.length, 2);
    assert.equal(grouped[0].label, 'Khối 10, 11, 12 (2026–2027)');
    assert.equal(grouped[0].valid_from, '2026-08-01');
    assert.equal(grouped[0].valid_to, '2027-07-31');
    assert.equal(grouped[1].label, 'Khối 9 (2026–2027)');
    assert.equal(grouped[1].valid_from, '2026-09-01');
    assert.equal(grouped[1].valid_to, '2027-06-30');
});
