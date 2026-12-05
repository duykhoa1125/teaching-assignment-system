import { useState, type FormEvent } from 'react';
import type { AccountStatus } from '@/features/session/types';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import { Select } from '@/shared/ui/select';
import {
    accountStatusLabels,
    ALL_ACCOUNT_STATUSES,
    formatAdminAccountApiError,
} from './model';
import { useUpdateAccountStatusMutation } from './queries';
import type { AdminAccountDto } from './types';
import styles from './admin-accounts.module.css';

export function UpdateAccountStatusDialog({
    account,
    currentUserId,
    onOpenChange,
    onUpdated,
}: {
    account: AdminAccountDto | null;
    currentUserId: number;
    onOpenChange: (open: boolean) => void;
    onUpdated: (updated: AdminAccountDto) => void;
}) {
    const mutation = useUpdateAccountStatusMutation();
    const [status, setStatus] = useState<AccountStatus>(
        account?.status ?? 'ACTIVE',
    );
    const [apiError, setApiError] = useState<string | null>(null);
    const [lastAccountId, setLastAccountId] = useState<number | null>(
        account?.id ?? null,
    );

    if ((account?.id ?? null) !== lastAccountId) {
        setLastAccountId(account?.id ?? null);
        setStatus(account?.status ?? 'ACTIVE');
        setApiError(null);
    }

    const isSelf = account !== null && account.id === currentUserId;
    const blocksSelfDeactivation = isSelf && status !== 'ACTIVE';

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!account || mutation.isPending || blocksSelfDeactivation) return;
        setApiError(null);
        try {
            const updated = await mutation.mutateAsync({
                id: account.id,
                payload: { status },
            });
            onOpenChange(false);
            onUpdated(updated);
        } catch (error) {
            setApiError(formatAdminAccountApiError(error));
        }
    }

    return (
        <Dialog
            open={account !== null}
            onOpenChange={(open) => {
                if (!open && !mutation.isPending) onOpenChange(false);
            }}
            title="Cập nhật trạng thái tài khoản"
            description={
                account
                    ? `Điều chỉnh trạng thái truy cập cho ${account.display_name} (${account.login_name}).`
                    : undefined
            }
            busy={mutation.isPending}
            variant="prototype"
        >
            <form className={styles.mvpForm} onSubmit={handleSubmit}>
                <label className={`${styles.field} ${styles.full}`}>
                    <span>Trạng thái mới</span>
                    <Select
                        data-dialog-autofocus
                        value={status}
                        disabled={mutation.isPending}
                        onChange={(event) => {
                            setStatus(event.target.value as AccountStatus);
                            setApiError(null);
                        }}
                    >
                        {ALL_ACCOUNT_STATUSES.map((candidate) => (
                            <option key={candidate} value={candidate}>
                                {accountStatusLabels[candidate]} ({candidate})
                            </option>
                        ))}
                    </Select>
                </label>

                {status !== 'ACTIVE' ? (
                    <div
                        className={`${styles.noticeBox} ${styles.noticeWarning}`}
                    >
                        <Icon name="warning" size={16} />
                        <span>
                            {isSelf
                                ? 'Bạn không thể tự chuyển tài khoản đang đăng nhập sang trạng thái Tạm khóa hoặc Vô hiệu hóa.'
                                : 'Khi chuyển sang Tạm khóa hoặc Vô hiệu hóa, toàn bộ phiên đang đăng nhập của tài khoản này sẽ bị thu hồi ngay lập tức.'}
                        </span>
                    </div>
                ) : (
                    <div className={styles.noticeBox}>
                        <Icon name="lock" size={16} />
                        <span>
                            Trạng thái Hoạt động cho phép tài khoản đăng nhập và
                            thao tác theo vai trò được cấp.
                        </span>
                    </div>
                )}

                {apiError ? (
                    <div
                        className={`${styles.noticeBox} ${styles.noticeError}`}
                        role="alert"
                    >
                        <Icon name="warning" size={16} />
                        <span>{apiError}</span>
                    </div>
                ) : null}

                <div className={styles.formActions}>
                    <button
                        type="button"
                        className="btn"
                        disabled={mutation.isPending}
                        onClick={() => onOpenChange(false)}
                    >
                        Hủy
                    </button>
                    <button
                        type="submit"
                        className={`btn ${status === 'ACTIVE' ? 'primary' : 'danger'}`}
                        disabled={mutation.isPending || blocksSelfDeactivation}
                        aria-busy={mutation.isPending || undefined}
                    >
                        {mutation.isPending
                            ? 'Đang cập nhật…'
                            : 'Lưu trạng thái'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
