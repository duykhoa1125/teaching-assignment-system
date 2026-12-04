import { useState, type FormEvent } from 'react';
import type { AcademicYear, Grade } from '@/features/catalogs/types';
import { roleDefinitions } from '@/features/session/roles';
import type { AuthRole } from '@/features/session/types';
import type { Teacher } from '@/features/teachers/types';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import { Select } from '@/shared/ui/select';
import {
    ALL_AUTH_ROLES,
    formatAdminAccountApiError,
    validateCreateAccountForm,
    type CreateAccountValidationErrors,
} from './model';
import { useCreateAdminAccountMutation } from './queries';
import { ScopeRowsEditor } from './scope-rows-editor';
import type { AdminAccountDto, ManagerScopeInput } from './types';
import styles from './admin-accounts.module.css';

export function CreateAdminAccountDialog({
    open,
    onOpenChange,
    teachers,
    grades,
    academicYears,
    onCreated,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    teachers: readonly Teacher[];
    grades: readonly Grade[];
    academicYears: readonly AcademicYear[];
    onCreated: (created: AdminAccountDto) => void;
}) {
    const mutation = useCreateAdminAccountMutation();
    const [loginName, setLoginName] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [initialPassword, setInitialPassword] = useState('');
    const [teacherIdText, setTeacherIdText] = useState('');
    const [roles, setRoles] = useState<AuthRole[]>(['TEACHER']);
    const [managerScopes, setManagerScopes] = useState<ManagerScopeInput[]>([]);
    const [mustChangePassword, setMustChangePassword] = useState(true);
    const [errors, setErrors] = useState<CreateAccountValidationErrors>({});
    const [apiError, setApiError] = useState<string | null>(null);

    function resetForm() {
        setLoginName('');
        setDisplayName('');
        setInitialPassword('');
        setTeacherIdText('');
        setRoles(['TEACHER']);
        setManagerScopes([]);
        setMustChangePassword(true);
        setErrors({});
        setApiError(null);
    }

    function handleOpenChange(nextOpen: boolean) {
        if (!nextOpen && mutation.isPending) return;
        if (!nextOpen) {
            resetForm();
        }
        onOpenChange(nextOpen);
    }

    function toggleRole(targetRole: AuthRole) {
        setRoles((prev) =>
            prev.includes(targetRole)
                ? prev.filter((r) => r !== targetRole)
                : [...prev, targetRole],
        );
        setErrors((prev) => ({ ...prev, roles: undefined }));
        setApiError(null);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (mutation.isPending) return;
        const validationErrors = validateCreateAccountForm({
            loginName,
            displayName,
            initialPassword,
            roles,
            managerScopes,
        });
        if (
            validationErrors.loginName ||
            validationErrors.displayName ||
            validationErrors.initialPassword ||
            validationErrors.roles ||
            validationErrors.managerScopes
        ) {
            setErrors(validationErrors);
            return;
        }
        setErrors({});
        setApiError(null);

        const parsedTeacherId = teacherIdText ? Number(teacherIdText) : null;
        try {
            const created = await mutation.mutateAsync({
                login_name: loginName.trim().toLowerCase(),
                display_name: displayName.trim(),
                initial_password: initialPassword,
                teacher_id:
                    parsedTeacherId && parsedTeacherId > 0
                        ? parsedTeacherId
                        : null,
                roles,
                manager_scopes:
                    managerScopes.length > 0 ? managerScopes : undefined,
                must_change_password: mustChangePassword,
            });
            resetForm();
            onOpenChange(false);
            onCreated(created);
        } catch (error) {
            setApiError(formatAdminAccountApiError(error));
        }
    }

    return (
        <Dialog
            open={open}
            onOpenChange={handleOpenChange}
            title="Cấp tài khoản mới"
            description="Tạo tài khoản trong phạm vi trường hiện tại và phân vai trò truy cập."
            busy={mutation.isPending}
            variant="prototype"
            wide
        >
            <form className={styles.mvpForm} onSubmit={handleSubmit}>
                <div className={styles.noticeBox}>
                    <Icon name="mail" size={16} />
                    <span>
                        Quản trị viên không nhập email khi tạo tài khoản. Người
                        dùng sẽ tự liên kết email cá nhân 1 lần trong phần Cài
                        đặt sau khi đăng nhập.
                    </span>
                </div>

                <label className={styles.field}>
                    <span>
                        Tên đăng nhập <em className={styles.requiredMark}>*</em>
                    </span>
                    <input
                        type="text"
                        data-dialog-autofocus
                        placeholder="vd: gv.nguyen.a"
                        value={loginName}
                        disabled={mutation.isPending}
                        aria-invalid={errors.loginName ? 'true' : undefined}
                        onChange={(event) => {
                            setLoginName(event.target.value);
                            setErrors((prev) => ({
                                ...prev,
                                loginName: undefined,
                            }));
                            setApiError(null);
                        }}
                    />
                    {errors.loginName ? (
                        <span className={styles.fieldError}>
                            {errors.loginName}
                        </span>
                    ) : null}
                </label>

                <label className={styles.field}>
                    <span>
                        Họ tên hiển thị{' '}
                        <em className={styles.requiredMark}>*</em>
                    </span>
                    <input
                        type="text"
                        placeholder="vd: Nguyễn Văn A"
                        value={displayName}
                        disabled={mutation.isPending}
                        aria-invalid={errors.displayName ? 'true' : undefined}
                        onChange={(event) => {
                            setDisplayName(event.target.value);
                            setErrors((prev) => ({
                                ...prev,
                                displayName: undefined,
                            }));
                            setApiError(null);
                        }}
                    />
                    {errors.displayName ? (
                        <span className={styles.fieldError}>
                            {errors.displayName}
                        </span>
                    ) : null}
                </label>

                <label className={styles.field}>
                    <span>
                        Mật khẩu khởi tạo{' '}
                        <em className={styles.requiredMark}>*</em>
                    </span>
                    <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="8–128 ký tự"
                        value={initialPassword}
                        disabled={mutation.isPending}
                        aria-invalid={
                            errors.initialPassword ? 'true' : undefined
                        }
                        onChange={(event) => {
                            setInitialPassword(event.target.value);
                            setErrors((prev) => ({
                                ...prev,
                                initialPassword: undefined,
                            }));
                            setApiError(null);
                        }}
                    />
                    {errors.initialPassword ? (
                        <span className={styles.fieldError}>
                            {errors.initialPassword}
                        </span>
                    ) : null}
                </label>

                <label className={styles.field}>
                    <span>Liên kết hồ sơ giáo viên (tùy chọn)</span>
                    <Select
                        value={teacherIdText}
                        disabled={mutation.isPending}
                        onChange={(event) => {
                            const nextIdText = event.target.value;
                            setTeacherIdText(nextIdText);
                            if (nextIdText && !displayName.trim()) {
                                const matched = teachers.find(
                                    (t) => String(t.id) === nextIdText,
                                );
                                if (matched) {
                                    setDisplayName(matched.full_name);
                                }
                            }
                            setApiError(null);
                        }}
                    >
                        <option value="">Không gắn hồ sơ giáo viên</option>
                        {teachers.map((teacher) => (
                            <option key={teacher.id} value={teacher.id}>
                                {teacher.teacher_code} — {teacher.full_name}
                            </option>
                        ))}
                    </Select>
                </label>

                <div className={`${styles.field} ${styles.full}`}>
                    <span>
                        Vai trò được cấp{' '}
                        <em className={styles.requiredMark}>*</em>
                    </span>
                    <div className={styles.checkboxGroup}>
                        {ALL_AUTH_ROLES.map((roleCode) => {
                            const def = roleDefinitions[roleCode];
                            const checked = roles.includes(roleCode);
                            return (
                                <label
                                    key={roleCode}
                                    className={styles.checkboxCard}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={mutation.isPending}
                                        onChange={() => toggleRole(roleCode)}
                                    />
                                    <span>
                                        <strong>
                                            {def.label} ({def.name})
                                        </strong>
                                        <small>{def.description}</small>
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                    {errors.roles ? (
                        <span className={styles.fieldError}>
                            {errors.roles}
                        </span>
                    ) : null}
                </div>

                {roles.includes('ACADEMIC_MANAGER') ||
                managerScopes.length > 0 ? (
                    <ScopeRowsEditor
                        scopes={managerScopes}
                        onChange={(next) => {
                            setManagerScopes(next);
                            setErrors((prev) => ({
                                ...prev,
                                managerScopes: undefined,
                            }));
                            setApiError(null);
                        }}
                        grades={grades}
                        academicYears={academicYears}
                        disabled={mutation.isPending}
                        error={errors.managerScopes}
                    />
                ) : null}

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
                        Đánh dấu người dùng cần đổi mật khẩu sau khi liên kết
                        email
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
                        onClick={() => handleOpenChange(false)}
                    >
                        Hủy
                    </button>
                    <button
                        type="submit"
                        className="btn primary"
                        disabled={mutation.isPending}
                        aria-busy={mutation.isPending || undefined}
                    >
                        {mutation.isPending ? 'Đang tạo…' : 'Cấp tài khoản'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
