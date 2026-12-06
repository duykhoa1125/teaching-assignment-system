import { Select } from '@/shared/ui/select';
import '@/pages/admin/catalog-actions.css';
import '@/pages/preparation/preparation-ui.css';
import { useSchoolsQuery } from '@/features/teachers/queries';
import { useMemo, useState, type FormEvent } from 'react';
import {
    buildRoundFilters,
    buildSemesterFilters,
    CATALOG_PAGE_SIZE,
    formatCatalogApiError,
    formatAcademicYearLabel,
    formatRoundStatusLabel,
    sliceCatalogPage,
    toAcademicYearRequest,
    toAssignmentRoundRequest,
    toSemesterRequest,
    validateAcademicYearForm,
    validateAssignmentRoundForm,
    validateSemesterForm,
} from '@/features/catalogs/model';
import {
    useAcademicYearsQuery,
    useAssignmentRoundsQuery,
    useDeleteAcademicYearMutation,
    useDeleteAssignmentRoundMutation,
    useDeleteSemesterMutation,
    useSaveAcademicYearMutation,
    useSaveAssignmentRoundMutation,
    useSaveSemesterMutation,
    useSemestersQuery,
} from '@/features/catalogs/queries';
import type {
    AcademicYear,
    AssignmentRound,
    AssignmentRoundStatus,
    Semester,
} from '@/features/catalogs/types';
import { useRoundSelection } from '@/features/preparation/round-context';
import {
    PillBadge,
    RolePageHeader,
    RoleStateCard,
} from '@/features/session/role-ui';
import { useSession } from '@/features/session/use-session';
import { ConfirmDialog, Dialog } from '@/shared/ui/dialog';
import { DatePicker } from '@/shared/ui/date-picker';
import { InputField, SelectField } from '@/shared/ui/fields';
import {
    formatDate,
    formatDateRange,
    formatDateTime,
} from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { DataTable, Pagination, type Column } from '@/shared/ui/table';
import { useToast } from '@/shared/ui/toast-context';

type PeriodTab = 'rounds' | 'semesters' | 'years';

type RoundDraft = {
    semester_id: string;
    round_code: string;
    status: AssignmentRoundStatus;
    opens_at: string;
    opens_time: string;
    closes_at: string;
    closes_time: string;
};

type SemesterDraft = {
    academic_year_id: string;
    semester_no: string;
    starts_on: string;
    ends_on: string;
};

type YearDraft = {
    school_id: string;
    year_code: string;
    starts_on: string;
    ends_on: string;
};

type DeleteTarget =
    | { kind: 'round'; row: AssignmentRound }
    | { kind: 'semester'; row: Semester }
    | { kind: 'year'; row: AcademicYear };

