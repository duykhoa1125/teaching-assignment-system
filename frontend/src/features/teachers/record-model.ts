import { formatTeacherApiError } from './model.ts';
import type {
    TeacherDutyPaymentStatus,
    TeacherDutyRequest,
    TeacherEmploymentRequest,
    TeacherEmploymentStatus,
    TeacherRecordKind,
    TeacherWorkloadBasisRequest,
    TeachingExperienceRequest,
    TeachingExperienceStatus,
    TeachingQualificationRequest,
    TeachingQualificationStatus,
    WorkloadVerificationStatus,
} from './types.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_DECIMAL_RE = /^\d+(?:\.\d{1,2})?$/;

export const TEACHER_RECORD_META: Record<
    TeacherRecordKind,
    {
        label: string;
        createTitle: string;
        editTitle: string;
        deleteTitle: string;
    }
> = {
    employment: {
        label: 'Công tác & vị trí',
        createTitle: 'Thêm bản ghi công tác',
        editTitle: 'Cập nhật bản ghi công tác',
        deleteTitle: 'Xóa bản ghi công tác',
    },
    qualification: {
        label: 'Chuyên môn giảng dạy',
        createTitle: 'Thêm chuyên môn giảng dạy',
        editTitle: 'Cập nhật chuyên môn giảng dạy',
        deleteTitle: 'Xóa chuyên môn giảng dạy',
    },
    experience: {
        label: 'Kinh nghiệm theo khối',
        createTitle: 'Thêm kinh nghiệm theo khối',
        editTitle: 'Cập nhật kinh nghiệm theo khối',
        deleteTitle: 'Xóa kinh nghiệm theo khối',
    },
    workload_basis: {
        label: 'Cơ sở định mức tải',
        createTitle: 'Thêm cơ sở định mức tải',
        editTitle: 'Cập nhật cơ sở định mức tải',
        deleteTitle: 'Xóa cơ sở định mức tải',
    },
    duty: {
        label: 'Nhiệm vụ kiêm nhiệm & giảm trừ',
        createTitle: 'Thêm nhiệm vụ kiêm nhiệm',
        editTitle: 'Cập nhật nhiệm vụ kiêm nhiệm',
        deleteTitle: 'Xóa nhiệm vụ kiêm nhiệm',
    },
};

export const EMPLOYMENT_STATUS_OPTIONS: readonly {
    value: TeacherEmploymentStatus;
    label: string;
}[] = [
    { value: 'TEACHING', label: 'Đang giảng dạy (TEACHING)' },
    { value: 'ON_LEAVE', label: 'Nghỉ phép / thai sản (ON_LEAVE)' },
    { value: 'INACTIVE', label: 'Ngưng công tác (INACTIVE)' },
];

export const QUALIFICATION_STATUS_OPTIONS: readonly {
    value: TeachingQualificationStatus;
    label: string;
}[] = [
    { value: 'VERIFIED', label: 'Đã xác nhận (VERIFIED)' },
    { value: 'PENDING', label: 'Chờ xác nhận (PENDING)' },
    { value: 'INACTIVE', label: 'Ngưng hiệu lực (INACTIVE)' },
];

export const EXPERIENCE_STATUS_OPTIONS: readonly {
    value: TeachingExperienceStatus;
    label: string;
}[] = [
    { value: 'HAS_EXPERIENCE', label: 'Đã có kinh nghiệm (HAS_EXPERIENCE)' },
    { value: 'NO_EXPERIENCE', label: 'Chưa có kinh nghiệm (NO_EXPERIENCE)' },
    { value: 'UNKNOWN', label: 'Chưa rõ (UNKNOWN)' },
];

export const WORKLOAD_VERIFICATION_OPTIONS: readonly {
    value: WorkloadVerificationStatus;
    label: string;
}[] = [
    { value: 'VERIFIED', label: 'Đã xác nhận (VERIFIED)' },
    { value: 'PENDING', label: 'Chờ xác nhận (PENDING)' },
    { value: 'REJECTED', label: 'Từ chối (REJECTED)' },
];

export const DUTY_PAYMENT_OPTIONS: readonly {
    value: TeacherDutyPaymentStatus;
    label: string;
}[] = [
    { value: 'UNPAID', label: 'Chưa chi trả (UNPAID)' },
    { value: 'PAID', label: 'Đã chi trả (PAID)' },
    { value: 'DEMO_CONFIRMED', label: 'Xác nhận định mức (DEMO_CONFIRMED)' },
];

export type TeacherRecordFieldErrors = Record<string, string>;

export type ValidationResult<T> =
    | { valid: true; payload: T }
    | { valid: false; errors: TeacherRecordFieldErrors };

