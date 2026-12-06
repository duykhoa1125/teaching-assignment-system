import { StateIllustration } from '@/shared/ui/state-illustration';
import './teacher-pages.css';
import { Select } from '@/shared/ui/select';
import { useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
    useAcademicYearsQuery,
    useSemestersQuery,
} from '@/features/catalogs/queries';
import {
    FEEDBACK_TYPE_LABELS,
    formatGovernanceDateTime,
    validateFeedbackSubmission,
} from '@/features/governance/model';
import { useSubmitTeacherFeedbackMutation } from '@/features/governance/queries';
import type { FeedbackKind } from '@/features/governance/types';
import { useTeacherPersonalQuery } from '@/features/session/queries';
import { useTeacherProfileQuery } from '@/features/teachers/queries';
import { TeacherProfileSections } from '@/features/teachers/teacher-profile-sections';
import {
    ActorIdentity,
    PillBadge,
    RolePageHeader,
    RoleStateCard,
} from '@/features/session/role-ui';
import { phaseDisplayLabels } from '@/features/session/roles';
import { useSession } from '@/features/session/use-session';
import type { TeacherPersonalOverviewResponse } from '@/features/session/types';
import { NoScopePage } from '@/pages/access/no-scope-page';
import { ApiError, apiRequest } from '@/shared/api/http';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import { formatDate } from '@/shared/ui/format';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import { Stage2Placeholder } from '@/shared/ui/stage2-placeholder';
import { useToast } from '@/shared/ui/toast-context';

