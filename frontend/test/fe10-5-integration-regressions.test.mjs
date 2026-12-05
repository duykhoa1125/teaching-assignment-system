import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    ROUND_STATUS_LABELS,
    formatRoundStatusLabel,
    validateAssignmentRoundForm,
} from '../src/features/catalogs/model.ts';
import {
    activeHomePath,
    filterRoleNavigation,
    roleSearchDestinations,
} from '../src/features/session/roles.ts';
import {
    applyContextToSearchParams,
    parseContextUrlParams,
} from '../src/features/workspace/context-builder.ts';
import { mockServer } from '../src/mocks/node.ts';
import { mockStore } from '../src/mocks/store.ts';
import { clearCachedCsrfToken } from '../src/shared/api/csrf.ts';
import { ApiError, apiRequest } from '../src/shared/api/http.ts';
import {
    createAppCapabilities,
    resolveRuntimeDataSource,
} from '../src/shared/config/capabilities.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testDir, '..');
const repoRoot = resolve(frontendDir, '..');
const base = 'http://tass.test/api';

const hadDocument = 'document' in globalThis;
const previousDocument = globalThis.document;

before(() => mockServer.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
    mockStore.reset();
    mockServer.resetHandlers();
});
after(() => mockServer.close());

afterEach(() => {
    mock.restoreAll();
    clearCachedCsrfToken();
    if (hadDocument) {
        globalThis.document = previousDocument;
    } else {
        delete globalThis.document;
    }
});

test('CSRF 403 CSRF_INVALID refreshes token once and retries the mutation, without retrying ACCESS_DENIED or 409', async () => {
    globalThis.document = { cookie: 'XSRF-TOKEN=stale-token' };
    const seenCalls = [];
    mock.method(globalThis, 'fetch', async (url, options) => {
        const token = options?.headers?.get?.('x-xsrf-token') ?? null;
        seenCalls.push({ url, method: options?.method ?? 'GET', token });
        if (url === '/api/auth/csrf') {
            return Response.json({ token: 'fresh-token-789' });
        }
        if (seenCalls.length === 1) {
            return Response.json(
                { code: 'CSRF_INVALID', message: 'CSRF token không hợp lệ.' },
                { status: 403 },
            );
        }
        return Response.json({ id: 99, status: 'OK' }, { status: 201 });
    });

    const created = await apiRequest('/subjects', {
        method: 'POST',
        json: {
            subject_code: 'TIN',
            name: 'Tin học',
            valid_from: '2026-08-01',
            valid_to: null,
        },
    });
    assert.deepEqual(created, { id: 99, status: 'OK' });
    assert.equal(seenCalls.length, 3);
    assert.equal(seenCalls[0].token, 'stale-token');
    assert.equal(seenCalls[1].url, '/api/auth/csrf');
    assert.equal(seenCalls[2].token, 'fresh-token-789');

    mock.restoreAll();
    let nonCsrfCalls = 0;
    mock.method(globalThis, 'fetch', async () => {
        nonCsrfCalls++;
        return Response.json(
            { code: 'ACCESS_DENIED', message: 'Không có quyền.' },
            { status: 403 },
        );
    });
    await assert.rejects(
        apiRequest('/subjects', {
            method: 'POST',
            json: {
                subject_code: 'TIN',
                name: 'Tin học',
                valid_from: '2026-08-01',
                valid_to: null,
            },
        }),
        (err) =>
            err instanceof ApiError &&
            err.status === 403 &&
            err.code === 'ACCESS_DENIED',
    );
    assert.equal(nonCsrfCalls, 1);

    mock.restoreAll();
    let conflictCalls = 0;
    mock.method(globalThis, 'fetch', async () => {
        conflictCalls++;
        return Response.json(
            { code: 'REVISION_CONFLICT', message: 'Xung đột revision.' },
            { status: 409 },
        );
    });
    await assert.rejects(
        apiRequest('/plan-versions/1/assignments/2', {
            method: 'PATCH',
            json: { expected_revision: 1, teacher_id: 2 },
        }),
        (err) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === 'REVISION_CONFLICT',
    );
    assert.equal(conflictCalls, 1);
});

test('IN_PROGRESS and PREPARING round statuses work across helpers, validator, and MSW POST /api/assignment-rounds', async () => {
    assert.equal(ROUND_STATUS_LABELS.IN_PROGRESS, 'Đang phân công');
    assert.equal(ROUND_STATUS_LABELS.PREPARING, 'Đang chuẩn bị');
    assert.equal(formatRoundStatusLabel('IN_PROGRESS'), 'Đang phân công');
    assert.deepEqual(
        validateAssignmentRoundForm({
            semester_id: '1',
            round_code: 'DEMO_MAIN',
            status: 'IN_PROGRESS',
            opens_at: '',
            closes_at: '',
        }),
        {},
    );

    const res = await fetch(`${base}/assignment-rounds`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            semester_id: 1,
            round_code: 'FE10_IN_PROGRESS',
            status: 'IN_PROGRESS',
            scope_confirmed_by: null,
            scope_confirmed_at: null,
            opens_at: null,
            closes_at: null,
        }),
    });
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.status, 'IN_PROGRESS');
});

