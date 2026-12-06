import { useState, type FormEvent } from 'react';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import {
    formatAdminAccountApiError,
    validateResetPasswordForm,
    type ResetPasswordValidationErrors,
} from './model';
import { useResetAccountPasswordMutation } from './queries';
import type { AdminAccountDto } from './types';
import styles from './admin-accounts.module.css';

export function ResetAccountPasswordDialog({
    account,
    onOpenChange,
    onUpdated,
}: {
    account: AdminAccountDto | null;
    onOpenChange: (open: boolean) => void;
    onUpdated: (updated: AdminAccountDto) => void;
}) {
    const mutation = useResetAccountPasswordMutation();
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [mustChangePassword, setMustChangePassword] = useState(true);
    const [errors, setErrors] = useState<ResetPasswordValidationErrors>({});
    const [apiError, setApiError] = useState<string | null>(null);
    const [lastAccountId, setLastAccountId] = useState<number | null>(
        account?.id ?? null,
    );

    if ((account?.id ?? null) !== lastAccountId) {
        setLastAccountId(account?.id ?? null);
        setNewPassword('');
        setConfirmPassword('');
        setShowNewPassword(false);
        setShowConfirmPassword(false);
        setMustChangePassword(true);
        setErrors({});
        setApiError(null);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!account || mutation.isPending) return;
        const validationErrors = validateResetPasswordForm(
            newPassword,
            confirmPassword,
        );
        if (validationErrors.newPassword || validationErrors.confirmPassword) {
            setErrors(validationErrors);
            return;
        }
        setErrors({});
        setApiError(null);
        try {
            const updated = await mutation.mutateAsync({
                id: account.id,
                payload: {
                    new_password: newPassword,
                    must_change_password: mustChangePassword,
                },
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
                if (!open && !mutation.isPending) {
                    setShowNewPassword(false);
                    setShowConfirmPassword(false);
                    onOpenChange(false);
                }
            }}
            title="Đặt lại mật khẩu tài khoản"
            description={
                account
                    ? `Cấp mật khẩu mới cho ${account.display_name} (${account.login_name}).`
                    : undefined
            }
            busy={mutation.isPending}
            variant="prototype"
        >
            <form className={styles.mvpForm} onSubmit={handleSubmit}>
                <div className={`${styles.noticeBox} ${styles.noticeWarning}`}>
                    <Icon name="warning" size={16} />
                    <span>
                        Đặt lại mật khẩu hoạt động ngay cả khi tài khoản chưa
                        liên kết email cá nhân và sẽ thu hồi toàn bộ phiên đăng
                        nhập hiện tại của tài khoản.
                    </span>
                </div>

                <label className={`${styles.field} ${styles.full}`}>
                    <span>
                        Mật khẩu mới (8–128 ký tự){' '}
                        <em className={styles.requiredMark} aria-hidden="true">
                            *
                        </em>
                    </span>
                    <span className="auth-password account-password-field">
                        <input
                            type={showNewPassword ? 'text' : 'password'}
                            data-dialog-autofocus
                            autoComplete="new-password"
                            value={newPassword}
                            disabled={mutation.isPending}
                            aria-invalid={
                                errors.newPassword ? 'true' : undefined
                            }
                            onChange={(event) => {
                                setNewPassword(event.target.value);
                                setErrors((prev) => ({
                                    ...prev,
                                    newPassword: undefined,
                                }));
                                setApiError(null);
                            }}
                        />
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={
                                showNewPassword
                                    ? 'Ẩn mật khẩu mới'
                                    : 'Hiện mật khẩu mới'
                            }
                            aria-pressed={showNewPassword}
                            disabled={mutation.isPending}
                            onClick={() =>
                                setShowNewPassword((shown) => !shown)
                            }
                        >
                            <Icon name={showNewPassword ? 'eyeOff' : 'eye'} />
                        </button>
                    </span>
                    {errors.newPassword ? (
                        <span className={styles.fieldError}>
                            {errors.newPassword}
                        </span>
                    ) : null}
                </label>

                <label className={`${styles.field} ${styles.full}`}>
                    <span>
                        Xác nhận mật khẩu mới{' '}
                        <em className={styles.requiredMark} aria-hidden="true">
                            *
                        </em>
                    </span>
                    <span className="auth-password account-password-field">
                        <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={confirmPassword}
                            disabled={mutation.isPending}
                            aria-invalid={
                                errors.confirmPassword ? 'true' : undefined
                            }
                            onChange={(event) => {
                                setConfirmPassword(event.target.value);
                                setErrors((prev) => ({
                                    ...prev,
                                    confirmPassword: undefined,
                                }));
                                setApiError(null);
                            }}
                        />
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={
                                showConfirmPassword
                                    ? 'Ẩn mật khẩu xác nhận'
                                    : 'Hiện mật khẩu xác nhận'
                            }
                            aria-pressed={showConfirmPassword}
                            disabled={mutation.isPending}
                            onClick={() =>
                                setShowConfirmPassword((shown) => !shown)
                            }
                        >
                            <Icon
                                name={showConfirmPassword ? 'eyeOff' : 'eye'}
                            />
                        </button>
                    </span>
                    {errors.confirmPassword ? (
                        <span className={styles.fieldError}>
                            {errors.confirmPassword}
                        </span>
                    ) : null}
                </label>

                <label className={`${styles.inlineCheckbox} ${styles.full}`}>
                    <input
                        type="checkbox"
                        checked={mustChangePassword}
                        disabled={mutation.isPending}
                        onChange={(event) =>
                            setMustChangePassword(event.target.checked)
                        }
                    />
                    <span>
                        Nhắc người dùng đổi mật khẩu sau khi liên kết email
                    </span>
                </label>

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
                        {mutation.isPending
                            ? 'Đang đặt lại…'
                            : 'Đặt lại mật khẩu'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