function formatPeriods(value: number): string {
    return Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

function clampPercent(value: number, total: number): number {
    if (!total) return 0;
    return Math.max(0, Math.min(100, (value / total) * 100));
}

function componentTypeLabel(
    type: 'STANDARD' | 'SPECIALIZED_TOPIC' | 'ENRICHMENT',
): string {
    if (type === 'STANDARD') return 'Chính khóa';
    if (type === 'SPECIALIZED_TOPIC') return 'Chuyên đề';
    return 'Tăng tiết';
}

function ReleaseVersionSelect({
    data,
    releaseId,
    onChange,
}: {
    data: TeacherPersonalOverviewResponse;
    releaseId: string | null;
    onChange: (nextId: string) => void;
}) {
    const releases = data.released_versions ?? [];
    if (releases.length === 0) return null;
    return (
        <div className="mvp-release-select">
            <span>Phiên bản được phép xem</span>
            <Select
                name="release_id"
                aria-label="Phiên bản phân công cá nhân"
                value={
                    data.selected_release_id ??
                    releaseId ??
                    releases.at(-1)?.id ??
                    ''
                }
                onChange={(e) => onChange(e.target.value)}
            >
                {releases
                    .slice()
                    .reverse()
                    .map((item) => (
                        <option key={item.id} value={item.id}>
                            V{item.version_no}/r{item.revision_no} ·{' '}
                            {formatGovernanceDateTime(item.at)}
                        </option>
                    ))}
            </Select>
            <PillBadge label="Chỉ dữ liệu cá nhân" tone="gray" />
        </div>
    );
}

function MockOpenSampleReleaseButton({ contextId }: { contextId: string }) {
    const { isMockMode } = useSession();
    const client = useQueryClient();
    const toast = useToast();
    const [busy, setBusy] = useState(false);

    if (!isMockMode) return null;

    async function handleOpenSample() {
        setBusy(true);
        try {
            await apiRequest('/api/mock/teacher/open-sample-release', {
                method: 'POST',
                json: { context_id: contextId },
            });
            await client.invalidateQueries();
            toast({
                title: 'Đã mở dữ liệu mẫu cho giáo viên',
                description:
                    'Phương án đã chuyển sang trạng thái Đang lấy ý kiến.',
                tone: 'success',
            });
        } catch (error) {
            toast({
                title:
                    error instanceof Error
                        ? error.message
                        : 'Không mở được dữ liệu mẫu.',
                tone: 'error',
            });
        } finally {
            setBusy(false);
        }
    }

    return (
        <button
            type="button"
            className="btn small"
            style={{ marginTop: 12 }}
            disabled={busy}
            onClick={() => void handleOpenSample()}
        >
            <Icon name="spark" />
            {busy ? 'Đang mở dữ liệu mẫu…' : 'Bật dữ liệu mẫu đã mở lấy ý kiến'}
        </button>
    );
}

function PersonalUnreleasedPanel({
    contextId,
    contextTitle,
    round,
}: {
    contextId: string;
    contextTitle: string;
    round: string;
}) {
    return (
        <section className="panel personal-unreleased">
            <StateIllustration kind="waiting" />
            <div>
                <div className="eyebrow">
                    {contextTitle.toUpperCase()} / {round}
                </div>
                <h2>Phân công chưa được mở.</h2>
                <p>
                    Quản lý đang hoàn thiện bản nháp. Bạn sẽ xem được phân công
                    và tải cá nhân khi phương án được mở lấy ý kiến.
                </p>
                <MockOpenSampleReleaseButton contextId={contextId} />
            </div>
        </section>
    );
}

function TeacherApiProfileView({
    title,
    description,
}: {
    title: string;
    description: string;
}) {
    const { account } = useSession();
    const [selectedSemesterId, setSelectedSemesterId] = useState<number | null>(
        null,
    );
    const hasTeacher =
        account?.teacher_id !== null && account?.teacher_id !== undefined;
    const schoolId = account?.school_id ?? null;
    const yearsQuery = useAcademicYearsQuery({
        school_id: schoolId || undefined,
        limit: 100,
        offset: 0,
    });
    const semestersQuery = useSemestersQuery(
        { limit: 100, offset: 0 },
        hasTeacher,
    );

    const schoolSemesters = useMemo(() => {
        const yearById = new Map(
            (yearsQuery.data ?? [])
                .filter((y) => !schoolId || y.school_id === schoolId)
                .map((y) => [y.id, y] as const),
        );
        return (semestersQuery.data ?? [])
            .filter(
                (s) => yearById.size === 0 || yearById.has(s.academic_year_id),
            )
            .slice()
            .sort(
                (a, b) => b.starts_on.localeCompare(a.starts_on) || b.id - a.id,
            )
            .map((s) => ({
                ...s,
                yearCode: yearById.get(s.academic_year_id)?.year_code ?? '',
            }));
    }, [schoolId, semestersQuery.data, yearsQuery.data]);

    const effectiveSemesterId =
        selectedSemesterId !== null &&
        schoolSemesters.some((s) => s.id === selectedSemesterId)
            ? selectedSemesterId
            : (schoolSemesters[0]?.id ?? null);

    const profileQuery = useTeacherProfileQuery(
        account?.teacher_id ?? null,
        effectiveSemesterId,
    );

    if (!hasTeacher) {
        return <NoScopePage />;
    }

    const selectedSemester =
        schoolSemesters.find((s) => s.id === effectiveSemesterId) ?? null;
    const teacherName =
        profileQuery.data?.teacher.full_name ?? account.display_name;
    const semesterLabel = selectedSemester
        ? `HK${selectedSemester.semester_no}${selectedSemester.yearCode ? ` · ${selectedSemester.yearCode}` : ''}`
        : null;

    const termsLoading = yearsQuery.isPending || semestersQuery.isPending;

    return (
        <>
            <RolePageHeader title={title} description={description} />
            <div className="banner">
                <Icon name="shield" size={18} />
                <span>
                    Bạn đang xem hồ sơ công tác cá nhân theo học kỳ. Chức năng
                    xem lịch phân công đã phát hành và gửi phản hồi đang được
                    hoàn thiện.
                </span>
            </div>

            <div className="mvp-toolbar teacher-profile-toolbar">
                <span className="muted">
                    Hồ sơ giáo viên {teacherName}
                    {semesterLabel ? ` · ${semesterLabel}` : ''}
                </span>
                <div className="flex teacher-profile-semester-wrap">
                    <Select
                        id="teacher-profile-semester-select"
                        name="semester_id"
                        aria-label="Chọn học kỳ"
                        disabled={termsLoading || schoolSemesters.length === 0}
                        value={effectiveSemesterId ?? ''}
                        onChange={(event) => {
                            const nextId = Number(event.target.value);
                            if (Number.isSafeInteger(nextId) && nextId > 0) {
                                setSelectedSemesterId(nextId);
                            }
                        }}
                    >
                        {schoolSemesters.length === 0 ? (
                            <option value="">
                                {termsLoading
                                    ? 'Đang tải danh sách học kỳ…'
                                    : 'Chưa có học kỳ trong trường'}
                            </option>
                        ) : (
                            schoolSemesters.map((item) => (
                                <option key={item.id} value={item.id}>
                                    HK{item.semester_no}
                                    {item.yearCode
                                        ? ` · ${item.yearCode}`
                                        : ''}{' '}
                                    ({formatDate(item.starts_on)} –{' '}
                                    {formatDate(item.ends_on)})
                                </option>
                            ))
                        )}
                    </Select>
                </div>
            </div>

            {termsLoading ? (
                <section className="panel" style={{ padding: '20px' }}>
                    <RoleStateCard
                        kind="loading"
                        title="Đang tải danh sách học kỳ…"
                        detail="Đang xác định học kỳ của trường để mở hồ sơ cá nhân."
                    />
                </section>
            ) : yearsQuery.isError || semestersQuery.isError ? (
                <section className="panel" style={{ padding: '20px' }}>
                    <RoleStateCard
                        kind="error"
                        title="Không tải được danh sách học kỳ"
                        detail="Vui lòng thử tải lại danh sách học kỳ của trường."
                        actions={
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => {
                                    void yearsQuery.refetch();
                                    void semestersQuery.refetch();
                                }}
                            >
                                Thử lại
                            </button>
                        }
                    />
                </section>
            ) : schoolSemesters.length === 0 ? (
                <section className="panel" style={{ padding: '20px' }}>
                    <RoleStateCard
                        kind="empty"
                        title="Trường chưa có học kỳ"
                        detail="Quản trị viên cần tạo năm học và học kỳ trước khi xem hồ sơ công tác theo học kỳ."
                    />
                </section>
            ) : (
                <section className="panel" style={{ padding: '20px' }}>
                    <TeacherProfileSections
                        profile={profileQuery.data}
                        isPending={profileQuery.isPending}
                        isError={profileQuery.isError}
                        error={profileQuery.error}
                        onRetry={() => void profileQuery.refetch()}
                    />
                </section>
            )}
        </>
    );
}

