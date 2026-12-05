import { useId, useState, type FormEvent } from 'react';
import type {
    EducationLevel,
    Grade,
    SchoolClass,
    Semester,
    Subject,
} from '@/features/catalogs/types';
import {
    useDeleteTeacherRecordMutation,
    useSaveTeacherRecordMutation,
} from '@/features/teachers/queries';
import {
    DUTY_PAYMENT_OPTIONS,
    EMPLOYMENT_STATUS_OPTIONS,
    EXPERIENCE_STATUS_OPTIONS,
    formatTeacherRecordError,
    QUALIFICATION_STATUS_OPTIONS,
    TEACHER_RECORD_META,
    type TeacherRecordFieldErrors,
    validateDutyForm,
    validateEmploymentForm,
    validateExperienceForm,
    validateQualificationForm,
    validateWorkloadBasisForm,
    WORKLOAD_VERIFICATION_OPTIONS,
} from '@/features/teachers/record-model';
import type {
    Department,
    RuleDefinitionOption,
    Teacher,
    TeacherEmploymentStatus,
    TeacherRecordKind,
    TeacherRecordTarget,
    TeachingExperienceStatus,
    TeachingQualificationStatus,
    WorkloadVerificationStatus,
} from '@/features/teachers/types';
import { DatePicker } from '@/shared/ui/date-picker';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import { Select } from '@/shared/ui/select';
import styles from './teachers-page.module.css';

const POSITION_OPTIONS = [
    { value: 'TEACHER', label: 'Giáo viên' },
    { value: 'DEPARTMENT_HEAD', label: 'Tổ trưởng chuyên môn' },
] as const;

function semesterYearLabel(semester: Semester) {
    const startYear = semester.starts_on.slice(0, 4);
    const endYear = semester.ends_on.slice(0, 4);
    return startYear === endYear ? startYear : `${startYear}–${endYear}`;
}

export type TeacherRecordModalState =
    | { mode: 'create'; kind: TeacherRecordKind }
    | { mode: 'edit'; target: TeacherRecordTarget };

export interface TeacherRecordDialogProps {
    state: TeacherRecordModalState | null;
    teacher: Teacher | null;
    selectedSemester: Semester | null;
    semesters: Semester[];
    departments: Department[];
    subjects: Subject[];
    grades: Grade[];
    educationLevels: EducationLevel[];
    classes: SchoolClass[];
    ruleDefinitions: RuleDefinitionOption[];
    onClose: () => void;
    onSaved: (kind: TeacherRecordKind, mode: 'create' | 'edit') => void;
}

export function TeacherRecordDialog({
    state,
    teacher,
    selectedSemester,
    semesters,
    departments,
    subjects,
    grades,
    educationLevels,
    classes,
    ruleDefinitions,
    onClose,
    onSaved,
}: TeacherRecordDialogProps) {
    const saveMutation = useSaveTeacherRecordMutation();
    const kind = state
        ? state.mode === 'create'
            ? state.kind
            : state.target.kind
        : null;
    const meta = kind ? TEACHER_RECORD_META[kind] : null;
    const itemId = state?.mode === 'edit' ? state.target.item.id : 'new';
    const formKey =
        state && teacher
            ? `${state.mode}-${kind}-${itemId}-${teacher.id}-${selectedSemester?.id ?? 'none'}`
            : 'closed';

    return (
        <Dialog
            open={state !== null && teacher !== null}
            busy={saveMutation.isPending}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !saveMutation.isPending) onClose();
            }}
            title={
                state && meta
                    ? state.mode === 'create'
                        ? meta.createTitle
                        : meta.editTitle
                    : ''
            }
            description={
                teacher
                    ? `${teacher.full_name} (${teacher.teacher_code})`
                    : undefined
            }
        >
            {state && teacher ? (
                <TeacherRecordFormBody
                    key={formKey}
                    state={state}
                    teacher={teacher}
                    selectedSemester={selectedSemester}
                    semesters={semesters}
                    departments={departments}
                    subjects={subjects}
                    grades={grades}
                    educationLevels={educationLevels}
                    classes={classes}
                    ruleDefinitions={ruleDefinitions}
                    saveMutation={saveMutation}
                    onClose={onClose}
                    onSaved={onSaved}
                />
            ) : null}
        </Dialog>
    );
}

