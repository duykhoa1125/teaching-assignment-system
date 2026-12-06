import type { AcademicYear, Grade } from '@/features/catalogs/types';
import { DatePicker } from '@/shared/ui/date-picker';
import { Icon } from '@/shared/ui/icon';
import { Select } from '@/shared/ui/select';
import type { ManagerScopeInput } from './types';
import styles from './admin-accounts.module.css';

export function ScopeRowsEditor({
    scopes,
    onChange,
    grades,
    academicYears,
    disabled = false,
    error,
}: {
    scopes: ManagerScopeInput[];
    onChange: (next: ManagerScopeInput[]) => void;
    grades: readonly Grade[];
    academicYears: readonly AcademicYear[];
    disabled?: boolean;
    error?: string | null;
}) {
    function addRow() {
        const defaultGradeId = grades[0]?.id ?? 0;
        const defaultYear = academicYears[0];
        onChange([
            ...scopes,
            {
                grade_id: defaultGradeId,
                academic_year_id: defaultYear?.id ?? 0,
                valid_from: defaultYear?.starts_on ?? '',
                valid_to: defaultYear?.ends_on ?? '',
            },
        ]);
    }

    function updateRow(index: number, patch: Partial<ManagerScopeInput>) {
        onChange(
            scopes.map((row, idx) =>
                idx === index ? { ...row, ...patch } : row,
            ),
        );
    }

    function removeRow(index: number) {
        onChange(scopes.filter((_, idx) => idx !== index));
    }

    return (
        <div className={`${styles.full} ${styles.scopeEditor} scope-editor`}>
            <div className={styles.scopeEditorHeader}>
                <strong>Phạm vi quản lý (Khối / Năm học)</strong>
                <button
                    type="button"
                    className="btn small"
                    disabled={disabled}
                    onClick={addRow}
                >
                    <Icon name="plus" size={16} />
                    Thêm phạm vi
                </button>
            </div>

            {scopes.length === 0 ? (
                <p className={styles.accountMeta}>
                    Chưa gán phạm vi khối/năm học cụ thể. Với Quản lý đào tạo,
                    nên cấp phạm vi khối phụ trách trong năm học tương ứng.
                </p>
            ) : (
                <div className={styles.scopeRowList}>
                    {scopes.map((scope, index) => (
                        <div key={index} className={styles.scopeRowCard}>
                            <label className={styles.field}>
                                <span>
                                    Khối lớp{' '}
                                    <em
                                        className={styles.requiredMark}
                                        aria-hidden="true"
                                    >
                                        *
                                    </em>
                                </span>
                                <Select
                                    value={
                                        scope.grade_id > 0
                                            ? String(scope.grade_id)
                                            : ''
                                    }
                                    disabled={disabled}
                                    onChange={(event) =>
                                        updateRow(index, {
                                            grade_id: Number(
                                                event.target.value,
                                            ),
                                        })
                                    }
                                >
                                    <option value="">Chọn khối…</option>
                                    {grades.map((grade) => (
                                        <option key={grade.id} value={grade.id}>
                                            {grade.name}
                                        </option>
                                    ))}
                                </Select>
                            </label>

                            <label className={styles.field}>
                                <span>
                                    Năm học{' '}
                                    <em
                                        className={styles.requiredMark}
                                        aria-hidden="true"
                                    >
                                        *
                                    </em>
                                </span>
                                <Select
                                    value={
                                        scope.academic_year_id > 0
                                            ? String(scope.academic_year_id)
                                            : ''
                                    }
                                    disabled={disabled}
                                    onChange={(event) => {
                                        const nextYearId = Number(
                                            event.target.value,
                                        );
                                        const matchedYear = academicYears.find(
                                            (year) => year.id === nextYearId,
                                        );
                                        updateRow(index, {
                                            academic_year_id: nextYearId,
                                            valid_from:
                                                matchedYear?.starts_on ??
                                                scope.valid_from,
                                            valid_to:
                                                matchedYear?.ends_on ??
                                                scope.valid_to,
                                        });
                                    }}
                                >
                                    <option value="">Chọn năm học…</option>
                                    {academicYears.map((year) => (
                                        <option key={year.id} value={year.id}>
                                            {year.year_code}
                                        </option>
                                    ))}
                                </Select>
                            </label>

                            <button
                                type="button"
                                className="btn small danger"
                                disabled={disabled}
                                aria-label={`Xóa phạm vi #${index + 1}`}
                                onClick={() => removeRow(index)}
                            >
                                <Icon name="trash" size={16} />
                                Xóa
                            </button>

                            <div className={styles.scopeRowDates}>
                                <div className={styles.field}>
                                    <span>
                                        Hiệu lực từ{' '}
                                        <em
                                            className={styles.requiredMark}
                                            aria-hidden="true"
                                        >
                                            *
                                        </em>
                                    </span>
                                    <DatePicker
                                        name={`scope-from-${index}`}
                                        label={`Hiệu lực từ phạm vi ${index + 1}`}
                                        value={scope.valid_from}
                                        onChange={(nextValue) =>
                                            updateRow(index, {
                                                valid_from: nextValue,
                                            })
                                        }
                                    />
                                </div>
                                <div className={styles.field}>
                                    <span>
                                        Hiệu lực đến{' '}
                                        <em
                                            className={styles.requiredMark}
                                            aria-hidden="true"
                                        >
                                            *
                                        </em>
                                    </span>
                                    <DatePicker
                                        name={`scope-to-${index}`}
                                        label={`Hiệu lực đến phạm vi ${index + 1}`}
                                        value={scope.valid_to}
                                        onChange={(nextValue) =>
                                            updateRow(index, {
                                                valid_to: nextValue,
                                            })
                                        }
                                    />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {error ? <p className={styles.fieldError}>{error}</p> : null}
        </div>
    );
}