function TeacherPersonalGuard({
    title,
    description,
    headerActions,
    releaseId,
    children,
}: {
    title: string;
    description: string;
    headerActions?: ReactNode;
    releaseId?: string | null;
    children: (data: TeacherPersonalOverviewResponse) => ReactNode;
}) {
    const { isMockMode, contextId, account } = useSession();
    const query = useTeacherPersonalQuery(
        contextId,
        account?.teacher_id,
        isMockMode,
        releaseId,
    );

    if (!isMockMode) {
        return (
            <TeacherApiProfileView title={title} description={description} />
        );
    }

    if (account?.teacher_id === null || account?.teacher_id === undefined) {
        return <NoScopePage />;
    }

    if (query.isPending) {
        return (
            <>
                <RolePageHeader
                    title={title}
                    description={description}
                    actions={headerActions}
                />
                <section className="panel">
                    <RoleStateCard
                        kind="loading"
                        title="Đang tải dữ liệu cá nhân"
                        detail="Đang lấy phân công, tải công tác và phản hồi của bạn…"
                    />
                </section>
            </>
        );
    }

    if (query.isError) {
        return (
            <>
                <RolePageHeader
                    title={title}
                    description={description}
                    actions={headerActions}
                />
                <section className="panel">
                    <RoleStateCard
                        kind="error"
                        title="Không thể tải dữ liệu cá nhân"
                        detail={
                            query.error.message ||
                            'Yêu cầu dữ liệu tạm thời chưa thành công.'
                        }
                        actions={
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => void query.refetch()}
                            >
                                Thử lại
                            </button>
                        }
                    />
                </section>
            </>
        );
    }

    if (!query.data.teacher) {
        return <NoScopePage />;
    }

    return <>{children(query.data)}</>;
}

