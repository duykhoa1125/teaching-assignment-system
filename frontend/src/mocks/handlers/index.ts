import { delay } from 'msw';
import { http, HttpResponse, type HttpResponseResolver } from 'msw/http';
import { schools } from '../fixtures/index.ts';
import type { AccountStatus, AuthRole } from '../../features/session/types.ts';
import type {
    CreateAdminAccountRequest,
    ManagerScopeInput,
} from '../../features/admin-accounts/types.ts';
import { readPlanLayout, readPlanOverview } from '../assignment-preview.ts';
import { governanceStore } from '../governance-store.ts';
import { layoutPreview } from '../fixtures/layout.ts';
import {
    overviewByContext,
    readOverviewFixture,
} from '../fixtures/overview.ts';
import { scenarios } from '../scenarios/index.ts';
import { mockStore, MockError } from '../store.ts';
import type { TeacherRequest } from '../../features/teachers/types.ts';

function errorResponse(status: number, code: string, message: string) {
    const reason: Record<number, string> = {
        400: 'Bad Request',
        401: 'Unauthorized',
        403: 'Forbidden',
        404: 'Not Found',
        409: 'Conflict',
        422: 'Unprocessable Entity',
        501: 'Not Implemented',
        503: 'Service Unavailable',
    };
    return HttpResponse.json(
        { error: reason[status] ?? `HTTP ${status}`, code, message },
        { status },
    );
}
function positive(value: string | undefined, name: string) {
    if (
        !value ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1
    )
        throw new MockError(
            400,
            'INVALID_REQUEST',
            `${name} phải là số nguyên dương.`,
        );
    return Number(value);
}
function page(url: URL) {
    const limitText = url.searchParams.get('limit') ?? '20';
    const offsetText = url.searchParams.get('offset') ?? '0';
    const limit = positive(limitText, 'limit');
    if (
        limit > 100 ||
        !/^\d+$/.test(offsetText) ||
        !Number.isSafeInteger(Number(offsetText))
    )
        throw new MockError(
            400,
            'INVALID_REQUEST',
            'limit phải từ 1–100, offset là số nguyên không âm.',
        );
    return { limit, offset: Number(offsetText) };
}
function optionalText(url: URL, key: string) {
    const value = url.searchParams.get(key);
    if (value === null) return undefined;
    if (!value.trim())
        throw new MockError(
            400,
            'INVALID_REQUEST',
            `${key} không được để trống.`,
        );
    return value.trim();
}
function paginate<Row>(rows: Row[], url: URL) {
    const { limit, offset } = page(url);
    return mockStore.scenario === 'empty'
        ? []
        : rows.slice(offset, offset + limit);
}
async function jsonObjectBody(request: Request) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        throw new MockError(400, 'INVALID_REQUEST', 'JSON không hợp lệ.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new MockError(400, 'INVALID_REQUEST', 'Body phải là một object.');
    }
    return body as Record<string, unknown>;
}
async function teacherBody(request: Request): Promise<TeacherRequest> {
    const value = await jsonObjectBody(request);
    if (
        Object.keys(value).some(
            (key) => !['school_id', 'teacher_code', 'full_name'].includes(key),
        ) ||
        !Number.isSafeInteger(value.school_id) ||
        Number(value.school_id) <= 0 ||
        typeof value.teacher_code !== 'string' ||
        !value.teacher_code.trim() ||
        value.teacher_code.length > 50 ||
        typeof value.full_name !== 'string' ||
        !value.full_name.trim() ||
        value.full_name.length > 255
    ) {
        throw new MockError(
            400,
            'INVALID_REQUEST',
            'Cần school_id dương, teacher_code (1–50 ký tự), full_name (1–255 ký tự); không gửi trường lạ.',
        );
    }
    return {
        school_id: Number(value.school_id),
        teacher_code: value.teacher_code,
        full_name: value.full_name,
    };
}
function isRole(value: unknown): value is AuthRole {
    return (
        value === 'ADMINISTRATOR' ||
        value === 'ACADEMIC_MANAGER' ||
        value === 'TEACHER'
    );
}
function isAccountStatus(value: unknown): value is AccountStatus {
    return value === 'ACTIVE' || value === 'LOCKED' || value === 'DISABLED';
}
function rejectUnknownFields(
    value: Record<string, unknown>,
    allowed: readonly string[],
) {
    const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
        throw new MockError(
            400,
            'INVALID_REQUEST',
            `Không chấp nhận trường không hợp lệ: ${unknown.join(', ')}.`,
        );
    }
}
function parseRoleArray(raw: unknown): AuthRole[] {
    if (!Array.isArray(raw) || raw.length === 0 || !raw.every(isRole)) {
        throw new MockError(
            400,
            'INVALID_REQUEST',
            'Cần danh sách vai trò hợp lệ (ADMINISTRATOR, ACADEMIC_MANAGER, TEACHER).',
        );
    }
    return raw;
}
function parseScopeInputArray(raw: unknown): ManagerScopeInput[] {
    if (!Array.isArray(raw)) {
        throw new MockError(
            400,
            'INVALID_REQUEST',
            'manager_scopes phải là một mảng.',
        );
    }
    return raw.map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Mỗi phần tử trong manager_scopes phải là object.',
            );
        }
        const record = item as Record<string, unknown>;
        rejectUnknownFields(record, [
            'grade_id',
            'academic_year_id',
            'valid_from',
            'valid_to',
        ]);
        if (
            !Number.isSafeInteger(record.grade_id) ||
            !Number.isSafeInteger(record.academic_year_id) ||
            typeof record.valid_from !== 'string' ||
            typeof record.valid_to !== 'string'
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Mỗi phạm vi cần grade_id, academic_year_id, valid_from và valid_to.',
            );
        }
        return {
            grade_id: Number(record.grade_id),
            academic_year_id: Number(record.academic_year_id),
            valid_from: record.valid_from,
            valid_to: record.valid_to,
        };
    });
}
function buildAdminOverview(contextId: string) {
    const overview = overviewByContext[contextId];
    if (!overview) {
        throw new MockError(
            400,
            'INVALID_QUERY',
            'Không tìm thấy không gian học kỳ được yêu cầu.',
        );
    }
    const accounts = mockStore.listAccounts();
    const lockedCount = accounts.filter((a) => a.status !== 'ACTIVE').length;
    const roleCounts: Record<AuthRole, number> = {
        ADMINISTRATOR: accounts.filter((a) => a.roles.includes('ADMINISTRATOR'))
            .length,
        ACADEMIC_MANAGER: accounts.filter((a) =>
            a.roles.includes('ACADEMIC_MANAGER'),
        ).length,
        TEACHER: accounts.filter((a) => a.roles.includes('TEACHER')).length,
    };
    const isThcs = contextId === 'thcs-demo';
    const gov = governanceStore.overview(contextId, mockStore.list());
    const rules = governanceStore.listRules();
    const sourcesBundle = governanceStore.listSources();
    return {
        context_id: overview.context_id,
        context_title: overview.context_title,
        round: overview.round,
        academic_year: overview.academic_year,
        phase: gov.phase,
        plan_version: gov.version_no,
        accounts,
        stats: {
            accounts_total: accounts.length,
            accounts_active: accounts.length - lockedCount,
            accounts_locked: lockedCount,
            teachers_count:
                mockStore.scenario === 'empty'
                    ? 0
                    : overview.summary.teachers_count,
            subjects_count: isThcs ? 3 : 9,
            departments_count: isThcs ? 3 : 5,
            classes_count: isThcs ? 2 : 7,
            periods_count: layoutPreview.contexts.length,
            rules_count: rules.length,
            sources_count: sourcesBundle.sources.length,
            aliases_count: sourcesBundle.aliases.length,
        },
        role_counts: roleCounts,
        recent_audit: governanceStore
            .listAudit()
            .slice(0, 6)
            .map((entry) => ({
                id: entry.id,
                at: entry.at,
                actor: entry.actor,
                role: entry.role,
                action: entry.action,
                object: entry.object,
                result: entry.result,
            })),
    };
}