function toDateTimeLocalValue(value: string): string {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return '';
    const pad = (part: number) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoDateTimeValue(value: string): string {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function splitIsoDateTimeLocal(isoValue: string): {
    date: string;
    time: string;
} {
    const local = toDateTimeLocalValue(isoValue);
    if (!local) return { date: '', time: '' };
    const [date = '', time = ''] = local.split('T');
    return { date, time };
}

const TIME_24H_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function AdminPeriodsPage() {
    const toast = useToast();
    const { isMockMode, account, contextId, activeContext } = useSession();
    const [tab, setTab] = useState<PeriodTab>('rounds');

    const sessionSchoolId =
        !isMockMode && account && account.school_id > 0
            ? account.school_id
            : undefined;
    const canWriteRounds =
        isMockMode || Boolean(account?.roles.includes('ACADEMIC_MANAGER'));

    const [roundSemesterFilter, setRoundSemesterFilter] = useState('');
    const [roundStatusFilter, setRoundStatusFilter] = useState<
        AssignmentRoundStatus | ''
    >('');
    const [roundOffset, setRoundOffset] = useState(0);

    const [semesterYearFilter, setSemesterYearFilter] = useState('');
    const [semesterOffset, setSemesterOffset] = useState(0);
    const [yearOffset, setYearOffset] = useState(0);

    const allYearsQuery = useAcademicYearsQuery({
        school_id: sessionSchoolId,
        limit: 100,
        offset: 0,
    });
    const allSemestersQuery = useSemestersQuery({ limit: 100, offset: 0 });
    const allRoundsQuery = useAssignmentRoundsQuery({ limit: 100, offset: 0 });

    const roundFilters = useMemo(
        () =>
            buildRoundFilters({
                semesterId: roundSemesterFilter
                    ? Number(roundSemesterFilter)
                    : null,
                status: roundStatusFilter,
                offset: roundOffset,
                limit: CATALOG_PAGE_SIZE,
            }),
        [roundSemesterFilter, roundStatusFilter, roundOffset],
    );
    const roundsQuery = useAssignmentRoundsQuery(roundFilters);

    const semesterFilters = useMemo(
        () =>
            buildSemesterFilters(
                semesterYearFilter ? Number(semesterYearFilter) : null,
                semesterOffset,
                CATALOG_PAGE_SIZE,
            ),
        [semesterYearFilter, semesterOffset],
    );
    const semestersPageQuery = useSemestersQuery(semesterFilters);

    const yearsPageQuery = useAcademicYearsQuery({
        school_id: sessionSchoolId,
        limit: CATALOG_PAGE_SIZE + 1,
        offset: yearOffset,
    });

    const saveRoundMutation = useSaveAssignmentRoundMutation();
    const deleteRoundMutation = useDeleteAssignmentRoundMutation();
    const saveSemesterMutation = useSaveSemesterMutation();
    const deleteSemesterMutation = useDeleteSemesterMutation();
    const saveYearMutation = useSaveAcademicYearMutation();
    const deleteYearMutation = useDeleteAcademicYearMutation();

    const [roundModal, setRoundModal] = useState<{
        editing: AssignmentRound | null;
        draft: RoundDraft;
        errors: Record<string, string>;
        submitError: string | null;
    } | null>(null);

    const [semesterModal, setSemesterModal] = useState<{
        editing: Semester | null;
        draft: SemesterDraft;
        errors: Record<string, string>;
        submitError: string | null;
    } | null>(null);

    const [yearModal, setYearModal] = useState<{
        editing: AcademicYear | null;
        draft: YearDraft;
        errors: Record<string, string>;
        submitError: string | null;
    } | null>(null);

    const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

    const schoolsQuery = useSchoolsQuery();
    const years = useMemo(() => allYearsQuery.data ?? [], [allYearsQuery.data]);
    const semesters = useMemo(
        () => allSemestersQuery.data ?? [],
        [allSemestersQuery.data],
    );
    const rounds = allRoundsQuery.data ?? [];
    const yearMap = useMemo(
        () => new Map(years.map((y) => [y.id, y])),
        [years],
    );
    const schoolNames = new Map(
        (schoolsQuery.data ?? []).map((school) => [school.id, school.name]),
    );
    const yearLabel = (id: number) => {
        const year = yearMap.get(id);
        return year
            ? formatAcademicYearLabel(year, schoolNames.get(year.school_id))
            : `Năm học #${id}`;
    };

    const semesterMap = useMemo(
        () => new Map(semesters.map((s) => [s.id, s])),
        [semesters],
    );

    const { activeRound } = useRoundSelection(
        rounds,
        contextId,
        activeContext?.round,
        activeContext?.round_id,
    );

    const roundsPage = sliceCatalogPage(
        roundsQuery.data ?? [],
        CATALOG_PAGE_SIZE,
    );
    const semestersPage = sliceCatalogPage(
        semestersPageQuery.data ?? [],
        CATALOG_PAGE_SIZE,
    );
    const yearsPage = sliceCatalogPage(
        yearsPageQuery.data ?? [],
        CATALOG_PAGE_SIZE,
    );

    const openCreateModal = () => {
        if (tab === 'rounds') {
            setRoundModal({
                editing: null,
                draft: {
                    semester_id: semesters[0] ? String(semesters[0].id) : '',
                    round_code: '',
                    status: 'DRAFT',
                    opens_at: '',
                    opens_time: '',
                    closes_at: '',
                    closes_time: '',
                },
                errors: {},
                submitError: null,
            });
            return;
        }
        if (tab === 'semesters') {
            setSemesterModal({
                editing: null,
                draft: {
                    academic_year_id: years[0] ? String(years[0].id) : '',
                    semester_no: '1',
                    starts_on: '2026-08-01',
                    ends_on: '2026-12-31',
                },
                errors: {},
                submitError: null,
            });
            return;
        }
        const defaultSchool =
            sessionSchoolId ?? schoolsQuery.data?.[0]?.id ?? '';
        setYearModal({
            editing: null,
            draft: {
                school_id: defaultSchool ? String(defaultSchool) : '',
                year_code: '',
                starts_on: '2027-08-01',
                ends_on: '2028-05-31',
            },
            errors: {},
            submitError: null,
        });
    };

    const handleSaveRound = async (event: FormEvent) => {
        event.preventDefault();
        if (!roundModal) return;
        const opensParts = splitIsoDateTimeLocal(roundModal.draft.opens_at);
        const closesParts = splitIsoDateTimeLocal(roundModal.draft.closes_at);
        const opensTimeTrimmed = roundModal.draft.opens_time.trim();
        const closesTimeTrimmed = roundModal.draft.closes_time.trim();
        const normalizedOpensAt = opensParts.date
            ? toIsoDateTimeValue(
                  `${opensParts.date}T${TIME_24H_PATTERN.test(opensTimeTrimmed) ? opensTimeTrimmed : '00:00'}`,
              )
            : '';
        const normalizedClosesAt = closesParts.date
            ? toIsoDateTimeValue(
                  `${closesParts.date}T${TIME_24H_PATTERN.test(closesTimeTrimmed) ? closesTimeTrimmed : '00:00'}`,
              )
            : '';
        const errors = validateAssignmentRoundForm({
            ...roundModal.draft,
            opens_at: normalizedOpensAt,
            closes_at: normalizedClosesAt,
        });
        if (
            opensParts.date &&
            opensTimeTrimmed &&
            !TIME_24H_PATTERN.test(opensTimeTrimmed)
        ) {
            errors.opens_at =
                'Giờ mở đợt phải đúng định dạng 24 giờ HH:mm (ví dụ 08:00).';
        }
        if (
            closesParts.date &&
            closesTimeTrimmed &&
            !TIME_24H_PATTERN.test(closesTimeTrimmed)
        ) {
            errors.closes_at =
                'Giờ đóng đợt phải đúng định dạng 24 giờ HH:mm (ví dụ 17:30).';
        }
        if (Object.keys(errors).length > 0) {
            setRoundModal({ ...roundModal, errors, submitError: null });
            return;
        }
        try {
            const saved = await saveRoundMutation.mutateAsync({
                id: roundModal.editing?.id,
                payload: toAssignmentRoundRequest({
                    ...roundModal.draft,
                    opens_at: normalizedOpensAt,
                    closes_at: normalizedClosesAt,
                    scope_confirmed_by:
                        roundModal.editing?.scope_confirmed_by ?? null,
                    scope_confirmed_at:
                        roundModal.editing?.scope_confirmed_at ?? null,
                }),
            });
            setRoundModal(null);
            toast({
                title: roundModal.editing
                    ? `Đã cập nhật đợt ${saved.round_code}`
                    : `Đã tạo đợt ${saved.round_code}`,
                tone: 'success',
            });
        } catch (error) {
            setRoundModal({
                ...roundModal,
                submitError: formatCatalogApiError(error),
            });
        }
    };

    const handleSaveSemester = async (event: FormEvent) => {
        event.preventDefault();
        if (!semesterModal) return;
        const errors = validateSemesterForm(semesterModal.draft);
        if (Object.keys(errors).length > 0) {
            setSemesterModal({ ...semesterModal, errors, submitError: null });
            return;
        }
        try {
            const saved = await saveSemesterMutation.mutateAsync({
                id: semesterModal.editing?.id,
                payload: toSemesterRequest(semesterModal.draft),
            });
            setSemesterModal(null);
            toast({
                title: semesterModal.editing
                    ? `Đã cập nhật Học kỳ ${saved.semester_no}`
                    : `Đã thêm Học kỳ ${saved.semester_no}`,
                tone: 'success',
            });
        } catch (error) {
            setSemesterModal({
                ...semesterModal,
                submitError: formatCatalogApiError(error),
            });
        }
    };

    const handleSaveYear = async (event: FormEvent) => {
        event.preventDefault();
        if (!yearModal) return;
        const errors = validateAcademicYearForm(yearModal.draft);
        if (Object.keys(errors).length > 0) {
            setYearModal({ ...yearModal, errors, submitError: null });
            return;
        }
        try {
            const saved = await saveYearMutation.mutateAsync({
                id: yearModal.editing?.id,
                payload: toAcademicYearRequest(yearModal.draft),
            });
            setYearModal(null);
            toast({
                title: yearModal.editing
                    ? `Đã cập nhật năm học ${saved.year_code}`
                    : `Đã thêm năm học ${saved.year_code}`,
                tone: 'success',
            });
        } catch (error) {
            setYearModal({
                ...yearModal,
                submitError: formatCatalogApiError(error),
            });
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            if (deleteTarget.kind === 'round') {
                await deleteRoundMutation.mutateAsync(deleteTarget.row.id);
                toast({
                    title: `Đã xóa đợt ${deleteTarget.row.round_code}`,
                    tone: 'success',
                });
            } else if (deleteTarget.kind === 'semester') {
                await deleteSemesterMutation.mutateAsync(deleteTarget.row.id);
                toast({
                    title: `Đã xóa Học kỳ ${deleteTarget.row.semester_no}`,
                    tone: 'success',
                });
            } else {
                await deleteYearMutation.mutateAsync(deleteTarget.row.id);
                toast({
                    title: `Đã xóa năm học ${deleteTarget.row.year_code}`,
                    tone: 'success',
                });
            }
            setDeleteTarget(null);
        } catch (error) {
            setDeleteTarget(null);
            toast({
                title: 'Không thể xóa bản ghi',
                description: formatCatalogApiError(error),
                tone: 'error',
            });
        }
    };

    const roundTone = (status: AssignmentRoundStatus) => {
        if (status === 'ACTIVE' || status === 'IN_PROGRESS') return '';
        if (status === 'DRAFT' || status === 'PREPARING') return 'amber';
        return 'gray';
    };

    const roundColumns: Column<AssignmentRound>[] = [
        {
            key: 'code',
            title: 'ĐỢT PHÂN CÔNG',
            render: (row) => (
                <div className="round-code-label">
                    <strong>{row.round_code}</strong>
                    {activeRound?.id === row.id ? (
                        <PillBadge label="Đang chọn" dot />
                    ) : null}
                </div>
            ),
        },
        {
            key: 'semester',
            title: 'HỌC KỲ / NĂM',
            render: (row) => {
                const sem = semesterMap.get(row.semester_id);
                const yr = sem ? yearMap.get(sem.academic_year_id) : undefined;
                if (!sem) return `Học kỳ #${row.semester_id}`;
                const schoolName = yr
                    ? schoolNames.get(yr.school_id)
                    : undefined;
                const detailLine = [
                    schoolName,
                    formatDateRange(sem.starts_on, sem.ends_on, '—'),
                ]
                    .filter(Boolean)
                    .join(' · ');
                return (
                    <span className="stack">
                        <strong>
                            {`HK${sem.semester_no}${yr ? ` · ${yr.year_code}` : ''}`}
                        </strong>
                        <small className="muted">{detailLine}</small>
                    </span>
                );
            },
        },
        {
            key: 'status',
            title: 'TRẠNG THÁI',
            render: (row) => (
                <PillBadge
                    tone={roundTone(row.status)}
                    dot
                    label={formatRoundStatusLabel(row.status)}
                />
            ),
        },
        {
            key: 'scope',
            title: 'PHẠM VI',
            render: (row) => (
                <PillBadge
                    tone={row.scope_confirmed_at ? '' : 'amber'}
                    label={
                        row.scope_confirmed_at ? 'Đã xác nhận' : 'Chưa xác nhận'
                    }
                />
            ),
        },
        {
            key: 'revision',
            title: 'MÃ NGUỒN',
            render: (row) => (
                <span className="stack">
                    {row.source_revision_token ? (
                        <PillBadge tone="" label="Đã ghi nhận nguồn" />
                    ) : (
                        <span className="muted">Chưa phát sinh</span>
                    )}
                    <small className="muted">
                        Cập nhật:{' '}
                        {row.source_updated_at ? (
                            <time dateTime={row.source_updated_at}>
                                {formatDateTime(row.source_updated_at)}
                            </time>
                        ) : (
                            'Chưa cập nhật'
                        )}
                    </small>
                </span>
            ),
        },
        {
            key: 'actions',
            title: 'THAO TÁC',
            align: 'right',
            render: (row) =>
                canWriteRounds ? (
                    <div
                        className="catalog-row-actions"
                        style={{ justifyContent: 'flex-end' }}
                    >
                        <button
                            type="button"
                            aria-label="Sửa"
                            title="Sửa"
                            className="icon-btn"
                            onClick={() => {
                                const opensParts = splitIsoDateTimeLocal(
                                    row.opens_at ?? '',
                                );
                                const closesParts = splitIsoDateTimeLocal(
                                    row.closes_at ?? '',
                                );
                                setRoundModal({
                                    editing: row,
                                    draft: {
                                        semester_id: String(row.semester_id),
                                        round_code: row.round_code,
                                        status: row.status,
                                        opens_at: row.opens_at ?? '',
                                        opens_time: opensParts.time,
                                        closes_at: row.closes_at ?? '',
                                        closes_time: closesParts.time,
                                    },
                                    errors: {},
                                    submitError: null,
                                });
                            }}
                        >
                            <Icon name="edit" />
                        </button>
                        <button
                            type="button"
                            aria-label={
                                row.status !== 'DRAFT'
                                    ? 'Chỉ được xóa đợt đang ở trạng thái Bản nháp'
                                    : 'Xóa'
                            }
                            title={
                                row.status !== 'DRAFT'
                                    ? 'Chỉ được xóa đợt đang ở trạng thái Bản nháp'
                                    : 'Xóa'
                            }
                            disabled={row.status !== 'DRAFT'}
                            className="icon-btn catalog-delete-action"
                            onClick={() =>
                                setDeleteTarget({ kind: 'round', row })
                            }
                        >
                            <Icon name="trash" />
                        </button>
                    </div>
                ) : (
                    <span className="muted">Chỉ xem</span>
                ),
        },
    ];

    const semesterColumns: Column<Semester>[] = [
        {
            key: 'no',
            title: 'HỌC KỲ',
            render: (row) => <strong>Học kỳ {row.semester_no}</strong>,
        },
        {
            key: 'year',
            title: 'NĂM HỌC',
            render: (row) => yearLabel(row.academic_year_id),
        },
        {
            key: 'range',
            title: 'KHOẢNG THỜI GIAN',
            render: (row) => formatDateRange(row.starts_on, row.ends_on, '—'),
        },
        {
            key: 'actions',
            title: 'THAO TÁC',
            align: 'right',
            render: (row) => (
                <div
                    className="catalog-row-actions"
                    style={{ justifyContent: 'flex-end' }}
                >
                    <button
                        type="button"
                        title="Sửa"
                        aria-label={`Sửa học kỳ ${row.semester_no}`}
                        className="icon-btn"
                        onClick={() =>
                            setSemesterModal({
                                editing: row,
                                draft: {
                                    academic_year_id: String(
                                        row.academic_year_id,
                                    ),
                                    semester_no: String(row.semester_no),
                                    starts_on: row.starts_on,
                                    ends_on: row.ends_on,
                                },
                                errors: {},
                                submitError: null,
                            })
                        }
                    >
                        <Icon name="edit" />
                    </button>
                    <button
                        type="button"
                        title="Xóa"
                        aria-label={`Xóa học kỳ ${row.semester_no}`}
                        className="icon-btn catalog-delete-action"
                        onClick={() =>
                            setDeleteTarget({ kind: 'semester', row })
                        }
                    >
                        <Icon name="trash" />
                    </button>
                </div>
            ),
        },
    ];

    const yearColumns: Column<AcademicYear>[] = [
        {
            key: 'code',
            title: 'NĂM HỌC',
            render: (row) => <strong>{row.year_code}</strong>,
        },
        {
            key: 'school',
            title: 'ĐƠN VỊ',
            render: (row) =>
                schoolNames.get(row.school_id) ?? `Trường #${row.school_id}`,
        },
        {
            key: 'range',
            title: 'KHOẢNG THỜI GIAN',
            render: (row) => formatDateRange(row.starts_on, row.ends_on, '—'),
        },
        {
            key: 'actions',
            title: 'THAO TÁC',
            align: 'right',
            render: (row) => (
                <div
                    className="catalog-row-actions"
                    style={{ justifyContent: 'flex-end' }}
                >
                    <button
                        type="button"
                        title="Sửa"
                        aria-label={`Sửa năm học ${row.year_code}`}
                        className="icon-btn"
                        onClick={() =>
                            setYearModal({
                                editing: row,
                                draft: {
                                    school_id: String(row.school_id),
                                    year_code: row.year_code,
                                    starts_on: row.starts_on,
                                    ends_on: row.ends_on,
                                },
                                errors: {},
                                submitError: null,
                            })
                        }
                    >
                        <Icon name="edit" />
                    </button>
                    <button
                        type="button"
                        title="Xóa"
                        aria-label={`Xóa năm học ${row.year_code}`}
                        className="icon-btn catalog-delete-action"
                        onClick={() => setDeleteTarget({ kind: 'year', row })}
                    >
                        <Icon name="trash" />
                    </button>
                </div>
            ),
        },
    ];

    const activeQuery =
        tab === 'rounds'
            ? roundsQuery
            : tab === 'semesters'
              ? semestersPageQuery
              : yearsPageQuery;

    return (
        <div className="admin-overview fe05-page">
            <div className="page-toolbar">
                <RolePageHeader
                    title="Năm học & đợt"
                    description="Năm học, học kỳ, đợt và bộ quy tắc được ghi nhận cùng nhau."
                    actions={
                        tab !== 'rounds' || canWriteRounds ? (
                            <div className="mvp-actions">
                                <button
                                    type="button"
                                    className="btn primary"
                                    onClick={openCreateModal}
                                >
                                    <Icon name="plus" />
                                    {tab === 'rounds'
                                        ? 'Thêm đợt phân công'
                                        : tab === 'semesters'
                                          ? 'Thêm học kỳ'
                                          : 'Thêm năm học'}
                                </button>
                            </div>
                        ) : (
                            <span className="pill gray">
                                Đợt phân công do Quản lý đào tạo chỉnh sửa
                            </span>
                        )
                    }
                />

                <div>
                    <div
                        className="mvp-tabs"
                        role="tablist"
                        aria-label="Nhóm mốc thời gian"
                    >
                        {(
                            [
                                ['rounds', 'Đợt phân công'],
                                ['semesters', 'Học kỳ'],
                                ['years', 'Năm học'],
                            ] as const
                        ).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={tab === id}
                                className={tab === id ? 'active' : ''}
                                onClick={() => setTab(id)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {tab === 'rounds' ? (
                <div className="mvp-filter section-gap">
                    <Select
                        aria-label="Lọc theo học kỳ"
                        value={roundSemesterFilter}
                        onChange={(e) => {
                            setRoundSemesterFilter(e.target.value);
                            setRoundOffset(0);
                        }}
                    >
                        <option value="">Tất cả học kỳ</option>
                        {semesters.map((s) => (
                            <option key={s.id} value={s.id}>
                                HK{s.semester_no} ·{' '}
                                {yearLabel(s.academic_year_id)}
                            </option>
                        ))}
                    </Select>
                    <Select
                        aria-label="Lọc theo trạng thái đợt"
                        value={roundStatusFilter}
                        onChange={(e) => {
                            setRoundStatusFilter(
                                e.target.value as AssignmentRoundStatus | '',
                            );
                            setRoundOffset(0);
                        }}
                    >
                        <option value="">Tất cả trạng thái</option>
                        <option value="PREPARING">Đang chuẩn bị</option>
                        <option value="DRAFT">Bản nháp</option>
                        <option value="ACTIVE">Đang mở</option>
                        <option value="IN_PROGRESS">Đang phân công</option>
                        <option value="CLOSED">Đã đóng</option>
                        <option value="ARCHIVED">Lưu trữ</option>
                    </Select>
                    {roundSemesterFilter || roundStatusFilter ? (
                        <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                                setRoundSemesterFilter('');
                                setRoundStatusFilter('');
                                setRoundOffset(0);
                            }}
                        >
                            Xóa bộ lọc
                        </button>
                    ) : null}
                </div>
            ) : null}

            {tab === 'semesters' ? (
                <div className="mvp-filter section-gap">
                    <Select
                        aria-label="Lọc theo năm học"
                        value={semesterYearFilter}
                        onChange={(e) => {
                            setSemesterYearFilter(e.target.value);
                            setSemesterOffset(0);
                        }}
                    >
                        <option value="">Tất cả năm học</option>
                        {years.map((y) => (
                            <option key={y.id} value={y.id}>
                                {yearLabel(y.id)}
                            </option>
                        ))}
                    </Select>
                    {semesterYearFilter ? (
                        <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                                setSemesterYearFilter('');
                                setSemesterOffset(0);
                            }}
                        >
                            Xóa bộ lọc
                        </button>
                    ) : null}
                </div>
            ) : null}

            {activeQuery.isError ? (
                <RoleStateCard
                    kind="error"
                    title="Không tải được dữ liệu chu kỳ thời gian"
                    detail={formatCatalogApiError(activeQuery.error)}
                    actions={
                        <button
                            type="button"
                            className="btn small"
                            onClick={() => void activeQuery.refetch()}
                        >
                            Thử lại
                        </button>
                    }
                />
            ) : (
                <section className="panel">
                    {tab === 'rounds' ? (
                        <>
                            {roundsQuery.isLoading ||
                            (roundsQuery.isPlaceholderData &&
                                roundsPage.items.length === 0) ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách đợt phân công"
                                    columns={roundColumns}
                                    updating={roundsQuery.isFetching}
                                    rows={[]}
                                    rowKey={() => 0}
                                    loading
                                />
                            ) : roundsPage.items.length > 0 ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách đợt phân công"
                                    columns={roundColumns}
                                    updating={roundsQuery.isFetching}
                                    rows={roundsPage.items}
                                    rowKey={(row) => row.id}
                                />
                            ) : (
                                <RoleStateCard
                                    kind="empty"
                                    title="Chưa có đợt phân công nào"
                                    detail="Tạo đợt phân công mới để bắt đầu chuẩn bị dữ liệu."
                                />
                            )}
                            <Pagination
                                offset={roundOffset}
                                limit={CATALOG_PAGE_SIZE}
                                itemCount={roundsPage.items.length}
                                hasNext={roundsPage.hasNext}
                                busy={roundsQuery.isFetching}
                                onPageChange={setRoundOffset}
                            />
                        </>
                    ) : null}

                    {tab === 'semesters' ? (
                        <>
                            {semestersPageQuery.isLoading ||
                            (semestersPageQuery.isPlaceholderData &&
                                semestersPage.items.length === 0) ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách học kỳ"
                                    columns={semesterColumns}
                                    updating={semestersPageQuery.isFetching}
                                    rows={[]}
                                    rowKey={() => 0}
                                    loading
                                />
                            ) : semestersPage.items.length > 0 ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách học kỳ"
                                    columns={semesterColumns}
                                    updating={semestersPageQuery.isFetching}
                                    rows={semestersPage.items}
                                    rowKey={(row) => row.id}
                                />
                            ) : (
                                <RoleStateCard
                                    kind="empty"
                                    title="Chưa có học kỳ nào"
                                    detail="Thêm học kỳ trong năm học để gắn đợt phân công."
                                />
                            )}
                            <Pagination
                                offset={semesterOffset}
                                limit={CATALOG_PAGE_SIZE}
                                itemCount={semestersPage.items.length}
                                hasNext={semestersPage.hasNext}
                                busy={semestersPageQuery.isFetching}
                                onPageChange={setSemesterOffset}
                            />
                        </>
                    ) : null}

                    {tab === 'years' ? (
                        <>
                            {yearsPageQuery.isLoading ||
                            (yearsPageQuery.isPlaceholderData &&
                                yearsPage.items.length === 0) ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách năm học"
                                    columns={yearColumns}
                                    updating={yearsPageQuery.isFetching}
                                    rows={[]}
                                    rowKey={() => 0}
                                    loading
                                />
                            ) : yearsPage.items.length > 0 ? (
                                <DataTable
                                    variant="prototype"
                                    caption="Danh sách năm học"
                                    columns={yearColumns}
                                    updating={yearsPageQuery.isFetching}
                                    rows={yearsPage.items}
                                    rowKey={(row) => row.id}
                                />
                            ) : (
                                <RoleStateCard
                                    kind="empty"
                                    title="Chưa có năm học nào"
                                    detail="Thêm năm học mới cho nhà trường."
                                />
                            )}
                            <Pagination
                                offset={yearOffset}
                                limit={CATALOG_PAGE_SIZE}
                                itemCount={yearsPage.items.length}
                                hasNext={yearsPage.hasNext}
                                busy={yearsPageQuery.isFetching}
                                onPageChange={setYearOffset}
                            />
                        </>
                    ) : null}
                </section>
            )}

            <Dialog
                variant="prototype"
                open={roundModal !== null}
                onOpenChange={(open) => {
                    if (!open) setRoundModal(null);
                }}
                title={
                    roundModal?.editing
                        ? 'Cập nhật đợt phân công'
                        : 'Tạo đợt phân công'
                }
                description="Mã đợt phân công là duy nhất trong cùng học kỳ. Mốc mở và đóng được chọn theo giờ địa phương."
                busy={saveRoundMutation.isPending}
            >
                {roundModal ? (
                    <form className="mvp-form" onSubmit={handleSaveRound}>
                        <SelectField
                            label="Học kỳ"
                            required
                            value={roundModal.draft.semester_id}
                            error={roundModal.errors.semester_id}
                            onChange={(e) =>
                                setRoundModal({
                                    ...roundModal,
                                    draft: {
                                        ...roundModal.draft,
                                        semester_id: e.target.value,
                                    },
                                })
                            }
                        >
                            <option value="">Chọn học kỳ…</option>
                            {semesters.map((s) => {
                                const yearCode =
                                    yearMap
                                        .get(s.academic_year_id)
                                        ?.year_code.replace('-', '–') ??
                                    `Năm học #${s.academic_year_id}`;
                                return (
                                    <option key={s.id} value={s.id}>
                                        Học kỳ {s.semester_no} ({yearCode})
                                    </option>
                                );
                            })}
                        </SelectField>
                        <InputField
                            label="Mã đợt phân công"
                            required
                            value={roundModal.draft.round_code}
                            error={roundModal.errors.round_code}
                            onChange={(e) =>
                                setRoundModal({
                                    ...roundModal,
                                    draft: {
                                        ...roundModal.draft,
                                        round_code: e.target.value,
                                    },
                                })
                            }
                        />
                        <SelectField
                            label="Trạng thái"
                            required
                            value={roundModal.draft.status}
                            error={roundModal.errors.status}
                            onChange={(e) =>
                                setRoundModal({
                                    ...roundModal,
                                    draft: {
                                        ...roundModal.draft,
                                        status: e.target
                                            .value as AssignmentRoundStatus,
                                    },
                                })
                            }
                        >
                            <option value="PREPARING">Đang chuẩn bị</option>
                            <option value="DRAFT">Bản nháp</option>
                            <option value="ACTIVE">Đang mở</option>
                            <option value="IN_PROGRESS">Đang phân công</option>
                            <option value="CLOSED">Đã đóng</option>
                            <option value="ARCHIVED">Lưu trữ</option>
                        </SelectField>
                        {(() => {
                            const opensParts = splitIsoDateTimeLocal(
                                roundModal.draft.opens_at,
                            );
                            const closesParts = splitIsoDateTimeLocal(
                                roundModal.draft.closes_at,
                            );
                            return (
                                <>
                                    <div className="field full">
                                        <label htmlFor="round-opens-date">
                                            Mở đợt lúc (tùy chọn)
                                        </label>
                                        <div className="datetime-pair">
                                            <DatePicker
                                                id="round-opens-date"
                                                name="opens_at_date"
                                                label="Ngày mở đợt"
                                                value={opensParts.date}
                                                ariaInvalid={Boolean(
                                                    roundModal.errors.opens_at,
                                                )}
                                                ariaDescribedBy={
                                                    roundModal.errors.opens_at
                                                        ? 'round-opens-error'
                                                        : undefined
                                                }
                                                onChange={(nextDate) => {
                                                    const currentTime =
                                                        roundModal.draft.opens_time.trim();
                                                    const nextTime = nextDate
                                                        ? currentTime || '00:00'
                                                        : '';
                                                    const validTime =
                                                        TIME_24H_PATTERN.test(
                                                            nextTime,
                                                        )
                                                            ? nextTime
                                                            : '00:00';
                                                    setRoundModal({
                                                        ...roundModal,
                                                        draft: {
                                                            ...roundModal.draft,
                                                            opens_at: nextDate
                                                                ? toIsoDateTimeValue(
                                                                      `${nextDate}T${validTime}`,
                                                                  )
                                                                : '',
                                                            opens_time:
                                                                nextTime,
                                                        },
                                                    });
                                                }}
                                            />
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={5}
                                                placeholder="08:00"
                                                aria-label="Giờ mở đợt (24 giờ HH:mm)"
                                                value={
                                                    roundModal.draft.opens_time
                                                }
                                                disabled={!opensParts.date}
                                                aria-invalid={Boolean(
                                                    roundModal.errors.opens_at,
                                                )}
                                                title={
                                                    opensParts.date
                                                        ? 'Nhập giờ 24h theo định dạng HH:mm (ví dụ 08:00)'
                                                        : 'Chọn ngày trước khi nhập giờ'
                                                }
                                                onChange={(e) => {
                                                    const nextRaw =
                                                        e.target.value;
                                                    const trimmed =
                                                        nextRaw.trim();
                                                    setRoundModal({
                                                        ...roundModal,
                                                        draft: {
                                                            ...roundModal.draft,
                                                            opens_time: nextRaw,
                                                            opens_at:
                                                                opensParts.date &&
                                                                TIME_24H_PATTERN.test(
                                                                    trimmed,
                                                                )
                                                                    ? toIsoDateTimeValue(
                                                                          `${opensParts.date}T${trimmed}`,
                                                                      )
                                                                    : roundModal
                                                                          .draft
                                                                          .opens_at,
                                                        },
                                                    });
                                                }}
                                            />
                                        </div>
                                        {roundModal.errors.opens_at ? (
                                            <p
                                                id="round-opens-error"
                                                className="catalog-field-error"
                                                role="alert"
                                            >
                                                {roundModal.errors.opens_at}
                                            </p>
                                        ) : null}
                                    </div>
                                    <div className="field full">
                                        <label htmlFor="round-closes-date">
                                            Đóng đợt lúc (tùy chọn)
                                        </label>
                                        <div className="datetime-pair">
                                            <DatePicker
                                                id="round-closes-date"
                                                name="closes_at_date"
                                                label="Ngày đóng đợt"
                                                value={closesParts.date}
                                                ariaInvalid={Boolean(
                                                    roundModal.errors.closes_at,
                                                )}
                                                ariaDescribedBy={
                                                    roundModal.errors.closes_at
                                                        ? 'round-closes-error'
                                                        : undefined
                                                }
                                                onChange={(nextDate) => {
                                                    const currentTime =
                                                        roundModal.draft.closes_time.trim();
                                                    const nextTime = nextDate
                                                        ? currentTime || '00:00'
                                                        : '';
                                                    const validTime =
                                                        TIME_24H_PATTERN.test(
                                                            nextTime,
                                                        )
                                                            ? nextTime
                                                            : '00:00';
                                                    setRoundModal({
                                                        ...roundModal,
                                                        draft: {
                                                            ...roundModal.draft,
                                                            closes_at: nextDate
                                                                ? toIsoDateTimeValue(
                                                                      `${nextDate}T${validTime}`,
                                                                  )
                                                                : '',
                                                            closes_time:
                                                                nextTime,
                                                        },
                                                    });
                                                }}
                                            />
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={5}
                                                placeholder="17:30"
                                                aria-label="Giờ đóng đợt (24 giờ HH:mm)"
                                                value={
                                                    roundModal.draft.closes_time
                                                }
                                                disabled={!closesParts.date}
                                                aria-invalid={Boolean(
                                                    roundModal.errors.closes_at,
                                                )}
                                                title={
                                                    closesParts.date
                                                        ? 'Nhập giờ 24h theo định dạng HH:mm (ví dụ 17:30)'
                                                        : 'Chọn ngày trước khi nhập giờ'
                                                }
                                                onChange={(e) => {
                                                    const nextRaw =
                                                        e.target.value;
                                                    const trimmed =
                                                        nextRaw.trim();
                                                    setRoundModal({
                                                        ...roundModal,
                                                        draft: {
                                                            ...roundModal.draft,
                                                            closes_time:
                                                                nextRaw,
                                                            closes_at:
                                                                closesParts.date &&
                                                                TIME_24H_PATTERN.test(
                                                                    trimmed,
                                                                )
                                                                    ? toIsoDateTimeValue(
                                                                          `${closesParts.date}T${trimmed}`,
                                                                      )
                                                                    : roundModal
                                                                          .draft
                                                                          .closes_at,
                                                        },
                                                    });
                                                }}
                                            />
                                        </div>
                                        {roundModal.errors.closes_at ? (
                                            <p
                                                id="round-closes-error"
                                                className="catalog-field-error"
                                                role="alert"
                                            >
                                                {roundModal.errors.closes_at}
                                            </p>
                                        ) : null}
                                    </div>
                                </>
                            );
                        })()}
                        <div className="mvp-note full">
                            {roundModal.editing?.source_revision_token
                                ? 'Phiên bản nguồn hiện tại sẽ tự cập nhật khi dữ liệu chuẩn bị thay đổi.'
                                : 'Phiên bản nguồn và xác nhận phạm vi được quản lý tự động khi chuẩn bị dữ liệu.'}
                        </div>
                        {roundModal.submitError ? (
                            <p className="mvp-error full" role="alert">
                                {roundModal.submitError}
                            </p>
                        ) : null}
                        <div className="modal-footer full">
                            <button
                                type="button"
                                className="btn"
                                disabled={saveRoundMutation.isPending}
                                onClick={() => setRoundModal(null)}
                            >
                                Hủy
                            </button>
                            <button
                                type="submit"
                                className="btn primary"
                                disabled={saveRoundMutation.isPending}
                            >
                                {saveRoundMutation.isPending
                                    ? 'Đang lưu…'
                                    : 'Lưu đợt phân công'}
                            </button>
                        </div>
                    </form>
                ) : null}
            </Dialog>

            <Dialog
                variant="prototype"
                open={semesterModal !== null}
                onOpenChange={(open) => {
                    if (!open) setSemesterModal(null);
                }}
                title={
                    semesterModal?.editing ? 'Cập nhật học kỳ' : 'Thêm học kỳ'
                }
                description="Ngày học kỳ phải nằm trong năm học và không chồng lấn học kỳ khác."
                busy={saveSemesterMutation.isPending}
            >
                {semesterModal ? (
                    <form className="mvp-form" onSubmit={handleSaveSemester}>
                        <SelectField
                            label="Năm học"
                            required
                            value={semesterModal.draft.academic_year_id}
                            error={semesterModal.errors.academic_year_id}
                            onChange={(e) =>
                                setSemesterModal({
                                    ...semesterModal,
                                    draft: {
                                        ...semesterModal.draft,
                                        academic_year_id: e.target.value,
                                    },
                                })
                            }
                        >
                            <option value="">Chọn năm học…</option>
                            {years.map((y) => (
                                <option key={y.id} value={y.id}>
                                    {yearLabel(y.id)} ({formatDate(y.starts_on)}{' '}
                                    → {formatDate(y.ends_on)})
                                </option>
                            ))}
                        </SelectField>
                        <InputField
                            label="Số thứ tự học kỳ"
                            type="number"
                            min={1}
                            max={4}
                            required
                            value={semesterModal.draft.semester_no}
                            error={semesterModal.errors.semester_no}
                            onChange={(e) =>
                                setSemesterModal({
                                    ...semesterModal,
                                    draft: {
                                        ...semesterModal.draft,
                                        semester_no: e.target.value,
                                    },
                                })
                            }
                        />
                        <div className="field">
                            <label htmlFor="semester-starts-on">
                                Ngày bắt đầu
                                <span
                                    className="required-marker"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </label>
                            <DatePicker
                                id="semester-starts-on"
                                name="semester_starts_on"
                                label="Ngày bắt đầu học kỳ"
                                value={semesterModal.draft.starts_on}
                                ariaInvalid={Boolean(
                                    semesterModal.errors.starts_on,
                                )}
                                ariaDescribedBy={
                                    semesterModal.errors.starts_on
                                        ? 'semester-starts-on-error'
                                        : undefined
                                }
                                onChange={(nextValue) =>
                                    setSemesterModal({
                                        ...semesterModal,
                                        draft: {
                                            ...semesterModal.draft,
                                            starts_on: nextValue,
                                        },
                                    })
                                }
                            />
                            {semesterModal.errors.starts_on ? (
                                <p
                                    id="semester-starts-on-error"
                                    className="catalog-field-error"
                                    role="alert"
                                >
                                    {semesterModal.errors.starts_on}
                                </p>
                            ) : null}
                        </div>
                        <div className="field">
                            <label htmlFor="semester-ends-on">
                                Ngày kết thúc
                                <span
                                    className="required-marker"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </label>
                            <DatePicker
                                id="semester-ends-on"
                                name="semester_ends_on"
                                label="Ngày kết thúc học kỳ"
                                value={semesterModal.draft.ends_on}
                                ariaInvalid={Boolean(
                                    semesterModal.errors.ends_on,
                                )}
                                ariaDescribedBy={
                                    semesterModal.errors.ends_on
                                        ? 'semester-ends-on-error'
                                        : undefined
                                }
                                onChange={(nextValue) =>
                                    setSemesterModal({
                                        ...semesterModal,
                                        draft: {
                                            ...semesterModal.draft,
                                            ends_on: nextValue,
                                        },
                                    })
                                }
                            />
                            {semesterModal.errors.ends_on ? (
                                <p
                                    id="semester-ends-on-error"
                                    className="catalog-field-error"
                                    role="alert"
                                >
                                    {semesterModal.errors.ends_on}
                                </p>
                            ) : null}
                        </div>
                        {semesterModal.submitError ? (
                            <p className="mvp-error full" role="alert">
                                {semesterModal.submitError}
                            </p>
                        ) : null}
                        <div className="modal-footer full">
                            <button
                                type="button"
                                className="btn"
                                disabled={saveSemesterMutation.isPending}
                                onClick={() => setSemesterModal(null)}
                            >
                                Hủy
                            </button>
                            <button
                                type="submit"
                                className="btn primary"
                                disabled={saveSemesterMutation.isPending}
                            >
                                {saveSemesterMutation.isPending
                                    ? 'Đang lưu…'
                                    : 'Lưu học kỳ'}
                            </button>
                        </div>
                    </form>
                ) : null}
            </Dialog>

            <Dialog
                variant="prototype"
                open={yearModal !== null}
                onOpenChange={(open) => {
                    if (!open) setYearModal(null);
                }}
                title={yearModal?.editing ? 'Cập nhật năm học' : 'Thêm năm học'}
                description="Không được chồng lấn ngày hiệu lực với năm học khác cùng trường."
                busy={saveYearMutation.isPending}
            >
                {yearModal ? (
                    <form className="mvp-form" onSubmit={handleSaveYear}>
                        <InputField
                            label="Mã năm học"
                            required
                            placeholder="2027-2028"
                            value={yearModal.draft.year_code}
                            error={yearModal.errors.year_code}
                            onChange={(e) =>
                                setYearModal({
                                    ...yearModal,
                                    draft: {
                                        ...yearModal.draft,
                                        year_code: e.target.value,
                                    },
                                })
                            }
                        />
                        <SelectField
                            label="Trường"
                            required
                            value={yearModal.draft.school_id}
                            error={yearModal.errors.school_id}
                            disabled={
                                saveYearMutation.isPending ||
                                (schoolsQuery.data ?? []).length === 0
                            }
                            onChange={(e) =>
                                setYearModal({
                                    ...yearModal,
                                    draft: {
                                        ...yearModal.draft,
                                        school_id: e.target.value,
                                    },
                                })
                            }
                        >
                            <option value="">Chọn trường…</option>
                            {(schoolsQuery.data ?? []).map((school) => (
                                <option key={school.id} value={school.id}>
                                    {school.name}
                                </option>
                            ))}
                        </SelectField>
                        <div className="field">
                            <label htmlFor="year-starts-on">
                                Ngày bắt đầu
                                <span
                                    className="required-marker"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </label>
                            <DatePicker
                                id="year-starts-on"
                                name="year_starts_on"
                                label="Ngày bắt đầu năm học"
                                value={yearModal.draft.starts_on}
                                ariaInvalid={Boolean(
                                    yearModal.errors.starts_on,
                                )}
                                ariaDescribedBy={
                                    yearModal.errors.starts_on
                                        ? 'year-starts-on-error'
                                        : undefined
                                }
                                onChange={(nextValue) =>
                                    setYearModal({
                                        ...yearModal,
                                        draft: {
                                            ...yearModal.draft,
                                            starts_on: nextValue,
                                        },
                                    })
                                }
                            />
                            {yearModal.errors.starts_on ? (
                                <p
                                    id="year-starts-on-error"
                                    className="catalog-field-error"
                                    role="alert"
                                >
                                    {yearModal.errors.starts_on}
                                </p>
                            ) : null}
                        </div>
                        <div className="field">
                            <label htmlFor="year-ends-on">
                                Ngày kết thúc
                                <span
                                    className="required-marker"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </label>
                            <DatePicker
                                id="year-ends-on"
                                name="year_ends_on"
                                label="Ngày kết thúc năm học"
                                value={yearModal.draft.ends_on}
                                ariaInvalid={Boolean(yearModal.errors.ends_on)}
                                ariaDescribedBy={
                                    yearModal.errors.ends_on
                                        ? 'year-ends-on-error'
                                        : undefined
                                }
                                onChange={(nextValue) =>
                                    setYearModal({
                                        ...yearModal,
                                        draft: {
                                            ...yearModal.draft,
                                            ends_on: nextValue,
                                        },
                                    })
                                }
                            />
                            {yearModal.errors.ends_on ? (
                                <p
                                    id="year-ends-on-error"
                                    className="catalog-field-error"
                                    role="alert"
                                >
                                    {yearModal.errors.ends_on}
                                </p>
                            ) : null}
                        </div>
                        {yearModal.submitError ? (
                            <p className="mvp-error full" role="alert">
                                {yearModal.submitError}
                            </p>
                        ) : null}
                        <div className="modal-footer full">
                            <button
                                type="button"
                                className="btn"
                                disabled={saveYearMutation.isPending}
                                onClick={() => setYearModal(null)}
                            >
                                Hủy
                            </button>
                            <button
                                type="submit"
                                className="btn primary"
                                disabled={saveYearMutation.isPending}
                            >
                                {saveYearMutation.isPending
                                    ? 'Đang lưu…'
                                    : 'Lưu năm học'}
                            </button>
                        </div>
                    </form>
                ) : null}
            </Dialog>

            <ConfirmDialog
                variant="prototype"
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setDeleteTarget(null);
                }}
                title="Xác nhận xóa bản ghi thời gian"
                description="Nếu đợt phân công, học kỳ hoặc năm học đã có dữ liệu phụ thuộc (lớp học, phạm vi, nhu cầu), hệ thống sẽ chặn xóa cứng."
                confirmLabel="Xác nhận xóa"
                destructive
                busy={
                    deleteRoundMutation.isPending ||
                    deleteSemesterMutation.isPending ||
                    deleteYearMutation.isPending
                }
                onConfirm={() => void handleConfirmDelete()}
            />
        </div>
    );
}
