import { useNavigate } from 'react-router';
import './admin-overview.css';
import { AdminAccountsScreen } from '@/features/admin-accounts/admin-accounts-screen';
import { useAdminOverviewQuery } from '@/features/session/queries';
import {
    PillBadge,
    RolePageHeader,
    RoleStateCard,
} from '@/features/session/role-ui';
import {
    permissionMatrixRows,
    phaseDisplayLabels,
    roleDefinitions,
} from '@/features/session/roles';
import { useSession } from '@/features/session/use-session';
import type { AuthRole } from '@/features/session/types';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { formatDateTime } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { KpiStrip } from '@/shared/ui/kpi-strip';
import type { PrototypeIconName } from '@/shared/ui/prototype-glyphs';
import { Stage2Placeholder } from '@/shared/ui/stage2-placeholder';

function AdminDirectoryRow({
    to,
    iconName,
    title,
    detail,
    count,
    onNavigate,
}: {
    to: string;
    iconName: PrototypeIconName;
    title: string;
    detail: string;
    count?: number | string;
    onNavigate: (to: string) => void;
}) {
    return (
        <button
            type="button"
            className="admin-link-row"
            onClick={() => onNavigate(to)}
        >
            <span className="admin-row-icon">
                <Icon name={iconName} />
            </span>
            <span className="grow">
                <strong>{title}</strong>
                <small>{detail}</small>
            </span>
            {count !== undefined ? <b>{count}</b> : null}
            <Icon name="arrow" />
        </button>
    );
}

function formatAuditCompactTime(iso: string): string {
    return formatDateTime(iso);
}

