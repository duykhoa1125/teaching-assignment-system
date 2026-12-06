/** Canonical DD/MM/YYYY date formatting and Vietnamese UI status labels. */

const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Format YYYY-MM-DD or ISO timestamp strictly as DD/MM/YYYY without timezone drift. */
export function formatDate(
    value: string | null | undefined,
    emptyLabel = '—',
): string {
    if (!value) return emptyLabel;
    const trimmed = value.trim();
    if (!trimmed) return emptyLabel;
    const isoMatch = ISO_DATE_ONLY.exec(trimmed);
    if (isoMatch) {
        return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return trimmed;
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${day}/${month}/${year}`;
}

/** Format YYYY-MM-DD or ISO timestamp strictly as HH:mm DD/MM/YYYY. */
export function formatDateTime(
    value: string | null | undefined,
    emptyLabel = 'Chưa ghi nhận',
): string {
    if (!value) return emptyLabel;
    const trimmed = value.trim();
    if (!trimmed) return emptyLabel;
    if (ISO_DATE_ONLY.test(trimmed)) {
        return formatDate(trimmed, emptyLabel);
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return trimmed;
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${hours}:${minutes} ${day}/${month}/${year}`;
}

/** Format an inclusive date interval using DD/MM/YYYY bounds. */
export function formatDateRange(
    from: string | null | undefined,
    to: string | null | undefined,
    emptyTo = 'Vô thời hạn',
    separator = ' → ',
): string {
    return `${formatDate(from)}${separator}${to ? formatDate(to) : emptyTo}`;
}

const VALIDATION_STATUS_LABELS: Record<string, string> = {
    PASS: 'Đạt',
    VIOLATION: 'Vi phạm',
    INSUFFICIENT_DATA: 'Thiếu dữ liệu',
    LOCK_CONFLICT: 'Xung đột khóa',
    PARTIAL: 'Một phần',
};

export function formatValidationStatus(status: string): string {
    return VALIDATION_STATUS_LABELS[status] ?? status;
}

const AUDIT_RESULT_LABELS: Record<string, string> = {
    SUCCESS: 'Thành công',
    REJECTED: 'Từ chối',
    FAILED: 'Thất bại',
};

export function formatAuditResult(result: string): string {
    return AUDIT_RESULT_LABELS[result] ?? result;
}

const SCHOOL_STATUS_LABELS: Record<string, string> = {
    ACTIVE: 'Hoạt động',
    INACTIVE: 'Ngưng hoạt động',
    DISABLED: 'Ngưng hoạt động',
    LOCKED: 'Tạm khóa',
};

export function formatSchoolStatus(status: string | null | undefined): string {
    if (!status) return 'Chưa xác định';
    return SCHOOL_STATUS_LABELS[status] ?? status;
}

const SOLVER_STATUS_LABELS: Record<string, string> = {
    QUEUED: 'Đang chờ',
    PENDING: 'Đang chờ',
    RUNNING: 'Đang chạy',
    CANCEL_REQUESTED: 'Đang yêu cầu hủy',
    COMPLETED: 'Hoàn tất',
    SUCCEEDED: 'Hoàn tất',
    FAILED: 'Thất bại',
    CANCELLED: 'Đã hủy',
    APPLIED: 'Đã áp dụng',
    STALE: 'Đã cũ',
    NOT_DRAFT: 'Không phải bản nháp',
    REJECTED: 'Bị từ chối',
    INFEASIBLE: 'Vô nghiệm',
    OPTIMAL: 'Tối ưu',
    FEASIBLE: 'Khả thi',
    UNKNOWN: 'Chưa xác định',
    HEURISTIC: 'Thử nghiệm',
    MOCK_HEURISTIC_COMPLETE: 'Hoàn tất (Thử nghiệm)',
    VIOLATION: 'Có vi phạm',
};

export function formatSolverBadge(code: string | null | undefined): string {
    if (!code) return 'Chưa xác định';
    return SOLVER_STATUS_LABELS[code] ?? code;
}
