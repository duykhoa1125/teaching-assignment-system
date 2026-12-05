import { useState } from 'react';
import type {
    EducationLevel,
    Grade,
    SchoolClass,
    Subject,
} from '@/features/catalogs/types';
import { PillBadge, type PillTone } from '@/features/session/role-ui';
import { formatTeacherApiError } from '@/features/teachers/model';
import type {
    Department,
    RuleDefinitionOption,
    TeacherProfile,
    TeacherRecordKind,
    TeacherRecordTarget,
} from '@/features/teachers/types';
import { formatDate, formatDateRange } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { Skeleton } from '@/shared/ui/skeleton';
import styles from './teacher-profile-sections.module.css';

function verificationTone(status: string): PillTone {
    const normalized = status.toUpperCase();
    if (
        normalized === 'CONFIRMED' ||
        normalized === 'VERIFIED' ||
        normalized === 'ACTIVE' ||
        normalized === 'TEACHING' ||
        normalized === 'HAS_EXPERIENCE'
    ) {
        return '';
    }
    if (
        normalized === 'PENDING' ||
        normalized === 'UNVERIFIED' ||
        normalized === 'ON_LEAVE' ||
        normalized === 'UNKNOWN'
    ) {
        return 'amber';
    }
    if (
        normalized === 'REJECTED' ||
        normalized === 'INACTIVE' ||
        normalized === 'NO_EXPERIENCE'
    ) {
        return 'red';
    }
    return 'gray';
}

function verificationLabel(status: string): string {
    switch (status.toUpperCase()) {
        case 'CONFIRMED':
        case 'VERIFIED':
            return 'Đã xác nhận';
        case 'PENDING':
        case 'UNVERIFIED':
            return 'Chờ xác nhận';
        case 'REJECTED':
            return 'Từ chối';
        case 'ACTIVE':
            return 'Đang công tác';
        case 'TEACHING':
            return 'Đang giảng dạy';
        case 'ON_LEAVE':
            return 'Nghỉ phép';
        case 'INACTIVE':
            return 'Ngưng công tác';
        case 'HAS_EXPERIENCE':
        case 'EXPERIENCED':
            return 'Đã có kinh nghiệm';
        case 'NO_EXPERIENCE':
        case 'NONE':
            return 'Chưa có kinh nghiệm';
        case 'UNKNOWN':
            return 'Chưa rõ';
        default:
            return status;
    }
}

function dutyTypeLabel(dutyType: string): string {
    const normalized = dutyType.toUpperCase();
    if (normalized === 'HOMEROOM') return 'Chủ nhiệm lớp';
    if (normalized === 'HEAD_OF_DEPARTMENT') return 'Tổ trưởng chuyên môn';
    return 'Nhiệm vụ kiêm nhiệm';
}

function positionCodeLabel(
    code: string | null | undefined,
    fallback = 'Giáo viên',
): string {
    if (!code) return fallback;
    switch (code.toUpperCase()) {
        case 'TEACHER':
            return 'Giáo viên';
        case 'HOMEROOM':
            return 'Giáo viên chủ nhiệm';
        case 'HEAD_OF_DEPARTMENT':
        case 'TCM':
            return 'Tổ trưởng chuyên môn';
        default:
            return fallback;
    }
}

function sourceKindLabel(kind: string): string {
    switch (kind.toUpperCase()) {
        case 'EXTERNAL_RECORD':
            return 'Hồ sơ ngoài hệ thống';
        case 'MANUAL':
            return 'Nhập thủ công';
        case 'IMPORT':
            return 'Nhập từ tệp';
        case 'PLAN_RELEASE':
            return 'Phát hành phân công';
        default:
            return 'Hồ sơ hệ thống';
    }
}

function ruleCodeLabel(code: string): string {
    switch (code.toUpperCase()) {
        case 'DEMO_BASE':
        case 'DEMO_BASE_THCS':
        case 'FE09_BASE_THPT':
            return 'Định mức chuẩn';
        case 'DEMO_HOMEROOM':
        case 'DEMO_HOMEROOM_THCS':
            return 'Giảm trừ chủ nhiệm';
        case 'DEMO_PERSONAL':
            return 'Định mức cá nhân';
        default:
            return code.startsWith('DEMO_') || code.startsWith('FE09_')
                ? 'Quy tắc định mức'
                : code;
    }
}

