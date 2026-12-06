import { useState, type FormEvent } from 'react';
import { roleDefinitions } from '@/features/session/roles';
import type { AuthRole } from '@/features/session/types';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import {
    ALL_AUTH_ROLES,
    formatAdminAccountApiError,
    validateRolesForm,
} from './model';
import { useUpdateAccountRolesMutation } from './queries';
import type { AdminAccountDto } from './types';
import styles from './admin-accounts.module.css';

export function EditAccountRolesDialog({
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
    const mutation = useUpdateAccountRolesMutation();
    const [roles, setRoles] = useState<AuthRole[]>(account?.roles ?? []);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [apiError, setApiError] = useState<string | null>(null);
    const [lastAccountId, setLastAccountId] = useState<number | null>(
        account?.id ?? null,
    );

    if ((account?.id ?? null) !== lastAccountId) {
        setLastAccountId(account?.id ?? null);
        setRoles(account?.roles ?? []);
        setValidationError(null);
        setApiError(null);
    }

    const isSelf = account !== null && account.id === currentUserId;

    function toggleRole(roleCode: AuthRole) {
        if (isSelf && roleCode === 'ADMINISTRATOR') return;
        setRoles((prev) =>
            prev.includes(roleCode)
                ? prev.filter((r) => r !== roleCode)
                : [...prev, roleCode],
        );
        setValidationError(null);
        setApiError(null);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!account || mutation.isPending) return;
        const err = validateRolesForm(roles, isSelf);
        if (err) {
            setValidationError(err);
            return;
        }
        setValidationError(null);
        setApiError(null);
        try {
            const updated = await mutation.mutateAsync({
                id: account.id,
                payload: { roles },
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
            title="Cập nhật vai trò"
            description={
                account
                    ? `Phân vai trò truy cập cho ${account.display_name} (${account.login_name}).`
                    : undefined
            }
            busy={mutation.isPending}
            variant="prototype"
        >
            <form className={styles.mvpForm} onSubmit={handleSubmit}>
                {isSelf ? (
                    <div
                        className={`${styles.noticeBox} ${styles.noticeWarning}`}
                    >
                        <Icon name="shield" size={16} />
                        <span>
                            Bạn đang chỉnh tài khoản của chính mình. Vai trò
                            Quản trị viên được khóa để tránh tự mất quyền quản
                            trị.
                        </span>
                    </div>
                ) : null}

                <div className={`${styles.field} ${styles.full}`}>
                    <span>
                        Danh sách vai trò{' '}
                        <em className={styles.requiredMark} aria-hidden="true">
                            *
                        </em>
                    </span>
                    <div className={styles.checkboxGroup}>
                        {ALL_AUTH_ROLES.map((roleCode) => {
                            const def = roleDefinitions[roleCode];
                            const checked = roles.includes(roleCode);
                            const lockAdminSelf =
                                isSelf && roleCode === 'ADMINISTRATOR';
                            return (
                                <label
                                    key={roleCode}
                                    className={styles.checkboxCard}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={
                                            mutation.isPending || lockAdminSelf
                                        }
                                        onChange={() => toggleRole(roleCode)}
                                    />
                                    <span>
                                        <strong>{def.label}</strong>
                                        <small>{def.description}</small>
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                    {validationError ? (
                        <span className={styles.fieldError}>
                            {validationError}
                        </span>
                    ) : null}
                </div>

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
                        className="btn primary"
                        disabled={mutation.isPending}
                        aria-busy={mutation.isPending || undefined}
                    >
                        {mutation.isPending ? 'Đang lưu…' : 'Lưu vai trò'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
