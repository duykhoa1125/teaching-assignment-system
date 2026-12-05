import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    ROUND_STATUS_LABELS,
    formatRoundStatusLabel,
    validateAssignmentRoundForm,
} from '../src/features/catalogs/model.ts';
import {
    toDemandRequest,
    toOptimizationConfigOptions,
    toRuleSetVersionOptions,
} from '../src/features/preparation/model.ts';
import {
    extractAnnualLoad,
    extractWeeklyCap,
} from '../src/features/results/model.ts';
import { mockServer } from '../src/mocks/node.ts';
import { mockStore } from '../src/mocks/store.ts';
import { createAppCapabilities } from '../src/shared/config/capabilities.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testDir, '..');
const base = 'http://tass.test/api';

function listTsFiles(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...listTsFiles(full));
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
            out.push(full);
        }
    }
    return out;
}

async function jsonFetch(path, init = {}) {
    const res = await fetch(`${base}${path}`, {
        headers: {
            Accept: 'application/json',
            ...(init.body ? { 'Content-Type': 'application/json' } : {}),
            ...init.headers,
        },
        ...init,
    });
    const text = await res.text();
    return {
        status: res.status,
        data: text ? JSON.parse(text) : null,
    };
}

before(() => mockServer.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
    mockStore.reset();
    mockServer.resetHandlers();
});
after(() => mockServer.close());

test('Stage 2 capability guard disables mock-only features in api mode and enables them in mock mode', () => {
    const apiCaps = createAppCapabilities('api');
    assert.equal(apiCaps.dataSource, 'api');
    assert.equal(apiCaps.isMockMode, false);
    assert.equal(apiCaps.overviewDashboard, false);
    assert.equal(apiCaps.adminOverview, false);
    assert.equal(apiCaps.rulesManagement, false);
    assert.equal(apiCaps.sourcesManagement, false);
    assert.equal(apiCaps.auditLog, false);
    assert.equal(apiCaps.feedbackWorkflow, false);
    assert.equal(apiCaps.snapshotHistory, false);
    assert.equal(apiCaps.documentExport, false);
    assert.equal(apiCaps.planWorkspaceBundle, false);

    const mockCaps = createAppCapabilities('mock');
    assert.equal(mockCaps.dataSource, 'mock');
    assert.equal(mockCaps.isMockMode, true);
    assert.equal(mockCaps.overviewDashboard, true);
    assert.equal(mockCaps.adminOverview, true);
    assert.equal(mockCaps.rulesManagement, true);
    assert.equal(mockCaps.sourcesManagement, true);
    assert.equal(mockCaps.auditLog, true);
    assert.equal(mockCaps.feedbackWorkflow, true);
    assert.equal(mockCaps.snapshotHistory, true);
    assert.equal(mockCaps.documentExport, true);
    assert.equal(mockCaps.planWorkspaceBundle, true);
});

test('DTO-01 / DTO-03 / DTO-04 / DTO-07 pure helpers align with backend contracts', () => {
    const draft = {
        semester_id: '1',
        class_id: '10',
        subject_id: '2',
        periods_per_week: '4',
        demand_type: 'REGULAR',
        valid_from: '2026-09-05',
        valid_to: '2027-01-15',
        status: 'ACTIVE',
    };
    assert.equal(toDemandRequest(draft).updated_by, null);
    assert.equal(toDemandRequest(draft, null).updated_by, null);
    assert.equal(toDemandRequest(draft, 7).updated_by, 7);

    assert.equal(ROUND_STATUS_LABELS.PREPARING, 'Đang chuẩn bị');
    assert.equal(formatRoundStatusLabel('PREPARING'), 'Đang chuẩn bị');
    assert.equal(formatRoundStatusLabel('UNKNOWN_STATE'), 'UNKNOWN_STATE');
    assert.deepEqual(
        validateAssignmentRoundForm({
            semester_id: '1',
            round_code: 'PC-PREP',
            status: 'PREPARING',
            opens_at: '',
            closes_at: '',
        }),
        {},
    );

    const cfgOptions = toOptimizationConfigOptions([
        {
            id: 5,
            config_code: 'BALANCED_V2',
            version_no: 2,
            time_limit_seconds: 45,
            confirmed: true,
            confirmed_at: '2026-08-20T09:00:00+07:00',
        },
    ]);
    assert.deepEqual(cfgOptions, [
        {
            id: 5,
            code: 'BALANCED_V2',
            name: 'BALANCED_V2 v2',
            detail: 'Giới hạn 45s · Đã xác nhận',
        },
    ]);

    const ruleOptions = toRuleSetVersionOptions([
        {
            id: 9,
            rule_set_code: 'RULE_THCS_2027',
            version_no: 1,
            institution_type: 'THCS',
            status: 'ACTIVE',
            valid_from: '2026-08-01',
            valid_to: null,
            confirmed: false,
            confirmed_at: null,
        },
    ]);
    assert.deepEqual(ruleOptions, [
        {
            id: 9,
            code: 'RULE_THCS_2027',
            name: 'RULE_THCS_2027 v1 (THCS)',
            detail: 'ACTIVE · 2026-08-01 → Không giới hạn',
        },
    ]);

    const nullDetailsRow = {
        teacher_id: 1,
        teacher_code: 'GV01',
        teacher_name: 'Nguyen Van A',
        assigned_periods: 17,
        role_reduction_periods: 0,
        total_weekly_load: 17,
        total_annual_load: 595,
        checks: [
            {
                br_code: 'BR-01-WEEKLY-CAP',
                calculation_period: 'WEEKLY',
                result_status: 'PASS',
                message: null,
                details: null,
            },
        ],
    };
    assert.deepEqual(extractWeeklyCap(nullDetailsRow), {
        limit: null,
        source: null,
        status: 'PASS',
        message: null,
    });
    assert.equal(extractAnnualLoad(nullDetailsRow).status, 'INSUFFICIENT_DATA');
});