export function AdminHomePage() {
    const navigate = useNavigate();
    const { contextId } = useSession();
    const canViewAdmin = APP_CAPABILITIES.adminOverview;
    const query = useAdminOverviewQuery(contextId, canViewAdmin);

    if (!canViewAdmin) {
        return (
            <>
                <RolePageHeader
                    title="Tổng quan quản trị"
                    description="Quản trị danh tính, hồ sơ và các dữ liệu dùng chung."
                />
                <Stage2Placeholder
                    title="Không gian quản trị tổng hợp thuộc Giai đoạn 2"
                    actionTo="/admin/teachers"
                    actionLabel="Mở Hồ sơ giáo viên"
                />
            </>
        );
    }

    if (query.isPending) {
        return (
            <>
                <RolePageHeader
                    title="Tổng quan quản trị"
                    description="Quản trị danh tính, hồ sơ và các dữ liệu dùng chung."
                />
                <section className="panel">
                    <RoleStateCard
                        kind="loading"
                        title="Đang tải tổng quan quản trị"
                        detail="Đang tổng hợp tài khoản, cấu trúc nhà trường và nhật ký gần đây…"
                    />
                </section>
            </>
        );
    }

    if (query.isError) {
        return (
            <>
                <RolePageHeader
                    title="Tổng quan quản trị"
                    description="Quản trị danh tính, hồ sơ và các dữ liệu dùng chung."
                />
                <section className="panel">
                    <RoleStateCard
                        kind="error"
                        title="Không thể tải dữ liệu quản trị"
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

    const data = query.data;
    const roleKeys: readonly AuthRole[] = [
        'ADMINISTRATOR',
        'ACADEMIC_MANAGER',
        'TEACHER',
    ];
    const recentAuditEntries = data.recent_audit.slice(0, 4);
    const phaseLabel = phaseDisplayLabels[data.phase] ?? data.phase;

    return (
        <>
            <RolePageHeader
                title="Tổng quan quản trị"
                description="Quản trị danh tính, hồ sơ và các dữ liệu dùng chung."
            />
            <div className="admin-overview">
                <KpiStrip
                    className="admin-kpi-strip"
                    ariaLabel="Chỉ số tổng quan quản trị"
                    items={[
                        {
                            key: 'accounts',
                            label: 'Tài khoản',
                            iconName: 'user',
                            value: data.stats.accounts_total,
                            foot: `${data.stats.accounts_active} hoạt động · ${data.stats.accounts_locked} tạm khóa`,
                            segments: [
                                {
                                    key: 'active',
                                    value: data.stats.accounts_active,
                                    color: 'var(--aqua)',
                                },
                                {
                                    key: 'locked',
                                    value: data.stats.accounts_locked,
                                    color: 'var(--chart-over)',
                                },
                                {
                                    key: 'other',
                                    value: Math.max(
                                        0,
                                        data.stats.accounts_total -
                                            data.stats.accounts_active -
                                            data.stats.accounts_locked,
                                    ),
                                    color: 'var(--line-strong)',
                                },
                            ],
                        },
                        {
                            key: 'teachers',
                            label: 'Hồ sơ giáo viên',
                            iconName: 'teachers',
                            value: data.stats.teachers_count,
                            foot: 'Trong học kỳ đang chọn',
                        },
                        {
                            key: 'subjects',
                            label: 'Môn học',
                            iconName: 'book',
                            value: data.stats.subjects_count,
                            foot: `${data.stats.departments_count} tổ chuyên môn`,
                        },
                        {
                            key: 'periods',
                            label: 'Học kỳ / đợt',
                            iconName: 'calendar',
                            value: data.stats.periods_count,
                            foot: 'Mỗi đợt có bộ quy tắc riêng',
                        },
                    ]}
                />

                <div className="admin-ops-grid">
                    <section className="panel admin-period-card">
                        <div className="admin-section-top">
                            <div>
                                <span className="admin-eyebrow">
                                    01 / KHÔNG GIAN HIỆN TẠI
                                </span>
                                <h2>{data.context_title}</h2>
                            </div>
                            <PillBadge label={phaseLabel} />
                        </div>
                        <p className="admin-period-meta">
                            Năm học {data.academic_year} · Đợt {data.round} ·
                            Phương án V{data.plan_version}
                        </p>
                        <div className="admin-period-metrics">
                            <div>
                                <small>Đợt phân công</small>
                                <strong>{data.round}</strong>
                            </div>
                            <div>
                                <small>Phương án hiện tại</small>
                                <strong>
                                    V{data.plan_version} · {phaseLabel}
                                </strong>
                            </div>
                            <div>
                                <small>Quy mô dữ liệu</small>
                                <strong>
                                    {data.stats.classes_count} lớp ·{' '}
                                    {data.stats.teachers_count} GV
                                </strong>
                            </div>
                        </div>
                        <div className="admin-period-actions">
                            <div className="admin-period-actions-group">
                                <button
                                    type="button"
                                    className="btn primary"
                                    onClick={() => navigate('/admin/periods')}
                                >
                                    Quản lý năm học &amp; đợt{' '}
                                    <Icon name="arrow" />
                                </button>
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() => navigate('/admin/catalogs')}
                                >
                                    Danh mục nhà trường
                                </button>
                            </div>
                        </div>
                    </section>

                    <section className="panel admin-activity">
                        <div className="admin-section-top">
                            <div>
                                <span className="admin-eyebrow">
                                    02 / GHI NHẬN GẦN ĐÂY
                                </span>
                                <h2>Nhật ký hoạt động</h2>
                            </div>
                            <Icon name="history" />
                        </div>
                        <div className="admin-activity-list">
                            {recentAuditEntries.length > 0 ? (
                                recentAuditEntries.map((entry) => (
                                    <article key={entry.id}>
                                        <i aria-hidden="true" />
                                        <div className="admin-activity-row">
                                            <div className="admin-activity-head">
                                                <strong>{entry.action}</strong>
                                                <time>
                                                    {formatAuditCompactTime(
                                                        entry.at,
                                                    )}
                                                </time>
                                            </div>
                                            <div className="admin-activity-meta">
                                                {entry.actor} · {entry.object}
                                            </div>
                                        </div>
                                    </article>
                                ))
                            ) : (
                                <div className="admin-activity-empty">
                                    <span>
                                        <Icon name="history" />
                                    </span>
                                    <strong>Chưa có ghi nhận mới.</strong>
                                    <p>
                                        Nhật ký sẽ xuất hiện khi có thao tác
                                        quản trị hoặc cập nhật dữ liệu.
                                    </p>
                                </div>
                            )}
                        </div>
                        <button
                            type="button"
                            className="admin-card-footer"
                            onClick={() => navigate('/admin/audit')}
                        >
                            <span>Xem nhật ký đối chiếu</span>
                            <Icon name="arrow" />
                        </button>
                    </section>
                </div>

                <div className="admin-governance-grid">
                    <section className="admin-identity panel">
                        <div className="admin-section-top">
                            <div>
                                <span className="admin-eyebrow">
                                    03 / DANH TÍNH &amp; TRUY CẬP
                                </span>
                                <h2>Tài khoản &amp; vai trò</h2>
                            </div>
                            <span className="admin-feature-icon">
                                <Icon name="shield" />
                            </span>
                        </div>
                        <div
                            className="admin-role-distribution"
                            aria-label="Số tài khoản được cấp từng vai trò"
                        >
                            {roleKeys.map((roleKey) => {
                                const def = roleDefinitions[roleKey];
                                return (
                                    <div key={roleKey}>
                                        <span>
                                            <Icon name={def.icon} />
                                            {def.label}
                                        </span>
                                        <strong>
                                            {data.role_counts[roleKey]}
                                            <small>tài khoản</small>
                                        </strong>
                                    </div>
                                );
                            })}
                        </div>
                        <p className="admin-role-note">
                            Một tài khoản có thể được cấp nhiều vai trò.
                        </p>
                        <div className="admin-feature-footer">
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => navigate('/admin/accounts')}
                            >
                                Quản lý tài khoản <Icon name="arrow" />
                            </button>
                            <button
                                type="button"
                                className="admin-text-link"
                                onClick={() => navigate('/admin/access')}
                            >
                                <Icon name="access" />
                                Phạm vi &amp; quyền <Icon name="arrow" />
                            </button>
                        </div>
                    </section>

                    <section className="panel admin-directory">
                        <div className="admin-section-top">
                            <div>
                                <span className="admin-eyebrow">
                                    04 / CẤU TRÚC NHÀ TRƯỜNG
                                </span>
                                <h2>Dữ liệu dùng chung</h2>
                            </div>
                            <span className="admin-feature-icon">
                                <Icon name="schoolBuilding" />
                            </span>
                        </div>
                        <AdminDirectoryRow
                            to="/admin/teachers"
                            iconName="teachers"
                            title="Hồ sơ giáo viên"
                            detail="Chuyên môn, năng lực và hiệu lực"
                            count={data.stats.teachers_count}
                            onNavigate={(to) => navigate(to)}
                        />
                        <AdminDirectoryRow
                            to="/admin/catalogs"
                            iconName="book"
                            title="Danh mục nhà trường"
                            detail={`${data.stats.classes_count} lớp · ${data.stats.departments_count} tổ chuyên môn`}
                            count={`${data.stats.subjects_count} môn`}
                            onNavigate={(to) => navigate(to)}
                        />
                        <AdminDirectoryRow
                            to="/admin/rules"
                            iconName="rules"
                            title="Bộ quy tắc"
                            detail="Đối tượng áp dụng và nguồn đối chiếu"
                            count={data.stats.rules_count}
                            onNavigate={(to) => navigate(to)}
                        />
                        <AdminDirectoryRow
                            to="/admin/sources"
                            iconName="file"
                            title="Nguồn & bí danh"
                            detail={
                                data.stats.aliases_count > 0
                                    ? `${data.stats.aliases_count} bí danh chuẩn hóa`
                                    : 'Truy vết dữ liệu đến tài liệu gốc'
                            }
                            count={data.stats.sources_count}
                            onNavigate={(to) => navigate(to)}
                        />
                    </section>
                </div>
            </div>
        </>
    );
}