function TeacherRecordFormBody({
    state,
    teacher,
    selectedSemester,
    semesters,
    departments,
    subjects,
    grades,
    educationLevels,
    classes,
    ruleDefinitions,
    saveMutation,
    onClose,
    onSaved,
}: {
    state: TeacherRecordModalState;
    teacher: Teacher;
    selectedSemester: Semester | null;
    semesters: Semester[];
    departments: Department[];
    subjects: Subject[];
    grades: Grade[];
    educationLevels: EducationLevel[];
    classes: SchoolClass[];
    ruleDefinitions: RuleDefinitionOption[];
    saveMutation: ReturnType<typeof useSaveTeacherRecordMutation>;
    onClose: () => void;
    onSaved: (kind: TeacherRecordKind, mode: 'create' | 'edit') => void;
}) {
    const kind = state.mode === 'create' ? state.kind : state.target.kind;
    const editTarget = state.mode === 'edit' ? state.target : null;
    const defaultStart =
        selectedSemester?.starts_on ?? semesters[0]?.starts_on ?? '2026-08-01';
    const defaultEnd =
        selectedSemester?.ends_on ?? semesters[0]?.ends_on ?? '2026-12-31';
    const defaultSemesterId = selectedSemester?.id ?? semesters[0]?.id ?? '';

    const f1 = useId();
    const f2 = useId();
    const f3 = useId();
    const f4 = useId();
    const f5 = useId();
    const f6 = useId();
    const f7 = useId();

    const [departmentId, setDepartmentId] = useState<number | ''>(() =>
        editTarget?.kind === 'employment'
            ? (editTarget.item.department_id ?? '')
            : (departments[0]?.id ?? ''),
    );
    const [semesterId, setSemesterId] = useState<number | ''>(() => {
        if (editTarget?.kind === 'employment')
            return editTarget.item.semester_id;
        if (editTarget?.kind === 'workload_basis')
            return editTarget.item.semester_id;
        if (editTarget?.kind === 'duty') return editTarget.item.semester_id;
        return defaultSemesterId;
    });
    const [employmentStatus, setEmploymentStatus] =
        useState<TeacherEmploymentStatus>(() =>
            editTarget?.kind === 'employment'
                ? (editTarget.item.employment_status as TeacherEmploymentStatus)
                : 'TEACHING',
        );
    const [positionCode, setPositionCode] = useState(() => {
        if (editTarget?.kind === 'employment')
            return editTarget.item.position_code ?? 'TEACHER';
        if (editTarget?.kind === 'workload_basis')
            return editTarget.item.position_code ?? 'TEACHER';
        return 'TEACHER';
    });
    const [subjectId, setSubjectId] = useState<number | ''>(() => {
        if (editTarget?.kind === 'qualification')
            return editTarget.item.subject_id;
        if (editTarget?.kind === 'experience')
            return editTarget.item.subject_id;
        return subjects[0]?.id ?? '';
    });
    const [educationLevelId, setEducationLevelId] = useState<number | ''>(
        () => {
            if (editTarget?.kind === 'qualification')
                return editTarget.item.education_level_id;
            if (editTarget?.kind === 'workload_basis')
                return editTarget.item.education_level_id;
            return educationLevels[0]?.id ?? '';
        },
    );
    const [gradeId, setGradeId] = useState<number | ''>(() =>
        editTarget?.kind === 'experience'
            ? editTarget.item.grade_id
            : (grades[0]?.id ?? ''),
    );
    const [qualificationStatus, setQualificationStatus] =
        useState<TeachingQualificationStatus>(() =>
            editTarget?.kind === 'qualification'
                ? (editTarget.item
                      .verification_status as TeachingQualificationStatus)
                : 'VERIFIED',
        );
    const [experienceStatus, setExperienceStatus] =
        useState<TeachingExperienceStatus>(() =>
            editTarget?.kind === 'experience'
                ? (editTarget.item
                      .experience_status as TeachingExperienceStatus)
                : 'HAS_EXPERIENCE',
        );
    const [yearsOfExperience, setYearsOfExperience] = useState(() =>
        editTarget?.kind === 'experience' &&
        editTarget.item.years_of_experience !== null
            ? String(editTarget.item.years_of_experience)
            : '1',
    );
    const [asOfDate, setAsOfDate] = useState(() =>
        editTarget?.kind === 'experience' && editTarget.item.as_of_date
            ? editTarget.item.as_of_date
            : defaultStart,
    );
    const [evidenceRef, setEvidenceRef] = useState(() => {
        if (editTarget?.kind === 'qualification')
            return editTarget.item.evidence_ref ?? '';
        if (editTarget?.kind === 'experience')
            return editTarget.item.evidence_ref ?? '';
        if (editTarget?.kind === 'duty')
            return editTarget.item.evidence_ref ?? '';
        return '';
    });
    const [basePeriodsPerWeek, setBasePeriodsPerWeek] = useState(() =>
        editTarget?.kind === 'workload_basis'
            ? String(editTarget.item.base_periods_per_week)
            : '17',
    );
    const [profileRef, setProfileRef] = useState(() =>
        editTarget?.kind === 'workload_basis'
            ? (editTarget.item.profile_ref ?? '')
            : `${teacher.teacher_code.toLowerCase()}:workload-basis`,
    );
    const [ruleDefinitionId, setRuleDefinitionId] = useState<number | ''>(
        () => {
            if (editTarget?.kind === 'workload_basis')
                return editTarget.item.rule_definition_id ?? '';
            if (editTarget?.kind === 'duty')
                return editTarget.item.rule_definition_id ?? '';
            return ruleDefinitions[0]?.id ?? '';
        },
    );
    const [verificationStatus, setVerificationStatus] =
        useState<WorkloadVerificationStatus>(() => {
            if (editTarget?.kind === 'workload_basis')
                return editTarget.item
                    .verification_status as WorkloadVerificationStatus;
            if (editTarget?.kind === 'duty')
                return editTarget.item
                    .verification_status as WorkloadVerificationStatus;
            return 'VERIFIED';
        });
    const [dutyType, setDutyType] = useState(() =>
        editTarget?.kind === 'duty' ? editTarget.item.duty_type : 'HOMEROOM',
    );
    const [classId, setClassId] = useState<number | ''>(() =>
        editTarget?.kind === 'duty'
            ? (editTarget.item.class_id ?? '')
            : (classes[0]?.id ?? ''),
    );
    const [scopeDescription, setScopeDescription] = useState(() =>
        editTarget?.kind === 'duty'
            ? (editTarget.item.scope_description ?? '')
            : '',
    );
    const [reductionValue, setReductionValue] = useState(() =>
        editTarget?.kind === 'duty'
            ? String(editTarget.item.reduction_value)
            : '4',
    );
    const [paymentStatus, setPaymentStatus] = useState(() =>
        editTarget?.kind === 'duty'
            ? (editTarget.item.payment_status ?? 'DEMO_CONFIRMED')
            : 'DEMO_CONFIRMED',
    );
    const [validFrom, setValidFrom] = useState(() => {
        if (editTarget?.kind === 'employment')
            return editTarget.item.valid_from;
        if (editTarget?.kind === 'qualification')
            return editTarget.item.valid_from;
        if (editTarget?.kind === 'workload_basis')
            return editTarget.item.valid_from;
        if (editTarget?.kind === 'duty') return editTarget.item.valid_from;
        return defaultStart;
    });
    const [validTo, setValidTo] = useState(() => {
        if (editTarget?.kind === 'employment')
            return editTarget.item.valid_to ?? '';
        if (editTarget?.kind === 'qualification')
            return editTarget.item.valid_to ?? '';
        if (editTarget?.kind === 'workload_basis')
            return editTarget.item.valid_to ?? defaultEnd;
        if (editTarget?.kind === 'duty') return editTarget.item.valid_to ?? '';
        return defaultEnd;
    });

    const [fieldErrors, setFieldErrors] = useState<TeacherRecordFieldErrors>(
        {},
    );
    const [serverError, setServerError] = useState('');
    const busy = saveMutation.isPending;

    function clearError(field: string) {
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
        setServerError('');
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        setServerError('');

        let result:
            | { valid: false; errors: TeacherRecordFieldErrors }
            | {
                  valid: true;
                  payload: Parameters<
                      typeof saveMutation.mutateAsync
                  >[0]['payload'];
              };

        if (kind === 'employment') {
            result = validateEmploymentForm({
                teacherId: teacher.id,
                departmentId,
                semesterId,
                employmentStatus,
                positionCode,
                validFrom,
                validTo,
            });
        } else if (kind === 'qualification') {
            result = validateQualificationForm({
                teacherId: teacher.id,
                subjectId,
                educationLevelId,
                verificationStatus: qualificationStatus,
                evidenceRef,
                validFrom,
                validTo,
                existingVerifiedAt:
                    editTarget?.kind === 'qualification'
                        ? editTarget.item.verified_at
                        : null,
            });
        } else if (kind === 'experience') {
            result = validateExperienceForm({
                teacherId: teacher.id,
                subjectId,
                gradeId,
                experienceStatus,
                yearsOfExperience,
                asOfDate,
                evidenceRef,
                existingVerifiedAt:
                    editTarget?.kind === 'experience'
                        ? editTarget.item.verified_at
                        : null,
            });
        } else if (kind === 'workload_basis') {
            result = validateWorkloadBasisForm({
                teacherId: teacher.id,
                semesterId,
                educationLevelId,
                positionCode,
                basePeriodsPerWeek,
                validFrom,
                validTo,
                profileRef,
                ruleDefinitionId,
                verificationStatus,
                existingVerifiedAt:
                    editTarget?.kind === 'workload_basis'
                        ? editTarget.item.verified_at
                        : null,
            });
        } else {
            result = validateDutyForm({
                teacherId: teacher.id,
                semesterId,
                ruleDefinitionId,
                dutyType,
                classId,
                scopeDescription,
                validFrom,
                validTo,
                reductionValue,
                verificationStatus,
                paymentStatus,
                evidenceRef,
            });
        }

        if (!result.valid) {
            setFieldErrors(result.errors);
            return;
        }

        setFieldErrors({});
        try {
            await saveMutation.mutateAsync({
                kind,
                id: editTarget?.item.id,
                payload: result.payload,
            });
            onSaved(kind, state.mode);
        } catch (error) {
            setServerError(formatTeacherRecordError(error));
        }
    }

    const renderSemesterSelect = (fieldId: string) => (
        <div className={styles.field}>
            <label htmlFor={fieldId}>
                Học kỳ <span className={styles.requiredMark}>*</span>
            </label>
            <Select
                id={fieldId}
                value={semesterId === '' ? '' : String(semesterId)}
                disabled={busy}
                aria-invalid={Boolean(fieldErrors.semester_id)}
                onChange={(e) => {
                    setSemesterId(e.target.value ? Number(e.target.value) : '');
                    clearError('semester_id');
                }}
            >
                <option value="">Chọn học kỳ</option>
                {semesters.map((item) => (
                    <option key={item.id} value={item.id}>
                        Học kỳ {item.semester_no} ({semesterYearLabel(item)})
                    </option>
                ))}
            </Select>
            {fieldErrors.semester_id ? (
                <span className={styles.fieldError} role="alert">
                    {fieldErrors.semester_id}
                </span>
            ) : null}
        </div>
    );

    const renderValidRange = (requireEnd: boolean) => (
        <>
            <div className={styles.field}>
                <label>
                    Hiệu lực từ <span className={styles.requiredMark}>*</span>
                </label>
                <DatePicker
                    name="valid_from"
                    label="Hiệu lực từ"
                    value={validFrom}
                    onChange={(next) => {
                        setValidFrom(next);
                        clearError('valid_from');
                    }}
                />
                {fieldErrors.valid_from ? (
                    <span className={styles.fieldError} role="alert">
                        {fieldErrors.valid_from}
                    </span>
                ) : null}
            </div>
            <div className={styles.field}>
                <label>
                    Đến ngày{' '}
                    {requireEnd ? (
                        <span className={styles.requiredMark}>*</span>
                    ) : null}
                </label>
                <DatePicker
                    name="valid_to"
                    label="Đến ngày"
                    value={validTo}
                    onChange={(next) => {
                        setValidTo(next);
                        clearError('valid_to');
                    }}
                />
                {fieldErrors.valid_to ? (
                    <span className={styles.fieldError} role="alert">
                        {fieldErrors.valid_to}
                    </span>
                ) : null}
            </div>
        </>
    );

    return (
        <form
            className={styles.mvpForm}
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
        >
            {kind === 'employment' ? (
                <>
                    <div className={styles.field}>
                        <label htmlFor={f1}>
                            Tổ chuyên môn{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f1}
                            value={
                                departmentId === '' ? '' : String(departmentId)
                            }
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.department_id)}
                            onChange={(e) => {
                                setDepartmentId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('department_id');
                            }}
                        >
                            <option value="">Chọn tổ chuyên môn</option>
                            {departments.map((dept) => (
                                <option key={dept.id} value={dept.id}>
                                    {dept.name} ({dept.department_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.department_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.department_id}
                            </span>
                        ) : null}
                    </div>
                    {renderSemesterSelect(f2)}
                    <div className={styles.field}>
                        <label htmlFor={f3}>
                            Trạng thái công tác{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f3}
                            value={employmentStatus}
                            disabled={busy}
                            onChange={(e) => {
                                setEmploymentStatus(
                                    e.target.value as TeacherEmploymentStatus,
                                );
                                clearError('employment_status');
                            }}
                        >
                            {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f4}>
                            Vị trí công tác{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f4}
                            value={positionCode}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.position_code)}
                            onChange={(e) => {
                                setPositionCode(e.target.value);
                                clearError('position_code');
                            }}
                        >
                            {!POSITION_OPTIONS.some(
                                (option) => option.value === positionCode,
                            ) ? (
                                <option value={positionCode}>
                                    Vị trí hiện tại
                                </option>
                            ) : null}
                            {POSITION_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.position_code ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.position_code}
                            </span>
                        ) : null}
                    </div>
                    {renderValidRange(false)}
                </>
            ) : null}

            {kind === 'qualification' ? (
                <>
                    <div className={styles.field}>
                        <label htmlFor={f1}>
                            Môn học{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f1}
                            value={subjectId === '' ? '' : String(subjectId)}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.subject_id)}
                            onChange={(e) => {
                                setSubjectId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('subject_id');
                            }}
                        >
                            <option value="">Chọn môn học</option>
                            {subjects.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                    {sub.name} ({sub.subject_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.subject_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.subject_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f2}>
                            Cấp học{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f2}
                            value={
                                educationLevelId === ''
                                    ? ''
                                    : String(educationLevelId)
                            }
                            disabled={busy}
                            aria-invalid={Boolean(
                                fieldErrors.education_level_id,
                            )}
                            onChange={(e) => {
                                setEducationLevelId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('education_level_id');
                            }}
                        >
                            <option value="">Chọn cấp học</option>
                            {educationLevels.map((lvl) => (
                                <option key={lvl.id} value={lvl.id}>
                                    {lvl.name} ({lvl.level_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.education_level_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.education_level_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f3}>
                            Xác minh chuyên môn{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f3}
                            value={qualificationStatus}
                            disabled={busy}
                            onChange={(e) => {
                                setQualificationStatus(
                                    e.target
                                        .value as TeachingQualificationStatus,
                                );
                                clearError('verification_status');
                            }}
                        >
                            {QUALIFICATION_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f4}>Mã minh chứng / bằng cấp</label>
                        <input
                            id={f4}
                            type="text"
                            placeholder="Ví dụ: cert:toan:01"
                            value={evidenceRef}
                            disabled={busy}
                            onChange={(e) => {
                                setEvidenceRef(e.target.value);
                                clearError('evidence_ref');
                            }}
                        />
                    </div>
                    {renderValidRange(false)}
                </>
            ) : null}

            {kind === 'experience' ? (
                <>
                    <div className={styles.field}>
                        <label htmlFor={f1}>
                            Môn học{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f1}
                            value={subjectId === '' ? '' : String(subjectId)}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.subject_id)}
                            onChange={(e) => {
                                setSubjectId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('subject_id');
                            }}
                        >
                            <option value="">Chọn môn học</option>
                            {subjects.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                    {sub.name} ({sub.subject_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.subject_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.subject_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f2}>
                            Khối lớp{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f2}
                            value={gradeId === '' ? '' : String(gradeId)}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.grade_id)}
                            onChange={(e) => {
                                setGradeId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('grade_id');
                            }}
                        >
                            <option value="">Chọn khối lớp</option>
                            {grades.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name} ({g.grade_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.grade_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.grade_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f3}>
                            Trạng thái kinh nghiệm{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f3}
                            value={experienceStatus}
                            disabled={busy}
                            onChange={(e) => {
                                const next = e.target
                                    .value as TeachingExperienceStatus;
                                setExperienceStatus(next);
                                if (next === 'NO_EXPERIENCE')
                                    setYearsOfExperience('0');
                                else if (next === 'UNKNOWN')
                                    setYearsOfExperience('');
                                else if (
                                    !yearsOfExperience ||
                                    yearsOfExperience === '0'
                                ) {
                                    setYearsOfExperience('1');
                                }
                                clearError('years_of_experience');
                                clearError('evidence_ref');
                            }}
                        >
                            {EXPERIENCE_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f4}>
                            Số năm kinh nghiệm
                            {experienceStatus === 'HAS_EXPERIENCE' ? (
                                <span className={styles.requiredMark}> *</span>
                            ) : null}
                        </label>
                        <input
                            id={f4}
                            type="number"
                            step="0.5"
                            min={
                                experienceStatus === 'HAS_EXPERIENCE' ? 0.5 : 0
                            }
                            max={999}
                            value={
                                experienceStatus === 'UNKNOWN'
                                    ? ''
                                    : yearsOfExperience
                            }
                            disabled={
                                busy || experienceStatus !== 'HAS_EXPERIENCE'
                            }
                            aria-invalid={Boolean(
                                fieldErrors.years_of_experience,
                            )}
                            onChange={(e) => {
                                setYearsOfExperience(e.target.value);
                                clearError('years_of_experience');
                            }}
                        />
                        {fieldErrors.years_of_experience ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.years_of_experience}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label>
                            Tính đến ngày{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <DatePicker
                            name="as_of_date"
                            label="Tính đến ngày"
                            value={asOfDate}
                            onChange={(next) => {
                                setAsOfDate(next);
                                clearError('as_of_date');
                            }}
                        />
                        {fieldErrors.as_of_date ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.as_of_date}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f5}>
                            Mã minh chứng
                            {experienceStatus !== 'UNKNOWN' ? (
                                <span className={styles.requiredMark}> *</span>
                            ) : null}
                        </label>
                        <input
                            id={f5}
                            type="text"
                            placeholder="Ví dụ: exp:toan:10:01"
                            value={evidenceRef}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.evidence_ref)}
                            onChange={(e) => {
                                setEvidenceRef(e.target.value);
                                clearError('evidence_ref');
                            }}
                        />
                        {fieldErrors.evidence_ref ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.evidence_ref}
                            </span>
                        ) : null}
                    </div>
                </>
            ) : null}

            {kind === 'workload_basis' ? (
                <>
                    {renderSemesterSelect(f1)}
                    <div className={styles.field}>
                        <label htmlFor={f2}>
                            Cấp học{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f2}
                            value={
                                educationLevelId === ''
                                    ? ''
                                    : String(educationLevelId)
                            }
                            disabled={busy}
                            aria-invalid={Boolean(
                                fieldErrors.education_level_id,
                            )}
                            onChange={(e) => {
                                setEducationLevelId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('education_level_id');
                            }}
                        >
                            <option value="">Chọn cấp học</option>
                            {educationLevels.map((lvl) => (
                                <option key={lvl.id} value={lvl.id}>
                                    {lvl.name} ({lvl.level_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.education_level_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.education_level_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f3}>
                            Định mức tuần (tiết/tuần){' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <input
                            id={f3}
                            type="number"
                            step="0.5"
                            min="0.5"
                            max="999.99"
                            value={basePeriodsPerWeek}
                            disabled={busy}
                            aria-invalid={Boolean(
                                fieldErrors.base_periods_per_week,
                            )}
                            onChange={(e) => {
                                setBasePeriodsPerWeek(e.target.value);
                                clearError('base_periods_per_week');
                            }}
                        />
                        {fieldErrors.base_periods_per_week ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.base_periods_per_week}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f4}>
                            Vị trí công tác{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f4}
                            value={positionCode}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.position_code)}
                            onChange={(e) => {
                                setPositionCode(e.target.value);
                                clearError('position_code');
                            }}
                        >
                            {!POSITION_OPTIONS.some(
                                (option) => option.value === positionCode,
                            ) ? (
                                <option value={positionCode}>
                                    Vị trí hiện tại
                                </option>
                            ) : null}
                            {POSITION_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.position_code ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.position_code}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f5}>Quy tắc định mức (nếu gắn)</label>
                        <Select
                            id={f5}
                            value={
                                ruleDefinitionId === ''
                                    ? ''
                                    : String(ruleDefinitionId)
                            }
                            disabled={busy}
                            onChange={(e) => {
                                setRuleDefinitionId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('rule_definition_id');
                            }}
                        >
                            <option value="">Không gắn quy tắc cụ thể</option>
                            {ruleDefinitions.map((rd) => (
                                <option key={rd.id} value={rd.id}>
                                    {rd.rule_code} ({rd.rule_set_code})
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f6}>
                            Xác minh định mức{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f6}
                            value={verificationStatus}
                            disabled={busy}
                            onChange={(e) => {
                                setVerificationStatus(
                                    e.target
                                        .value as WorkloadVerificationStatus,
                                );
                                clearError('verification_status');
                            }}
                        >
                            {WORKLOAD_VERIFICATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={`${styles.field} ${styles.full}`}>
                        <label htmlFor={f7}>
                            Mã hồ sơ / quyết định định mức{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <input
                            id={f7}
                            type="text"
                            value={profileRef}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.profile_ref)}
                            onChange={(e) => {
                                setProfileRef(e.target.value);
                                clearError('profile_ref');
                            }}
                        />
                        {fieldErrors.profile_ref ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.profile_ref}
                            </span>
                        ) : null}
                    </div>
                    {renderValidRange(true)}
                </>
            ) : null}

            {kind === 'duty' ? (
                <>
                    {renderSemesterSelect(f1)}
                    <div className={styles.field}>
                        <label htmlFor={f2}>
                            Quy tắc áp dụng{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f2}
                            value={
                                ruleDefinitionId === ''
                                    ? ''
                                    : String(ruleDefinitionId)
                            }
                            disabled={busy}
                            aria-invalid={Boolean(
                                fieldErrors.rule_definition_id,
                            )}
                            onChange={(e) => {
                                setRuleDefinitionId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('rule_definition_id');
                            }}
                        >
                            <option value="">Chọn quy tắc</option>
                            {ruleDefinitions.map((rd) => (
                                <option key={rd.id} value={rd.id}>
                                    {rd.rule_code} ({rd.rule_set_code})
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.rule_definition_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.rule_definition_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f3}>
                            Loại kiêm nhiệm{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <input
                            id={f3}
                            type="text"
                            maxLength={60}
                            placeholder="Ví dụ: HOMEROOM"
                            value={dutyType}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.duty_type)}
                            onChange={(e) => {
                                setDutyType(e.target.value);
                                clearError('duty_type');
                                clearError('class_id');
                            }}
                        />
                        {fieldErrors.duty_type ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.duty_type}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f4}>
                            Lớp phụ trách
                            {dutyType.trim() === 'HOMEROOM' ? (
                                <span className={styles.requiredMark}> *</span>
                            ) : null}
                        </label>
                        <Select
                            id={f4}
                            value={classId === '' ? '' : String(classId)}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.class_id)}
                            onChange={(e) => {
                                setClassId(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                );
                                clearError('class_id');
                            }}
                        >
                            <option value="">Toàn khối / không gắn lớp</option>
                            {classes.map((cls) => (
                                <option key={cls.id} value={cls.id}>
                                    {cls.class_code}
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.class_id ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.class_id}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f5}>Số tiết giảm / tuần</label>
                        <input
                            id={f5}
                            type="number"
                            step="0.5"
                            min="0"
                            max="999.99"
                            value={reductionValue}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.reduction_value)}
                            onChange={(e) => {
                                setReductionValue(e.target.value);
                                clearError('reduction_value');
                            }}
                        />
                        {fieldErrors.reduction_value ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.reduction_value}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f6}>
                            Xác minh &amp; chi trả{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f6}
                            value={verificationStatus}
                            disabled={busy}
                            onChange={(e) => {
                                setVerificationStatus(
                                    e.target
                                        .value as WorkloadVerificationStatus,
                                );
                                clearError('verification_status');
                            }}
                        >
                            {WORKLOAD_VERIFICATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={f7}>
                            Trạng thái chi trả{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <Select
                            id={f7}
                            value={paymentStatus}
                            disabled={busy}
                            aria-invalid={Boolean(fieldErrors.payment_status)}
                            onChange={(e) => {
                                setPaymentStatus(e.target.value);
                                clearError('payment_status');
                            }}
                        >
                            {DUTY_PAYMENT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </Select>
                        {fieldErrors.payment_status ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.payment_status}
                            </span>
                        ) : null}
                    </div>
                    <div className={styles.field}>
                        <label>Mã minh chứng (nếu có)</label>
                        <input
                            type="text"
                            placeholder="Ví dụ: duty:homeroom:10a1"
                            value={evidenceRef}
                            disabled={busy}
                            onChange={(e) => setEvidenceRef(e.target.value)}
                        />
                    </div>
                    <div className={`${styles.field} ${styles.full}`}>
                        <label>
                            Mô tả phạm vi kiêm nhiệm{' '}
                            <span className={styles.requiredMark}>*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="Ví dụ: Chủ nhiệm lớp 10A1"
                            value={scopeDescription}
                            disabled={busy}
                            aria-invalid={Boolean(
                                fieldErrors.scope_description,
                            )}
                            onChange={(e) => {
                                setScopeDescription(e.target.value);
                                clearError('scope_description');
                            }}
                        />
                        {fieldErrors.scope_description ? (
                            <span className={styles.fieldError} role="alert">
                                {fieldErrors.scope_description}
                            </span>
                        ) : null}
                    </div>
                    {renderValidRange(false)}
                </>
            ) : null}

            {serverError ? (
                <div className={styles.mvpError} role="alert">
                    <Icon name="warning" />
                    <span>{serverError}</span>
                </div>
            ) : null}

            <div className={styles.formActions}>
                <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={onClose}
                >
                    Hủy
                </button>
                <button type="submit" className="btn primary" disabled={busy}>
                    {busy ? 'Đang lưu…' : 'Lưu bản ghi'}
                </button>
            </div>
        </form>
    );
}

