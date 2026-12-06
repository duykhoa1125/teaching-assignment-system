import { DataTable } from '@/shared/ui/table';
import { RefreshStatus } from '@/shared/ui/refresh-status';
import { DatePicker } from '@/shared/ui/date-picker';
import '@/pages/results/results.css';
import './admin-audit.css';
import './audit-filters.css';
import { useState } from 'react';
import { formatGovernanceDateTime } from '@/features/governance/model';
import { useGovernanceAuditQuery } from '@/features/governance/queries';
import type { GovernanceAuditRecord } from '@/features/governance/types';
import {
    ActorIdentity,
    RolePageHeader,
    RoleStateCard,
} from '@/features/session/role-ui';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { Dialog } from '@/shared/ui/dialog';
import { formatAuditResult, formatDate } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { Stage2Placeholder } from '@/shared/ui/stage2-placeholder';

const AUDIT_FIELD_LABELS: Record<string, string> = {
    grade_count: 'Số khối trong phạm vi',
    version_no: 'Số phiên bản',
    phase: 'Giai đoạn',
    status: 'Trạng thái',
    rules_count: 'Số quy tắc',
    action: 'Thao tác',
    row_ids: 'Dòng liên quan',
    teacher_id: 'Giáo viên',
    teacher_name: 'Họ tên giáo viên',
    reason: 'Lý do',
    decision: 'Quyết định',
    title: 'Tiêu đề',
    name: 'Tên',
    code: 'Mã',
    version: 'Phiên bản',
    from: 'Từ ngày',
    to: 'Đến ngày',
    alias: 'Bí danh',
    canonical: 'Giá trị chuẩn',
    source: 'Nguồn',
    feedback_due_at: 'Hạn tiếp nhận phản hồi',
};

const AUDIT_VALUE_LABELS: Record<string, string> = {
    DRAFT: 'Bản nháp',
    ACTIVE: 'Đang hiệu lực',
    INACTIVE: 'Ngưng sử dụng',
    CONFIRMED: 'Đã đối soát',
    PENDING: 'Chờ xử lý',
    OPEN_FOR_FEEDBACK: 'Mở lấy ý kiến',
    FEEDBACK_PROCESSING: 'Đang xử lý phản hồi',
    READY_TO_EXPORT: 'Sẵn sàng xuất',
    EXPORTED: 'Đã xuất',
    APPROVED: 'Chấp thuận',
    DECLINED: 'Không chấp thuận',
    LOCK: 'Khóa phân công',
    UNLOCK: 'Mở khóa phân công',
    ASSIGN: 'Gán phân công',
    UNASSIGN: 'Gỡ phân công',
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatAuditFieldLabel(key: string): string {
    return AUDIT_FIELD_LABELS[key] ?? key.replace(/_/g, ' ');
}

function formatAuditValue(value: unknown): string {
    if (value === null || value === undefined) return 'Không có';
    if (typeof value === 'boolean') return value ? 'Có' : 'Không';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'string') {
        if (AUDIT_VALUE_LABELS[value]) return AUDIT_VALUE_LABELS[value];
        if (/^\d{4}-\d{2}-\d{2}T/.test(value))
            return formatGovernanceDateTime(value);
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
        return value;
    }
    if (Array.isArray(value)) {
        return value.length === 0
            ? 'Trống'
            : value.map((item) => formatAuditValue(item)).join(', ');
    }
    if (isPlainRecord(value)) {
        const entries = Object.entries(value);
        if (entries.length === 0) return 'Không có';
        return entries
            .map(
                ([k, v]) =>
                    `${formatAuditFieldLabel(k)}: ${formatAuditValue(v)}`,
            )
            .join(' · ');
    }
    return String(value);
}

function buildAuditComparisonRows(
    before: unknown,
    after: unknown,
): Array<{
    key: string;
    label: string;
    beforeText: string;
    afterText: string;
}> {
    const beforeObj = isPlainRecord(before) ? before : null;
    const afterObj = isPlainRecord(after) ? after : null;
    if (beforeObj || afterObj) {
        const keys = Array.from(
            new Set([
                ...(beforeObj ? Object.keys(beforeObj) : []),
                ...(afterObj ? Object.keys(afterObj) : []),
            ]),
        );
        return keys.map((key) => ({
            key,
            label: formatAuditFieldLabel(key),
            beforeText: formatAuditValue(beforeObj?.[key]),
            afterText: formatAuditValue(afterObj?.[key]),
        }));
    }
    if (before == null && after == null) return [];
    return [
        {
            key: 'value',
            label: 'Giá trị',
            beforeText: formatAuditValue(before),
            afterText: formatAuditValue(after),
        },
    ];
}