export function TeacherHomePage() {
    const navigate = useNavigate();
    const [releaseId, setReleaseId] = useState<string | null>(null);

    return (
        <TeacherPersonalGuard
            title="Phân công của tôi"
            description="Theo dõi phân công cá nhân trên từng phiên bản đã được mở."
            releaseId={releaseId}
        >
            {(data) => {
                const teacher = data.teacher!;
                const released =
                    (data.released_versions?.length ?? 0) > 0 ||
                    data.phase !== 'DRAFT';
                const selectedRelease =
                    data.released_versions?.find(
                        (item) =>
                            item.id === (releaseId ?? data.selected_release_id),
                    ) ?? data.released_versions?.at(-1);
                const displayPhase = selectedRelease?.phase ?? data.phase;
                return (
                    <>
                        <RolePageHeader
                            title="Phân công của tôi"
                            description={`Phân công cá nhân · ${data.context_title} · ${data.academic_year}`}
                        />
                        <ReleaseVersionSelect
                            data={data}
                            releaseId={releaseId}
                            onChange={setReleaseId}
                        />
                        <section className="personal-greeting">
                            <PortraitAvatar
                                portraitKey={teacher.portrait_key}
                                colorIndex={teacher.color_index}
                            />
                            <div className="grow">
                                <div className="eyebrow">
                                    KHÔNG GIAN GIÁO VIÊN
                                </div>
                                <h2>Chào {teacher.full_name}.</h2>
                                <p>
                                    {teacher.department_name} ·{' '}
                                    {teacher.teacher_code}
                                </p>
                            </div>
                            <PillBadge
                                label={
                                    released
                                        ? (phaseDisplayLabels[displayPhase] ??
                                          displayPhase)
                                        : 'Chưa mở phân công'
                                }
                                tone={released ? '' : 'amber'}
                                dot
                            />
                        </section>

                        {released ? (
                            <section className="panel">
                                <div className="panel-head">
                                    <div>
                                        <h2>Phân công của tôi</h2>
                                        <p>
                                            {data.version_no
                                                ? `Nguồn cố định V${data.version_no}/r${data.revision_no ?? 0} · `
                                                : ''}
                                            {teacher.assignments.length} thành
                                            phần ·{' '}
                                            {formatPeriods(
                                                teacher.assigned_periods,
                                            )}{' '}
                                            tiết / tuần
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn small"
                                        onClick={() =>
                                            navigate('/teacher/load')
                                        }
                                    >
                                        Xem tải <Icon name="arrow" />
                                    </button>
                                </div>
                                <div className="table-scroll">
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>LỚP</th>
                                                <th>MÔN</th>
                                                <th>THÀNH PHẦN</th>
                                                <th
                                                    style={{
                                                        textAlign: 'right',
                                                    }}
                                                >
                                                    TIẾT / TUẦN
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {teacher.assignments.length > 0 ? (
                                                teacher.assignments.map(
                                                    (row) => (
                                                        <tr key={row.id}>
                                                            <td>
                                                                <strong className="class-tag">
                                                                    {
                                                                        row.class_name
                                                                    }
                                                                </strong>
                                                            </td>
                                                            <td>
                                                                {
                                                                    row.subject_name
                                                                }
                                                            </td>
                                                            <td>
                                                                {componentTypeLabel(
                                                                    row.component_type,
                                                                )}
                                                            </td>
                                                            <td
                                                                className="mono"
                                                                style={{
                                                                    textAlign:
                                                                        'right',
                                                                }}
                                                            >
                                                                {formatPeriods(
                                                                    row.periods,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ),
                                                )
                                            ) : (
                                                <tr>
                                                    <td colSpan={4}>
                                                        Chưa có phân công cá
                                                        nhân trong đợt này.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        ) : (
                            <PersonalUnreleasedPanel
                                contextId={data.context_id}
                                contextTitle={data.context_title}
                                round={data.round}
                            />
                        )}

                        <section className="personal-next">
                            <div>
                                <Icon name="feedback" />
                                <span>
                                    <strong>
                                        Ý kiến của bạn luôn có một nơi để theo
                                        dõi.
                                    </strong>
                                    <small>
                                        Phản hồi luôn gắn với phiên bản nguồn đã
                                        xem.
                                    </small>
                                </span>
                            </div>
                            <button
                                type="button"
                                className="btn"
                                onClick={() => navigate('/teacher/feedback')}
                            >
                                Phản hồi của tôi <Icon name="arrow" />
                            </button>
                        </section>
                    </>
                );
            }}
        </TeacherPersonalGuard>
    );
}

export function TeacherLoadPage() {
    const navigate = useNavigate();
    const [releaseId, setReleaseId] = useState<string | null>(null);
    const [formulaHelpOpen, setFormulaHelpOpen] = useState(false);

    return (
        <TeacherPersonalGuard
            title="Tải giảng dạy"
            description="Đối chiếu công tác cá nhân trên cùng đơn vị tiết / tuần."
            releaseId={releaseId}
        >
            {(data) => {
                const teacher = data.teacher!;
                const released =
                    (data.released_versions?.length ?? 0) > 0 ||
                    data.phase !== 'DRAFT';
                if (!released) {
                    const preReleaseMetrics: readonly [
                        string,
                        string,
                        number,
                    ][] = [
                        ['F', 'Tải cố định', teacher.fixed_periods],
                        ['A', 'Số tiết được phân công', 0],
                        ['C', 'Công tác quy đổi', teacher.converted_periods],
                        ['R', 'Giảm trừ', teacher.reduction_periods],
                    ];
                    return (
                        <>
                            <RolePageHeader
                                title="Tải giảng dạy"
                                description="Định mức chuẩn và thông số cá nhân trước khi mở phân công."
                            />
                            <section className="panel personal-load">
                                <div className="personal-load-top">
                                    <div>
                                        <div className="eyebrow">
                                            ĐỊNH MỨC CHUẨN CÁ NHÂN
                                        </div>
                                        <div className="personal-total">
                                            {formatPeriods(teacher.base_norm)}
                                            <span>
                                                tiết / tuần · Trần{' '}
                                                {formatPeriods(
                                                    teacher.weekly_limit,
                                                )}{' '}
                                                tiết
                                            </span>
                                        </div>
                                        <p>
                                            {teacher.full_name} ·{' '}
                                            {teacher.department_name} ·{' '}
                                            {teacher.teacher_code}
                                        </p>
                                    </div>
                                    <PillBadge
                                        label="Chưa mở phân công"
                                        tone="amber"
                                        dot
                                    />
                                </div>
                                <div className="personal-breakdown">
                                    {preReleaseMetrics.map(
                                        ([letter, label, val]) => (
                                            <div key={letter}>
                                                <span>{letter}</span>
                                                <strong>
                                                    {formatPeriods(val)} tiết
                                                </strong>
                                                <small>{label}</small>
                                            </div>
                                        ),
                                    )}
                                </div>
                            </section>
                            <section className="panel personal-unreleased">
                                <StateIllustration kind="waiting" />
                                <div>
                                    <div className="eyebrow">
                                        {data.context_title.toUpperCase()} /{' '}
                                        {data.round}
                                    </div>
                                    <h2>Số tiết được phân công: 0 tiết.</h2>
                                    <p>
                                        Hồ sơ định mức và môn giảng dạy của bạn
                                        đã được ghi nhận ở trên. Chi tiết phân
                                        công từng lớp sẽ hiển thị ngay khi quản
                                        lý mở phương án.
                                    </p>
                                    <MockOpenSampleReleaseButton
                                        contextId={data.context_id}
                                    />
                                </div>
                            </section>
                        </>
                    );
                }

                const deltaBadge =
                    teacher.delta > 0
                        ? `Vượt ${formatPeriods(teacher.delta)} tiết`
                        : teacher.delta < 0
                          ? `Còn ${formatPeriods(-teacher.delta)} tiết`
                          : 'Đạt định mức';
                const breakdown: readonly [string, string, number][] = [
                    ['F', 'Tải cố định', teacher.fixed_periods],
                    ['A', 'Gán trong đợt', teacher.assigned_periods],
                    ['C', 'Công tác quy đổi', teacher.converted_periods],
                    ['R', 'Giảm trừ', teacher.reduction_periods],
                ];

                return (
                    <>
                        <RolePageHeader
                            title="Tải giảng dạy"
                            description="Các thay đổi ở bản nháp sau không làm đổi nguồn tải này."
                        />
                        <ReleaseVersionSelect
                            data={data}
                            releaseId={releaseId}
                            onChange={setReleaseId}
                        />
                        <section className="panel personal-load">
                            <div className="personal-load-top">
                                <div>
                                    <div className="eyebrow">
                                        TỔNG CÔNG TÁC / ĐỊNH MỨC
                                    </div>
                                    <div className="personal-total">
                                        {formatPeriods(teacher.total_periods)}
                                        <span>/ {teacher.base_norm} tiết</span>
                                    </div>
                                    <p>
                                        {teacher.full_name} ·{' '}
                                        {data.context_title}
                                    </p>
                                </div>
                                <PillBadge
                                    label={deltaBadge}
                                    tone={teacher.delta > 0 ? 'amber' : ''}
                                    dot
                                />
                            </div>
                            <div className="track">
                                <i
                                    style={{
                                        width: `${clampPercent(
                                            teacher.total_periods,
                                            teacher.weekly_limit,
                                        )}%`,
                                    }}
                                />
                            </div>
                            <div className="personal-breakdown">
                                {breakdown.map(([letter, label, val]) => (
                                    <div key={letter}>
                                        <span>{letter}</span>
                                        <strong>
                                            {formatPeriods(val)} tiết
                                        </strong>
                                        <small>{label}</small>
                                    </div>
                                ))}
                            </div>
                            <div className="personal-formula-row">
                                <p className="personal-formula">
                                    T = F + A + C + R · W ={' '}
                                    {formatPeriods(teacher.working_periods)} · Q
                                    = {formatPeriods(teacher.quota_remaining)} ·
                                    T − B = {teacher.delta > 0 ? '+' : ''}
                                    {formatPeriods(teacher.delta)}
                                </p>
                                <button
                                    type="button"
                                    className="personal-formula-help"
                                    aria-label="Giải thích ký hiệu W, Q và B"
                                    title="Giải thích ký hiệu W, Q và B"
                                    onClick={() => setFormulaHelpOpen(true)}
                                >
                                    ?
                                </button>
                            </div>
                            {data.annual_warning ? (
                                <div className="mvp-note warning">
                                    <Icon name="warning" />
                                    <span>
                                        Chưa đủ dữ liệu kiểm tra tải năm; không
                                        xem đây là kết luận tải năm hợp lệ.
                                    </span>
                                </div>
                            ) : null}
                        </section>

                        <div className="personal-next">
                            <div>
                                <Icon name="feedback" />
                                <span>
                                    <strong>
                                        Cần làm rõ khối lượng công tác?
                                    </strong>
                                    <small>
                                        Gửi ý kiến trong thời hạn tiếp nhận phản
                                        hồi.
                                    </small>
                                </span>
                            </div>
                            <button
                                type="button"
                                className="btn"
                                onClick={() => navigate('/teacher/feedback')}
                            >
                                Xem phản hồi <Icon name="arrow" />
                            </button>
                        </div>
                        <Dialog
                            open={formulaHelpOpen}
                            variant="prototype"
                            onOpenChange={setFormulaHelpOpen}
                            title="Cách đọc các chỉ số tải"
                            description="Các ký hiệu dùng cùng đơn vị tiết trong một tuần."
                        >
                            <div className="detail-grid">
                                <div>
                                    <small>W · Tải đang đảm nhận</small>
                                    <b>
                                        Tổng tải trực tiếp trong tuần, gồm tải
                                        cố định, gán trong đợt và công tác quy
                                        đổi.
                                    </b>
                                </div>
                                <div>
                                    <small>
                                        Q · Hạn mức còn có thể phân công
                                    </small>
                                    <b>
                                        Phần định mức còn lại sau giảm trừ, tối
                                        thiểu bằng 0 tiết.
                                    </b>
                                </div>
                                <div>
                                    <small>B · Định mức cơ sở</small>
                                    <b>
                                        Số tiết giảng dạy chuẩn theo hồ sơ của
                                        bạn.
                                    </b>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() => setFormulaHelpOpen(false)}
                                >
                                    Đã hiểu
                                </button>
                            </div>
                        </Dialog>
                    </>
                );
            }}
        </TeacherPersonalGuard>
    );
}

export function TeacherFeedbackPage() {
    const toast = useToast();
    const { contextId, account } = useSession();
    const submitMutation = useSubmitTeacherFeedbackMutation();
    const [mountNowMs] = useState(() => Date.now());
    const [releaseId, setReleaseId] = useState<string | null>(null);

    const [composeOpen, setComposeOpen] = useState(false);
    const [type, setType] = useState<FeedbackKind>('GENERAL');
    const [title, setTitle] = useState('');
    const [demandId, setDemandId] = useState('');
    const [subject, setSubject] = useState('');
    const [desiredTotal, setDesiredTotal] = useState('');
    const [text, setText] = useState('');
    const [formError, setFormError] = useState<string | null>(null);

    if (!APP_CAPABILITIES.feedbackWorkflow) {
        return (
            <>
                <RolePageHeader
                    title="Phản hồi của tôi"
                    description="Góp ý, đề nghị điều chỉnh hoặc nhận thêm tiết của môn đang dạy."
                />
                <Stage2Placeholder
                    title="Chức năng phản hồi cá nhân đang được hoàn thiện"
                    actionTo="/teacher"
                    actionLabel="Mở Hồ sơ của tôi"
                />
            </>
        );
    }

    return (
        <TeacherPersonalGuard
            title="Phản hồi của tôi"
            description="Góp ý, đề nghị điều chỉnh hoặc nhận thêm tiết của môn đang dạy."
            releaseId={releaseId}
        >
            {(data) => {
                const teacher = data.teacher!;
                const open =
                    data.phase === 'OPEN_FOR_FEEDBACK' &&
                    Boolean(data.feedback_due_at) &&
                    new Date(data.feedback_due_at as string).getTime() >
                        mountNowMs;
                const subjectOptions = [
                    ...new Set(
                        teacher.assignments.map((row) => row.subject_name),
                    ),
                ];

                function openComposeDialog() {
                    setFormError(null);
                    setType('GENERAL');
                    setTitle('');
                    setDemandId('');
                    setSubject(subjectOptions[0] ?? '');
                    setDesiredTotal('');
                    setText('');
                    setComposeOpen(true);
                }

                async function handleSubmit() {
                    const numericDemand = demandId ? Number(demandId) : null;
                    const err = validateFeedbackSubmission(
                        {
                            type,
                            title,
                            text,
                            demandId: numericDemand,
                            subject: subject || null,
                            desiredTotal,
                        },
                        teacher.assignments,
                    );
                    if (err) {
                        setFormError(err);
                        return;
                    }
                    try {
                        await submitMutation.mutateAsync({
                            context_id: contextId,
                            teacher_id: account?.teacher_id ?? teacher.id,
                            release_id: releaseId ?? data.selected_release_id,
                            type,
                            title: title.trim(),
                            text: text.trim(),
                            demand_id:
                                type === 'ASSIGNMENT' ? numericDemand : null,
                            subject:
                                type === 'REQUEST_SUBJECT_TOTAL'
                                    ? subject
                                    : null,
                            desired_total:
                                type === 'REQUEST_SUBJECT_TOTAL'
                                    ? Number(desiredTotal)
                                    : null,
                        });
                        setComposeOpen(false);
                        toast({
                            title: 'Đã gửi phản hồi cá nhân',
                            description:
                                'Phản hồi đã gắn với phiên bản nguồn và chuyển tới quản lý.',
                            tone: 'success',
                        });
                    } catch (error) {
                        setFormError(
                            error instanceof ApiError
                                ? error.message
                                : 'Không gửi được phản hồi.',
                        );
                    }
                }

                return (
                    <>
                        <div className="page-control-row teacher-feedback-control-row">
                            <RolePageHeader
                                title="Phản hồi của tôi"
                                description="Góp ý, đề nghị điều chỉnh hoặc nhận thêm tiết của môn đang dạy."
                                actions={
                                    open ? (
                                        <button
                                            type="button"
                                            className="btn primary"
                                            onClick={openComposeDialog}
                                        >
                                            <Icon name="plus" />
                                            Gửi phản hồi
                                        </button>
                                    ) : null
                                }
                            />
                            <ReleaseVersionSelect
                                data={data}
                                releaseId={releaseId}
                                onChange={setReleaseId}
                            />
                        </div>
                        <div className={open ? 'banner' : 'banner amber'}>
                            <Icon name={open ? 'feedback' : 'clock'} />
                            <span>
                                {open && data.feedback_due_at
                                    ? `Đang nhận phản hồi đến ${formatGovernanceDateTime(data.feedback_due_at)}`
                                    : data.phase === 'DRAFT'
                                      ? 'Phương án đang ở bản nháp. Hiện chưa nhận phản hồi mới.'
                                      : 'Đợt tiếp nhận đã đóng hoặc hết hạn. Bạn vẫn xem được các ý kiến và kết quả đã lưu.'}
                            </span>
                        </div>
                        <div className="feedback-list">
                            {data.feedback_items.length > 0 ? (
                                data.feedback_items.map((item) => (
                                    <article
                                        key={item.id}
                                        className="panel feedback-card"
                                    >
                                        <div className="between">
                                            <div className="flex">
                                                <PortraitAvatar
                                                    portraitKey={
                                                        teacher.portrait_key
                                                    }
                                                    colorIndex={
                                                        teacher.color_index
                                                    }
                                                />
                                                <div>
                                                    <h3>{item.title}</h3>
                                                    <div className="feedback-meta">
                                                        {teacher.full_name} ·{' '}
                                                        {formatGovernanceDateTime(
                                                            item.updated_at,
                                                        )}
                                                        {item.version_no
                                                            ? ` · V${item.version_no}`
                                                            : ''}
                                                    </div>
                                                </div>
                                            </div>
                                            <PillBadge
                                                label={
                                                    item.status === 'PENDING'
                                                        ? 'Chờ xử lý'
                                                        : item.decision ===
                                                            'DECLINED'
                                                          ? 'Không chấp thuận'
                                                          : 'Đã xử lý'
                                                }
                                                tone={
                                                    item.status === 'PENDING'
                                                        ? 'amber'
                                                        : item.decision ===
                                                            'DECLINED'
                                                          ? 'red'
                                                          : ''
                                                }
                                                dot
                                            />
                                        </div>
                                        {item.feedback_type ? (
                                            <div className="mvp-feedback-detail">
                                                <PillBadge
                                                    label={
                                                        FEEDBACK_TYPE_LABELS[
                                                            item.feedback_type
                                                        ]
                                                    }
                                                    tone="gray"
                                                />
                                                {item.subject ? (
                                                    <PillBadge
                                                        label={
                                                            item.desired_total !=
                                                            null
                                                                ? `${item.subject} · Tổng mong muốn ${formatPeriods(item.desired_total)}`
                                                                : item.subject
                                                        }
                                                        tone="gray"
                                                    />
                                                ) : null}
                                                {item.demand_id != null
                                                    ? (() => {
                                                          const matched =
                                                              teacher.assignments.find(
                                                                  (row) =>
                                                                      row.id ===
                                                                      item.demand_id,
                                                              );
                                                          return (
                                                              <PillBadge
                                                                  label={
                                                                      matched
                                                                          ? `${matched.class_name} · ${matched.subject_name}`
                                                                          : 'Phân công liên quan'
                                                                  }
                                                                  tone="gray"
                                                              />
                                                          );
                                                      })()
                                                    : null}
                                            </div>
                                        ) : null}
                                        <p className="feedback-text">
                                            {item.detail}
                                        </p>
                                        {item.result ? (
                                            <div className="mvp-note">
                                                <Icon name="shield" />
                                                <span>
                                                    <b>Kết quả:</b>{' '}
                                                    {item.result}
                                                    {item.resolved_by ? (
                                                        <span className="identity-subline">
                                                            <ActorIdentity
                                                                actor={
                                                                    item.resolved_by
                                                                }
                                                            />
                                                            <span>
                                                                ·{' '}
                                                                {formatGovernanceDateTime(
                                                                    item.resolved_at,
                                                                )}
                                                            </span>
                                                        </span>
                                                    ) : null}
                                                    {item.result_version
                                                        ? ` · Phiên bản kết quả V${item.result_version}`
                                                        : ''}
                                                </span>
                                            </div>
                                        ) : null}
                                    </article>
                                ))
                            ) : (
                                <section className="panel">
                                    <RoleStateCard
                                        kind="empty"
                                        icon="feedback"
                                        title="Chưa có phản hồi cá nhân"
                                        detail="Các phản hồi bạn gửi và kết quả xử lý sẽ xuất hiện tại đây."
                                        actions={
                                            data.phase === 'DRAFT' ? (
                                                <MockOpenSampleReleaseButton
                                                    contextId={data.context_id}
                                                />
                                            ) : undefined
                                        }
                                    />
                                </section>
                            )}
                        </div>

                        <Dialog
                            open={composeOpen}
                            variant="prototype"
                            onOpenChange={(next) => {
                                if (!next) setComposeOpen(false);
                            }}
                            busy={submitMutation.isPending}
                            title="Chia sẻ ý kiến của bạn"
                            description={`Gắn với nguồn V${data.version_no ?? 1}/r${data.revision_no ?? 0}. Đề nghị không tự tạo nhu cầu hoặc đổi phân công.`}
                            wide
                        >
                            <div className="mvp-form">
                                <label className="field">
                                    Loại phản hồi
                                    <Select
                                        name="type"
                                        value={type}
                                        onChange={(e) =>
                                            setType(
                                                e.target.value as FeedbackKind,
                                            )
                                        }
                                    >
                                        <option value="GENERAL">
                                            Góp ý chung
                                        </option>
                                        <option value="ASSIGNMENT">
                                            Điều chỉnh phân công
                                        </option>
                                        <option value="REQUEST_SUBJECT_TOTAL">
                                            Đề nghị nhận thêm tiết
                                        </option>
                                    </Select>
                                </label>
                                <label className="field">
                                    <span>
                                        Tiêu đề
                                        <span
                                            className="required-marker"
                                            aria-hidden="true"
                                        >
                                            *
                                        </span>
                                    </span>
                                    <input
                                        name="title"
                                        maxLength={100}
                                        required
                                        value={title}
                                        onChange={(e) =>
                                            setTitle(e.target.value)
                                        }
                                    />
                                </label>
                                {type === 'ASSIGNMENT' ? (
                                    <label className="field">
                                        <span>
                                            Phân công liên quan
                                            <span
                                                className="required-marker"
                                                aria-hidden="true"
                                            >
                                                *
                                            </span>
                                        </span>
                                        <Select
                                            name="demand_id"
                                            required
                                            value={demandId}
                                            onChange={(e) =>
                                                setDemandId(e.target.value)
                                            }
                                        >
                                            <option value="">
                                                Chọn phân công cần điều chỉnh
                                            </option>
                                            {teacher.assignments.map((row) => (
                                                <option
                                                    key={row.id}
                                                    value={row.id}
                                                >
                                                    {row.class_name} ·{' '}
                                                    {row.subject_name} ·{' '}
                                                    {componentTypeLabel(
                                                        row.component_type,
                                                    )}
                                                </option>
                                            ))}
                                        </Select>
                                    </label>
                                ) : null}
                                {type === 'REQUEST_SUBJECT_TOTAL' ? (
                                    <>
                                        <label className="field">
                                            <span>
                                                Môn đề nghị nhận thêm
                                                <span
                                                    className="required-marker"
                                                    aria-hidden="true"
                                                >
                                                    *
                                                </span>
                                            </span>
                                            <Select
                                                name="subject"
                                                required
                                                value={subject}
                                                onChange={(e) =>
                                                    setSubject(e.target.value)
                                                }
                                            >
                                                <option value="">
                                                    Chọn môn đang dạy
                                                </option>
                                                {subjectOptions.map((sub) => (
                                                    <option
                                                        key={sub}
                                                        value={sub}
                                                    >
                                                        {sub}
                                                    </option>
                                                ))}
                                            </Select>
                                        </label>
                                        <label className="field full">
                                            <span>
                                                Tổng tiết môn mong muốn (không
                                                phải phần tăng)
                                                <span
                                                    className="required-marker"
                                                    aria-hidden="true"
                                                >
                                                    *
                                                </span>
                                            </span>
                                            <input
                                                name="desired_total"
                                                type="number"
                                                min="0.01"
                                                step="0.01"
                                                required
                                                value={desiredTotal}
                                                onChange={(e) =>
                                                    setDesiredTotal(
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </label>
                                    </>
                                ) : null}
                                <label className="field full">
                                    <span>
                                        Nội dung chi tiết
                                        <span
                                            className="required-marker"
                                            aria-hidden="true"
                                        >
                                            *
                                        </span>
                                    </span>
                                    <textarea
                                        name="text"
                                        required
                                        value={text}
                                        onChange={(e) =>
                                            setText(e.target.value)
                                        }
                                    />
                                </label>
                                <div className="mvp-note full">
                                    <Icon name="shield" />
                                    <span>
                                        Với đề nghị nhận thêm, tổng mong muốn
                                        phải lớn hơn tổng tiết môn trên phiên
                                        bản nguồn. Không nới giới hạn tuần hoặc
                                        tự tăng tiết chương trình.
                                    </span>
                                </div>
                                {formError ? (
                                    <div className="mvp-error" role="alert">
                                        {formError}
                                    </div>
                                ) : null}
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={submitMutation.isPending}
                                    onClick={() => setComposeOpen(false)}
                                >
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    className="btn primary"
                                    disabled={submitMutation.isPending}
                                    onClick={() => void handleSubmit()}
                                >
                                    {submitMutation.isPending
                                        ? 'Đang gửi…'
                                        : 'Gửi phản hồi'}
                                </button>
                            </div>
                        </Dialog>
                    </>
                );
            }}
        </TeacherPersonalGuard>
    );
}