export function AdminAccountsPage() {
    return <AdminAccountsScreen />;
}

export function AdminAccessPage() {
    return (
        <>
            <RolePageHeader
                title="Phạm vi & quyền"
                description="Ba vai trò nghiệp vụ hoạt động trong các không gian riêng."
            />
            <section className="panel">
                <div className="panel-head">
                    <div>
                        <h2>Ma trận trách nhiệm</h2>
                        <p>
                            Phân quyền theo vai trò · Phạm vi và hiệu lực được
                            cấp riêng cho từng tài khoản
                        </p>
                    </div>
                    <Icon name="shield" />
                </div>
                <div className="table-scroll">
                    <table className="data-table permission-table">
                        <thead>
                            <tr>
                                <th>NHÓM CHỨC NĂNG</th>
                                <th>QUẢN TRỊ VIÊN</th>
                                <th>QUẢN LÝ ĐÀO TẠO</th>
                                <th>GIÁO VIÊN</th>
                            </tr>
                        </thead>
                        <tbody>
                            {permissionMatrixRows.map(([label, ...allowed]) => (
                                <tr key={label}>
                                    <td>{label}</td>
                                    {allowed.map((yes, index) => (
                                        <td key={index}>
                                            <span
                                                className={
                                                    yes
                                                        ? 'permission-value granted'
                                                        : 'permission-value'
                                                }
                                            >
                                                <Icon
                                                    name={
                                                        yes ? 'check' : 'lock'
                                                    }
                                                />
                                                <span>
                                                    {yes
                                                        ? 'Được cấp'
                                                        : 'Không cấp'}
                                                </span>
                                            </span>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
            <div className="role-module-grid">
                <section className="panel role-module">
                    <h3>Một người có thể kiêm nhiệm</h3>
                    <p>
                        Tài khoản được cấp nhiều vai trò sẽ chọn không gian sau
                        đăng nhập. Chuyển vai trò chỉ hiển thị các chức năng của
                        vai trò đó.
                    </p>
                </section>
                <section className="panel role-module">
                    <h3>Phạm vi dữ liệu được cấp riêng</h3>
                    <p>
                        Không có đơn vị hoặc phạm vi thì chưa được mở dữ liệu
                        nhà trường. Giáo viên luôn gắn với đúng hồ sơ cá nhân.
                    </p>
                </section>
            </div>
        </>
    );
}