export function AdminAuditPage() {
    const canViewAudit = APP_CAPABILITIES.auditLog;
    const [searchText, setSearchText] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [selectedEntry, setSelectedEntry] =
        useState<GovernanceAuditRecord | null>(null);

    const auditQuery = useGovernanceAuditQuery(
        {
            q: searchText.trim() || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
        },
        canViewAudit,
    );

    if (!canViewAudit) {
        return (
            <>
                <RolePageHeader
                    title="Nhật ký quản trị"
                    description="Nhật ký chỉ đọc: tác nhân, vai trò, đối tượng, kết quả và trước/sau."
                />
                <Stage2Placeholder title="Nhật ký quản trị thuộc Giai đoạn 2" />
            </>
        );
    }

    const rows = auditQuery.data ?? [];

    return (
        <div className="fe05-page">
            <RolePageHeader
                title="Nhật ký quản trị"
                description="Nhật ký chỉ đọc: tác nhân, vai trò, đối tượng, kết quả và trước/sau."
            />

            <div className="mvp-toolbar">
                <div className="mvp-filter audit-filters">
                    <label className="audit-search">
                        Tìm nhật ký
                        <div className="input-wrap">
                            <Icon name="search" />
                            <input
                                name="audit_search"
                                type="search"
                                aria-label="Tìm nhật ký"
                                placeholder="Tìm người, hành động, đối tượng…"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                            />
                        </div>
                    </label>
                    <fieldset
                        className="audit-date-range"
                        aria-label="Thời gian ghi nhận"
                    >
                        <div className="audit-date-fields">
                            <label>
                                Từ ngày
                                <DatePicker
                                    name="audit_from"
                                    label="Nhật ký từ ngày"
                                    value={fromDate}
                                    onChange={setFromDate}
                                />
                            </label>
                            <label>
                                Đến ngày
                                <DatePicker
                                    name="audit_to"
                                    label="Nhật ký đến ngày"
                                    value={toDate}
                                    onChange={setToDate}
                                />
                            </label>
                        </div>
                    </fieldset>
                    {searchText || fromDate || toDate ? (
                        <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                                setSearchText('');
                                setFromDate('');
                                setToDate('');
                            }}
                        >
                            Xóa bộ lọc
                        </button>
                    ) : null}
                </div>
            </div>

            {auditQuery.isPending ? (
                <section className="panel">
                    <DataTable
                        variant="prototype"
                        caption="Nhật ký thao tác"
                        loading
                        rows={[]}
                        rowKey={() => 0}
                        columns={[
                            'THỜI ĐIỂM',
                            'NGƯỜI THAO TÁC',
                            'HÀNH ĐỘNG / ĐỐI TƯỢNG',
                            'KẾT QUẢ',
                            'THAO TÁC',
                        ].map((title) => ({
                            key: title,
                            title,
                            render: () => null,
                        }))}
                    />
                </section>
            ) : auditQuery.isError ? (
                <section className="panel">
                    <RoleStateCard
                        kind="error"
                        title="Không thể tải nhật ký"
                        detail={auditQuery.error.message}
                        actions={
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => void auditQuery.refetch()}
                            >
                                Thử lại
                            </button>
                        }
                    />
                </section>
            ) : (
                <section className="panel">
                    {rows.length > 0 ? (
                        <div
                            className="table-scroll"
                            style={{ position: 'relative' }}
                            aria-busy={auditQuery.isFetching}
                        >
                            <RefreshStatus active={auditQuery.isFetching} />
                            <table className="data-table mvp-table">
                                <thead>
                                    <tr>
                                        <th>THỜI ĐIỂM</th>
                                        <th>NGƯỜI THAO TÁC</th>
                                        <th>HÀNH ĐỘNG / ĐỐI TƯỢNG</th>
                                        <th>KẾT QUẢ</th>
                                        <th style={{ textAlign: 'right' }}>
                                            THAO TÁC
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((item) => (
                                        <tr key={item.id}>
                                            <td>
                                                {formatGovernanceDateTime(
                                                    item.at,
                                                )}
                                            </td>
                                            <td>
                                                <ActorIdentity
                                                    actor={item.actor}
                                                    compact={false}
                                                />
                                            </td>
                                            <td>
                                                {item.action}
                                                <small>{item.object}</small>
                                            </td>
                                            <td>
                                                <span
                                                    className={`mvp-status ${item.result === 'SUCCESS' ? 'PASS' : 'VIOLATION'}`}
                                                >
                                                    {formatAuditResult(
                                                        item.result,
                                                    )}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: 'right' }}>
                                                <button
                                                    type="button"
                                                    className="btn small"
                                                    onClick={() =>
                                                        setSelectedEntry(item)
                                                    }
                                                >
                                                    Trước / sau
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="mvp-empty">
                            Không có nhật ký phù hợp bộ lọc.
                        </div>
                    )}
                </section>
            )}

            <div className="mvp-note">
                <Icon name="shield" />
                <span>
                    Nhật ký thao tác lưu cục bộ trên trình duyệt trong phiên
                    trải nghiệm. Dữ liệu nhật ký bất biến chính thức được quản
                    lý tại máy chủ.
                </span>
            </div>

            <Dialog
                open={selectedEntry !== null}
                variant="prototype"
                onOpenChange={(next) => {
                    if (!next) setSelectedEntry(null);
                }}
                title={selectedEntry?.action ?? 'Chi tiết nhật ký'}
                description={
                    selectedEntry
                        ? `${selectedEntry.actor} · ${formatGovernanceDateTime(selectedEntry.at)}`
                        : undefined
                }
                wide
            >
                {selectedEntry ? (
                    <>
                        {(() => {
                            const comparisonRows = buildAuditComparisonRows(
                                selectedEntry.before,
                                selectedEntry.after,
                            );
                            if (comparisonRows.length === 0) {
                                return (
                                    <p className="muted">
                                        Không có chi tiết thay đổi đi kèm.
                                    </p>
                                );
                            }
                            return (
                                <div className="table-scroll">
                                    <table className="data-table mvp-table">
                                        <thead>
                                            <tr>
                                                <th>THÔNG TIN</th>
                                                <th>TRƯỚC THAY ĐỔI</th>
                                                <th>SAU THAY ĐỔI</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {comparisonRows.map((row) => (
                                                <tr key={row.key}>
                                                    <td>
                                                        <strong>
                                                            {row.label}
                                                        </strong>
                                                    </td>
                                                    <td className="audit-before">
                                                        {row.beforeText}
                                                    </td>
                                                    <td className="audit-after">
                                                        {row.afterText}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            );
                        })()}
                        <div className="modal-footer">
                            <button
                                type="button"
                                className="btn"
                                onClick={() => setSelectedEntry(null)}
                            >
                                Đóng
                            </button>
                        </div>
                    </>
                ) : null}
            </Dialog>
        </div>
    );
}
