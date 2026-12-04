import type {
    EducationLevel,
    Grade,
    SchoolClass,
    Subject,
} from '@/features/catalogs/types';
import { PillBadge, type PillTone } from '@/features/session/role-ui';
import { formatTeacherApiError } from '@/features/teachers/model';
import type { TeacherProfile } from '@/features/teachers/types';
import { Icon } from '@/shared/ui/icon';
import { Skeleton } from '@/shared/ui/skeleton';
import styles from './teacher-profile-sections.module.css';

function verificationTone(status: string): PillTone {
    const normalized = status.toUpperCase();
    if (normalized === 'CONFIRMED' || normalized === 'VERIFIED' || normalized === 'ACTIVE') {
        return '';
    }
    if (normalized === 'PENDING' || normalized === 'UNVERIFIED') {
        return 'amber';
    }
    if (normalized === 'REJECTED' || normalized === 'INACTIVE') {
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
        case 'INACTIVE':
            return 'Ngưng công tác';
        case 'EXPERIENCED':
            return 'Đã từng dạy';
        case 'NONE':
            return 'Chưa từng dạy';
        default:
            return status;
    }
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
}) {
    if (isPending) {
        return (
            <div className={styles.profileWrap} role="status" aria-busy="true">
                <span className="sr-only">Đang tải hồ sơ tổng hợp giáo viên…</span>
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

    const subjectName = (id: number) =>
        subjectsById?.get(id)?.name ?? `Môn #${id}`;
    const gradeName = (id: number) =>
        gradesById?.get(id)?.name ?? `Khối #${id}`;
    const levelName = (id: number) =>
        educationLevelsById?.get(id)?.name ?? `Cấp #${id}`;
    const className = (id: number | null) =>
        id ? (classesById?.get(id)?.class_code ?? `Lớp #${id}`) : 'Toàn khối / trường';

    return (
        <div className={styles.profileWrap}>
            <section className={styles.sectionCard}>
                <header className={styles.sectionHeader}>
                    <h4 className={styles.sectionTitle}>
                        <Icon name="user" size={16} />
                        Công tác &amp; vị trí
                    </h4>
                    <span className={styles.sectionCount}>
                        {profile.employments.length}
                    </span>
                </header>
                {profile.employments.length > 0 ? (
                    <div className={styles.itemList}>
                        {profile.employments.map((item) => (
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {item.position_code ?? 'Giáo viên'}
                                        {item.department_id
                                            ? ` · Tổ #${item.department_id}`
                                            : ''}
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.valid_from} →{' '}
                                        {item.valid_to ?? 'Không xác định'}
                                    </span>
                                </div>
                                <PillBadge
                                    label={verificationLabel(
                                        item.employment_status,
                                    )}
                                    tone={verificationTone(
                                        item.employment_status,
                                    )}
                                />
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
                    <span className={styles.sectionCount}>
                        {profile.qualifications.length}
                    </span>
                </header>
                {profile.qualifications.length > 0 ? (
                    <div className={styles.itemList}>
                        {profile.qualifications.map((item) => (
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {subjectName(item.subject_id)} ·{' '}
                                        {levelName(item.education_level_id)}
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.valid_from} →{' '}
                                        {item.valid_to ?? 'Không giới hạn'}
                                        {item.evidence_ref
                                            ? ` · Minh chứng: ${item.evidence_ref}`
                                            : ''}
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
                    <span className={styles.sectionCount}>
                        {profile.experiences.length}
                    </span>
                </header>
                {profile.experiences.length > 0 ? (
                    <div className={styles.itemList}>
                        {profile.experiences.map((item) => (
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {subjectName(item.subject_id)} ·{' '}
                                        {gradeName(item.grade_id)}
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.years_of_experience !== null
                                            ? `${item.years_of_experience} năm kinh nghiệm`
                                            : 'Chưa ghi số năm'}
                                        {item.as_of_date
                                            ? ` · Tính đến ${item.as_of_date}`
                                            : ''}
                                    </span>
                                </div>
                                <PillBadge
                                    label={verificationLabel(
                                        item.experience_status,
                                    )}
                                    tone={verificationTone(
                                        item.experience_status,
                                    )}
                                />
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className={styles.emptyRow}>
                        Chưa ghi nhận kinh nghiệm theo khối.
                    </p>
                )}
            </section>

            <section className={styles.sectionCard}>
                <header className={styles.sectionHeader}>
                    <h4 className={styles.sectionTitle}>
                        <Icon name="balance" size={16} />
                        Cơ sở định mức tải
                    </h4>
                    <span className={styles.sectionCount}>
                        {profile.workload_bases.length}
                    </span>
                </header>
                {profile.workload_bases.length > 0 ? (
                    <div className={styles.itemList}>
                        {profile.workload_bases.map((item) => (
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {item.base_periods_per_week}{' '}
                                        tiết/tuần ·{' '}
                                        {levelName(item.education_level_id)}
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.position_code ?? 'Định mức chuẩn'}{' '}
                                        · {item.valid_from} →{' '}
                                        {item.valid_to ?? 'Cuối kỳ'}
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
                    <span className={styles.sectionCount}>
                        {profile.duties.length}
                    </span>
                </header>
                {profile.duties.length > 0 ? (
                    <div className={styles.itemList}>
                        {profile.duties.map((item) => (
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {item.duty_type} · Giảm{' '}
                                        {item.reduction_value} tiết/tuần
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.scope_description ??
                                            className(item.class_id)}{' '}
                                        · {item.valid_from} →{' '}
                                        {item.valid_to ?? 'Cuối kỳ'}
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
                            <div key={item.id} className={styles.itemRow}>
                                <div className={styles.itemMain}>
                                    <strong>
                                        {subjectName(item.subject_id)} ·{' '}
                                        {className(item.class_id)}
                                    </strong>
                                    <span className={styles.itemMeta}>
                                        {item.taught_from} → {item.taught_to} ·{' '}
                                        {item.source_kind}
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
        </div>
    );
}