function parsePositiveId(value: number | ''): number | null {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        ? value
        : null;
}

function isIsoDate(value: string): boolean {
    return ISO_DATE_RE.test(value.trim());
}

function parsePeriodNumber(
    raw: string,
    { allowZero }: { allowZero: boolean },
): number | null {
    const trimmed = raw.trim();
    if (!trimmed || !PERIOD_DECIMAL_RE.test(trimmed)) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed > 999.99) return null;
    if (!allowZero && parsed <= 0) return null;
    if (allowZero && parsed < 0) return null;
    return parsed;
}

export type EmploymentFormDraft = {
    teacherId: number;
    departmentId: number | '';
    semesterId: number | '';
    employmentStatus: TeacherEmploymentStatus;
    positionCode: string;
    validFrom: string;
    validTo: string;
};

export function validateEmploymentForm(
    draft: EmploymentFormDraft,
): ValidationResult<TeacherEmploymentRequest> {
    const errors: TeacherRecordFieldErrors = {};
    const departmentId = parsePositiveId(draft.departmentId);
    const semesterId = parsePositiveId(draft.semesterId);
    const positionCode = draft.positionCode.trim();
    const validFrom = draft.validFrom.trim();
    const validTo = draft.validTo.trim();

    if (!departmentId) errors.department_id = 'Vui lòng chọn tổ chuyên môn.';
    if (!semesterId) errors.semester_id = 'Vui lòng chọn học kỳ.';
    if (!positionCode) errors.position_code = 'Vui lòng nhập mã vị trí.';
    else if (positionCode.length > 50)
        errors.position_code = 'Mã vị trí tối đa 50 ký tự.';

    if (!isIsoDate(validFrom))
        errors.valid_from = 'Chọn ngày bắt đầu hợp lệ (YYYY-MM-DD).';
    if (validTo && !isIsoDate(validTo)) {
        errors.valid_to = 'Chọn ngày kết thúc hợp lệ (YYYY-MM-DD).';
    } else if (isIsoDate(validFrom) && validTo && validTo < validFrom) {
        errors.valid_to = 'Ngày kết thúc không được trước ngày bắt đầu.';
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        payload: {
            teacher_id: draft.teacherId,
            department_id: departmentId!,
            semester_id: semesterId!,
            employment_status: draft.employmentStatus,
            position_code: positionCode,
            valid_from: validFrom,
            valid_to: validTo || null,
        },
    };
}

export type QualificationFormDraft = {
    teacherId: number;
    subjectId: number | '';
    educationLevelId: number | '';
    verificationStatus: TeachingQualificationStatus;
    evidenceRef: string;
    validFrom: string;
    validTo: string;
    existingVerifiedAt?: string | null;
};

export function validateQualificationForm(
    draft: QualificationFormDraft,
    nowIso = new Date().toISOString(),
): ValidationResult<TeachingQualificationRequest> {
    const errors: TeacherRecordFieldErrors = {};
    const subjectId = parsePositiveId(draft.subjectId);
    const educationLevelId = parsePositiveId(draft.educationLevelId);
    const evidenceRef = draft.evidenceRef.trim();
    const validFrom = draft.validFrom.trim();
    const validTo = draft.validTo.trim();

    if (!subjectId) errors.subject_id = 'Vui lòng chọn môn học.';
    if (!educationLevelId) errors.education_level_id = 'Vui lòng chọn cấp học.';
    if (!isIsoDate(validFrom))
        errors.valid_from = 'Chọn ngày bắt đầu hợp lệ (YYYY-MM-DD).';
    if (validTo && !isIsoDate(validTo)) {
        errors.valid_to = 'Chọn ngày kết thúc hợp lệ (YYYY-MM-DD).';
    } else if (isIsoDate(validFrom) && validTo && validTo < validFrom) {
        errors.valid_to = 'Ngày kết thúc không được trước ngày bắt đầu.';
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        payload: {
            teacher_id: draft.teacherId,
            subject_id: subjectId!,
            education_level_id: educationLevelId!,
            verification_status: draft.verificationStatus,
            verified_at:
                draft.verificationStatus === 'VERIFIED'
                    ? (draft.existingVerifiedAt ?? nowIso)
                    : null,
            evidence_ref: evidenceRef || null,
            valid_from: validFrom,
            valid_to: validTo || null,
        },
    };
}

export type ExperienceFormDraft = {
    teacherId: number;
    subjectId: number | '';
    gradeId: number | '';
    experienceStatus: TeachingExperienceStatus;
    yearsOfExperience: string;
    asOfDate: string;
    evidenceRef: string;
    existingVerifiedAt?: string | null;
};