test('workspace URL context params roundtrip school_id, year_id, semester_id, and round_id cleanly', () => {
    const search = applyContextToSearchParams('?version_id=10&run_id=5', {
        id: 'ctx-4',
        label: 'HK1 · 2026-2027',
        round: 'FE09_RD01',
        school: 'FE09_UNIFORM_V1',
        assigned: 0,
        total: 0,
        feedback: 0,
        school_id: 4,
        academic_year_id: 9,
        semester_id: 14,
        round_id: 22,
    });
    const parsed = parseContextUrlParams(search);
    assert.deepEqual(parsed, {
        schoolId: 4,
        yearId: 9,
        semesterId: 14,
        roundId: 22,
        contextId: 'ctx-4',
    });
    const raw = new URLSearchParams(search);
    assert.equal(raw.has('version_id'), false);
    assert.equal(raw.has('run_id'), false);

    const cleared = parseContextUrlParams(
        applyContextToSearchParams(search, {
            id: 'school-4',
            label: 'Chưa có năm học',
            round: 'CHƯA CÓ ĐỢT',
            school: 'FE09_UNIFORM_V1',
            assigned: 0,
            total: 0,
            feedback: 0,
            school_id: 4,
        }),
    );
    assert.equal(cleared.schoolId, 4);
    assert.equal(cleared.yearId, undefined);
    assert.equal(cleared.semesterId, undefined);
    assert.equal(cleared.roundId, undefined);
});

test('seed-fe10-uniform.sql enforces namespace isolation, disables fixture actor, and emits manifest', () => {
    const sql = readFileSync(
        resolve(repoRoot, 'scripts/seed-fe10-uniform.sql'),
        'utf8',
    );
    const strippedSql = sql.replace(/--.*$/gm, '');
    assert.ok(strippedSql.includes('FE09_UNIFORM_V1'));
    assert.ok(
        !/\bTRUNCATE\b/i.test(strippedSql),
        'seed-fe10-uniform.sql must never use TRUNCATE',
    );
    assert.ok(sql.includes('!SEED_DISABLED_NO_LOGIN!'));
    assert.ok(sql.includes('OUTSIDE_SCOPE_WEEKLY'));
    assert.ok(sql.includes('input_confirmation_json'));
    assert.ok(sql.includes("'dataset_version', 'FE09_UNIFORM_V1'"));

    const protoBytes = readFileSync(
        resolve(frontendDir, 'prototype/index.html'),
    );
    const digest = createHash('sha256').update(protoBytes).digest('hex');
    assert.equal(
        digest,
        '030e179e84c2b765d842bfedbeef650186e18126b5a34b3451309c5d840ed0ef',
    );
});

test('resolveRuntimeDataSource supports Vite dev mock, dev:api, build, and build:mock modes', () => {
    assert.equal(
        resolveRuntimeDataSource({
            DEV: true,
            MODE: 'development',
            VITE_DATA_SOURCE: 'mock',
        }),
        'mock',
    );
    assert.equal(
        resolveRuntimeDataSource({
            DEV: true,
            MODE: 'api',
            VITE_DATA_SOURCE: 'api',
        }),
        'api',
    );
    assert.equal(
        resolveRuntimeDataSource({
            DEV: false,
            MODE: 'production',
            VITE_DATA_SOURCE: 'api',
        }),
        'api',
    );
    assert.equal(
        resolveRuntimeDataSource({
            DEV: false,
            MODE: 'mock',
            VITE_DATA_SOURCE: 'mock',
        }),
        'mock',
    );
});

test('API capabilities route home paths cleanly and hide Stage 2 items from sidebar/search while keeping mock mode intact', () => {
    const apiCaps = createAppCapabilities('api');
    const mockCaps = createAppCapabilities('mock');

    assert.equal(
        activeHomePath({ school_id: 1 }, 'ADMINISTRATOR', apiCaps),
        '/admin/accounts',
    );
    assert.equal(
        activeHomePath({ school_id: 1 }, 'ACADEMIC_MANAGER', apiCaps),
        '/assignment',
    );
    assert.equal(
        activeHomePath({ school_id: 1 }, 'TEACHER', apiCaps),
        '/teacher',
    );
    assert.equal(
        activeHomePath({ school_id: 1 }, 'ADMINISTRATOR', mockCaps),
        '/admin',
    );
    assert.equal(
        activeHomePath({ school_id: 1 }, 'ACADEMIC_MANAGER', mockCaps),
        '/',
    );

    assert.deepEqual(
        filterRoleNavigation('ADMINISTRATOR', apiCaps).map((item) => item.path),
        [
            '/admin/accounts',
            '/admin/teachers',
            '/admin/catalogs',
            '/admin/periods',
        ],
    );
    assert.deepEqual(
        filterRoleNavigation('ACADEMIC_MANAGER', apiCaps).map(
            (item) => item.path,
        ),
        [
            '/preparation',
            '/assignment',
            '/demands',
            '/checks',
            '/solver-runs',
            '/teachers',
            '/workload',
            '/statistics',
        ],
    );
    assert.deepEqual(
        filterRoleNavigation('TEACHER', apiCaps).map((item) => item.path),
        ['/teacher'],
    );
    assert.equal(
        filterRoleNavigation('ADMINISTRATOR', mockCaps).some(
            (item) => item.path === '/admin',
        ),
        true,
    );

    const apiSearch = roleSearchDestinations('ACADEMIC_MANAGER', true, apiCaps);
    assert.equal(
        apiSearch.some((item) => item.path === '/feedback'),
        false,
    );
    assert.equal(
        apiSearch.some((item) => item.path === '/settings'),
        true,
    );

    const placeholderSrc = readFileSync(
        resolve(frontendDir, 'src/shared/ui/stage2-placeholder.tsx'),
        'utf8',
    );
    assert.equal(placeholderSrc.includes('VITE_DATA_SOURCE'), false);

    const layoutSrc = readFileSync(
        resolve(frontendDir, 'src/app/layouts/app-layout.tsx'),
        'utf8',
    );
    assert.equal(layoutSrc.includes("hasSchoolScope ? 'THPT An Hòa'"), false);
});