test('Architecture boundaries: Stage 1 features/pages stay decoupled from mocks and hardcoded config IDs', () => {
    const stage1Roots = [
        resolve(frontendDir, 'src/features'),
        resolve(frontendDir, 'src/pages'),
        resolve(frontendDir, 'src/shared/config'),
    ];
    for (const root of stage1Roots) {
        for (const file of listTsFiles(root)) {
            const content = readFileSync(file, 'utf8');
            assert.ok(
                !content.includes('src/mocks') &&
                    !content.includes('../mocks') &&
                    !content.includes('../../mocks'),
                `Unexpected mock import in ${file}`,
            );
            if (
                !file.endsWith('features\\preparation\\model.ts') &&
                !file.endsWith('features/preparation/model.ts')
            ) {
                assert.ok(
                    !content.includes('OPTIMIZATION_CONFIG_OPTIONS') &&
                        !content.includes('RULE_SET_VERSION_OPTIONS'),
                    `Hardcoded config/rule options referenced in ${file}`,
                );
            }
        }
    }

    for (const rel of [
        'src/shared/config/capabilities.ts',
        'src/shared/ui/stage2-placeholder.tsx',
    ]) {
        const text = readFileSync(resolve(frontendDir, rel), 'utf8');
        assert.ok(
            !text.includes('lucide-react'),
            `Unexpected lucide-react in ${rel}`,
        );
    }

    const centralCapabilityPages = [
        'src/features/assignment/queries.ts',
        'src/pages/overview/overview-page.tsx',
        'src/pages/admin/admin-pages.tsx',
        'src/pages/admin/admin-rules-page.tsx',
        'src/pages/admin/admin-audit-page.tsx',
        'src/pages/sources/sources-page.tsx',
        'src/pages/feedback/feedback-page.tsx',
        'src/pages/history/history-page.tsx',
        'src/pages/documents/documents-page.tsx',
        'src/pages/solver-runs/solver-runs-page.tsx',
    ];
    for (const rel of centralCapabilityPages) {
        const text = readFileSync(resolve(frontendDir, rel), 'utf8');
        assert.ok(
            !text.includes('VITE_DATA_SOURCE'),
            `Direct VITE_DATA_SOURCE read left in ${rel}`,
        );
    }
});

test('MSW supports /optimization-configs, /rule-set-versions, PREPARING rounds, and demand_id links', async () => {
    const configsConfirmed = await jsonFetch(
        '/optimization-configs?confirmed_only=true',
    );
    assert.equal(configsConfirmed.status, 200);
    assert.equal(configsConfirmed.data.length, 2);
    assert.ok(configsConfirmed.data.every((item) => item.confirmed === true));

    const configsAll = await jsonFetch(
        '/optimization-configs?confirmed_only=false',
    );
    assert.equal(configsAll.status, 200);
    assert.ok(configsAll.data.some((item) => item.confirmed === false));

    const rulesThcs = await jsonFetch(
        '/rule-set-versions?confirmed_only=true&institution_type=THCS',
    );
    assert.equal(rulesThcs.status, 200);
    assert.ok(rulesThcs.data.length >= 1);
    assert.ok(rulesThcs.data.every((item) => item.institution_type === 'THCS'));

    const createdRound = await jsonFetch('/assignment-rounds', {
        method: 'POST',
        body: JSON.stringify({
            semester_id: 1,
            round_code: 'PC-PREP-TEST',
            status: 'PREPARING',
            scope_confirmed_by: null,
            scope_confirmed_at: null,
            opens_at: null,
            closes_at: null,
        }),
    });
    assert.equal(createdRound.status, 201);
    assert.equal(createdRound.data.status, 'PREPARING');

    const createdDemand = await jsonFetch('/teaching-demands', {
        method: 'POST',
        body: JSON.stringify({
            semester_id: 1,
            class_id: 11,
            subject_id: 1,
            periods_per_week: 2,
            demand_type: 'ENRICHMENT',
            valid_from: '2026-08-01',
            valid_to: '2026-12-31',
            status: 'ACTIVE',
            updated_by: null,
            unit: 'PERIOD_PER_WEEK',
        }),
    });
    assert.equal(createdDemand.status, 201);
    assert.equal(createdDemand.data.updated_by, null);

    const badLink = await jsonFetch('/required-demand-components', {
        method: 'POST',
        body: JSON.stringify({
            applicability_id: 1,
            demand_id: 999999,
            demand_type: 'ENRICHMENT',
            valid_from: '2026-08-01',
            valid_to: '2026-12-31',
            confirmed_by: null,
            confirmed_at: null,
        }),
    });
    assert.equal(badLink.status, 409);

    const linkedComponent = await jsonFetch('/required-demand-components', {
        method: 'POST',
        body: JSON.stringify({
            applicability_id: 1,
            demand_id: createdDemand.data.id,
            demand_type: 'ENRICHMENT',
            valid_from: '2026-08-01',
            valid_to: '2026-12-31',
            confirmed_by: null,
            confirmed_at: null,
        }),
    });
    assert.equal(linkedComponent.status, 201);
    assert.equal(linkedComponent.data.demand_id, createdDemand.data.id);
});