const guarded =
    (resolver: HttpResponseResolver): HttpResponseResolver =>
    async (info) => {
        const generation = mockStore.generation;
        const scenario = scenarios[mockStore.scenario];
        await delay(mockStore.scenario === 'slow' ? 1200 : 100);
        if (info.request.signal.aborted) return HttpResponse.error();
        if (generation !== mockStore.generation)
            return errorResponse(
                409,
                'MOCK_STATE_CHANGED',
                'Bộ dữ liệu hoặc scenario vừa được đặt lại. Hãy thử lại.',
            );
        if ('status' in scenario)
            return errorResponse(
                scenario.status,
                scenario.code,
                scenario.message,
            );
        try {
            return await resolver(info);
        } catch (error) {
            if (error instanceof MockError)
                return errorResponse(error.status, error.code, error.message);
            throw error;
        }
    };

export const handlers = [
    http.get(
        '*/api/mock/layout',
        guarded(() =>
            HttpResponse.json(
                readPlanLayout(
                    mockStore.list(),
                    mockStore.scenario === 'empty',
                ),
            ),
        ),
    ),
    http.get(
        '*/api/auth/csrf',
        guarded(() =>
            HttpResponse.json({
                header_name: 'X-XSRF-TOKEN',
                parameter_name: '_csrf',
                token: 'mock-csrf-token',
            }),
        ),
    ),
    http.post(
        '*/api/auth/login',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            const login = typeof body.login === 'string' ? body.login : '';
            const password =
                typeof body.password === 'string' ? body.password : '';
            return HttpResponse.json(mockStore.authenticate(login, password));
        }),
    ),
    http.get(
        '*/api/auth/session',
        guarded(() => HttpResponse.json(mockStore.readActiveSession())),
    ),
    http.post(
        '*/api/auth/select-role',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            const roleCode = body.role_code;
            if (!isRole(roleCode)) {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'Cần role_code hợp lệ.',
                );
            }
            return HttpResponse.json(mockStore.selectActiveRole(roleCode));
        }),
    ),
    http.post(
        '*/api/auth/link-email',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['email']);
            const email = typeof body.email === 'string' ? body.email : '';
            return HttpResponse.json(mockStore.linkEmail(email));
        }),
    ),
    http.post(
        '*/api/auth/change-username',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['new_username']);
            const newUsername =
                typeof body.new_username === 'string' ? body.new_username : '';
            return HttpResponse.json(mockStore.changeUsername(newUsername));
        }),
    ),
    http.post(
        '*/api/auth/change-password',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['current_password', 'new_password']);
            const currentPassword =
                typeof body.current_password === 'string'
                    ? body.current_password
                    : '';
            const newPassword =
                typeof body.new_password === 'string' ? body.new_password : '';
            return HttpResponse.json(
                mockStore.changePassword(currentPassword, newPassword),
            );
        }),
    ),
    http.post(
        '*/api/auth/logout',
        guarded(() => {
            mockStore.logoutSession();
            return new HttpResponse(null, { status: 204 });
        }),
    ),
    http.get(
        '*/api/admin/accounts',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const q = optionalText(url, 'q');
            const roleParam = optionalText(url, 'role_code');
            let roleCode: AuthRole | undefined;
            if (roleParam !== undefined) {
                if (!isRole(roleParam)) {
                    throw new MockError(
                        400,
                        'INVALID_REQUEST',
                        'role_code không hợp lệ.',
                    );
                }
                roleCode = roleParam;
            }
            const statusParam = optionalText(url, 'status');
            let status: AccountStatus | undefined;
            if (statusParam !== undefined) {
                if (!isAccountStatus(statusParam)) {
                    throw new MockError(
                        400,
                        'INVALID_REQUEST',
                        'status không hợp lệ.',
                    );
                }
                status = statusParam;
            }
            const rows = mockStore.listAdminAccounts({
                q,
                role_code: roleCode,
                status,
            });
            return HttpResponse.json(paginate(rows, url));
        }),
    ),
    http.get(
        '*/api/admin/accounts/:id',
        guarded(({ params }) =>
            HttpResponse.json(
                mockStore.detailAdminAccount(positive(String(params.id), 'id')),
            ),
        ),
    ),
    http.post(
        '*/api/admin/accounts',
        guarded(async ({ request }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, [
                'login_name',
                'display_name',
                'initial_password',
                'teacher_id',
                'roles',
                'manager_scopes',
                'must_change_password',
            ]);
            if (
                typeof body.login_name !== 'string' ||
                typeof body.display_name !== 'string' ||
                typeof body.initial_password !== 'string'
            ) {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'Cần login_name, display_name và initial_password hợp lệ.',
                );
            }
            const teacherId =
                body.teacher_id === undefined || body.teacher_id === null
                    ? null
                    : Number.isSafeInteger(body.teacher_id) &&
                        Number(body.teacher_id) > 0
                      ? Number(body.teacher_id)
                      : (() => {
                            throw new MockError(
                                400,
                                'INVALID_REQUEST',
                                'teacher_id phải là số nguyên dương hoặc null.',
                            );
                        })();
            const mustChangePassword =
                body.must_change_password === undefined
                    ? true
                    : typeof body.must_change_password === 'boolean'
                      ? body.must_change_password
                      : (() => {
                            throw new MockError(
                                400,
                                'INVALID_REQUEST',
                                'must_change_password phải là boolean.',
                            );
                        })();
            const payload: CreateAdminAccountRequest = {
                login_name: body.login_name,
                display_name: body.display_name,
                initial_password: body.initial_password,
                teacher_id: teacherId,
                roles: parseRoleArray(body.roles),
                manager_scopes:
                    body.manager_scopes === undefined
                        ? undefined
                        : parseScopeInputArray(body.manager_scopes),
                must_change_password: mustChangePassword,
            };
            const created = mockStore.createAdminAccount(payload);
            return HttpResponse.json(created, {
                status: 201,
                headers: { Location: `/api/admin/accounts/${created.id}` },
            });
        }),
    ),
    http.put(
        '*/api/admin/accounts/:id/roles',
        guarded(async ({ request, params }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['roles']);
            return HttpResponse.json(
                mockStore.updateAdminAccountRoles(
                    positive(String(params.id), 'id'),
                    parseRoleArray(body.roles),
                ),
            );
        }),
    ),
    http.put(
        '*/api/admin/accounts/:id/scopes',
        guarded(async ({ request, params }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['manager_scopes']);
            return HttpResponse.json(
                mockStore.updateAdminAccountScopes(
                    positive(String(params.id), 'id'),
                    parseScopeInputArray(body.manager_scopes),
                ),
            );
        }),
    ),
    http.patch(
        '*/api/admin/accounts/:id/status',
        guarded(async ({ request, params }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['status']);
            if (!isAccountStatus(body.status)) {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'status phải là ACTIVE, LOCKED hoặc DISABLED.',
                );
            }
            return HttpResponse.json(
                mockStore.updateAdminAccountStatus(
                    positive(String(params.id), 'id'),
                    body.status,
                ),
            );
        }),
    ),
    http.post(
        '*/api/admin/accounts/:id/reset-password',
        guarded(async ({ request, params }) => {
            const body = await jsonObjectBody(request);
            rejectUnknownFields(body, ['new_password', 'must_change_password']);
            if (typeof body.new_password !== 'string') {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'Cần new_password hợp lệ.',
                );
            }
            const mustChange =
                body.must_change_password === undefined
                    ? true
                    : typeof body.must_change_password === 'boolean'
                      ? body.must_change_password
                      : (() => {
                            throw new MockError(
                                400,
                                'INVALID_REQUEST',
                                'must_change_password phải là boolean.',
                            );
                        })();
            return HttpResponse.json(
                mockStore.resetAdminAccountPassword(
                    positive(String(params.id), 'id'),
                    body.new_password,
                    mustChange,
                ),
            );
        }),
    ),
    http.get(
        '*/api/mock/admin/overview',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const contextId = url.searchParams.get('context_id') || 'hk1';
            return HttpResponse.json(buildAdminOverview(contextId));
        }),
    ),
    http.get(
        '*/api/mock/teacher/overview',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const contextId = url.searchParams.get('context_id') || 'hk1';
            const teacherId = positive(
                url.searchParams.get('teacher_id') ?? undefined,
                'teacher_id',
            );
            const releaseId = url.searchParams.get('release_id') || undefined;
            const empty = mockStore.scenario === 'empty';
            const overview = readOverviewFixture(contextId, empty);
            if (!overview) {
                throw new MockError(
                    400,
                    'INVALID_QUERY',
                    'Không tìm thấy không gian học kỳ được yêu cầu.',
                );
            }
            const portal = governanceStore.teacherPortal(
                contextId,
                teacherId,
                releaseId,
                mockStore.list(),
            );
            const gov = portal.gov;
            const teacherLoad = empty ? null : portal.teacher;
            const releasedVersions = (empty ? [] : portal.releases).map(
                (snap) => ({
                    id: snap.id,
                    version_no: snap.version_no,
                    revision_no: snap.revision_no,
                    at: snap.at,
                    phase: snap.phase,
                    annual_warning: snap.annual_warning,
                }),
            );
            const selectedRelease = empty ? null : portal.selected;
            const teacherFeedbacks = gov.feedback
                .filter(
                    (item) =>
                        item.teacher_id === teacherId &&
                        selectedRelease &&
                        item.version_no === selectedRelease.version_no &&
                        item.source_revision === selectedRelease.revision_no,
                )
                .map((item) => ({
                    id: String(item.id),
                    title: item.title,
                    detail: item.text,
                    status:
                        item.status === 'pending'
                            ? ('PENDING' as const)
                            : ('RESOLVED' as const),
                    updated_at: item.created_at || item.created_label,
                    feedback_type: item.type,
                    version_no: item.version_no,
                    subject: item.subject,
                    desired_total: item.desired_total,
                    demand_id: item.demand_id,
                    source_id: item.source_id,
                    decision: item.decision,
                    result: item.result,
                    resolved_by: item.resolved_by,
                    resolved_at: item.resolved_at,
                    result_version: item.result_version,
                }));
            return HttpResponse.json({
                context_id: overview.context_id,
                context_title: overview.context_title,
                round: overview.round,
                academic_year: overview.academic_year,
                phase: gov.phase,
                feedback_due_at: gov.feedback_due_at,
                version_no: selectedRelease?.version_no ?? gov.version_no,
                revision_no: selectedRelease?.revision_no ?? gov.revision_no,
                released_versions: releasedVersions,
                selected_release_id: selectedRelease?.id ?? null,
                annual_warning:
                    selectedRelease?.annual_warning ??
                    gov.validation_annual_warning,
                teacher: teacherLoad,
                feedback_items: teacherFeedbacks,
                resolved_feedback_count: teacherFeedbacks.filter(
                    (item) => item.status === 'RESOLVED',
                ).length,
            });
        }),
    ),
    http.post(
        '*/api/mock/teacher/open-sample-release',
        guarded(async ({ request }) => {
            const body = (await request.json().catch(() => ({}))) as {
                context_id?: string;
            };
            const contextId = body.context_id || 'hk1';
            const result = governanceStore.openSampleRelease(
                contextId,
                mockStore.list(),
            );
            return HttpResponse.json(result);
        }),
    ),
    http.get(
        '*/api/mock/overview',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const contextId = url.searchParams.get('context_id') || 'hk1';
            const empty = mockStore.scenario === 'empty';
            const payload = readPlanOverview(
                readOverviewFixture(contextId, empty),
                mockStore.list(),
                empty,
            );
            if (!payload) {
                return errorResponse(
                    400,
                    'INVALID_QUERY',
                    'Không tìm thấy không gian học kỳ được yêu cầu.',
                );
            }
            return HttpResponse.json(payload);
        }),
    ),
    http.get(
        '*/api/teachers',
        guarded(({ request }) => {
            const url = new URL(request.url);
            let rows = mockStore.list();
            const school = url.searchParams.get('school_id');
            const schoolId =
                school === null ? undefined : positive(school, 'school_id');
            if (schoolId !== undefined)
                rows = rows.filter((teacher) => teacher.school_id === schoolId);
            const code = optionalText(url, 'teacher_code');
            if (code !== undefined)
                rows = rows.filter(
                    (teacher) => teacher.teacher_code === code.trim(),
                );
            const q = optionalText(url, 'q')?.toLocaleLowerCase('vi');
            if (q)
                rows = rows.filter((teacher) =>
                    `${teacher.full_name} ${teacher.teacher_code}`
                        .toLocaleLowerCase('vi')
                        .includes(q),
                );
            return HttpResponse.json(
                paginate(
                    rows.sort((a, b) => a.id - b.id),
                    url,
                ),
            );
        }),
    ),
    http.get(
        '*/api/teachers/:id/profile',
        guarded(({ request, params }) => {
            const url = new URL(request.url);
            const id = positive(String(params.id), 'id');
            const semesterId = positive(
                url.searchParams.get('semester_id') ?? undefined,
                'semester_id',
            );
            return HttpResponse.json(mockStore.teacherProfile(id, semesterId));
        }),
    ),
    http.get(
        '*/api/teachers/:id',
        guarded(({ params }) =>
            HttpResponse.json(
                mockStore.detail(positive(String(params.id), 'id')),
            ),
        ),
    ),
    http.post(
        '*/api/teachers',
        guarded(async ({ request }) => {
            const teacher = mockStore.save(await teacherBody(request));
            return HttpResponse.json(teacher, {
                status: 201,
                headers: { Location: `/api/teachers/${teacher.id}` },
            });
        }),
    ),
    http.put(
        '*/api/teachers/:id',
        guarded(async ({ request, params }) =>
            HttpResponse.json(
                mockStore.save(
                    await teacherBody(request),
                    positive(String(params.id), 'id'),
                ),
            ),
        ),
    ),
    http.delete(
        '*/api/teachers/:id',
        guarded(({ params }) => {
            mockStore.remove(positive(String(params.id), 'id'));
            return new HttpResponse(null, { status: 204 });
        }),
    ),
    http.get(
        '*/api/departments',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const school = url.searchParams.get('school_id');
            const schoolId =
                school === null ? undefined : positive(school, 'school_id');
            return HttpResponse.json(
                paginate(mockStore.listDepartments(schoolId), url),
            );
        }),
    ),
    http.get(
        '*/api/rule-definitions',
        guarded(({ request }) => {
            const url = new URL(request.url);
            const rsv = url.searchParams.get('rule_set_version_id');
            const ruleSetVersionId =
                rsv === null ? undefined : positive(rsv, 'rule_set_version_id');
            return HttpResponse.json(
                mockStore.listRuleDefinitions(ruleSetVersionId),
            );
        }),
    ),
    ...(
        [
            ['employment', 'teacher-employments'],
            ['qualification', 'teaching-qualifications'],
            ['experience', 'teaching-experiences'],
            ['workload_basis', 'teacher-workload-bases'],
            ['duty', 'teacher-duties'],
        ] as const
    ).flatMap(([kind, path]) => [
        http.post(
            `*/api/${path}`,
            guarded(async ({ request }) => {
                const body = (await request.json()) as never;
                const created = mockStore.saveTeacherRecord(kind, body);
                return HttpResponse.json(created, {
                    status: 201,
                    headers: { Location: `/api/${path}/${created.id}` },
                });
            }),
        ),
        http.put(
            `*/api/${path}/:id`,
            guarded(async ({ request, params }) => {
                const body = (await request.json()) as never;
                const id = positive(String(params.id), 'id');
                return HttpResponse.json(
                    mockStore.saveTeacherRecord(kind, body, id),
                );
            }),
        ),
        http.delete(
            `*/api/${path}/:id`,
            guarded(({ params }) => {
                mockStore.deleteTeacherRecord(
                    kind,
                    positive(String(params.id), 'id'),
                );
                return new HttpResponse(null, { status: 204 });
            }),
        ),
    ]),
    http.get(
        '*/api/schools',
        guarded(({ request }) =>
            HttpResponse.json(
                paginate(structuredClone(schools), new URL(request.url)),
            ),
        ),
    ),
    // Never forward an unsupported business request to a real backend in mock mode.
    http.all('*/api/*', () =>
        errorResponse(
            501,
            'MOCK_HANDLER_MISSING',
            'Request này chưa có mock handler. Không gửi tới backend.',
        ),
    ),
    http.all('*/api', () =>
        errorResponse(
            501,
            'MOCK_HANDLER_MISSING',
            'Request này chưa có mock handler. Không gửi tới backend.',
        ),
    ),
];
