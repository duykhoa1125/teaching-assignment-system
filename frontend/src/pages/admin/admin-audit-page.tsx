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
import { formatAuditResult } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { Stage2Placeholder } from '@/shared/ui/stage2-placeholder';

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
                            'CHI TIẾT',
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
                                            CHI TIẾT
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
                    Nhật ký trình duyệt phục vụ demo. Nhật ký bất biến và bảo vệ
                    truy cập trong sản phẩm cần lưu trên máy chủ.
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
                        <div className="mvp-grid">
                            <section>
                                <h3>Trước thay đổi</h3>
                                <pre className="mvp-json audit-before">
                                    {JSON.stringify(
                                        selectedEntry.before,
                                        null,
                                        2,
                                    )}
                                </pre>
                            </section>
                            <section>
                                <h3>Sau thay đổi</h3>
                                <pre className="mvp-json audit-after">
                                    {JSON.stringify(
                                        selectedEntry.after,
                                        null,
                                        2,
                                    )}
                                </pre>
                            </section>
                        </div>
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