export function TeacherRecordDeleteDialog({
    target,
    teacher,
    onClose,
    onDeleted,
}: {
    target: TeacherRecordTarget | null;
    teacher: Teacher | null;
    onClose: () => void;
    onDeleted: (kind: TeacherRecordKind) => void;
}) {
    const deleteMutation = useDeleteTeacherRecordMutation();
    const [serverError, setServerError] = useState('');
    const meta = target ? TEACHER_RECORD_META[target.kind] : null;
    const busy = deleteMutation.isPending;

    async function handleConfirm() {
        if (!target || busy) return;
        setServerError('');
        try {
            await deleteMutation.mutateAsync({
                kind: target.kind,
                id: target.item.id,
            });
            onDeleted(target.kind);
        } catch (error) {
            setServerError(formatTeacherRecordError(error));
        }
    }

    return (
        <Dialog
            open={target !== null}
            busy={busy}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !busy) {
                    setServerError('');
                    onClose();
                }
            }}
            title={meta ? meta.deleteTitle : 'Xóa bản ghi'}
            description={
                teacher && meta
                    ? `Xóa bản ghi thuộc mục “${meta.label}” của ${teacher.full_name} (${teacher.teacher_code}).`
                    : undefined
            }
        >
            <div className={styles.mvpForm}>
                {serverError ? (
                    <div className={styles.mvpError} role="alert">
                        <Icon name="warning" />
                        <span>{serverError}</span>
                    </div>
                ) : null}
                <div className={styles.formActions}>
                    <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        data-dialog-autofocus
                        onClick={() => {
                            setServerError('');
                            onClose();
                        }}
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void handleConfirm()}
                    >
                        {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
                    </button>
                </div>
            </div>
        </Dialog>
    );
}
