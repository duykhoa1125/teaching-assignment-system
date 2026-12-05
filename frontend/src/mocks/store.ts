import { teachers as fixtureTeachers, schools } from './fixtures/index.ts';
import {
    DEMO_LOGIN_PASSWORD,
    demoAccounts as fixtureAccounts,
} from './fixtures/accounts.ts';
import type {
    AdminAccountDto,
    CreateAdminAccountRequest,
    ManagerScopeInput,
} from '../features/admin-accounts/types.ts';
import type {
    AccountStatus,
    AuthAccount,
    AuthRole,
    ManagerScope,
} from '../features/session/types.ts';
import { isMockScenario, type MockScenario } from './scenarios/index.ts';
import type {
    Department,
    RuleDefinitionOption,
    Teacher,
    TeacherDuty,
    TeacherDutyRequest,
    TeacherEmployment,
    TeacherEmploymentRequest,
    TeacherProfile,
    TeacherRecordDtoByKind,
    TeacherRecordKind,
    TeacherRecordRequestByKind,
    TeacherRequest,
    TeacherWorkloadBasis,
    TeacherWorkloadBasisRequest,
    TeachingExperience,
    TeachingExperienceRequest,
    TeachingQualification,
    TeachingQualificationRequest,
} from '../features/teachers/types.ts';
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
const USERNAME_PATTERN = /^[a-z0-9._-]+$/;
const EMAIL_PATTERN =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type StoredMockAuth = { userId: number; activeRole: AuthRole };
type StoredMockAccount = { account: AuthAccount; password: string };
type StoredAccountsEnvelope = {
    accounts: StoredMockAccount[];
    nextAccountId: number;
    nextScopeId: number;
};

function createInitialAccounts(): StoredMockAccount[] {
    return structuredClone(fixtureAccounts).map((account) => ({
        account,
        password: DEMO_LOGIN_PASSWORD,
    }));
}

function initialNextAccountId(entries: readonly StoredMockAccount[]): number {
    return entries.length > 0
        ? Math.max(...entries.map((entry) => entry.account.user_id)) + 1
        : 1;
}

function initialNextScopeId(entries: readonly StoredMockAccount[]): number {
    const scopeIds = entries.flatMap((entry) =>
        entry.account.manager_scopes.map((scope) => scope.id),
    );
    return scopeIds.length > 0 ? Math.max(...scopeIds) + 1 : 1;
}

type TeacherChildRecordsEnvelope = {
    employments: TeacherEmployment[];
    qualifications: TeachingQualification[];
    experiences: TeachingExperience[];
    workload_bases: TeacherWorkloadBasis[];
    duties: TeacherDuty[];
    seededPairs: string[];
    nextRecordId: number;
};

const EMPTY_TEACHER_RECORDS: TeacherChildRecordsEnvelope = {
    employments: [],
    qualifications: [],
    experiences: [],
    workload_bases: [],
    duties: [],
    seededPairs: [],
    nextRecordId: 3000,
};

const MOCK_DEPARTMENTS: Department[] = [
    {
        id: 1,
        school_id: 1,
        department_code: 'TOAN_TIN',
        name: 'Tổ Toán - Tin',
        valid_from: '2025-08-01',
        valid_to: null,
    },
    {
        id: 2,
        school_id: 1,
        department_code: 'VAN_SU',
        name: 'Tổ Ngữ văn - KHXH',
        valid_from: '2025-08-01',
        valid_to: null,
    },
    {
        id: 3,
        school_id: 1,
        department_code: 'KHTN',
        name: 'Tổ Vật lý - Hóa - Sinh',
        valid_from: '2025-08-01',
        valid_to: null,
    },
    {
        id: 4,
        school_id: 2,
        department_code: 'THCS_KHTN',
        name: 'Tổ Khoa học tự nhiên (THCS)',
        valid_from: '2025-08-01',
        valid_to: null,
    },
    {
        id: 5,
        school_id: 2,
        department_code: 'THCS_KHXH',
        name: 'Tổ Khoa học xã hội (THCS)',
        valid_from: '2025-08-01',
        valid_to: null,
    },
];

