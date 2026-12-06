import { useState, type FormEvent } from 'react';
import { Dialog } from '@/shared/ui/dialog';
import { formatDateTime as formatCanonicalDateTime } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { useToast } from '@/shared/ui/toast-context';
import {
    formatSecurityApiError,
    normalizeEmailInput,
    normalizeUsernameInput,
    validateChangePassword,
    validateChangeUsername,
    validateLinkEmail,
    type ChangePasswordValidationErrors,
} from './account-security';
import { sessionApi } from './api';
import { PillBadge } from './role-ui';
import { useSession } from './use-session';
import styles from './account-security.module.css';

type ActiveSecurityDialog = 'username' | 'email' | 'password' | null;

function formatDateTime(iso: string | null): string {
    return formatCanonicalDateTime(iso);
}

export function AccountSecuritySection() {
    const { account, updateSession } = useSession();
    const notify = useToast();

    const [activeDialog, setActiveDialog] =
        useState<ActiveSecurityDialog>(null);
    const [busy, setBusy] = useState(false);

    // Username form
    const [newUsername, setNewUsername] = useState('');
    const [usernameFieldError, setUsernameFieldError] = useState<string | null>(
        null,
    );
    const [usernameApiError, setUsernameApiError] = useState<string | null>(
        null,
    );

    // Link email form
    const [emailInput, setEmailInput] = useState('');
    const [emailFieldError, setEmailFieldError] = useState<string | null>(null);
    const [emailApiError, setEmailApiError] = useState<string | null>(null);

    // Change password form
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordErrors, setPasswordErrors] =
        useState<ChangePasswordValidationErrors>({});
    const [passwordApiError, setPasswordApiError] = useState<string | null>(
        null,
    );

    if (!account) return null;

    function openUsernameDialog() {
        setNewUsername(account?.login_name ?? '');
        setUsernameFieldError(null);
        setUsernameApiError(null);
        setActiveDialog('username');
    }

    function openEmailDialog() {
        setEmailInput('');
        setEmailFieldError(null);
        setEmailApiError(null);
        setActiveDialog('email');
    }

    function openPasswordDialog() {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordErrors({});
        setPasswordApiError(null);
        setActiveDialog('password');
    }

    function closeDialog() {
        if (busy) return;
        setActiveDialog(null);
    }

    async function handleUsernameSubmit(event: FormEvent) {
        event.preventDefault();
        if (!account || busy) return;
        const validationError = validateChangeUsername(
            newUsername,
            account.login_name,
        );
        if (validationError) {
            setUsernameFieldError(validationError);
            return;
        }
        setUsernameFieldError(null);
        setUsernameApiError(null);
        setBusy(true);
        try {
            const nextSession = await sessionApi.changeUsername({
                new_username: normalizeUsernameInput(newUsername),
            });
            updateSession(nextSession);
            setActiveDialog(null);
            notify({
                title: 'Đã đổi tên đăng nhập.',
                description: `Tên đăng nhập mới: ${nextSession.login_name}`,
                tone: 'success',
            });
        } catch (error) {
            setUsernameApiError(formatSecurityApiError(error));
        } finally {
            setBusy(false);
        }
    }

    async function handleEmailSubmit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        const validationError = validateLinkEmail(emailInput);
        if (validationError) {
            setEmailFieldError(validationError);
            return;
        }
        setEmailFieldError(null);
        setEmailApiError(null);
        setBusy(true);
        try {
            const nextSession = await sessionApi.linkEmail({
                email: normalizeEmailInput(emailInput),
            });
            updateSession(nextSession);
            setActiveDialog(null);
            notify({
                title: 'Đã liên kết email cá nhân.',
                description:
                    'Bạn có thể đăng nhập bằng email này và đã mở khóa chức năng đổi mật khẩu.',
                tone: 'success',
            });
        } catch (error) {
            setEmailApiError(formatSecurityApiError(error));
        } finally {
            setBusy(false);
        }
    }

    async function handlePasswordSubmit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        const validationErrors = validateChangePassword({
            currentPassword,
            newPassword,
            confirmPassword,
        });
        if (
            validationErrors.currentPassword ||
            validationErrors.newPassword ||
            validationErrors.confirmPassword
        ) {
            setPasswordErrors(validationErrors);
            return;
        }
        setPasswordErrors({});
        setPasswordApiError(null);
        setBusy(true);
        try {
            const nextSession = await sessionApi.changePassword({
                current_password: currentPassword,
                new_password: newPassword,
            });
            updateSession(nextSession);
            setActiveDialog(null);
            notify({
                title: 'Đã cập nhật mật khẩu.',
                description:
                    'Mật khẩu mới đã được áp dụng và các phiên đăng nhập khác đã được thu hồi.',
                tone: 'success',
            });
        } catch (error) {
            setPasswordApiError(formatSecurityApiError(error));
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            {account.must_change_password ? (
                <div className={styles.mustChangeBanner} role="status">
                    <div className={styles.mustChangeCopy}>
                        <Icon name="warning" />
                        <div>
                            <strong>Cần cập nhật mật khẩu tài khoản</strong>
                            <span>
                                {account.email_linked
                                    ? 'Tài khoản đang sử dụng mật khẩu khởi tạo hoặc vừa được đặt lại. Hãy đổi mật khẩu để bảo vệ phiên làm việc.'
                                    : 'Tài khoản đang sử dụng mật khẩu khởi tạo hoặc vừa được đặt lại. Hãy liên kết email cá nhân trước để mở khóa đổi mật khẩu.'}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="btn small"
                        onClick={
                            account.can_change_password
                                ? openPasswordDialog
                                : openEmailDialog
                        }
                    >
                        {account.can_change_password
                            ? 'Đổi mật khẩu ngay'
                            : 'Liên kết email ngay'}
                    </button>
                </div>
            ) : null}

            <section
                className={`panel role-module ${styles.securityPanel}`}
                aria-labelledby="account-security-heading"
            >
                <div className={styles.securityHeader}>
                    <div className={styles.securityHeaderCopy}>
                        <h2 id="account-security-heading">
                            Bảo mật &amp; định danh tài khoản
                        </h2>
                        <p>
                            Đổi tên đăng nhập 1 lần độc lập với email; liên kết
                            email cá nhân 1 lần cố định để mở khóa tự đổi mật
                            khẩu.
                        </p>
                    </div>
                </div>

                <div className={styles.securityRows}>
                    <div className={styles.securityRow}>
                        <div className={styles.securityInfo}>
                            <div className={styles.securityTitleLine}>
                                <Icon name="user" size={16} />
                                <strong>Tên đăng nhập</strong>
                                <PillBadge
                                    label={
                                        account.can_change_username
                                            ? 'Còn 1 lần đổi'
                                            : 'Đã đổi 1 lần'
                                    }
                                    tone={
                                        account.can_change_username
                                            ? ''
                                            : 'gray'
                                    }
                                />
                            </div>
                            <span className={styles.securityValue}>
                                {account.login_name}
                            </span>
                            <p className={styles.securityMeta}>
                                {account.can_change_username
                                    ? 'Bạn có thể đổi tên đăng nhập 1 lần duy nhất mà không cần chờ liên kết email.'
                                    : `Đã chốt lúc ${formatDateTime(account.username_changed_at)} và không thể đổi lại.`}
                            </p>
                        </div>
                        <div className={styles.securityAction}>
                            <button
                                type="button"
                                className="btn small"
                                disabled={!account.can_change_username}
                                onClick={openUsernameDialog}
                            >
                                <Icon name="edit" size={16} />
                                Đổi tên đăng nhập
                            </button>
                        </div>
                    </div>

                    <div className={styles.securityRow}>
                        <div className={styles.securityInfo}>
                            <div className={styles.securityTitleLine}>
                                <Icon name="mail" size={16} />
                                <strong>Email cá nhân</strong>
                                <PillBadge
                                    label={
                                        account.email_linked
                                            ? 'Đã liên kết cố định'
                                            : 'Chưa liên kết'
                                    }
                                    tone={account.email_linked ? '' : 'amber'}
                                />
                            </div>
                            <span className={styles.securityValue}>
                                {account.email_linked && account.email
                                    ? account.email
                                    : 'Chưa có email liên kết'}
                            </span>
                            <p className={styles.securityMeta}>
                                {account.email_linked
                                    ? `Đã liên kết lúc ${formatDateTime(account.email_linked_at)}. Không thể chỉnh sửa hoặc gỡ bỏ email.`
                                    : 'Chỉ liên kết 1 lần duy nhất. Sau khi liên kết có thể dùng email để đăng nhập và đổi mật khẩu.'}
                            </p>
                        </div>
                        <div className={styles.securityAction}>
                            {!account.email_linked ? (
                                <button
                                    type="button"
                                    className="btn small primary"
                                    onClick={openEmailDialog}
                                >
                                    <Icon name="mail" size={16} />
                                    Liên kết email
                                </button>
                            ) : null}
                        </div>
                    </div>

                    <div className={styles.securityRow}>
                        <div className={styles.securityInfo}>
                            <div className={styles.securityTitleLine}>
                                <Icon name="lock" size={16} />
                                <strong>Mật khẩu</strong>
                                {account.must_change_password ? (
                                    <PillBadge
                                        label="Cần đổi mật khẩu"
                                        tone="amber"
                                    />
                                ) : (
                                    <PillBadge
                                        label={
                                            account.can_change_password
                                                ? 'Đã mở khóa'
                                                : 'Chờ liên kết email'
                                        }
                                        tone={
                                            account.can_change_password
                                                ? ''
                                                : 'gray'
                                        }
                                    />
                                )}
                            </div>
                            <span className={styles.securityValue}>
                                {account.password_updated_at
                                    ? `Cập nhật gần nhất: ${formatDateTime(account.password_updated_at)}`
                                    : 'Đang dùng mật khẩu khởi tạo từ quản trị viên'}
                            </span>
                            <p className={styles.securityMeta}>
                                {!account.can_change_password
                                    ? 'Chức năng tự đổi mật khẩu chỉ mở sau khi tài khoản đã liên kết email cá nhân.'
                                    : 'Cho phép đổi mật khẩu nhiều lần. Khi đổi thành công, mọi phiên đăng nhập khác sẽ bị thu hồi.'}
                            </p>
                        </div>
                        <div className={styles.securityAction}>
                            <button
                                type="button"
                                className="btn small"
                                disabled={!account.can_change_password}
                                onClick={openPasswordDialog}
                            >
                                <Icon name="shield" size={16} />
                                Đổi mật khẩu
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <Dialog
                open={activeDialog === 'username'}
                onOpenChange={(open) => {
                    if (!open) closeDialog();
                }}
                title="Đổi tên đăng nhập"
                description="Mỗi tài khoản chỉ được đổi tên đăng nhập một lần duy nhất."
                busy={busy}
                variant="prototype"
            >
                <form
                    className={styles.formStack}
                    onSubmit={handleUsernameSubmit}
                >
                    <div
                        className={`${styles.noticeBox} ${styles.noticeWarning}`}
                    >
                        <Icon name="warning" size={16} />
                        <span>
                            Thao tác này không thể hoàn tác. Tên mới dài 3–100
                            ký tự, chỉ gồm chữ thường <code>a–z</code>, số{' '}
                            <code>0–9</code> và <code>. _ -</code>.
                        </span>
                    </div>

                    <label className={styles.field}>
                        <span>
                            Tên đăng nhập mới
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="text"
                            data-dialog-autofocus
                            autoComplete="username"
                            placeholder="vd: nguyen.van.a"
                            value={newUsername}
                            disabled={busy}
                            aria-invalid={
                                usernameFieldError ? 'true' : undefined
                            }
                            onChange={(event) => {
                                setNewUsername(event.target.value);
                                setUsernameFieldError(null);
                                setUsernameApiError(null);
                            }}
                        />
                        {usernameFieldError ? (
                            <span className={styles.fieldError}>
                                {usernameFieldError}
                            </span>
                        ) : null}
                    </label>

                    {usernameApiError ? (
                        <div
                            className={`${styles.noticeBox} ${styles.noticeError}`}
                            role="alert"
                        >
                            <Icon name="warning" size={16} />
                            <span>{usernameApiError}</span>
                        </div>
                    ) : null}

                    <div className={styles.formActions}>
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={closeDialog}
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            className="btn primary"
                            disabled={busy}
                            aria-busy={busy || undefined}
                        >
                            {busy ? 'Đang lưu…' : 'Xác nhận đổi tên'}
                        </button>
                    </div>
                </form>
            </Dialog>

            <Dialog
                open={activeDialog === 'email'}
                onOpenChange={(open) => {
                    if (!open) closeDialog();
                }}
                title="Liên kết email cá nhân"
                description="Gắn email cá nhân vào tài khoản để đăng nhập và mở khóa đổi mật khẩu."
                busy={busy}
                variant="prototype"
            >
                <form className={styles.formStack} onSubmit={handleEmailSubmit}>
                    <div
                        className={`${styles.noticeBox} ${styles.noticeWarning}`}
                    >
                        <Icon name="warning" size={16} />
                        <span>
                            Email cá nhân chỉ được liên kết{' '}
                            <strong>1 lần duy nhất</strong> và bị khóa bất biến
                            trong hệ thống sau khi xác nhận.
                        </span>
                    </div>

                    <label className={styles.field}>
                        <span>
                            Địa chỉ email cá nhân
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="email"
                            data-dialog-autofocus
                            autoComplete="email"
                            placeholder="vd: ten.cua.ban@school.edu.vn"
                            value={emailInput}
                            disabled={busy}
                            aria-invalid={emailFieldError ? 'true' : undefined}
                            onChange={(event) => {
                                setEmailInput(event.target.value);
                                setEmailFieldError(null);
                                setEmailApiError(null);
                            }}
                        />
                        {emailFieldError ? (
                            <span className={styles.fieldError}>
                                {emailFieldError}
                            </span>
                        ) : null}
                    </label>

                    {emailApiError ? (
                        <div
                            className={`${styles.noticeBox} ${styles.noticeError}`}
                            role="alert"
                        >
                            <Icon name="warning" size={16} />
                            <span>{emailApiError}</span>
                        </div>
                    ) : null}

                    <div className={styles.formActions}>
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={closeDialog}
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            className="btn primary"
                            disabled={busy}
                            aria-busy={busy || undefined}
                        >
                            {busy ? 'Đang liên kết…' : 'Xác nhận liên kết'}
                        </button>
                    </div>
                </form>
            </Dialog>

            <Dialog
                open={activeDialog === 'password'}
                onOpenChange={(open) => {
                    if (!open) closeDialog();
                }}
                title="Đổi mật khẩu"
                description="Cập nhật mật khẩu cá nhân từ 8 đến 128 ký tự."
                busy={busy}
                variant="prototype"
            >
                <form
                    className={styles.formStack}
                    onSubmit={handlePasswordSubmit}
                >
                    <div className={styles.noticeBox}>
                        <Icon name="shield" size={16} />
                        <span>
                            Phiên làm việc hiện tại sẽ được giữ nguyên; các
                            phiên đăng nhập khác của tài khoản sẽ tự động đăng
                            xuất.
                        </span>
                    </div>

                    <label className={styles.field}>
                        <span>
                            Mật khẩu hiện tại
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="password"
                            data-dialog-autofocus
                            autoComplete="current-password"
                            value={currentPassword}
                            disabled={busy}
                            aria-invalid={
                                passwordErrors.currentPassword
                                    ? 'true'
                                    : undefined
                            }
                            onChange={(event) => {
                                setCurrentPassword(event.target.value);
                                setPasswordErrors((prev) => ({
                                    ...prev,
                                    currentPassword: undefined,
                                }));
                                setPasswordApiError(null);
                            }}
                        />
                        {passwordErrors.currentPassword ? (
                            <span className={styles.fieldError}>
                                {passwordErrors.currentPassword}
                            </span>
                        ) : null}
                    </label>

                    <label className={styles.field}>
                        <span>
                            Mật khẩu mới
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="password"
                            autoComplete="new-password"
                            placeholder="8–128 ký tự"
                            value={newPassword}
                            disabled={busy}
                            aria-invalid={
                                passwordErrors.newPassword ? 'true' : undefined
                            }
                            onChange={(event) => {
                                setNewPassword(event.target.value);
                                setPasswordErrors((prev) => ({
                                    ...prev,
                                    newPassword: undefined,
                                }));
                                setPasswordApiError(null);
                            }}
                        />
                        {passwordErrors.newPassword ? (
                            <span className={styles.fieldError}>
                                {passwordErrors.newPassword}
                            </span>
                        ) : null}
                    </label>

                    <label className={styles.field}>
                        <span>
                            Xác nhận mật khẩu mới
                            <span
                                className="required-marker"
                                aria-hidden="true"
                            >
                                *
                            </span>
                        </span>
                        <input
                            type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            disabled={busy}
                            aria-invalid={
                                passwordErrors.confirmPassword
                                    ? 'true'
                                    : undefined
                            }
                            onChange={(event) => {
                                setConfirmPassword(event.target.value);
                                setPasswordErrors((prev) => ({
                                    ...prev,
                                    confirmPassword: undefined,
                                }));
                                setPasswordApiError(null);
                            }}
                        />
                        {passwordErrors.confirmPassword ? (
                            <span className={styles.fieldError}>
                                {passwordErrors.confirmPassword}
                            </span>
                        ) : null}
                    </label>

                    {passwordApiError ? (
                        <div
                            className={`${styles.noticeBox} ${styles.noticeError}`}
                            role="alert"
                        >
                            <Icon name="warning" size={16} />
                            <span>{passwordApiError}</span>
                        </div>
                    ) : null}

                    <div className={styles.formActions}>
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={closeDialog}
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            className="btn primary"
                            disabled={busy}
                            aria-busy={busy || undefined}
                        >
                            {busy ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
                        </button>
                    </div>
                </form>
            </Dialog>
        </>
    );
}