function RecordActions({
    canManage,
    label,
    onEdit,
    onDelete,
}: {
    canManage: boolean;
    label: string;
    onEdit: () => void;
    onDelete: () => void;
}) {
    if (!canManage) return null;
    return (
        <>
            <button
                type="button"
                className={`icon-btn ${styles.rowIconBtn}`}
                title="Sửa"
                aria-label={`Sửa ${label}`}
                onClick={onEdit}
            >
                <Icon name="edit" size={16} />
            </button>
            <button
                type="button"
                className={`icon-btn ${styles.rowIconBtn} ${styles.rowDeleteIconBtn}`}
                title="Xóa"
                aria-label={`Xóa ${label}`}
                onClick={onDelete}
            >
                <Icon name="trash" size={16} />
            </button>
        </>
    );
}

export function TeacherProfileSections({
    profile,
    isPending,
    isError,
    error,
    onRetry,
    subjectsById,
    gradesById,
    educationLevelsById,
    classesById,
    departmentsById,
    ruleDefinitionsById,
    canManage = false,
    onCreate,
    onEdit,
    onDelete,
}: {
    profile: TeacherProfile | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    onRetry?: () => void;
    subjectsById?: ReadonlyMap<number, Subject>;
    gradesById?: ReadonlyMap<number, Grade>;
    educationLevelsById?: ReadonlyMap<number, EducationLevel>;
    classesById?: ReadonlyMap<number, SchoolClass>;
    departmentsById?: ReadonlyMap<number, Department>;
    ruleDefinitionsById?: ReadonlyMap<number, RuleDefinitionOption>;
    canManage?: boolean;
    onCreate?: (kind: TeacherRecordKind) => void;
    onEdit?: (target: TeacherRecordTarget) => void;
    onDelete?: (target: TeacherRecordTarget) => void;
}) {
    const [activeTab, setActiveTab] = useState<'profile' | 'workload'>(
        'profile',
    );
    if (isPending) {
        return (
            <div className={styles.profileWrap} role="status" aria-busy="true">
                <span className="sr-only">
                    Đang tải hồ sơ tổng hợp giáo viên…
                </span>
                <Skeleton variant="detail" />
            </div>
        );
    }

    if (isError) {
        return (
            <div className={styles.profileWrap}>
                <div className={styles.errorBox} role="alert">
                    <Icon name="warning" size={16} />
                    <div>
                        <span>{formatTeacherApiError(error)}</span>
                        {onRetry ? (
                            <div className={styles.errorAction}>
                                <button
                                    type="button"
                                    className="btn small"
                                    onClick={onRetry}
                                >
                                    Thử lại
                                </button>
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        );
    }

    if (!profile) return null;

    const editable = Boolean(canManage && onCreate && onEdit && onDelete);
    const subjectName = (id: number) =>
        subjectsById?.get(id)?.name ?? `Môn #${id}`;
    const gradeName = (id: number) =>
        gradesById?.get(id)?.name ?? `Khối #${id}`;
    const levelName = (id: number) =>
        educationLevelsById?.get(id)?.name ?? `Cấp #${id}`;
    const className = (id: number | null) =>
        id
            ? (classesById?.get(id)?.class_code ?? `Lớp #${id}`)
            : 'Toàn khối / trường';
    const departmentLabel = (id: number | null) =>
        id
            ? (departmentsById?.get(id)?.name ?? `Tổ #${id}`)
            : 'Chưa gắn tổ chuyên môn';
    const ruleLabel = (id: number | null) => {
        if (!id) return '';
        const found = ruleDefinitionsById?.get(id);
        return found ? ruleCodeLabel(found.rule_code) : `Quy tắc #${id}`;
    };

    return (
        <div className={styles.profileWrap}>
            <div
                className="mvp-tabs"
                role="tablist"
                aria-label="Nhóm thông tin hồ sơ giáo viên"
                style={{ marginBlock: 0 }}
            >
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'profile'}
                    className={activeTab === 'profile' ? 'active' : ''}
                    onClick={() => setActiveTab('profile')}
                >
                    Hồ sơ &amp; Chuyên môn
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'workload'}
                    className={activeTab === 'workload' ? 'active' : ''}
                    onClick={() => setActiveTab('workload')}
                >
                    Định mức &amp; Lịch sử
                </button>
            </div>
            {activeTab === 'profile' ? (
                <>
                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="user" size={16} />
                                Công tác &amp; vị trí
                            </h4>
                            <div className={styles.sectionHeaderRight}>
                                <span className={styles.sectionCount}>
                                    {profile.employments.length}
                                </span>
                                {editable ? (
                                    <button
                                        type="button"
                                        className={`btn small ${styles.sectionAddBtn}`}
                                        onClick={() => onCreate?.('employment')}
                                    >
                                        + Thêm
                                    </button>
                                ) : null}
                            </div>
                        </header>
                        {profile.employments.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.employments.map((item) => (
                                    <div
                                        key={item.id}
                                        className={styles.itemRow}
                                    >
                                        <div className={styles.itemMain}>
                                            <strong>
                                                {positionCodeLabel(
                                                    item.position_code,
                                                )}{' '}
                                                ·{' '}
                                                {departmentLabel(
                                                    item.department_id,
                                                )}
                                            </strong>
                                            <span className={styles.itemMeta}>
                                                {formatDateRange(
                                                    item.valid_from,
                                                    item.valid_to,
                                                    'Không xác định',
                                                )}
                                            </span>
                                            <div
                                                className={styles.itemBadgeWrap}
                                            >
                                                <PillBadge
                                                    label={verificationLabel(
                                                        item.employment_status,
                                                    )}
                                                    tone={verificationTone(
                                                        item.employment_status,
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        <div className={styles.itemActionsWrap}>
                                            <RecordActions
                                                canManage={editable}
                                                label={`công tác ${positionCodeLabel(item.position_code)}`}
                                                onEdit={() =>
                                                    onEdit?.({
                                                        kind: 'employment',
                                                        item,
                                                    })
                                                }
                                                onDelete={() =>
                                                    onDelete?.({
                                                        kind: 'employment',
                                                        item,
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Chưa có bản ghi công tác trong học kỳ này.
                            </p>
                        )}
                    </section>

                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="book" size={16} />
                                Chuyên môn giảng dạy
                            </h4>
                            <div className={styles.sectionHeaderRight}>
                                <span className={styles.sectionCount}>
                                    {profile.qualifications.length}
                                </span>
                                {editable ? (
                                    <button
                                        type="button"
                                        className={`btn small ${styles.sectionAddBtn}`}
                                        onClick={() =>
                                            onCreate?.('qualification')
                                        }
                                    >
                                        + Thêm
                                    </button>
                                ) : null}
                            </div>
                        </header>
                        {profile.qualifications.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.qualifications.map((item) => (
                                    <div
                                        key={item.id}
                                        className={styles.itemRow}
                                    >
                                        <div className={styles.itemMain}>
                                            <strong>
                                                {subjectName(item.subject_id)} ·{' '}
                                                {levelName(
                                                    item.education_level_id,
                                                )}
                                            </strong>
                                            <span className={styles.itemMeta}>
                                                {formatDateRange(
                                                    item.valid_from,
                                                    item.valid_to,
                                                    'Không giới hạn',
                                                )}
                                                {item.evidence_ref
                                                    ? ` · Minh chứng: ${item.evidence_ref}`
                                                    : ''}
                                            </span>
                                            <div
                                                className={styles.itemBadgeWrap}
                                            >
                                                <PillBadge
                                                    label={verificationLabel(
                                                        item.verification_status,
                                                    )}
                                                    tone={verificationTone(
                                                        item.verification_status,
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        <div className={styles.itemActionsWrap}>
                                            <RecordActions
                                                canManage={editable}
                                                label={`chuyên môn ${subjectName(item.subject_id)}`}
                                                onEdit={() =>
                                                    onEdit?.({
                                                        kind: 'qualification',
                                                        item,
                                                    })
                                                }
                                                onDelete={() =>
                                                    onDelete?.({
                                                        kind: 'qualification',
                                                        item,
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Chưa khai báo năng lực môn học theo cấp.
                            </p>
                        )}
                    </section>

                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="layers" size={16} />
                                Kinh nghiệm theo khối
                            </h4>
                            <div className={styles.sectionHeaderRight}>
                                <span className={styles.sectionCount}>
                                    {profile.experiences.length}
                                </span>
                                {editable ? (
                                    <button
                                        type="button"
                                        className={`btn small ${styles.sectionAddBtn}`}
                                        onClick={() => onCreate?.('experience')}
                                    >
                                        + Thêm
                                    </button>
                                ) : null}
                            </div>
                        </header>
                        {profile.experiences.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.experiences.map((item) => (
                                    <div
                                        key={item.id}
                                        className={styles.itemRow}
                                    >
                                        <div className={styles.itemMain}>
                                            <strong>
                                                {subjectName(item.subject_id)} ·{' '}
                                                {gradeName(item.grade_id)}
                                            </strong>
                                            <span className={styles.itemMeta}>
                                                {item.years_of_experience !==
                                                null
                                                    ? `${item.years_of_experience} năm kinh nghiệm`
                                                    : 'Chưa ghi số năm'}
                                                {item.as_of_date
                                                    ? ` · Tính đến ${formatDate(item.as_of_date)}`
                                                    : ''}
                                                {item.evidence_ref
                                                    ? ` · Minh chứng: ${item.evidence_ref}`
                                                    : ''}
                                            </span>
                                            <div
                                                className={styles.itemBadgeWrap}
                                            >
                                                <PillBadge
                                                    label={verificationLabel(
                                                        item.experience_status,
                                                    )}
                                                    tone={verificationTone(
                                                        item.experience_status,
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        <div className={styles.itemActionsWrap}>
                                            <RecordActions
                                                canManage={editable}
                                                label={`kinh nghiệm ${subjectName(item.subject_id)}`}
                                                onEdit={() =>
                                                    onEdit?.({
                                                        kind: 'experience',
                                                        item,
                                                    })
                                                }
                                                onDelete={() =>
                                                    onDelete?.({
                                                        kind: 'experience',
                                                        item,
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Chưa ghi nhận kinh nghiệm theo khối.
                            </p>
                        )}
                    </section>
                </>
            ) : (
                <>
                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="balance" size={16} />
                                Cơ sở định mức tải
                            </h4>
                            <div className={styles.sectionHeaderRight}>
                                <span className={styles.sectionCount}>
                                    {profile.workload_bases.length}
                                </span>
                                {editable ? (
                                    <button
                                        type="button"
                                        className={`btn small ${styles.sectionAddBtn}`}
                                        onClick={() =>
                                            onCreate?.('workload_basis')
                                        }
                                    >
                                        + Thêm
                                    </button>
                                ) : null}
                            </div>
                        </header>
                        {profile.workload_bases.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.workload_bases.map((item) => {
                                    const rule = ruleLabel(
                                        item.rule_definition_id,
                                    );
                                    return (
                                        <div
                                            key={item.id}
                                            className={styles.itemRow}
                                        >
                                            <div className={styles.itemMain}>
                                                <strong>
                                                    {item.base_periods_per_week}{' '}
                                                    tiết/tuần ·{' '}
                                                    {levelName(
                                                        item.education_level_id,
                                                    )}
                                                </strong>
                                                <span
                                                    className={styles.itemMeta}
                                                >
                                                    {positionCodeLabel(
                                                        item.position_code,
                                                        'Định mức chuẩn',
                                                    )}{' '}
                                                    ·{' '}
                                                    {formatDateRange(
                                                        item.valid_from,
                                                        item.valid_to,
                                                        'Cuối kỳ',
                                                    )}
                                                    {rule ? ` · ${rule}` : ''}
                                                    {item.profile_ref
                                                        ? ` · ${item.profile_ref}`
                                                        : ''}
                                                </span>
                                                <div
                                                    className={
                                                        styles.itemBadgeWrap
                                                    }
                                                >
                                                    <PillBadge
                                                        label={verificationLabel(
                                                            item.verification_status,
                                                        )}
                                                        tone={verificationTone(
                                                            item.verification_status,
                                                        )}
                                                    />
                                                </div>
                                            </div>
                                            <div
                                                className={
                                                    styles.itemActionsWrap
                                                }
                                            >
                                                <RecordActions
                                                    canManage={editable}
                                                    label={`định mức ${item.base_periods_per_week} tiết`}
                                                    onEdit={() =>
                                                        onEdit?.({
                                                            kind: 'workload_basis',
                                                            item,
                                                        })
                                                    }
                                                    onDelete={() =>
                                                        onDelete?.({
                                                            kind: 'workload_basis',
                                                            item,
                                                        })
                                                    }
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Chưa khai báo cơ sở định mức cho học kỳ này.
                            </p>
                        )}
                    </section>

                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="shield" size={16} />
                                Nhiệm vụ kiêm nhiệm &amp; giảm trừ
                            </h4>
                            <div className={styles.sectionHeaderRight}>
                                <span className={styles.sectionCount}>
                                    {profile.duties.length}
                                </span>
                                {editable ? (
                                    <button
                                        type="button"
                                        className={`btn small ${styles.sectionAddBtn}`}
                                        onClick={() => onCreate?.('duty')}
                                    >
                                        + Thêm
                                    </button>
                                ) : null}
                            </div>
                        </header>
                        {profile.duties.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.duties.map((item) => {
                                    const rule = ruleLabel(
                                        item.rule_definition_id,
                                    );
                                    return (
                                        <div
                                            key={item.id}
                                            className={styles.itemRow}
                                        >
                                            <div className={styles.itemMain}>
                                                <strong>
                                                    {dutyTypeLabel(
                                                        item.duty_type,
                                                    )}{' '}
                                                    · Giảm{' '}
                                                    {item.reduction_value}{' '}
                                                    tiết/tuần
                                                </strong>
                                                <span
                                                    className={styles.itemMeta}
                                                >
                                                    {item.scope_description ??
                                                        className(
                                                            item.class_id,
                                                        )}{' '}
                                                    ·{' '}
                                                    {formatDateRange(
                                                        item.valid_from,
                                                        item.valid_to,
                                                        'Cuối kỳ',
                                                    )}
                                                    {rule ? ` · ${rule}` : ''}
                                                </span>
                                                <div
                                                    className={
                                                        styles.itemBadgeWrap
                                                    }
                                                >
                                                    <PillBadge
                                                        label={verificationLabel(
                                                            item.verification_status,
                                                        )}
                                                        tone={verificationTone(
                                                            item.verification_status,
                                                        )}
                                                    />
                                                </div>
                                            </div>
                                            <div
                                                className={
                                                    styles.itemActionsWrap
                                                }
                                            >
                                                <RecordActions
                                                    canManage={editable}
                                                    label={`nhiệm vụ ${dutyTypeLabel(item.duty_type)}`}
                                                    onEdit={() =>
                                                        onEdit?.({
                                                            kind: 'duty',
                                                            item,
                                                        })
                                                    }
                                                    onDelete={() =>
                                                        onDelete?.({
                                                            kind: 'duty',
                                                            item,
                                                        })
                                                    }
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Không có nhiệm vụ kiêm nhiệm trong học kỳ này.
                            </p>
                        )}
                    </section>

                    <section className={styles.sectionCard}>
                        <header className={styles.sectionHeader}>
                            <h4 className={styles.sectionTitle}>
                                <Icon name="history" size={16} />
                                Lịch sử giảng dạy
                            </h4>
                            <span className={styles.sectionCount}>
                                {profile.teaching_histories.length}
                            </span>
                        </header>
                        {profile.teaching_histories.length > 0 ? (
                            <div className={styles.itemList}>
                                {profile.teaching_histories.map((item) => (
                                    <div
                                        key={item.id}
                                        className={styles.itemRow}
                                    >
                                        <div className={styles.itemMain}>
                                            <strong>
                                                {subjectName(item.subject_id)} ·{' '}
                                                {className(item.class_id)}
                                            </strong>
                                            <span className={styles.itemMeta}>
                                                {formatDateRange(
                                                    item.taught_from,
                                                    item.taught_to,
                                                    '—',
                                                )}{' '}
                                                ·{' '}
                                                <span title={item.source_kind}>
                                                    {sourceKindLabel(
                                                        item.source_kind,
                                                    )}
                                                </span>
                                            </span>
                                        </div>
                                        <PillBadge
                                            label={verificationLabel(
                                                item.verification_status,
                                            )}
                                            tone={verificationTone(
                                                item.verification_status,
                                            )}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.emptyRow}>
                                Chưa có lịch sử giảng dạy ghi nhận.
                            </p>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
