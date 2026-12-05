import { useQueries } from '@tanstack/react-query';
import { StateIllustration } from '@/shared/ui/state-illustration';
import { Select } from '@/shared/ui/select';
import { Skeleton } from '@/shared/ui/skeleton';
import { PageHeadingContent } from '@/shared/ui/page-heading-content';
import '@/pages/admin/catalog-actions.css';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router';
import {
    useAcademicYearsQuery,
    useSemestersQuery,
    useSubjectsQuery,
} from '@/features/catalogs/queries';
import { useSession } from '@/features/session/use-session';
import { teachersApi } from '@/features/teachers/api';
import {
    buildTeacherListFilters,
    formatTeacherApiError,
    sliceTeacherPage,
    TEACHERS_PAGE_SIZE,
} from '@/features/teachers/model';
import {
    teacherQueryKeys,
    useSchoolsQuery,
    useTeachersListQuery,
} from '@/features/teachers/queries';
import type { School, Teacher } from '@/features/teachers/types';
import type { WorkspacePreview } from '@/features/workspace/types';
import { formatPeriods } from '@/features/preparation/model';
import { Icon } from '@/shared/ui/icon';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import { useToast } from '@/shared/ui/toast-context';
import { TeacherDeleteDialog } from './teacher-delete-dialog';
import { TeacherDetailDrawer } from './teacher-detail-drawer';
import { TeacherFormDialog } from './teacher-form-dialog';
import styles from './teachers-page.module.css';

type OutletWorkspaceContext = WorkspacePreview['contexts'][number] | undefined;