const MOCK_RULE_DEFINITIONS: RuleDefinitionOption[] = [
    {
        id: 1,
        rule_set_version_id: 1,
        rule_set_code: 'RULE_THPT_2026_V1',
        rule_code: 'DEMO_BASE',
        rule_type: 'DEMO',
        source_document: 'Thông tư định mức giảng dạy THPT 2026',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 2,
        rule_set_version_id: 1,
        rule_set_code: 'RULE_THPT_2026_V1',
        rule_code: 'DEMO_HOMEROOM',
        rule_type: 'DEMO',
        source_document: 'Quy định giảm trừ chủ nhiệm THPT',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 3,
        rule_set_version_id: 1,
        rule_set_code: 'RULE_THPT_2026_V1',
        rule_code: 'DEMO_PERSONAL',
        rule_type: 'DEMO',
        source_document: 'Quy định giảm trừ kiêm nhiệm chuyên môn THPT',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 4,
        rule_set_version_id: 2,
        rule_set_code: 'RULE_THCS_2026_V1',
        rule_code: 'DEMO_BASE_THCS',
        rule_type: 'DEMO',
        source_document: 'Thông tư định mức giảng dạy THCS 2026',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
    {
        id: 5,
        rule_set_version_id: 2,
        rule_set_code: 'RULE_THCS_2026_V1',
        rule_code: 'DEMO_HOMEROOM_THCS',
        rule_type: 'DEMO',
        source_document: 'Quy định giảm trừ chủ nhiệm THCS',
        valid_from: '2026-08-01',
        valid_to: '2027-07-31',
    },
];

const savedDirectory = readMockSection<{
    teachers: Teacher[];
    nextId: number;
    scenario: MockScenario;
    records?: TeacherChildRecordsEnvelope;
}>('directory');
let data = savedDirectory?.teachers ?? structuredClone(fixtureTeachers);
let nextId =
    savedDirectory?.nextId ??
    Math.max(...fixtureTeachers.map((teacher) => teacher.id)) + 1;
let scenario: MockScenario = savedDirectory?.scenario ?? 'normal';
let teacherRecords: TeacherChildRecordsEnvelope = savedDirectory?.records
    ? structuredClone(savedDirectory.records)
    : structuredClone(EMPTY_TEACHER_RECORDS);
let generation = 0;

let activeAuth: StoredMockAuth | null = readMockSection<StoredMockAuth>('auth');

const savedAccounts = readMockSection<StoredAccountsEnvelope>('accounts');
const hasValidSavedAccounts =
    Boolean(savedAccounts?.accounts?.length) &&
    savedAccounts!.accounts.every((entry) =>
        USERNAME_PATTERN.test(entry.account.login_name),
    );
let accountsState: StoredMockAccount[] = hasValidSavedAccounts
    ? structuredClone(savedAccounts!.accounts)
    : createInitialAccounts();
if (!hasValidSavedAccounts) {
    activeAuth = null;
}
let nextAccountId =
    (hasValidSavedAccounts ? savedAccounts?.nextAccountId : undefined) ??
    initialNextAccountId(accountsState);
let nextScopeId =
    (hasValidSavedAccounts ? savedAccounts?.nextScopeId : undefined) ??
    initialNextScopeId(accountsState);

function persistDirectory() {
    writeMockSection('directory', {
        teachers: data,
        nextId,
        scenario,
        records: teacherRecords,
    });
}
function persistAuth(next: StoredMockAuth | null) {
    activeAuth = next;
    writeMockSection('auth', next ?? undefined);
}
function persistAccounts() {
    writeMockSection('accounts', {
        accounts: accountsState,
        nextAccountId,
        nextScopeId,
    } satisfies StoredAccountsEnvelope);
}
function pickDefaultRole(roles: readonly AuthRole[]): AuthRole {
    for (const preferred of ROLE_PRIORITY) {
        if (roles.includes(preferred)) return preferred;
    }
    return roles[0] ?? 'TEACHER';
}
function findStoredAccountEntry(userId: number): StoredMockAccount | undefined {
    return accountsState.find((entry) => entry.account.user_id === userId);
}
function buildSessionResponse(
    account: AuthAccount,
    activeRole: AuthRole,
): AuthAccount {
    const resolvedRole = account.roles.includes(activeRole)
        ? activeRole
        : pickDefaultRole(account.roles);
    return {
        ...structuredClone(account),
        active_role: resolvedRole,
    };
}
function toAdminAccountDto(account: AuthAccount): AdminAccountDto {
    const linkedTeacher =
        account.teacher_id !== null
            ? data.find((teacher) => teacher.id === account.teacher_id)
            : undefined;
    return {
        id: account.user_id,
        school_id: account.school_id,
        teacher_id: account.teacher_id,
        teacher_code: linkedTeacher?.teacher_code ?? null,
        teacher_full_name: linkedTeacher?.full_name ?? null,
        login_name: account.login_name,
        email: account.email,
        email_linked: account.email_linked,
        email_linked_at: account.email_linked_at,
        username_changed: !account.can_change_username,
        username_changed_at: account.username_changed_at,
        display_name: account.display_name,
        status: account.status,
        must_change_password: account.must_change_password,
        password_updated_at: account.password_updated_at,
        roles: structuredClone(account.roles),
        manager_scopes: structuredClone(account.manager_scopes),
    };
}
function requireAdminSession(): AuthAccount {
    const current = mockStore.readActiveSession();
    if (!current.roles.includes('ADMINISTRATOR') || current.school_id <= 0) {
        throw new MockError(
            403,
            'ACCESS_DENIED',
            'Chỉ Quản trị viên thuộc đơn vị trường mới có quyền thao tác tài khoản.',
        );
    }
    return current;
}
function requireManagedAccountEntry(
    adminSchoolId: number,
    id: number,
): StoredMockAccount {
    const entry = findStoredAccountEntry(id);
    if (!entry) {
        throw new MockError(
            404,
            'RESOURCE_NOT_FOUND',
            'Không tìm thấy tài khoản.',
        );
    }
    if (entry.account.school_id !== adminSchoolId) {
        throw new MockError(
            403,
            'ACCESS_DENIED',
            'Không được truy cập tài khoản thuộc trường khác.',
        );
    }
    return entry;
}
function assertSemesterInTeacherSchool(semesterId: number, schoolId: number) {
    const semester = preparationStore.detailSemester(semesterId);
    const year = preparationStore.detailAcademicYear(semester.academic_year_id);
    if (year.school_id !== schoolId) {
        throw new MockError(
            422,
            'DATA_CONSTRAINT',
            'Học kỳ không thuộc trường của giáo viên.',
        );
    }
    return semester;
}
function assertRuleDefinitionExists(ruleDefinitionId: number) {
    if (!MOCK_RULE_DEFINITIONS.some((item) => item.id === ruleDefinitionId)) {
        throw new MockError(
            422,
            'DATA_CONSTRAINT',
            `Không tìm thấy quy tắc #${ruleDefinitionId}.`,
        );
    }
}
function resolveAndValidateScopes(
    adminSchoolId: number,
    inputs: readonly ManagerScopeInput[],
): ManagerScope[] {
    const grades = preparationStore.listGrades({ limit: 100, offset: 0 });
    const academicYears = preparationStore.listAcademicYears({
        school_id: adminSchoolId,
        limit: 100,
        offset: 0,
    });
    const seenPairs = new Set<string>();
    const resolved: ManagerScope[] = [];

    for (const input of inputs) {
        if (
            !Number.isSafeInteger(input.grade_id) ||
            !Number.isSafeInteger(input.academic_year_id) ||
            !ISO_DATE_PATTERN.test(input.valid_from) ||
            !ISO_DATE_PATTERN.test(input.valid_to) ||
            input.valid_from > input.valid_to
        ) {
            throw new MockError(
                422,
                'INVALID_SCOPE',
                'Thông tin phạm vi khối/năm học hoặc ngày hiệu lực không hợp lệ.',
            );
        }
        const grade = grades.find((item) => item.id === input.grade_id);
        const year = academicYears.find(
            (item) => item.id === input.academic_year_id,
        );
        if (!grade || !year) {
            throw new MockError(
                422,
                'INVALID_SCOPE',
                'Khối lớp hoặc năm học không thuộc phạm vi trường của quản trị viên.',
            );
        }
        if (
            input.valid_from < year.starts_on ||
            input.valid_to > year.ends_on
        ) {
            throw new MockError(
                422,
                'INVALID_SCOPE',
                `Ngày hiệu lực phải nằm trong năm học ${year.year_code} (${year.starts_on} – ${year.ends_on}).`,
            );
        }
        const pairKey = `${input.grade_id}:${input.academic_year_id}`;
        if (seenPairs.has(pairKey)) {
            throw new MockError(
                422,
                'INVALID_SCOPE',
                'Không thể cấp trùng cặp khối lớp và năm học.',
            );
        }
        seenPairs.add(pairKey);
        resolved.push({
            id: nextScopeId++,
            grade_id: grade.id,
            grade_code: grade.grade_code,
            grade_name: grade.name,
            academic_year_id: year.id,
            year_code: year.year_code,
            valid_from: input.valid_from,
            valid_to: input.valid_to,
        });
    }
    return resolved;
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
        teacherRecords = structuredClone(EMPTY_TEACHER_RECORDS);
        preparationStore.reset();
        assignmentStore.reset();
        governanceStore.reset();
        accountsState = createInitialAccounts();
        nextAccountId = initialNextAccountId(accountsState);
        nextScopeId = initialNextScopeId(accountsState);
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
    listDepartments(schoolId?: number): Department[] {
        const session = this.readActiveSession();
        const targetSchool =
            schoolId ?? (session.school_id > 0 ? session.school_id : undefined);
        return structuredClone(
            targetSchool
                ? MOCK_DEPARTMENTS.filter(
                      (item) => item.school_id === targetSchool,
                  )
                : MOCK_DEPARTMENTS,
        );
    },
    listRuleDefinitions(ruleSetVersionId?: number): RuleDefinitionOption[] {
        this.readActiveSession();
        return structuredClone(
            ruleSetVersionId
                ? MOCK_RULE_DEFINITIONS.filter(
                      (item) => item.rule_set_version_id === ruleSetVersionId,
                  )
                : MOCK_RULE_DEFINITIONS,
        );
    },
    teacherProfile(id: number, semesterId: number): TeacherProfile {
        const session = this.readActiveSession();
        const canReadDirectory =
            session.roles.includes('ADMINISTRATOR') ||
            session.roles.includes('ACADEMIC_MANAGER');
        if (!canReadDirectory) {
            const isSelfTeacher =
                session.roles.includes('TEACHER') && session.teacher_id === id;
            if (!isSelfTeacher) {
                throw new MockError(
                    403,
                    'ACCESS_DENIED',
                    'Bạn chỉ được xem hồ sơ tổng hợp của chính mình.',
                );
            }
        }
        const teacher = this.detail(id);
        if (teacher.school_id !== session.school_id) {
            throw new MockError(
                403,
                'ACCESS_DENIED',
                'Không được xem hồ sơ giáo viên thuộc trường khác.',
            );
        }
        const semester = preparationStore.detailSemester(semesterId);
        const year = preparationStore.detailAcademicYear(
            semester.academic_year_id,
        );
        const levelId = teacher.school_id === 2 ? 2 : 1;
        const gradeId = teacher.school_id === 2 ? 6 : 10;
        const subjectId = (id % 3) + 1;
        const classesInYear = preparationStore.listClasses({
            academic_year_id: year.id,
            limit: 100,
            offset: 0,
        });
        const classId = classesInYear[0]?.id ?? null;

        const seedKey = `${id}:${semester.id}`;
        if (!teacherRecords.seededPairs.includes(seedKey)) {
            teacherRecords.seededPairs.push(seedKey);
            const isExistingFixtureTeacher = fixtureTeachers.some(
                (item) => item.id === id,
            );
            const seededDeptId = teacher.school_id === 2 ? 4 : 1;
            if (
                isExistingFixtureTeacher &&
                !teacherRecords.employments.some(
                    (e) => e.teacher_id === id && e.semester_id === semester.id,
                )
            ) {
                teacherRecords.employments.push({
                    id: id * 10 + 1,
                    teacher_id: id,
                    department_id: seededDeptId,
                    semester_id: semester.id,
                    employment_status: 'TEACHING',
                    position_code: 'TEACHER',
                    valid_from: semester.starts_on,
                    valid_to: semester.ends_on,
                });
            }
            if (
                isExistingFixtureTeacher &&
                !teacherRecords.qualifications.some((q) => q.teacher_id === id)
            ) {
                teacherRecords.qualifications.push({
                    id: id * 10 + 2,
                    teacher_id: id,
                    subject_id: subjectId,
                    education_level_id: levelId,
                    verification_status: 'VERIFIED',
                    verified_by: 1,
                    verified_at: '2026-08-05T08:00:00Z',
                    evidence_ref: `QD-${teacher.teacher_code}`,
                    valid_from: year.starts_on,
                    valid_to: null,
                });
            }
            if (
                isExistingFixtureTeacher &&
                !teacherRecords.experiences.some((x) => x.teacher_id === id)
            ) {
                teacherRecords.experiences.push({
                    id: id * 10 + 3,
                    teacher_id: id,
                    subject_id: subjectId,
                    grade_id: gradeId,
                    recorded_by: 1,
                    recorded_at: '2026-08-05T08:05:00Z',
                    experience_status: 'HAS_EXPERIENCE',
                    years_of_experience: 4,
                    as_of_date: semester.starts_on,
                    evidence_ref: `HS-${teacher.teacher_code}`,
                    source_import_id: null,
                    verified_by: 1,
                    verified_at: '2026-08-05T08:10:00Z',
                });
            }
            if (
                isExistingFixtureTeacher &&
                !teacherRecords.workload_bases.some(
                    (w) => w.teacher_id === id && w.semester_id === semester.id,
                )
            ) {
                teacherRecords.workload_bases.push({
                    id: id * 10 + 5,
                    teacher_id: id,
                    semester_id: semester.id,
                    education_level_id: levelId,
                    position_code: 'TEACHER',
                    base_periods_per_week: teacher.school_id === 2 ? 19 : 17,
                    unit: 'PERIOD_PER_WEEK',
                    valid_from: semester.starts_on,
                    valid_to: semester.ends_on,
                    profile_ref: `DM-${teacher.teacher_code}`,
                    rule_definition_id: 1,
                    source_import_id: null,
                    verification_status: 'VERIFIED',
                    verified_by: 1,
                    verified_at: '2026-08-05T08:20:00Z',
                });
            }
            if (
                isExistingFixtureTeacher &&
                !teacherRecords.duties.some(
                    (d) => d.teacher_id === id && d.semester_id === semester.id,
                )
            ) {
                teacherRecords.duties.push({
                    id: id * 10 + 6,
                    teacher_id: id,
                    semester_id: semester.id,
                    rule_definition_id: 2,
                    duty_type: 'HOMEROOM',
                    class_id: classId,
                    scope_description: classId
                        ? `Chủ nhiệm lớp #${classId}`
                        : 'Kiêm nhiệm chuyên môn',
                    valid_from: semester.starts_on,
                    valid_to: semester.ends_on,
                    reduction_value: 4,
                    verification_status: 'VERIFIED',
                    payment_status: 'UNPAID',
                    evidence_ref: `NV-${teacher.teacher_code}`,
                    verified_by: 1,
                });
            }
            persistDirectory();
        }

        return {
            teacher,
            semester,
            employments: structuredClone(
                teacherRecords.employments.filter(
                    (item) =>
                        item.teacher_id === id &&
                        item.semester_id === semester.id,
                ),
            ),
            qualifications: structuredClone(
                teacherRecords.qualifications.filter(
                    (item) => item.teacher_id === id,
                ),
            ),
            experiences: structuredClone(
                teacherRecords.experiences.filter(
                    (item) => item.teacher_id === id,
                ),
            ),
            teaching_histories: [
                {
                    id: id * 10 + 4,
                    teacher_id: id,
                    academic_year_id: year.id,
                    semester_id: semester.id,
                    class_id: classId,
                    subject_id: subjectId,
                    taught_from: semester.starts_on,
                    taught_to: semester.ends_on,
                    source_kind: 'EXTERNAL_RECORD',
                    source_import_id: null,
                    source_plan_demand_id: null,
                    evidence_ref: `LS-${teacher.teacher_code}`,
                    verification_status: 'VERIFIED',
                    verified_by: 1,
                    verified_at: '2026-08-05T08:15:00Z',
                    recorded_by: 1,
                    recorded_at: '2026-08-05T08:15:00Z',
                },
            ],
            workload_bases: structuredClone(
                teacherRecords.workload_bases.filter(
                    (item) =>
                        item.teacher_id === id &&
                        item.semester_id === semester.id,
                ),
            ),
            duties: structuredClone(
                teacherRecords.duties.filter(
                    (item) =>
                        item.teacher_id === id &&
                        item.semester_id === semester.id,
                ),
            ),
        };
    },
    saveTeacherRecord<K extends TeacherRecordKind>(
        kind: K,
        payload: TeacherRecordRequestByKind[K],
        id?: number,
    ): TeacherRecordDtoByKind[K] {
        const admin = requireAdminSession();
        const teacher = this.detail(payload.teacher_id);
        if (teacher.school_id !== admin.school_id) {
            throw new MockError(
                403,
                'ACCESS_DENIED',
                'Không được sửa hồ sơ giáo viên thuộc trường khác.',
            );
        }
        const recordId = id ?? teacherRecords.nextRecordId++;
        const nowIso = new Date().toISOString();

        if (kind === 'employment') {
            const input = payload as TeacherEmploymentRequest;
            assertSemesterInTeacherSchool(input.semester_id, teacher.school_id);
            const dept = MOCK_DEPARTMENTS.find(
                (item) =>
                    item.id === input.department_id &&
                    item.school_id === teacher.school_id,
            );
            if (!dept) {
                throw new MockError(
                    422,
                    'DATA_CONSTRAINT',
                    'Tổ bộ môn không thuộc trường của giáo viên.',
                );
            }
            if (input.valid_to && input.valid_from > input.valid_to) {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'Ngày hiệu lực kết thúc phải từ ngày bắt đầu trở đi.',
                );
            }
            const dto: TeacherEmployment = {
                id: recordId,
                teacher_id: input.teacher_id,
                department_id: input.department_id,
                semester_id: input.semester_id,
                employment_status: input.employment_status,
                position_code: input.position_code,
                valid_from: input.valid_from,
                valid_to: input.valid_to,
            };
            if (id === undefined) {
                teacherRecords.employments.push(dto);
            } else {
                const idx = teacherRecords.employments.findIndex(
                    (item) => item.id === id,
                );
                if (idx === -1)
                    throw new MockError(
                        404,
                        'RESOURCE_NOT_FOUND',
                        'Không tìm thấy bản ghi công tác.',
                    );
                teacherRecords.employments[idx] = dto;
            }
            persistDirectory();
            preparationStore.touchSchoolSource(teacher.school_id);
            return structuredClone(dto) as TeacherRecordDtoByKind[K];
        }

        if (kind === 'qualification') {
            const input = payload as TeachingQualificationRequest;
            const dto: TeachingQualification = {
                id: recordId,
                teacher_id: input.teacher_id,
                subject_id: input.subject_id,
                education_level_id: input.education_level_id,
                verification_status: input.verification_status,
                verified_by:
                    input.verification_status === 'VERIFIED'
                        ? admin.user_id
                        : null,
                verified_at:
                    input.verification_status === 'VERIFIED'
                        ? (input.verified_at ?? nowIso)
                        : null,
                evidence_ref: input.evidence_ref,
                valid_from: input.valid_from,
                valid_to: input.valid_to,
            };
            if (id === undefined) {
                teacherRecords.qualifications.push(dto);
            } else {
                const idx = teacherRecords.qualifications.findIndex(
                    (item) => item.id === id,
                );
                if (idx === -1)
                    throw new MockError(
                        404,
                        'RESOURCE_NOT_FOUND',
                        'Không tìm thấy bản ghi chuyên môn.',
                    );
                teacherRecords.qualifications[idx] = dto;
            }
            persistDirectory();
            preparationStore.touchSchoolSource(teacher.school_id);
            return structuredClone(dto) as TeacherRecordDtoByKind[K];
        }

        if (kind === 'experience') {
            const input = payload as TeachingExperienceRequest;
            if (
                input.experience_status === 'UNKNOWN' &&
                input.years_of_experience !== null
            ) {
                throw new MockError(
                    422,
                    'DATA_CONSTRAINT',
                    'Trạng thái UNKNOWN yêu cầu số năm kinh nghiệm để trống.',
                );
            }
            if (
                input.experience_status === 'NO_EXPERIENCE' &&
                (input.years_of_experience !== 0 || !input.evidence_ref?.trim())
            ) {
                throw new MockError(
                    422,
                    'DATA_CONSTRAINT',
                    'Trạng thái NO_EXPERIENCE yêu cầu 0 năm và nguồn xác minh.',
                );
            }
            if (
                input.experience_status === 'HAS_EXPERIENCE' &&
                (input.years_of_experience === null ||
                    input.years_of_experience <= 0 ||
                    input.years_of_experience >= 1000 ||
                    !input.evidence_ref?.trim())
            ) {
                throw new MockError(
                    422,
                    'DATA_CONSTRAINT',
                    'Trạng thái HAS_EXPERIENCE yêu cầu số năm > 0 và nguồn xác minh.',
                );
            }
            const dto: TeachingExperience = {
                id: recordId,
                teacher_id: input.teacher_id,
                subject_id: input.subject_id,
                grade_id: input.grade_id,
                recorded_by: admin.user_id,
                recorded_at: nowIso,
                experience_status: input.experience_status,
                years_of_experience: input.years_of_experience,
                as_of_date: input.as_of_date,
                evidence_ref: input.evidence_ref,
                source_import_id: null,
                verified_by:
                    input.experience_status === 'UNKNOWN'
                        ? null
                        : admin.user_id,
                verified_at:
                    input.experience_status === 'UNKNOWN'
                        ? null
                        : (input.verified_at ?? nowIso),
            };
            if (id === undefined) {
                teacherRecords.experiences.push(dto);
            } else {
                const idx = teacherRecords.experiences.findIndex(
                    (item) => item.id === id,
                );
                if (idx === -1)
                    throw new MockError(
                        404,
                        'RESOURCE_NOT_FOUND',
                        'Không tìm thấy bản ghi kinh nghiệm.',
                    );
                teacherRecords.experiences[idx] = dto;
            }
            persistDirectory();
            preparationStore.touchSchoolSource(teacher.school_id);
            return structuredClone(dto) as TeacherRecordDtoByKind[K];
        }

        if (kind === 'workload_basis') {
            const input = payload as TeacherWorkloadBasisRequest;
            assertSemesterInTeacherSchool(input.semester_id, teacher.school_id);
            if (input.rule_definition_id !== null) {
                assertRuleDefinitionExists(input.rule_definition_id);
            }
            if (input.unit !== 'PERIOD_PER_WEEK') {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'unit phải là PERIOD_PER_WEEK.',
                );
            }
            if (input.valid_to && input.valid_from > input.valid_to) {
                throw new MockError(
                    400,
                    'INVALID_REQUEST',
                    'valid_to phải lớn hơn hoặc bằng valid_from.',
                );
            }
            const dto: TeacherWorkloadBasis = {
                id: recordId,
                teacher_id: input.teacher_id,
                semester_id: input.semester_id,
                education_level_id: input.education_level_id,
                position_code: input.position_code,
                base_periods_per_week: input.base_periods_per_week,
                unit: input.unit,
                valid_from: input.valid_from,
                valid_to: input.valid_to,
                profile_ref: input.profile_ref,
                rule_definition_id: input.rule_definition_id,
                source_import_id: null,
                verification_status: input.verification_status,
                verified_by:
                    input.verification_status === 'VERIFIED'
                        ? admin.user_id
                        : null,
                verified_at:
                    input.verification_status === 'VERIFIED'
                        ? (input.verified_at ?? nowIso)
                        : null,
            };
            if (id === undefined) {
                teacherRecords.workload_bases.push(dto);
            } else {
                const idx = teacherRecords.workload_bases.findIndex(
                    (item) => item.id === id,
                );
                if (idx === -1)
                    throw new MockError(
                        404,
                        'RESOURCE_NOT_FOUND',
                        'Không tìm thấy cơ sở định mức.',
                    );
                teacherRecords.workload_bases[idx] = dto;
            }
            persistDirectory();
            preparationStore.touchSchoolSource(teacher.school_id);
            return structuredClone(dto) as TeacherRecordDtoByKind[K];
        }

        const input = payload as TeacherDutyRequest;
        assertSemesterInTeacherSchool(input.semester_id, teacher.school_id);
        assertRuleDefinitionExists(input.rule_definition_id);
        if (input.valid_to && input.valid_from > input.valid_to) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'valid_to phải lớn hơn hoặc bằng valid_from.',
            );
        }
        if (input.duty_type === 'HOMEROOM' && !input.class_id) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'HOMEROOM duty requires class_id',
            );
        }
        const dto: TeacherDuty = {
            id: recordId,
            teacher_id: input.teacher_id,
            semester_id: input.semester_id,
            rule_definition_id: input.rule_definition_id,
            duty_type: input.duty_type,
            class_id: input.class_id,
            scope_description: input.scope_description,
            valid_from: input.valid_from,
            valid_to: input.valid_to,
            reduction_value: input.reduction_value ?? 0,
            verification_status: input.verification_status,
            payment_status: input.payment_status,
            evidence_ref: input.evidence_ref,
            verified_by:
                input.verification_status === 'VERIFIED' ? admin.user_id : null,
        };
        if (id === undefined) {
            teacherRecords.duties.push(dto);
        } else {
            const idx = teacherRecords.duties.findIndex(
                (item) => item.id === id,
            );
            if (idx === -1)
                throw new MockError(
                    404,
                    'RESOURCE_NOT_FOUND',
                    'Không tìm thấy nhiệm vụ kiêm nhiệm.',
                );
            teacherRecords.duties[idx] = dto;
        }
        persistDirectory();
        preparationStore.touchSchoolSource(teacher.school_id);
        return structuredClone(dto) as TeacherRecordDtoByKind[K];
    },
    deleteTeacherRecord(kind: TeacherRecordKind, id: number) {
        const admin = requireAdminSession();
        const collection =
            kind === 'employment'
                ? teacherRecords.employments
                : kind === 'qualification'
                  ? teacherRecords.qualifications
                  : kind === 'experience'
                    ? teacherRecords.experiences
                    : kind === 'workload_basis'
                      ? teacherRecords.workload_bases
                      : teacherRecords.duties;
        const found = collection.find((item) => item.id === id);
        if (!found) {
            throw new MockError(
                404,
                'RESOURCE_NOT_FOUND',
                'Không tìm thấy bản ghi cần xóa.',
            );
        }
        const teacher = this.detail(found.teacher_id);
        if (teacher.school_id !== admin.school_id) {
            throw new MockError(
                403,
                'ACCESS_DENIED',
                'Không được xóa bản ghi của trường khác.',
            );
        }
        const index = collection.findIndex((item) => item.id === id);
        if (index !== -1) collection.splice(index, 1);
        persistDirectory();
        preparationStore.touchSchoolSource(teacher.school_id);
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
        teacherRecords.employments = teacherRecords.employments.filter(
            (item) => item.teacher_id !== id,
        );
        teacherRecords.qualifications = teacherRecords.qualifications.filter(
            (item) => item.teacher_id !== id,
        );
        teacherRecords.experiences = teacherRecords.experiences.filter(
            (item) => item.teacher_id !== id,
        );
        teacherRecords.workload_bases = teacherRecords.workload_bases.filter(
            (item) => item.teacher_id !== id,
        );
        teacherRecords.duties = teacherRecords.duties.filter(
            (item) => item.teacher_id !== id,
        );
        for (const entry of accountsState) {
            if (entry.account.teacher_id === id) {
                entry.account.teacher_id = null;
            }
        }
        persistAccounts();
        preparationStore.touchSchoolSource();
        persistDirectory();
    },
    listAccounts(): AuthAccount[] {
        return accountsState.map((entry) => structuredClone(entry.account));
    },
    authenticate(login: string, password: string): AuthAccount {
        const normalized = login.trim().toLowerCase();
        if (!normalized || !password) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Nhập tài khoản và mật khẩu để tiếp tục.',
            );
        }
        const entry = accountsState.find(
            (item) =>
                item.account.login_name.toLowerCase() === normalized ||
                (item.account.email &&
                    item.account.email.toLowerCase() === normalized),
        );
        if (!entry || entry.password !== password) {
            throw new MockError(
                401,
                'INVALID_CREDENTIALS',
                'Tên đăng nhập hoặc mật khẩu không đúng.',
            );
        }
        if (entry.account.status === 'LOCKED') {
            throw new MockError(
                403,
                'ACCOUNT_LOCKED',
                'Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.',
            );
        }
        if (entry.account.status !== 'ACTIVE') {
            throw new MockError(
                403,
                'ACCOUNT_DISABLED',
                'Tài khoản chưa được kích hoạt hoặc đã bị vô hiệu hóa.',
            );
        }
        const defaultRole = pickDefaultRole(entry.account.roles);
        persistAuth({
            userId: entry.account.user_id,
            activeRole: defaultRole,
        });
        return buildSessionResponse(entry.account, defaultRole);
    },
    readActiveSession(): AuthAccount {
        if (!activeAuth) {
            throw new MockError(
                401,
                'AUTHENTICATION_REQUIRED',
                'Cần đăng nhập để truy cập tài nguyên này.',
            );
        }
        const entry = findStoredAccountEntry(activeAuth.userId);
        if (!entry || entry.account.status !== 'ACTIVE') {
            persistAuth(null);
            throw new MockError(
                401,
                'AUTHENTICATION_REQUIRED',
                'Tài khoản không còn hoạt động; vui lòng đăng nhập lại.',
            );
        }
        return buildSessionResponse(entry.account, activeAuth.activeRole);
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
    linkEmail(rawEmail: string): AuthAccount {
        const current = this.readActiveSession();
        const entry = findStoredAccountEntry(current.user_id)!;
        const normalized = rawEmail.trim().toLowerCase();
        if (
            !normalized ||
            normalized.length > 255 ||
            !EMAIL_PATTERN.test(normalized)
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Địa chỉ email không hợp lệ.',
            );
        }
        if (entry.account.email_linked) {
            throw new MockError(
                409,
                'EMAIL_ALREADY_LINKED',
                'Tài khoản này đã liên kết email cố định.',
            );
        }
        if (
            accountsState.some(
                (other) =>
                    other.account.user_id !== current.user_id &&
                    (other.account.email?.toLowerCase() === normalized ||
                        other.account.login_name.toLowerCase() === normalized),
            )
        ) {
            throw new MockError(
                409,
                'DUPLICATE_RESOURCE',
                'Email đã được sử dụng bởi tài khoản khác.',
            );
        }
        entry.account.email = normalized;
        entry.account.email_linked = true;
        entry.account.email_linked_at = new Date().toISOString();
        entry.account.can_change_password = true;
        persistAccounts();
        return buildSessionResponse(entry.account, current.active_role);
    },
    changeUsername(rawUsername: string): AuthAccount {
        const current = this.readActiveSession();
        const entry = findStoredAccountEntry(current.user_id)!;
        const normalized = rawUsername.trim().toLowerCase();
        if (
            !normalized ||
            normalized.length < 3 ||
            normalized.length > 100 ||
            !USERNAME_PATTERN.test(normalized)
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Tên đăng nhập mới phải dài 3–100 ký tự và chỉ chứa chữ thường, số, ., _, -.',
            );
        }
        if (!entry.account.can_change_username) {
            throw new MockError(
                409,
                'USERNAME_ALREADY_CHANGED',
                'Mỗi tài khoản chỉ được đổi tên đăng nhập một lần duy nhất.',
            );
        }
        if (normalized === entry.account.login_name.toLowerCase()) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Tên đăng nhập mới phải khác tên đăng nhập hiện tại.',
            );
        }
        if (
            accountsState.some(
                (other) =>
                    other.account.user_id !== current.user_id &&
                    (other.account.login_name.toLowerCase() === normalized ||
                        other.account.email?.toLowerCase() === normalized),
            )
        ) {
            throw new MockError(
                409,
                'DUPLICATE_RESOURCE',
                'Tên đăng nhập đã tồn tại.',
            );
        }
        entry.account.login_name = normalized;
        entry.account.can_change_username = false;
        entry.account.username_changed_at = new Date().toISOString();
        persistAccounts();
        return buildSessionResponse(entry.account, current.active_role);
    },
    changePassword(currentPassword: string, newPassword: string): AuthAccount {
        const current = this.readActiveSession();
        const entry = findStoredAccountEntry(current.user_id)!;
        if (!entry.account.email_linked) {
            throw new MockError(
                422,
                'EMAIL_LINK_REQUIRED',
                'Cần liên kết email cá nhân trước khi đổi mật khẩu.',
            );
        }
        if (!currentPassword || entry.password !== currentPassword) {
            throw new MockError(
                400,
                'INVALID_CURRENT_PASSWORD',
                'Mật khẩu hiện tại không đúng.',
            );
        }
        if (
            !newPassword ||
            !newPassword.trim() ||
            newPassword.length < 8 ||
            newPassword.length > 128 ||
            newPassword === currentPassword
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Mật khẩu mới phải dài 8–128 ký tự và khác mật khẩu hiện tại.',
            );
        }
        entry.password = newPassword;
        entry.account.must_change_password = false;
        entry.account.password_updated_at = new Date().toISOString();
        persistAccounts();
        return buildSessionResponse(entry.account, current.active_role);
    },
    listAdminAccounts(filters: {
        q?: string;
        role_code?: AuthRole;
        status?: AccountStatus;
    }): AdminAccountDto[] {
        const admin = requireAdminSession();
        const normalizedQ = filters.q?.trim().toLocaleLowerCase('vi');
        return accountsState
            .filter((entry) => entry.account.school_id === admin.school_id)
            .filter((entry) => {
                if (
                    filters.role_code &&
                    !entry.account.roles.includes(filters.role_code)
                ) {
                    return false;
                }
                if (filters.status && entry.account.status !== filters.status) {
                    return false;
                }
                if (normalizedQ) {
                    const haystack =
                        `${entry.account.display_name} ${entry.account.login_name} ${entry.account.email ?? ''}`.toLocaleLowerCase(
                            'vi',
                        );
                    if (!haystack.includes(normalizedQ)) return false;
                }
                return true;
            })
            .sort((a, b) => a.account.user_id - b.account.user_id)
            .map((entry) => toAdminAccountDto(entry.account));
    },
    detailAdminAccount(id: number): AdminAccountDto {
        const admin = requireAdminSession();
        const entry = requireManagedAccountEntry(admin.school_id, id);
        return toAdminAccountDto(entry.account);
    },
    createAdminAccount(input: CreateAdminAccountRequest): AdminAccountDto {
        const admin = requireAdminSession();
        const loginName = input.login_name.trim().toLowerCase();
        const displayName = input.display_name.trim();
        if (
            !loginName ||
            loginName.length < 3 ||
            loginName.length > 100 ||
            !USERNAME_PATTERN.test(loginName) ||
            !displayName ||
            displayName.length > 150 ||
            !input.initial_password ||
            !input.initial_password.trim() ||
            input.initial_password.length < 8 ||
            input.initial_password.length > 128 ||
            !Array.isArray(input.roles) ||
            input.roles.length === 0
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Thông tin tạo tài khoản chưa đầy đủ hoặc không hợp lệ.',
            );
        }
        const uniqueRoles = Array.from(new Set(input.roles));
        if (
            accountsState.some(
                (entry) =>
                    entry.account.login_name.toLowerCase() === loginName ||
                    entry.account.email?.toLowerCase() === loginName,
            )
        ) {
            throw new MockError(
                409,
                'DUPLICATE_RESOURCE',
                'Tên đăng nhập đã tồn tại trong hệ thống.',
            );
        }
        const teacherId = input.teacher_id ?? null;
        if (teacherId !== null) {
            const teacher = data.find(
                (item) =>
                    item.id === teacherId && item.school_id === admin.school_id,
            );
            if (!teacher) {
                throw new MockError(
                    422,
                    'INVALID_TEACHER',
                    'Giáo viên không tồn tại hoặc không thuộc trường hiện tại.',
                );
            }
            if (
                accountsState.some(
                    (entry) => entry.account.teacher_id === teacherId,
                )
            ) {
                throw new MockError(
                    409,
                    'DUPLICATE_RESOURCE',
                    'Hồ sơ giáo viên này đã được liên kết với tài khoản khác.',
                );
            }
        }
        const resolvedScopes = input.manager_scopes?.length
            ? resolveAndValidateScopes(admin.school_id, input.manager_scopes)
            : [];

        const createdAccount: AuthAccount = {
            user_id: nextAccountId++,
            school_id: admin.school_id,
            teacher_id: teacherId,
            login_name: loginName,
            email: null,
            email_linked: false,
            email_linked_at: null,
            can_change_username: true,
            username_changed_at: null,
            can_change_password: false,
            display_name: displayName,
            status: 'ACTIVE',
            must_change_password: input.must_change_password ?? true,
            password_updated_at: null,
            roles: uniqueRoles,
            active_role: pickDefaultRole(uniqueRoles),
            manager_scopes: resolvedScopes,
        };
        accountsState.push({
            account: createdAccount,
            password: input.initial_password,
        });
        persistAccounts();
        return toAdminAccountDto(createdAccount);
    },
    updateAdminAccountRoles(id: number, roles: AuthRole[]): AdminAccountDto {
        const admin = requireAdminSession();
        const entry = requireManagedAccountEntry(admin.school_id, id);
        const uniqueRoles = Array.from(new Set(roles));
        if (uniqueRoles.length === 0) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Tài khoản phải có ít nhất một vai trò.',
            );
        }
        if (id === admin.user_id && !uniqueRoles.includes('ADMINISTRATOR')) {
            throw new MockError(
                409,
                'SELF_ADMIN_ROLE_REQUIRED',
                'Quản trị viên không thể tự gỡ vai trò ADMINISTRATOR của chính mình.',
            );
        }
        entry.account.roles = uniqueRoles;
        if (!uniqueRoles.includes(entry.account.active_role)) {
            entry.account.active_role = pickDefaultRole(uniqueRoles);
        }
        persistAccounts();
        return toAdminAccountDto(entry.account);
    },
    updateAdminAccountScopes(
        id: number,
        scopes: readonly ManagerScopeInput[],
    ): AdminAccountDto {
        const admin = requireAdminSession();
        const entry = requireManagedAccountEntry(admin.school_id, id);
        entry.account.manager_scopes = resolveAndValidateScopes(
            admin.school_id,
            scopes,
        );
        persistAccounts();
        return toAdminAccountDto(entry.account);
    },
    updateAdminAccountStatus(
        id: number,
        status: AccountStatus,
    ): AdminAccountDto {
        const admin = requireAdminSession();
        const entry = requireManagedAccountEntry(admin.school_id, id);
        if (id === admin.user_id && status !== 'ACTIVE') {
            throw new MockError(
                409,
                'SELF_STATUS_CHANGE_FORBIDDEN',
                'Quản trị viên không thể tự khóa hoặc vô hiệu hóa chính mình.',
            );
        }
        entry.account.status = status;
        persistAccounts();
        return toAdminAccountDto(entry.account);
    },
    resetAdminAccountPassword(
        id: number,
        newPassword: string,
        mustChangePassword = true,
    ): AdminAccountDto {
        const admin = requireAdminSession();
        const entry = requireManagedAccountEntry(admin.school_id, id);
        if (
            !newPassword ||
            !newPassword.trim() ||
            newPassword.length < 8 ||
            newPassword.length > 128
        ) {
            throw new MockError(
                400,
                'INVALID_REQUEST',
                'Mật khẩu mới phải dài từ 8 đến 128 ký tự.',
            );
        }
        entry.password = newPassword;
        entry.account.must_change_password = mustChangePassword;
        entry.account.password_updated_at = new Date().toISOString();
        persistAccounts();
        return toAdminAccountDto(entry.account);
    },
    logoutSession() {
        persistAuth(null);
    },
};
