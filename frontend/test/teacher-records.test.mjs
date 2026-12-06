import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test, { after, before, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    formatTeacherRecordError,
    validateDutyForm,
    validateEmploymentForm,
    validateExperienceForm,
    validateQualificationForm,
    validateWorkloadBasisForm,
} from '../src/features/teachers/record-model.ts';
import { DEMO_LOGIN_PASSWORD } from '../src/mocks/fixtures/accounts.ts';
import { mockServer } from '../src/mocks/node.ts';
import { mockStore } from '../src/mocks/store.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(testDir, '..');
const base = 'http://tass.test/api';

before(() => mockServer.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
    mockStore.reset();
    mockServer.resetHandlers();
});
after(() => {
    mockStore.reset();
    mockServer.close();
});

async function loginAs(login) {
    const csrfRes = await fetch(`${base}/auth/csrf`);
    assert.equal(csrfRes.status, 200);
    const { token } = await csrfRes.json();
    const res = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': token,
        },
        body: JSON.stringify({ login, password: DEMO_LOGIN_PASSWORD }),
    });
    assert.equal(res.status, 200);
    return token;
}

test('teacher child record modules never import src/mocks or lucide-react', () => {
    for (const rel of [
        'src/features/teachers/record-model.ts',
        'src/pages/teachers/teacher-record-dialog.tsx',
        'src/features/teachers/teacher-profile-sections.tsx',
    ]) {
        const source = readFileSync(resolve(frontendDir, rel), 'utf8');
        assert.equal(
            source.includes('mocks/'),
            false,
            `${rel} must not import mocks`,
        );
        assert.equal(
            source.includes('lucide-react'),
            false,
            `${rel} must not import lucide-react`,
        );
    }
});

test('validators enforce backend contracts for all 5 teacher child record types', () => {
    const badEmp = validateEmploymentForm({
        teacherId: 1,
        departmentId: '',
        semesterId: 1,
        employmentStatus: 'TEACHING',
        positionCode: ' ',
        validFrom: '2026-09-01',
        validTo: '2026-08-01',
    });
    assert.equal(badEmp.valid, false);
    if (!badEmp.valid) {
        assert.ok(badEmp.errors.department_id);
        assert.ok(badEmp.errors.position_code);
        assert.ok(badEmp.errors.valid_to);
    }

    const goodQual = validateQualificationForm(
        {
            teacherId: 1,
            subjectId: 2,
            educationLevelId: 1,
            verificationStatus: 'VERIFIED',
            evidenceRef: 'QD-01',
            validFrom: '2026-08-01',
            validTo: '',
        },
        '2026-08-01T09:00:00Z',
    );
    assert.equal(goodQual.valid, true);
    if (goodQual.valid) {
        assert.equal(goodQual.payload.verified_at, '2026-08-01T09:00:00Z');
        assert.equal(goodQual.payload.valid_to, null);
    }

    const unknownExp = validateExperienceForm({
        teacherId: 1,
        subjectId: 2,
        gradeId: 10,
        experienceStatus: 'UNKNOWN',
        yearsOfExperience: '5',
        asOfDate: '2026-08-01',
        evidenceRef: '',
    });
    assert.equal(unknownExp.valid, true);
    if (unknownExp.valid) {
        assert.equal(unknownExp.payload.years_of_experience, null);
        assert.equal(unknownExp.payload.verified_at, null);
    }

    const badExp = validateExperienceForm({
        teacherId: 1,
        subjectId: 2,
        gradeId: 10,
        experienceStatus: 'HAS_EXPERIENCE',
        yearsOfExperience: '0',
        asOfDate: '2026-08-01',
        evidenceRef: '',
    });
    assert.equal(badExp.valid, false);
    if (!badExp.valid) {
        assert.ok(badExp.errors.years_of_experience);
        assert.ok(badExp.errors.evidence_ref);
    }

    const badBasis = validateWorkloadBasisForm({
        teacherId: 1,
        semesterId: 1,
        educationLevelId: 1,
        positionCode: 'TEACHER',
        basePeriodsPerWeek: '0',
        validFrom: '2026-08-01',
        validTo: '',
        profileRef: '',
        ruleDefinitionId: '',
        verificationStatus: 'VERIFIED',
    });
    assert.equal(badBasis.valid, false);
    if (!badBasis.valid) {
        assert.ok(badBasis.errors.base_periods_per_week);
        assert.ok(badBasis.errors.valid_to);
        assert.ok(badBasis.errors.profile_ref);
    }

    const badDuty = validateDutyForm({
        teacherId: 1,
        semesterId: 1,
        ruleDefinitionId: 2,
        dutyType: 'HOMEROOM',
        classId: '',
        scopeDescription: 'Chủ nhiệm lớp 10A1',
        validFrom: '2026-08-01',
        validTo: '',
        reductionValue: '4.123',
        verificationStatus: 'VERIFIED',
        paymentStatus: 'UNPAID',
        evidenceRef: '',
    });
    assert.equal(badDuty.valid, false);
    if (!badDuty.valid) {
        assert.ok(badDuty.errors.class_id);
        assert.ok(badDuty.errors.reduction_value);
    }

    assert.match(
        formatTeacherRecordError({ code: 'DUPLICATE_RESOURCE' }),
        /trùng|chồng lấn/i,
    );
});

