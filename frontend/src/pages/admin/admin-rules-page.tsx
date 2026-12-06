import '@/pages/results/results.css';
import { useState } from 'react';
import { validateRuleDraft } from '@/features/governance/model';
import {
    useRulesQuery,
    useSaveRuleMutation,
} from '@/features/governance/queries';
import type { RuleRecord } from '@/features/governance/types';
import { RolePageHeader, RoleStateCard } from '@/features/session/role-ui';
import { useSession } from '@/features/session/use-session';
import { ApiError } from '@/shared/api/http';
import { Dialog } from '@/shared/ui/dialog';
import { DatePicker } from '@/shared/ui/date-picker';
import { EmptyState } from '@/shared/ui/empty-state';
import { Select } from '@/shared/ui/select';
import { formatDateRange } from '@/shared/ui/format';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { Stage2Placeholder } from '@/shared/ui/stage2-placeholder';
import { Icon } from '@/shared/ui/icon';
import { useToast } from '@/shared/ui/toast-context';

export function AdminRulesPage() {
    const toast = useToast();
    const { account } = useSession();
    const canManageRules = APP_CAPABILITIES.rulesManagement;
    const rulesQuery = useRulesQuery(canManageRules);
    const saveMutation = useSaveRuleMutation();

    const [searchQuery, setSearchQuery] = useState('');
    const [versionFilter, setVersionFilter] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [code, setCode] = useState('');
    const [name, setName] = useState('');
    const [expression, setExpression] = useState('');
    const [valueInput, setValueInput] = useState('0');
    const [source, setSource] = useState('');
    const [clause, setClause] = useState('');
    const [audience, setAudience] = useState('');
    const [version, setVersion] = useState('RULE_THPT_2026_V2');
    const [from, setFrom] = useState('2026-08-01');
    const [to, setTo] = useState('2027-07-31');
    const [formError, setFormError] = useState<string | null>(null);

    if (!canManageRules) {
        return (
            <>
                <RolePageHeader
                    title="Bộ quy tắc"
                    description="Quy tắc minh họa, phiên bản, đối tượng và hiệu lực."
                />
                <Stage2Placeholder
                    title="Quản trị bộ quy tắc thuộc Giai đoạn 2"
                    actionTo="/preparation"
                    actionLabel="Mở Chuẩn bị dữ liệu"
                />
            </>
        );
    }

    if (rulesQuery.isPending) {
        return (
            <>
                <RolePageHeader
                    title="Bộ quy tắc"
                    description="Quy tắc minh họa, phiên bản, đối tượng và hiệu lực."
                />
                <section className="panel">
                    <RoleStateCard
                        kind="loading"
                        title="Đang tải bộ quy tắc…"
                        detail="Đang đồng bộ danh sách quy tắc định mức và nguồn."
                    />
                </section>
            </>
        );
    }

    if (rulesQuery.isError) {
        return (
            <>
                <RolePageHeader
                    title="Bộ quy tắc"
                    description="Quy tắc minh họa, phiên bản, đối tượng và hiệu lực."
                />
                <section className="panel">
                    <RoleStateCard
                        kind="error"
                        title="Không thể tải bộ quy tắc"
                        detail={rulesQuery.error.message}
                        actions={
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => void rulesQuery.refetch()}
                            >
                                Thử lại
                            </button>
                        }
                    />
                </section>
            </>
        );
    }

    const rules = rulesQuery.data;
    const versionOptions = Array.from(
        new Set(rules.map((item) => item.version).filter(Boolean)),
    );
    const needle = searchQuery.trim().toLocaleLowerCase('vi');
    const filteredRules = rules.filter((item) => {
        if (versionFilter && item.version !== versionFilter) return false;
        if (!needle) return true;
        return `${item.code} ${item.name} ${item.expression} ${item.audience} ${item.source} ${item.clause} ${item.version}`
            .toLocaleLowerCase('vi')
            .includes(needle);
    });

    function openForm(rule?: RuleRecord) {
        setFormError(null);
        setEditingId(rule?.id ?? null);
        setCode(rule?.code ?? '');
        setName(rule?.name ?? '');
        setExpression(rule?.expression ?? '');
        setValueInput(String(rule?.value ?? 0));
        setSource(rule?.source ?? '');
        setClause(rule?.clause ?? '');
        setAudience(rule?.audience ?? '');
        setVersion(rule ? `${rule.version}-r2` : 'RULE_THPT_2026_V2');
        setFrom(rule?.from ?? '2026-08-01');
        setTo(rule?.to ?? '2027-07-31');
        setModalOpen(true);
    }

    async function handleSave() {
        const payload = {
            code,
            name,
            expression,
            value: Number(valueInput),
            source,
            clause,
            audience,
            version,
            from,
            to,
            actor_name: account?.display_name ?? 'Lê Hải An',
        };
        const err = validateRuleDraft(payload, rules, editingId);
        if (err) {
            setFormError(err);
            return;
        }
        try {
            await saveMutation.mutateAsync({ id: editingId, payload });
            setModalOpen(false);
            toast({ title: 'Đã ghi phiên bản quy tắc', tone: 'success' });
        } catch (error) {
            setFormError(
                error instanceof ApiError
                    ? error.message
                    : 'Không lưu được quy tắc.',
            );
        }
    }

    return (
        <div className="fe05-page">
            <RolePageHeader
                title="Bộ quy tắc"
                description="Quy tắc minh họa, phiên bản, đối tượng và hiệu lực."
            />

            <div className="mvp-filter section-gap">
                <div className="input-wrap">
                    <Icon name="search" />
                    <input
                        type="search"
                        aria-label="Tìm quy tắc"
                        placeholder="Tìm theo mã, tên, biểu thức hoặc nguồn…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                <Select
                    aria-label="Lọc theo phiên bản"
                    value={versionFilter}
                    onChange={(e) => setVersionFilter(e.target.value)}
                >
                    <option value="">Tất cả phiên bản</option>
                    {versionOptions.map((item) => (
                        <option key={item} value={item}>
                            {item}
                        </option>
                    ))}
                </Select>
                {searchQuery || versionFilter ? (
                    <button
                        type="button"
                        className="btn small"
                        onClick={() => {
                            setSearchQuery('');
                            setVersionFilter('');
                        }}
                    >
                        Xóa bộ lọc
                    </button>
                ) : null}
                <button
                    type="button"
                    className="btn primary filter-trailing-action"
                    onClick={() => openForm()}
                >
                    <Icon name="plus" />
                    Thêm quy tắc
                </button>
            </div>

            <section className="panel">
                {filteredRules.length === 0 ? (
                    <EmptyState
                        embedded
                        illustration="documents"
                        title="Không có quy tắc phù hợp"
                        action={
                            searchQuery || versionFilter ? (
                                <button
                                    type="button"
                                    className="btn small"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setVersionFilter('');
                                    }}
                                >
                                    Xóa bộ lọc
                                </button>
                            ) : undefined
                        }
                    >
                        <p>
                            {searchQuery || versionFilter
                                ? 'Không có quy tắc khớp bộ lọc hiện tại.'
                                : 'Chưa có quy tắc nào được ghi nhận.'}
                        </p>
                    </EmptyState>
                ) : (
                    <div className="table-scroll">
                        <table className="data-table mvp-table">
                            <thead>
                                <tr>
                                    <th>QUY TẮC</th>
                                    <th>BIỂU THỨC / ĐỐI TƯỢNG</th>
                                    <th>NGUỒN / ĐIỀU KHOẢN</th>
                                    <th>PHIÊN BẢN / HIỆU LỰC</th>
                                    <th style={{ textAlign: 'right' }}>
                                        THAO TÁC
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRules.map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            {item.code}
                                            <small>{item.name}</small>
                                        </td>
                                        <td>
                                            {item.expression}
                                            <small>{item.audience}</small>
                                        </td>
                                        <td>
                                            {item.source}
                                            <small>{item.clause}</small>
                                        </td>
                                        <td>
                                            {item.version}
                                            <small>
                                                {formatDateRange(
                                                    item.from,
                                                    item.to,
                                                    '—',
                                                )}
                                            </small>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                title="Chỉnh sửa"
                                                aria-label={`Chỉnh sửa ${item.code}`}
                                                onClick={() => openForm(item)}
                                            >
                                                <Icon name="edit" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <div className="mvp-note warning">
                <Icon name="warning" />
                <span>
                    Các giá trị minh họa không thay thế thẩm định quy định. Bản
                    chụp dữ liệu giữ nguyên bộ quy tắc tại thời điểm mở/phát
                    hành.
                </span>
            </div>

            <Dialog
                open={modalOpen}
                variant="prototype"
                onOpenChange={(next) => {
                    if (!next) setModalOpen(false);
                }}
                busy={saveMutation.isPending}
                title="Quy tắc có nguồn"
                description="Sửa quy tắc cần phiên bản mới để giữ dấu vết."
                wide
            >
                <div className="mvp-form">
                    <label className="field">
                        <span>
                            Mã
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Tên
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Biểu thức / mô tả
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={expression}
                            onChange={(e) => setExpression(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Giá trị mẫu
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={valueInput}
                            onChange={(e) => setValueInput(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Nguồn
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={source}
                            onChange={(e) => setSource(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Điều / khoản
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={clause}
                            onChange={(e) => setClause(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Đối tượng
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={audience}
                            onChange={(e) => setAudience(e.target.value)}
                        />
                    </label>
                    <label className="field">
                        <span>
                            Phiên bản
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            value={version}
                            onChange={(e) => setVersion(e.target.value)}
                        />
                    </label>
                    <div className="field">
                        <label htmlFor="rule-from-picker">
                            Từ ngày
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </label>
                        <DatePicker
                            id="rule-from-picker"
                            name="rule_from"
                            label="Từ ngày"
                            value={from}
                            onChange={setFrom}
                        />
                    </div>
                    <div className="field">
                        <label htmlFor="rule-to-picker">
                            Đến ngày
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </label>
                        <DatePicker
                            id="rule-to-picker"
                            name="rule_to"
                            label="Đến ngày"
                            value={to}
                            onChange={setTo}
                        />
                    </div>
                    {formError ? (
                        <div className="mvp-error full" role="alert">
                            {formError}
                        </div>
                    ) : null}
                </div>
                <div className="modal-footer">
                    <button
                        type="button"
                        className="btn"
                        disabled={saveMutation.isPending}
                        onClick={() => setModalOpen(false)}
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        className="btn primary"
                        disabled={saveMutation.isPending}
                        onClick={() => void handleSave()}
                    >
                        {saveMutation.isPending
                            ? 'Đang lưu…'
                            : 'Ghi phiên bản quy tắc'}
                    </button>
                </div>
            </Dialog>
        </div>
    );
}
