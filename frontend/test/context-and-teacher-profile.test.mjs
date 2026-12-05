import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test, { after, before, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    applyContextToSearchParams,
    buildRealWorkspaceContexts,
    parseContextUrlParams,
    resolveActiveWorkspaceContext,
} from '../src/features/workspace/context-builder.ts';
import {
    resolveDefaultRound,
    resolveSemesterForRound,
} from '../src/features/preparation/round-navigation.ts';
import { DEMO_LOGIN_PASSWORD } from '../src/mocks/fixtures/accounts.ts';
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

test('FE10-3 workspace context builder and teacher profile sections never import src/mocks or lucide-react', () => {
    const files = [
        'src/features/workspace/context-builder.ts',
        'src/features/teachers/teacher-profile-sections.tsx',
        'src/features/teachers/types.ts',
        'src/features/teachers/api.ts',
        'src/features/teachers/queries.ts',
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

test('workspace context-builder builds real ID contexts, parses URL params, and roundtrips selection', () => {
    const contexts = buildRealWorkspaceContexts({
        schools: [
            {
                id: 1,
                school_code: 'THPT_AH',
                name: 'THPT An Hòa',
                status: 'ACTIVE',
            },
            {
                id: 2,
                school_code: 'THPT_BM',
                name: 'THPT Bình Minh',
                status: 'ACTIVE',
            },
        ],
        academicYears: [
            {
                id: 1,
                school_id: 1,
                year_code: '2026-2027',
                starts_on: '2026-08-01',
                ends_on: '2027-07-31',
            },
            {
                id: 2,
                school_id: 1,
                year_code: '2025-2026',
                starts_on: '2025-08-01',
                ends_on: '2026-07-31',
            },
            {
                id: 3,
                school_id: 2,
                year_code: '2026-2027',
                starts_on: '2026-08-01',
                ends_on: '2027-07-31',
            },
        ],
        semesters: [
            {
                id: 10,
                academic_year_id: 1,
                semester_no: 1,
                starts_on: '2026-08-01',
                ends_on: '2026-12-31',
            },
            {
                id: 11,
                academic_year_id: 1,
                semester_no: 2,
                starts_on: '2027-01-01',
                ends_on: '2027-05-31',
            },
            {
                id: 20,
                academic_year_id: 2,
                semester_no: 1,
                starts_on: '2025-08-01',
                ends_on: '2025-12-31',
            },
        ],
        rounds: [
            {
                id: 100,
                semester_id: 10,
                round_code: 'PC-2026-HK1',
                status: 'ACTIVE',
                scope_confirmed_by: null,
                scope_confirmed_at: null,
                opens_at: null,
                closes_at: null,
                source_revision_token: null,
                source_updated_at: null,
            },
        ],
        schoolId: 1,
        managerScopes: [
            {
                id: 1,
                grade_id: 10,
                grade_code: '10',
                grade_name: 'Khối 10',
                academic_year_id: 2,
                year_code: '2025-2026',
                valid_from: '2025-08-01',
                valid_to: '2026-07-31',
            },
        ],
    });

    // Only school_id=1 years/semesters included, with scoped academic_year_id=2 prioritized first
    assert.equal(contexts.length, 3);
    assert.equal(contexts[0].academic_year_id, 2);
    assert.equal(contexts[1].id, 'round-100');
    assert.equal(contexts[1].round_id, 100);
    assert.equal(contexts[1].semester_id, 10);
    assert.equal(contexts[2].id, 'semester-11');

    const urlParams = parseContextUrlParams('?round_id=100&semester_id=10');
    const resolved = resolveActiveWorkspaceContext(contexts, '', urlParams);
    assert.equal(resolved?.id, 'round-100');

    const serialized = applyContextToSearchParams(
        '?step=2&version_id=9',
        resolved,
    );
    assert.match(serialized, /round_id=100/);
    assert.match(serialized, /semester_id=10/);
    assert.match(serialized, /year_id=1/);
    assert.match(serialized, /school_id=1/);
    assert.equal(serialized.includes('version_id'), false);
    assert.match(serialized, /step=2/);
});

test('round-context resolves real round_id and semester_id when provided', () => {
    const rounds = [
        {
            id: 5,
            semester_id: 1,
            round_code: 'CUSTOM-05',
            status: 'ACTIVE',
            scope_confirmed_by: null,
            scope_confirmed_at: null,
            opens_at: null,
            closes_at: null,
            source_revision_token: null,
            source_updated_at: null,
        },
        {
            id: 9,
            semester_id: 2,
            round_code: 'CUSTOM-09',
            status: 'DRAFT',
            scope_confirmed_by: null,
            scope_confirmed_at: null,
            opens_at: null,
            closes_at: null,
            source_revision_token: null,
            source_updated_at: null,
        },
    ];
    const semesters = [
        {
            id: 1,
            academic_year_id: 1,
            semester_no: 1,
            starts_on: '2026-08-01',
            ends_on: '2026-12-31',
        },
        {
            id: 2,
            academic_year_id: 1,
            semester_no: 2,
            starts_on: '2027-01-01',
            ends_on: '2027-05-31',
        },
    ];

    assert.equal(
        resolveDefaultRound(rounds, 'round-9', undefined, 9)?.id,
        9,
    );
    assert.equal(
        resolveSemesterForRound(null, semesters, 'semester-2', 2)?.id,
        2,
    );
});

test('MSW GET /api/teachers/:id/profile enforces RBAC, school isolation, and semester_id validation', async () => {
    // 1. Unauthenticated -> 401
    const anonRes = await fetch(`${base}/teachers/101/profile?semester_id=1`);
    assert.equal(anonRes.status, 401);

    // 2. Login as school_id=1 ADMINISTRATOR
    const adminLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'quantri@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(adminLogin.status, 200);

    // Missing semester_id -> 400 INVALID_REQUEST
    const missingSem = await fetch(`${base}/teachers/101/profile`);
    assert.equal(missingSem.status, 400);
    assert.equal((await missingSem.json()).code, 'INVALID_REQUEST');

    // Valid same-school teacher profile -> 200 with all 6 collections
    const adminProfile = await fetch(
        `${base}/teachers/101/profile?semester_id=1`,
    );
    assert.equal(adminProfile.status, 200);
    const body = await adminProfile.json();
    assert.equal(body.teacher.id, 101);
    assert.equal(body.semester.id, 1);
    assert.ok(Array.isArray(body.employments) && body.employments.length > 0);
    assert.ok(
        Array.isArray(body.qualifications) && body.qualifications.length > 0,
    );
    assert.ok(Array.isArray(body.experiences) && body.experiences.length > 0);
    assert.ok(
        Array.isArray(body.teaching_histories) &&
            body.teaching_histories.length > 0,
    );
    assert.ok(
        Array.isArray(body.workload_bases) && body.workload_bases.length > 0,
    );
    assert.ok(Array.isArray(body.duties) && body.duties.length > 0);

    // Cross-school teacher 201 -> 403 ACCESS_DENIED
    const crossSchool = await fetch(
        `${base}/teachers/201/profile?semester_id=1`,
    );
    assert.equal(crossSchool.status, 403);
    assert.equal((await crossSchool.json()).code, 'ACCESS_DENIED');

    // 3. TEACHER (teacher_id=101) reads own profile (200) and is blocked from 102 (403)
    const teacherLogin = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            login: 'giaovien@tass.demo',
            password: DEMO_LOGIN_PASSWORD,
        }),
    });
    assert.equal(teacherLogin.status, 200);

    const selfProfile = await fetch(
        `${base}/teachers/101/profile?semester_id=1`,
    );
    assert.equal(selfProfile.status, 200);
    assert.equal((await selfProfile.json()).teacher.id, 101);

    const otherProfile = await fetch(
        `${base}/teachers/102/profile?semester_id=1`,
    );
    assert.equal(otherProfile.status, 403);
    assert.equal((await otherProfile.json()).code, 'ACCESS_DENIED');
});