test('MSW CRUD for all 5 teacher child tables mutates GET /api/teachers/:id/profile cleanly', async () => {
    const token = await loginAs('quantri.anhoa');
    const headers = {
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': token,
    };

    const deptRes = await fetch(`${base}/departments?school_id=1`);
    assert.equal(deptRes.status, 200);
    const depts = await deptRes.json();
    assert.ok(depts.length > 0);

    const ruleRes = await fetch(`${base}/rule-definitions`);
    assert.equal(ruleRes.status, 200);
    const rules = await ruleRes.json();
    assert.ok(rules.length > 0);

    const thcsRuleRes = await fetch(
        `${base}/rule-definitions?rule_set_version_id=2`,
    );
    assert.equal(thcsRuleRes.status, 200);
    const thcsRules = await thcsRuleRes.json();
    assert.ok(
        thcsRules.length > 0 &&
            thcsRules.every((rule) => rule.rule_set_version_id === 2),
    );

    const crossDept = await fetch(`${base}/teacher-employments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            teacher_id: 101,
            department_id: 4,
            semester_id: 1,
            employment_status: 'TEACHING',
            position_code: 'TEACHER',
            valid_from: '2026-09-01',
            valid_to: '2026-10-01',
        }),
    });
    assert.equal(crossDept.status, 422);

    const cases = [
        [
            'teacher-employments',
            'employments',
            {
                teacher_id: 101,
                department_id: depts[0].id,
                semester_id: 1,
                employment_status: 'ON_LEAVE',
                position_code: 'TEACHER',
                valid_from: '2026-09-01',
                valid_to: '2026-10-01',
            },
            {
                teacher_id: 101,
                department_id: depts[0].id,
                semester_id: 1,
                employment_status: 'TEACHING',
                position_code: 'LEAD_TEACHER',
                valid_from: '2026-09-01',
                valid_to: '2026-10-01',
            },
            (row) => assert.equal(row.position_code, 'LEAD_TEACHER'),
        ],
        [
            'teaching-qualifications',
            'qualifications',
            {
                teacher_id: 101,
                subject_id: 2,
                education_level_id: 1,
                verification_status: 'PENDING',
                verified_at: null,
                evidence_ref: 'QD-NEW',
                valid_from: '2026-08-01',
                valid_to: null,
            },
            {
                teacher_id: 101,
                subject_id: 2,
                education_level_id: 1,
                verification_status: 'VERIFIED',
                verified_at: '2026-08-10T09:00:00Z',
                evidence_ref: 'QD-UPDATED',
                valid_from: '2026-08-01',
                valid_to: null,
            },
            (row) => assert.equal(row.evidence_ref, 'QD-UPDATED'),
        ],
        [
            'teaching-experiences',
            'experiences',
            {
                teacher_id: 101,
                subject_id: 2,
                grade_id: 10,
                experience_status: 'NO_EXPERIENCE',
                years_of_experience: 0,
                as_of_date: '2026-08-01',
                evidence_ref: 'EXP-1',
                verified_at: '2026-08-01T08:00:00Z',
            },
            {
                teacher_id: 101,
                subject_id: 2,
                grade_id: 10,
                experience_status: 'HAS_EXPERIENCE',
                years_of_experience: 5,
                as_of_date: '2026-08-01',
                evidence_ref: 'EXP-2',
                verified_at: '2026-08-01T08:00:00Z',
            },
            (row) => assert.equal(row.years_of_experience, 5),
        ],
        [
            'teacher-workload-bases',
            'workload_bases',
            {
                teacher_id: 101,
                semester_id: 1,
                education_level_id: 1,
                position_code: 'TEACHER',
                base_periods_per_week: 17,
                unit: 'PERIOD_PER_WEEK',
                valid_from: '2026-09-01',
                valid_to: '2026-10-31',
                profile_ref: 'DM-NEW',
                rule_definition_id: rules[0].id,
                verification_status: 'VERIFIED',
                verified_at: '2026-08-01T08:00:00Z',
            },
            {
                teacher_id: 101,
                semester_id: 1,
                education_level_id: 1,
                position_code: 'TEACHER',
                base_periods_per_week: 15,
                unit: 'PERIOD_PER_WEEK',
                valid_from: '2026-09-01',
                valid_to: '2026-10-31',
                profile_ref: 'DM-UPDATED',
                rule_definition_id: rules[0].id,
                verification_status: 'VERIFIED',
                verified_at: '2026-08-01T08:00:00Z',
            },
            (row) => assert.equal(row.base_periods_per_week, 15),
        ],
        [
            'teacher-duties',
            'duties',
            {
                teacher_id: 101,
                semester_id: 1,
                rule_definition_id: rules[0].id,
                duty_type: 'TO_TRUONG',
                class_id: null,
                scope_description: 'Tổ trưởng Toán',
                valid_from: '2026-08-01',
                valid_to: '2026-12-31',
                reduction_value: 3,
                verification_status: 'VERIFIED',
                payment_status: 'DEMO_CONFIRMED',
                evidence_ref: 'DUTY-1',
            },
            {
                teacher_id: 101,
                semester_id: 1,
                rule_definition_id: rules[0].id,
                duty_type: 'TO_TRUONG',
                class_id: null,
                scope_description: 'Tổ trưởng Toán - Tin',
                valid_from: '2026-08-01',
                valid_to: '2026-12-31',
                reduction_value: 4,
                verification_status: 'VERIFIED',
                payment_status: 'DEMO_CONFIRMED',
                evidence_ref: 'DUTY-2',
            },
            (row) => assert.equal(row.reduction_value, 4),
        ],
    ];

    for (const [
        endpoint,
        profileField,
        createBody,
        updateBody,
        verifyUpdate,
    ] of cases) {
        const createRes = await fetch(`${base}/${endpoint}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(createBody),
        });
        assert.equal(createRes.status, 201, `POST ${endpoint} should succeed`);
        const created = await createRes.json();

        const updateRes = await fetch(`${base}/${endpoint}/${created.id}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(updateBody),
        });
        assert.equal(updateRes.status, 200, `PUT ${endpoint} should succeed`);

        const profileRes = await fetch(
            `${base}/teachers/101/profile?semester_id=1`,
        );
        assert.equal(profileRes.status, 200);
        const profile = await profileRes.json();
        const found = profile[profileField].find((r) => r.id === created.id);
        assert.ok(
            found,
            `${profileField} should contain created/updated record`,
        );
        verifyUpdate(found);

        const deleteRes = await fetch(`${base}/${endpoint}/${created.id}`, {
            method: 'DELETE',
            headers: { 'X-XSRF-TOKEN': token },
        });
        assert.equal(
            deleteRes.status,
            204,
            `DELETE ${endpoint} should succeed`,
        );

        const afterRes = await fetch(
            `${base}/teachers/101/profile?semester_id=1`,
        );
        const afterProfile = await afterRes.json();
        assert.equal(
            afterProfile[profileField].some((r) => r.id === created.id),
            false,
            `${profileField} should remove deleted record`,
        );
    }
});