export function validateExperienceForm(
    draft: ExperienceFormDraft,
    nowIso = new Date().toISOString(),
): ValidationResult<TeachingExperienceRequest> {
    const errors: TeacherRecordFieldErrors = {};
    const subjectId = parsePositiveId(draft.subjectId);
    const gradeId = parsePositiveId(draft.gradeId);
    const asOfDate = draft.asOfDate.trim();
    const evidenceRef = draft.evidenceRef.trim();

    if (!subjectId) errors.subject_id = 'Vui lòng chọn môn học.';
    if (!gradeId) errors.grade_id = 'Vui lòng chọn khối lớp.';
    if (!isIsoDate(asOfDate))
        errors.as_of_date = 'Chọn ngày tính kinh nghiệm (YYYY-MM-DD).';

    let normalizedYears: number | null = null;
    if (draft.experienceStatus === 'UNKNOWN') {
        normalizedYears = null;
    } else if (draft.experienceStatus === 'NO_EXPERIENCE') {
        normalizedYears = 0;
        if (!evidenceRef) {
            errors.evidence_ref =
                'Cần nhập mã minh chứng khi xác nhận chưa có kinh nghiệm.';
        }
    } else {
        const raw = draft.yearsOfExperience.trim();
        const parsed = Number(raw);
        if (!raw || !Number.isFinite(parsed) || parsed <= 0 || parsed >= 1000) {
            errors.years_of_experience =
                'Nhập số năm kinh nghiệm > 0 và < 1000.';
        } else {
            normalizedYears = parsed;
        }
        if (!evidenceRef) {
            errors.evidence_ref =
                'Cần nhập mã minh chứng khi xác nhận đã có kinh nghiệm.';
        }
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        payload: {
            teacher_id: draft.teacherId,
            subject_id: subjectId!,
            grade_id: gradeId!,
            experience_status: draft.experienceStatus,
            years_of_experience: normalizedYears,
            as_of_date: asOfDate,
            evidence_ref: evidenceRef || null,
            verified_at:
                draft.experienceStatus === 'UNKNOWN'
                    ? null
                    : (draft.existingVerifiedAt ?? nowIso),
        },
    };
}

export type WorkloadBasisFormDraft = {
    teacherId: number;
    semesterId: number | '';
    educationLevelId: number | '';
    positionCode: string;
    basePeriodsPerWeek: string;
    validFrom: string;
    validTo: string;
    profileRef: string;
    ruleDefinitionId: number | '';
    verificationStatus: WorkloadVerificationStatus;
    existingVerifiedAt?: string | null;
};

export function validateWorkloadBasisForm(
    draft: WorkloadBasisFormDraft,
    nowIso = new Date().toISOString(),
): ValidationResult<TeacherWorkloadBasisRequest> {
    const errors: TeacherRecordFieldErrors = {};
    const semesterId = parsePositiveId(draft.semesterId);
    const educationLevelId = parsePositiveId(draft.educationLevelId);
    const ruleDefinitionId = parsePositiveId(draft.ruleDefinitionId);
    const positionCode = draft.positionCode.trim();
    const profileRef = draft.profileRef.trim();
    const validFrom = draft.validFrom.trim();
    const validTo = draft.validTo.trim();
    const basePeriods = parsePeriodNumber(draft.basePeriodsPerWeek, {
        allowZero: false,
    });

    if (!semesterId) errors.semester_id = 'Vui lòng chọn học kỳ.';
    if (!educationLevelId) errors.education_level_id = 'Vui lòng chọn cấp học.';
    if (!positionCode) errors.position_code = 'Vui lòng nhập mã vị trí.';
    else if (positionCode.length > 50)
        errors.position_code = 'Mã vị trí tối đa 50 ký tự.';

    if (basePeriods === null) {
        errors.base_periods_per_week =
            'Định mức tuần phải > 0 và ≤ 999.99 (tối đa 2 số lẻ).';
    }
    if (!profileRef) {
        errors.profile_ref = 'Vui lòng nhập mã hồ sơ / quyết định định mức.';
    }
    if (!isIsoDate(validFrom))
        errors.valid_from = 'Chọn ngày bắt đầu hợp lệ (YYYY-MM-DD).';
    if (!isIsoDate(validTo)) {
        errors.valid_to = 'Vui lòng chọn ngày kết thúc (bắt buộc).';
    } else if (isIsoDate(validFrom) && validTo < validFrom) {
        errors.valid_to = 'Ngày kết thúc không được trước ngày bắt đầu.';
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        payload: {
            teacher_id: draft.teacherId,
            semester_id: semesterId!,
            education_level_id: educationLevelId!,
            position_code: positionCode,
            base_periods_per_week: basePeriods!,
            unit: 'PERIOD_PER_WEEK',
            valid_from: validFrom,
            valid_to: validTo,
            profile_ref: profileRef,
            rule_definition_id: ruleDefinitionId,
            verification_status: draft.verificationStatus,
            verified_at:
                draft.verificationStatus === 'VERIFIED'
                    ? (draft.existingVerifiedAt ?? nowIso)
                    : null,
        },
    };
}