export function TeachersPage() {
    const { pathname } = useLocation();
    const outletContext = useOutletContext<OutletWorkspaceContext>();
    const pageTitleLabel =
        pathname === '/admin/teachers' ? 'Hồ sơ giáo viên' : 'Hồ sơ & năng lực';
    const { isMockMode, account, role, activeContext } = useSession();
    const notify = useToast();

    const canManageTeachers = isMockMode || role === 'ADMINISTRATOR';
    const sessionSchoolId =
        !isMockMode && account && account.school_id > 0
            ? account.school_id
            : undefined;

    const activeRound = outletContext?.round ?? 'DANH MỤC';
    const activeSchoolLabel = outletContext?.school ?? 'Dữ liệu nhà trường';

    const [schoolFilter, setSchoolFilter] = useState<number | undefined>(
        sessionSchoolId,
    );
    const [nameInput, setNameInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [offset, setOffset] = useState(0);

    const [formState, setFormState] = useState<{
        open: boolean;
        teacher: Teacher | null;
        returnToDrawerTrigger?: boolean;
    }>({ open: false, teacher: null });
    const [deleteTarget, setDeleteTarget] = useState<{
        teacher: Teacher;
        returnToDrawerTrigger?: boolean;
    } | null>(null);
    const [detailTarget, setDetailTarget] = useState<Teacher | null>(null);
    const drawerTriggerRef = useRef<HTMLElement | null>(null);
    const addButtonRef = useRef<HTMLButtonElement | null>(null);
    const schoolFilterId = useId();
    const nameFilterId = useId();

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(nameInput);
        }, 220);
        return () => window.clearTimeout(timer);
    }, [nameInput]);

    function restoreDrawerTriggerIfNeeded(shouldRestore?: boolean) {
        if (!shouldRestore) return;
        window.requestAnimationFrame(() => {
            if (drawerTriggerRef.current?.isConnected) {
                drawerTriggerRef.current.focus();
            }
        });
    }

    const filters = useMemo(
        () =>
            buildTeacherListFilters({
                schoolId: sessionSchoolId ?? schoolFilter,
                q: debouncedQ,
                offset,
                pageSize: TEACHERS_PAGE_SIZE,
            }),
        [sessionSchoolId, schoolFilter, debouncedQ, offset],
    );

    const schoolsQuery = useSchoolsQuery();
    const teachersQuery = useTeachersListQuery(filters);

    const schools = useMemo(() => {
        const list = schoolsQuery.data ?? [];
        return sessionSchoolId !== undefined
            ? list.filter((item) => item.id === sessionSchoolId)
            : list;
    }, [schoolsQuery.data, sessionSchoolId]);
    const schoolsById = useMemo(
        () => new Map<number, School>(schools.map((item) => [item.id, item])),
        [schools],
    );

    const { items: rows, hasNext } = sliceTeacherPage(
        teachersQuery.data ?? [],
        TEACHERS_PAGE_SIZE,
    );

    const yearsQuery = useAcademicYearsQuery({ limit: 100, offset: 0 });
    const semestersQuery = useSemestersQuery({ limit: 100, offset: 0 });
    const subjectsQuery = useSubjectsQuery({ limit: 100, offset: 0 });

    const subjectNameById = useMemo(
        () => new Map((subjectsQuery.data ?? []).map((s) => [s.id, s.name])),
        [subjectsQuery.data],
    );

    const defaultSemesterBySchoolId = useMemo(() => {
        const yearSchoolById = new Map(
            (yearsQuery.data ?? []).map((y) => [y.id, y.school_id]),
        );
        const map = new Map<number, number>();
        const sortedSemesters = (semestersQuery.data ?? [])
            .slice()
            .sort(
                (a, b) => b.starts_on.localeCompare(a.starts_on) || b.id - a.id,
            );
        for (const sem of sortedSemesters) {
            const schoolIdForSem = yearSchoolById.get(sem.academic_year_id);
            if (schoolIdForSem !== undefined && !map.has(schoolIdForSem)) {
                map.set(schoolIdForSem, sem.id);
            }
        }
        return map;
    }, [yearsQuery.data, semestersQuery.data]);

    const profileQueries = useQueries({
        queries: rows.map((teacher) => {
            const semId =
                (activeContext?.school_id === teacher.school_id
                    ? activeContext.semester_id
                    : undefined) ??
                defaultSemesterBySchoolId.get(teacher.school_id) ??
                null;
            return {
                queryKey: teacherQueryKeys.profile(teacher.id, semId ?? 0),
                queryFn: ({ signal }: { signal: AbortSignal }) =>
                    teachersApi.profile(teacher.id, semId!, signal),
                enabled: semId !== null,
                staleTime: 60_000,
            };
        }),
    });

    const hasActiveFilter =
        (sessionSchoolId === undefined && schoolFilter !== undefined) ||
        nameInput.trim() !== '';

    function clearAllFilters() {
        setSchoolFilter(sessionSchoolId);
        setNameInput('');
        setDebouncedQ('');
        setOffset(0);
    }

    const currentPage = Math.floor(offset / TEACHERS_PAGE_SIZE) + 1;
    const rangeStart = rows.length > 0 ? offset + 1 : 0;
    const rangeEnd = offset + rows.length;
    const selectedSchool =
        schoolFilter !== undefined ? schoolsById.get(schoolFilter) : undefined;

    return (
        <div className={styles.teachersRoot}>
            <div className={`${styles.pageHeading} page-heading`}>
                <PageHeadingContent
                    pageTitle={pageTitleLabel}
                    description="Tra cứu theo trường, mã giáo viên và cập nhật hồ sơ đội ngũ giảng dạy."
                >
                    <div>
                        <div className={`${styles.eyebrow} eyebrow`}>
                            <span className={styles.sectionIndex}>
                                {activeRound}
                            </span>
                            <span className={styles.eyebrowDivider}>/</span>
                            <span>{activeSchoolLabel}</span>
                        </div>
                        <h1>{pageTitleLabel}</h1>
                        <p className={styles.subtitle}>
                            Tra cứu theo trường, mã giáo viên và cập nhật hồ sơ
                            đội ngũ giảng dạy.
                        </p>
                    </div>
                </PageHeadingContent>
            </div>

            {schoolsQuery.isError && !teachersQuery.isError ? (
                <div className={styles.lookupBanner} role="alert">
                    <div className={styles.lookupBannerBody}>
                        <Icon name="warning" />
                        <span>
                            Không thể tải danh mục trường:{' '}
                            {formatTeacherApiError(schoolsQuery.error)}
                        </span>
                    </div>
                    <button
                        type="button"
                        className="btn small"
                        disabled={schoolsQuery.isFetching}
                        onClick={() => void schoolsQuery.refetch()}
                    >
                        Thử lại
                    </button>
                </div>
            ) : null}

            <div className={styles.mvpToolbar}>
                <div className={styles.mvpFilter}>
                    <Select
                        id={schoolFilterId}
                        name="school_id"
                        aria-label="Lọc theo trường"
                        value={
                            schoolFilter === undefined
                                ? 'all'
                                : String(schoolFilter)
                        }
                        onChange={(event) => {
                            const raw = event.target.value;
                            const nextSchool =
                                raw === 'all' ? undefined : Number(raw);
                            setSchoolFilter(nextSchool);
                            setOffset(0);
                        }}
                    >
                        <option value="all">Tất cả trường</option>
                        {schools.map((school) => (
                            <option key={school.id} value={school.id}>
                                {school.name}
                            </option>
                        ))}
                    </Select>

                    <div className={styles.inputWrap}>
                        <Icon name="search" />
                        <input
                            id={nameFilterId}
                            name="q"
                            type="search"
                            aria-label="Tìm theo tên hoặc mã giáo viên"
                            placeholder="Tìm theo tên hoặc mã GV…"
                            value={nameInput}
                            onChange={(event) => {
                                setNameInput(event.target.value);
                                setOffset(0);
                            }}
                        />
                    </div>

                    {hasActiveFilter ? (
                        <button
                            type="button"
                            className="btn small"
                            onClick={clearAllFilters}
                        >
                            Xóa lọc
                        </button>
                    ) : null}
                    <div className={styles.headingActions}>
                        {canManageTeachers ? (
                            <button
                                ref={addButtonRef}
                                type="button"
                                className="btn primary"
                                onClick={() =>
                                    setFormState({ open: true, teacher: null })
                                }
                            >
                                <Icon name="plus" />
                                Thêm giáo viên
                            </button>
                        ) : (
                            <span className={styles.syncBadge}>
                                Chế độ chỉ xem (theo RBAC)
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {teachersQuery.isPending ? (
                <section className={styles.panel}>
                    <div role="status" aria-busy="true">
                        <span className="sr-only">
                            Đang tải danh sách giáo viên…
                        </span>
                        <Skeleton
                            variant="teachers"
                            tableClassName={styles.mvpTable}
                            scrollClassName={styles.tableScroll}
                        />
                    </div>
                </section>
            ) : teachersQuery.isError ? (
                <section className={styles.panel}>
                    <div
                        className={`${styles.stateCard} ${styles.stateError}`}
                        role="alert"
                    >
                        <span className={`${styles.stateSymbol} icon-surface`}>
                            <Icon name="warning" />
                        </span>
                        <h3>Không thể tải danh sách giáo viên</h3>
                        <p>{formatTeacherApiError(teachersQuery.error)}</p>
                        <div className={styles.stateActions}>
                            <button
                                type="button"
                                className="btn primary"
                                disabled={teachersQuery.isFetching}
                                onClick={() => {
                                    void teachersQuery.refetch();
                                    if (schoolsQuery.isError) {
                                        void schoolsQuery.refetch();
                                    }
                                }}
                            >
                                Thử lại
                            </button>
                        </div>
                    </div>
                </section>
            ) : (
                <section className={styles.panel}>
                    <div
                        className={styles.tableScroll}
                        role="region"
                        aria-label="Danh sách giáo viên"
                        aria-busy={teachersQuery.isFetching}
                        inert={teachersQuery.isPlaceholderData || undefined}
                        tabIndex={0}
                    >
                        <table className={styles.mvpTable}>
                            <caption className="sr-only">
                                Danh sách giáo viên và trường công tác
                            </caption>
                            <thead>
                                <tr>
                                    <th scope="col">GIÁO VIÊN</th>
                                    <th scope="col">TRƯỜNG HỌC</th>
                                    <th scope="col">CHUYÊN MÔN / MÔN DẠY</th>
                                    <th scope="col">ĐỊNH MỨC</th>
                                    <th
                                        scope="col"
                                        className={styles.rightHeader}
                                    >
                                        THAO TÁC
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length > 0 ? (
                                    rows.map((teacher, idx) => {
                                        const school = schoolsById.get(
                                            teacher.school_id,
                                        );
                                        const profileQuery =
                                            profileQueries[idx];
                                        const profile = profileQuery?.data;
                                        const subjectNames = Array.from(
                                            new Set(
                                                (profile?.qualifications ?? [])
                                                    .map((q) =>
                                                        subjectNameById.get(
                                                            q.subject_id,
                                                        ),
                                                    )
                                                    .filter(Boolean),
                                            ),
                                        );
                                        const baseNorm =
                                            profile?.workload_bases?.[0]
                                                ?.base_periods_per_week;
                                        return (
                                            <tr key={teacher.id}>
                                                <td>
                                                    <span
                                                        className={
                                                            styles.personIdentity
                                                        }
                                                    >
                                                        <PortraitAvatar
                                                            portraitKey={
                                                                teacher.id
                                                            }
                                                            colorIndex={
                                                                teacher.id % 6
                                                            }
                                                        />
                                                        <span
                                                            className={
                                                                styles.personIdentityCopy
                                                            }
                                                        >
                                                            <strong>
                                                                {
                                                                    teacher.full_name
                                                                }
                                                            </strong>
                                                            <small>
                                                                {`${teacher.teacher_code} · ${school?.school_code ?? `Trường #${teacher.school_id}`}`}
                                                            </small>
                                                        </span>
                                                    </span>
                                                </td>
                                                <td>
                                                    <div
                                                        className={
                                                            styles.schoolCell
                                                        }
                                                    >
                                                        <strong>
                                                            {school?.name ??
                                                                `Trường #${teacher.school_id}`}
                                                        </strong>
                                                        <small>
                                                            {school?.school_code ??
                                                                `SCHOOL_${teacher.school_id}`}
                                                        </small>
                                                    </div>
                                                </td>
                                                <td>
                                                    {profileQuery?.isPending ? (
                                                        <span className="muted">
                                                            Đang tải…
                                                        </span>
                                                    ) : subjectNames.length >
                                                      0 ? (
                                                        <span>
                                                            {subjectNames.join(
                                                                ' · ',
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className="muted">
                                                            Chưa khai báo
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    {profileQuery?.isPending ? (
                                                        <span className="muted">
                                                            —
                                                        </span>
                                                    ) : baseNorm !==
                                                      undefined ? (
                                                        <strong>
                                                            {formatPeriods(
                                                                baseNorm,
                                                            )}{' '}
                                                            tiết/tuần
                                                        </strong>
                                                    ) : (
                                                        <span className="muted">
                                                            Chưa khai báo
                                                        </span>
                                                    )}
                                                </td>
                                                <td
                                                    className={styles.rightCell}
                                                >
                                                    <div
                                                        className={
                                                            'catalog-row-actions'
                                                        }
                                                    >
                                                        <button
                                                            type="button"
                                                            title="Hồ sơ"
                                                            className="icon-btn"
                                                            aria-label={`Hồ sơ ${teacher.full_name}`}
                                                            onClick={(
                                                                event,
                                                            ) => {
                                                                drawerTriggerRef.current =
                                                                    event.currentTarget;
                                                                setDetailTarget(
                                                                    teacher,
                                                                );
                                                            }}
                                                        >
                                                            <Icon name="eye" />
                                                        </button>
                                                        {canManageTeachers ? (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    title="Sửa"
                                                                    className="icon-btn"
                                                                    aria-label={`Sửa ${teacher.full_name}`}
                                                                    onClick={() =>
                                                                        setFormState(
                                                                            {
                                                                                open: true,
                                                                                teacher,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Icon name="edit" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    title="Xóa"
                                                                    className="icon-btn catalog-delete-action"
                                                                    aria-label={`Xóa ${teacher.full_name}`}
                                                                    onClick={() =>
                                                                        setDeleteTarget(
                                                                            {
                                                                                teacher,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Icon name="trash" />
                                                                </button>
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={5}>
                                            <div className={styles.mvpEmpty}>
                                                {!hasActiveFilter &&
                                                    offset === 0 && (
                                                        <StateIllustration kind="teachers" />
                                                    )}
                                                <div
                                                    className={
                                                        styles.mvpEmptyHeader
                                                    }
                                                >
                                                    <span
                                                        className={
                                                            styles.mvpEmptyMark
                                                        }
                                                        aria-hidden="true"
                                                    />
                                                    <strong>
                                                        {hasActiveFilter
                                                            ? 'Không tìm thấy giáo viên phù hợp'
                                                            : 'Chưa có hồ sơ giáo viên'}
                                                    </strong>
                                                </div>
                                                <p>
                                                    {hasActiveFilter
                                                        ? 'Thử xóa bớt bộ lọc tên, mã giáo viên hoặc đổi phạm vi trường.'
                                                        : 'Chưa có bản ghi giáo viên nào trong danh sách hiện tại.'}
                                                </p>
                                                <div
                                                    className={
                                                        styles.mvpEmptyActions
                                                    }
                                                >
                                                    {offset > 0 ? (
                                                        <button
                                                            type="button"
                                                            className="btn small"
                                                            onClick={() =>
                                                                setOffset(
                                                                    (prev) =>
                                                                        Math.max(
                                                                            0,
                                                                            prev -
                                                                                TEACHERS_PAGE_SIZE,
                                                                        ),
                                                                )
                                                            }
                                                        >
                                                            Quay lại trang trước
                                                        </button>
                                                    ) : null}
                                                    {hasActiveFilter ? (
                                                        <button
                                                            type="button"
                                                            className="btn small"
                                                            onClick={
                                                                clearAllFilters
                                                            }
                                                        >
                                                            Xóa bộ lọc
                                                        </button>
                                                    ) : canManageTeachers &&
                                                      schools.length > 0 ? (
                                                        <button
                                                            type="button"
                                                            className="btn primary small"
                                                            onClick={() =>
                                                                setFormState({
                                                                    open: true,
                                                                    teacher:
                                                                        null,
                                                                })
                                                            }
                                                        >
                                                            <Icon name="plus" />
                                                            Thêm giáo viên
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <nav className={styles.tableBottom} aria-label="Phân trang">
                        <span aria-live="polite">
                            {teachersQuery.isPlaceholderData ? (
                                'Đang cập nhật kết quả…'
                            ) : (
                                <>
                                    Trang {currentPage}
                                    {rows.length > 0
                                        ? ` · Dòng ${rangeStart}–${rangeEnd} · Hiển thị ${rangeStart}–${rangeEnd} · ${selectedSchool ? selectedSchool.name : 'Tất cả trường'}`
                                        : ` · 0 hồ sơ · ${selectedSchool ? selectedSchool.name : 'Tất cả trường'}`}
                                </>
                            )}
                            {teachersQuery.isFetching &&
                            !teachersQuery.isPending ? (
                                <>
                                    {' '}
                                    <span
                                        className={styles.syncBadge}
                                        role="status"
                                    >
                                        Đang cập nhật…
                                    </span>
                                </>
                            ) : null}
                        </span>
                        <div className={styles.paginationControls}>
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label="Trang trước"
                                title="Trang trước"
                                disabled={
                                    offset === 0 || teachersQuery.isFetching
                                }
                                onClick={() =>
                                    setOffset((prev) =>
                                        Math.max(0, prev - TEACHERS_PAGE_SIZE),
                                    )
                                }
                            >
                                <span className={styles.chevronPrev}>
                                    <Icon name="chevron" />
                                </span>
                            </button>
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label="Trang sau"
                                title="Trang sau"
                                disabled={!hasNext || teachersQuery.isFetching}
                                onClick={() =>
                                    setOffset(
                                        (prev) => prev + TEACHERS_PAGE_SIZE,
                                    )
                                }
                            >
                                <Icon name="chevron" />
                            </button>
                        </div>
                    </nav>
                </section>
            )}

            <TeacherFormDialog
                open={formState.open}
                teacher={formState.teacher}
                schools={schools}
                defaultSchoolId={schoolFilter}
                onClose={() => {
                    const shouldRestore = formState.returnToDrawerTrigger;
                    setFormState({ open: false, teacher: null });
                    restoreDrawerTriggerIfNeeded(shouldRestore);
                }}
                onSaved={(saved, mode) => {
                    const shouldRestore = formState.returnToDrawerTrigger;
                    setFormState({ open: false, teacher: null });
                    if (
                        mode === 'create' &&
                        ((schoolFilter !== undefined &&
                            schoolFilter !== saved.school_id) ||
                            debouncedQ.trim() !== '')
                    ) {
                        clearAllFilters();
                    }
                    restoreDrawerTriggerIfNeeded(shouldRestore);
                    notify({
                        title:
                            mode === 'create'
                                ? 'Đã thêm giáo viên'
                                : 'Đã cập nhật hồ sơ giáo viên',
                        description: `${saved.full_name} (${saved.teacher_code})`,
                        tone: 'success',
                    });
                }}
            />

            <TeacherDeleteDialog
                teacher={deleteTarget?.teacher ?? null}
                school={
                    deleteTarget
                        ? schoolsById.get(deleteTarget.teacher.school_id)
                        : undefined
                }
                onClose={() => {
                    const shouldRestore = deleteTarget?.returnToDrawerTrigger;
                    setDeleteTarget(null);
                    restoreDrawerTriggerIfNeeded(shouldRestore);
                }}
                onDeleted={(deleted) => {
                    const wasOnlyRowOnPage = rows.length <= 1;
                    setDeleteTarget(null);
                    if (detailTarget?.id === deleted.id) {
                        setDetailTarget(null);
                    }
                    if (offset > 0 && wasOnlyRowOnPage) {
                        setOffset((prev) =>
                            Math.max(0, prev - TEACHERS_PAGE_SIZE),
                        );
                    }
                    window.requestAnimationFrame(() => {
                        addButtonRef.current?.focus();
                    });
                    notify({
                        title: 'Đã xóa hồ sơ giáo viên',
                        description: `${deleted.full_name} (${deleted.teacher_code})`,
                        tone: 'info',
                    });
                }}
            />

            <TeacherDetailDrawer
                teacherId={detailTarget?.id ?? null}
                fallbackTeacher={detailTarget}
                schoolsById={schoolsById}
                canManage={canManageTeachers}
                defaultSemesterId={activeContext?.semester_id}
                returnFocusRef={drawerTriggerRef}
                onClose={() => setDetailTarget(null)}
                onEdit={(teacher) => {
                    setDetailTarget(null);
                    setFormState({
                        open: true,
                        teacher,
                        returnToDrawerTrigger: true,
                    });
                }}
                onDelete={(teacher) => {
                    setDetailTarget(null);
                    setDeleteTarget({
                        teacher,
                        returnToDrawerTrigger: true,
                    });
                }}
            />
        </div>
    );
}
