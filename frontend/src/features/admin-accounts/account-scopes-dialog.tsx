import { useState, type FormEvent } from 'react';
import type { AcademicYear, Grade } from '@/features/catalogs/types';
import { Dialog } from '@/shared/ui/dialog';
import { Icon } from '@/shared/ui/icon';
import { formatAdminAccountApiError, validateScopesForm } from './model';
import { useUpdateAccountScopesMutation } from './queries';
import { ScopeRowsEditor } from './scope-rows-editor';
import type { AdminAccountDto, ManagerScopeInput } from './types';
import styles from './admin-accounts.module.css';

function toScopeInputs(account: AdminAccountDto | null): ManagerScopeInput[] {
    if (!account) return [];
    return account.manager_scopes.map((scope) => ({
        grade_id: scope.grade_id,
        academic_year_id: scope.academic_year_id,
        valid_from: scope.valid_from,
        valid_to: scope.valid_to ?? '',
    }));
}

export function EditAccountScopesDialog({
    account,
    grades,
    academicYears,
    onOpenChange,
    onUpdated,
}: {
    account: AdminAccountDto | null;
    grades: readonly Grade[];
    academicYears: readonly AcademicYear[];
    onOpenChange: (open: boolean) => void;
    onUpdated: (updated: AdminAccountDto) => void;
}) {
    const mutation = useUpdateAccountScopesMutation();
    const [scopes, setScopes] = useState<ManagerScopeInput[]>(() =>
        toScopeInputs(account),
    );
    const [validationError, setValidationError] = useState<string | null>(null);
    const [apiError, setApiError] = useState<string | null>(null);
    const [lastAccountId, setLastAccountId] = useState<number | null>(
        account?.id ?? null,
    );

    if ((account?.id ?? null) !== lastAccountId) {
        setLastAccountId(account?.id ?? null);
        setScopes(toScopeInputs(account));
        setValidationError(null);
        setApiError(null);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!account || mutation.isPending) return;
        const err = validateScopesForm(scopes);
        if (err) {
            setValidationError(err);
            return;
        }
        setValidationError(null);
        setApiError(null);
        try {
            const updated = await mutation.mutateAsync({
                id: account.id,
                payload: { manager_scopes: scopes },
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
            title="Phạm vi quản lý khối / năm học"
            description={
                account
                    ? `Thiết lập toàn bộ phạm vi quản lý cho ${account.display_name} (${account.login_name}).`
                    : undefined
            }
            busy={mutation.isPending}
            variant="prototype"
            wide
        >
            <form
                className={`${styles.mvpForm} scope-dialog-form`}
                onSubmit={handleSubmit}
            >
                <ScopeRowsEditor
                    scopes={scopes}
                    onChange={(next) => {
                        setScopes(next);
                        setValidationError(null);
                        setApiError(null);
                    }}
                    grades={grades}
                    academicYears={academicYears}
                    disabled={mutation.isPending}
                    error={validationError}
                />

                {apiError ? (
                    <div
                        className={`${styles.noticeBox} ${styles.noticeError}`}
                        role="alert"
                    >
                        <Icon name="warning" size={16} />
                        <span>{apiError}</span>
                    </div>
                ) : null}

                <div className={`${styles.formActions} scope-dialog-footer`}>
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
                        {mutation.isPending ? 'Đang lưu…' : 'Lưu phạm vi'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