export type DutyFormDraft = {
    teacherId: number;
    semesterId: number | '';
    ruleDefinitionId: number | '';
    dutyType: string;
    classId: number | '';
    scopeDescription: string;
    validFrom: string;
    validTo: string;
    reductionValue: string;
    verificationStatus: WorkloadVerificationStatus;
    paymentStatus: string;
    evidenceRef: string;
};

export function validateDutyForm(
    draft: DutyFormDraft,
): ValidationResult<TeacherDutyRequest> {
    const errors: TeacherRecordFieldErrors = {};
    const semesterId = parsePositiveId(draft.semesterId);
    const ruleDefinitionId = parsePositiveId(draft.ruleDefinitionId);
    const classId = parsePositiveId(draft.classId);
    const dutyType = draft.dutyType.trim();
    const scopeDescription = draft.scopeDescription.trim();
    const validFrom = draft.validFrom.trim();
    const validTo = draft.validTo.trim();
    const paymentStatus = draft.paymentStatus.trim();
    const evidenceRef = draft.evidenceRef.trim();

    if (!semesterId) errors.semester_id = 'Vui lòng chọn học kỳ.';
    if (!ruleDefinitionId)
        errors.rule_definition_id = 'Vui lòng chọn quy tắc áp dụng.';
    if (!dutyType) errors.duty_type = 'Vui lòng nhập loại kiêm nhiệm.';
    else if (dutyType.length > 60)
        errors.duty_type = 'Loại kiêm nhiệm tối đa 60 ký tự.';

    if (dutyType === 'HOMEROOM' && !classId) {
        errors.class_id = 'Nhiệm vụ chủ nhiệm (HOMEROOM) bắt buộc chọn lớp.';
    }
    if (!scopeDescription) {
        errors.scope_description = 'Vui lòng nhập mô tả phạm vi kiêm nhiệm.';
    }
    if (!isIsoDate(validFrom))
        errors.valid_from = 'Chọn ngày bắt đầu hợp lệ (YYYY-MM-DD).';
    if (validTo && !isIsoDate(validTo)) {
        errors.valid_to = 'Chọn ngày kết thúc hợp lệ (YYYY-MM-DD).';
    } else if (isIsoDate(validFrom) && validTo && validTo < validFrom) {
        errors.valid_to = 'Ngày kết thúc không được trước ngày bắt đầu.';
    }

    let normalizedReduction: number | null = null;
    if (draft.reductionValue.trim() !== '') {
        const parsed = parsePeriodNumber(draft.reductionValue, {
            allowZero: true,
        });
        if (parsed === null) {
            errors.reduction_value =
                'Số tiết giảm phải từ 0 đến 999.99 (tối đa 2 số lẻ).';
        } else {
            normalizedReduction = parsed;
        }
    }

    if (!paymentStatus) {
        errors.payment_status = 'Vui lòng chọn trạng thái chi trả.';
    } else if (paymentStatus.length > 40) {
        errors.payment_status = 'Trạng thái chi trả tối đa 40 ký tự.';
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        payload: {
            teacher_id: draft.teacherId,
            semester_id: semesterId!,
            rule_definition_id: ruleDefinitionId!,
            duty_type: dutyType,
            class_id: classId,
            scope_description: scopeDescription,
            valid_from: validFrom,
            valid_to: validTo || null,
            reduction_value: normalizedReduction,
            verification_status: draft.verificationStatus,
            payment_status: paymentStatus,
            evidence_ref: evidenceRef || null,
        },
    };
}

export function formatTeacherRecordError(error: unknown): string {
    if (error && typeof error === 'object') {
        const record = error as { code?: unknown; message?: unknown };
        const message =
            typeof record.message === 'string' && record.message.trim()
                ? record.message.trim()
                : '';
        if (record.code === 'DUPLICATE_RESOURCE') {
            return (
                message ||
                'Bản ghi bị trùng mốc hoặc chồng lấn khoảng hiệu lực trong cùng học kỳ.'
            );
        }
    }
    return formatTeacherApiError(error);
}
