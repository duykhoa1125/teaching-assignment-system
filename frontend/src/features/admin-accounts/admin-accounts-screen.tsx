import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
    useAcademicYearsQuery,
    useGradesQuery,
} from '@/features/catalogs/queries';
import {
    PillBadge,
    RolePageHeader,
    RoleStateCard,
} from '@/features/session/role-ui';
import { accountPortraitSpec, roleDefinitions } from '@/features/session/roles';
import type { AccountStatus, AuthRole } from '@/features/session/types';
import { useSession } from '@/features/session/use-session';
import { useTeachersListQuery } from '@/features/teachers/queries';
import { formatDateRange } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import { RefreshStatus } from '@/shared/ui/refresh-status';
import { Select } from '@/shared/ui/select';
import { Pagination } from '@/shared/ui/table';
import { useToast } from '@/shared/ui/toast-context';
import { CreateAdminAccountDialog } from './account-create-dialog';
import { ResetAccountPasswordDialog } from './account-reset-password-dialog';
import { EditAccountRolesDialog } from './account-roles-dialog';
import { EditAccountScopesDialog } from './account-scopes-dialog';
import { UpdateAccountStatusDialog } from './account-status-dialog';
import {
    accountStatusLabels,
    accountStatusTones,
    ADMIN_ACCOUNT_PAGE_SIZE,
    ALL_ACCOUNT_STATUSES,
    ALL_AUTH_ROLES,
    buildAdminAccountListFilters,
    formatAdminAccountApiError,
    groupManagerScopes,
    sliceAdminAccountPage,
} from './model';
import { useAdminAccountsListQuery } from './queries';
import type { AdminAccountDto } from './types';
import styles from './admin-accounts.module.css';

export function AdminAccountsScreen() {
    const { account: currentSession } = useSession();
    const notify = useToast();

    const searchInputId = useId();
    const roleFilterId = useId();
    const statusFilterId = useId();

    const [searchInput, setSearchInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [roleFilter, setRoleFilter] = useState<AuthRole | ''>('');
    const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
    const [offset, setOffset] = useState(0);

    const [createOpen, setCreateOpen] = useState(false);
    const [rolesTarget, setRolesTarget] = useState<AdminAccountDto | null>(
        null,
    );
    const [scopesTarget, setScopesTarget] = useState<AdminAccountDto | null>(
        null,
    );
    const [statusTarget, setStatusTarget] = useState<AdminAccountDto | null>(
        null,
    );
    const [resetTarget, setResetTarget] = useState<AdminAccountDto | null>(
        null,
    );
    const [actionMenu, setActionMenu] = useState<{
        account: AdminAccountDto;
        top: number;
        right: number;
    } | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (!actionMenu) return;

        function handlePointerDown(event: PointerEvent) {
            const target = event.target as Node | null;
            if (
                target &&
                (menuRef.current?.contains(target) ||
                    menuTriggerRef.current?.contains(target))
            ) {
                return;
            }
            setActionMenu(null);
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setActionMenu(null);
                menuTriggerRef.current?.focus();
            }
        }

        function handleViewportChange() {
            setActionMenu(null);
        }

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('resize', handleViewportChange);
        window.addEventListener('scroll', handleViewportChange, true);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('resize', handleViewportChange);
            window.removeEventListener('scroll', handleViewportChange, true);
        };
    }, [actionMenu]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(searchInput);
            setOffset(0);
        }, 220);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    const filters = useMemo(
        () =>
            buildAdminAccountListFilters({
                q: debouncedQ,
                roleCode: roleFilter,
                status: statusFilter,
                offset,
                pageSize: ADMIN_ACCOUNT_PAGE_SIZE,
            }),
        [debouncedQ, roleFilter, statusFilter, offset],
    );

    const accountsQuery = useAdminAccountsListQuery(filters);

    const schoolId =
        currentSession && currentSession.school_id > 0
            ? currentSession.school_id
            : undefined;
    const gradesQuery = useGradesQuery({ limit: 100, offset: 0 });
    const academicYearsQuery = useAcademicYearsQuery({
        school_id: schoolId,
        limit: 100,
        offset: 0,
    });
    const teachersQuery = useTeachersListQuery({
        school_id: schoolId,
        limit: 100,
        offset: 0,
    });

    const grades = gradesQuery.data ?? [];
    const academicYears = academicYearsQuery.data ?? [];
    const teachers = teachersQuery.data ?? [];

    const { items: rows, hasNext } = sliceAdminAccountPage(
        accountsQuery.data ?? [],
        ADMIN_ACCOUNT_PAGE_SIZE,
    );

    const hasActiveFilter =
        searchInput.trim() !== '' || roleFilter !== '' || statusFilter !== '';

    function clearFilters() {
        setSearchInput('');
        setDebouncedQ('');
        setRoleFilter('');
        setStatusFilter('');
        setOffset(0);
    }

    const currentUserId = currentSession?.user_id ?? -1;

    return (
        <div className={styles.root}>
            <RolePageHeader
                title="Tài khoản & vai trò"
                description="Cấp tài khoản mới, phân vai trò, thiết lập phạm vi khối/năm học và kiểm soát trạng thái truy cập."
            />

            <div className={styles.mvpToolbar}>
                <div className={styles.mvpFilter}>
                    <div className={styles.inputWrap}>
                        <Icon name="search" size={16} />
                        <input
                            id={searchInputId}
                            type="search"
                            aria-label="Tìm theo tên hoặc tên đăng nhập"
                            placeholder="Tìm tên, tên đăng nhập, email…"
                            value={searchInput}
                            onChange={(event) =>
                                setSearchInput(event.target.value)
                            }
                        />
                    </div>

                    <Select
                        id={roleFilterId}
                        aria-label="Lọc theo vai trò"
                        value={roleFilter}
                        onChange={(event) => {
                            setRoleFilter(event.target.value as AuthRole | '');
                            setOffset(0);
                        }}
                    >
                        <option value="">Tất cả vai trò</option>
                        {ALL_AUTH_ROLES.map((roleCode) => (
                            <option key={roleCode} value={roleCode}>
                                {roleDefinitions[roleCode].label}
                            </option>
                        ))}
                    </Select>

                    <Select
                        id={statusFilterId}
                        aria-label="Lọc theo trạng thái"
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(
                                event.target.value as AccountStatus | '',
                            );
                            setOffset(0);
                        }}
                    >
                        <option value="">Tất cả trạng thái</option>
                        {ALL_ACCOUNT_STATUSES.map((statusCode) => (
                            <option key={statusCode} value={statusCode}>
                                {accountStatusLabels[statusCode]}
                            </option>
                        ))}
                    </Select>

                    {hasActiveFilter ? (
                        <button
                            type="button"
                            className="btn"
                            onClick={clearFilters}
                        >
                            Xóa bộ lọc
                        </button>
                    ) : null}

                    <div className={styles.headingActions}>
                        <RefreshStatus
                            active={
                                accountsQuery.isFetching &&
                                !accountsQuery.isPending
                            }
                        />
                        <button
                            type="button"
                            className="btn primary"
                            onClick={() => setCreateOpen(true)}
                        >
                            <Icon name="plus" size={16} />
                            Cấp tài khoản
                        </button>
                    </div>
                </div>
            </div>

            {accountsQuery.isPending ? (
                <section className="panel">
                    <RoleStateCard
                        kind="loading"
                        title="Đang tải danh sách tài khoản"
                        detail="Đang đồng bộ danh sách tài khoản, vai trò và phạm vi truy cập…"
                    />
                </section>
            ) : accountsQuery.isError ? (
                <section className="panel">
                    <RoleStateCard
                        kind="error"
                        title="Không thể tải danh sách tài khoản"
                        detail={formatAdminAccountApiError(accountsQuery.error)}
                        actions={
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => void accountsQuery.refetch()}
                            >
                                Thử lại
                            </button>
                        }
                    />
                </section>
            ) : (
                <section className="panel">
                    <div
                        className={`table-scroll ${styles.accountTableScroll}`}
                        role="region"
                        aria-label="Danh sách tài khoản. Cuộn ngang để xem trạng thái và thao tác."
                        tabIndex={0}
                    >
                        <table className="data-table mvp-table">
                            <thead>
                                <tr>
                                    <th>TÀI KHOẢN</th>
                                    <th>VAI TRÒ</th>
                                    <th>PHẠM VI / HỒ SƠ</th>
                                    <th>TRẠNG THÁI</th>
                                    <th className={styles.tableActionCell}>
                                        THAO TÁC
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length > 0 ? (
                                    rows.map((item) => {
                                        const spec = accountPortraitSpec({
                                            user_id: item.id,
                                            teacher_id: item.teacher_id,
                                            active_role:
                                                item.roles[0] ?? 'TEACHER',
                                        });
                                        return (
                                            <tr key={item.id}>
                                                <td>
                                                    <div
                                                        className={
                                                            styles.accountIdentity
                                                        }
                                                    >
                                                        <PortraitAvatar
                                                            portraitKey={
                                                                spec.portraitKey
                                                            }
                                                            colorIndex={
                                                                spec.colorIndex
                                                            }
                                                            className={
                                                                styles.accountAvatar
                                                            }
                                                        />
                                                        <div
                                                            className={
                                                                styles.accountIdentityCopy
                                                            }
                                                        >
                                                            <strong
                                                                className={
                                                                    styles.accountName
                                                                }
                                                            >
                                                                {
                                                                    item.display_name
                                                                }
                                                            </strong>
                                                            <span
                                                                className={
                                                                    styles.accountLogin
                                                                }
                                                            >
                                                                {
                                                                    item.login_name
                                                                }
                                                            </span>
                                                            {item.email_linked &&
                                                            item.email ? (
                                                                <span
                                                                    className={`${styles.accountEmailChip} ${styles.accountEmailLinked}`}
                                                                >
                                                                    <Icon name="mail" />
                                                                    <span>
                                                                        {
                                                                            item.email
                                                                        }
                                                                    </span>
                                                                </span>
                                                            ) : (
                                                                <span
                                                                    className={`${styles.accountEmailChip} ${styles.accountEmailPending}`}
                                                                >
                                                                    <Icon name="mail" />
                                                                    <span>
                                                                        Chưa
                                                                        liên kết
                                                                        email
                                                                    </span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <div
                                                        className={
                                                            styles.roleList
                                                        }
                                                    >
                                                        {item.roles.map(
                                                            (roleCode) => (
                                                                <PillBadge
                                                                    key={
                                                                        roleCode
                                                                    }
                                                                    label={
                                                                        roleDefinitions[
                                                                            roleCode
                                                                        ].label
                                                                    }
                                                                    tone="gray"
                                                                />
                                                            ),
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    {(() => {
                                                        const groupedScopes =
                                                            groupManagerScopes(
                                                                item.manager_scopes,
                                                            );
                                                        const hasAdminRole =
                                                            item.roles.includes(
                                                                'ADMINISTRATOR',
                                                            );
                                                        const hasManagerRole =
                                                            item.roles.includes(
                                                                'ACADEMIC_MANAGER',
                                                            );
                                                        const teacherProfileLabel =
                                                            item.teacher_id
                                                                ? `${item.teacher_code ?? `#${item.teacher_id}`}${item.teacher_full_name ? ` · ${item.teacher_full_name}` : ''}`
                                                                : null;

                                                        return (
                                                            <div
                                                                className={
                                                                    styles.scopeList
                                                                }
                                                            >
                                                                {groupedScopes.length >
                                                                0 ? (
                                                                    groupedScopes.map(
                                                                        (
                                                                            scopeGroup,
                                                                        ) => (
                                                                            <div
                                                                                key={
                                                                                    scopeGroup.key
                                                                                }
                                                                                className={
                                                                                    styles.scopeItem
                                                                                }
                                                                            >
                                                                                <span>
                                                                                    {
                                                                                        scopeGroup.label
                                                                                    }
                                                                                </span>
                                                                                <div
                                                                                    className={
                                                                                        styles.scopeDates
                                                                                    }
                                                                                >
                                                                                    {formatDateRange(
                                                                                        scopeGroup.valid_from,
                                                                                        scopeGroup.valid_to,
                                                                                        '—',
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        ),
                                                                    )
                                                                ) : hasAdminRole ? (
                                                                    <span
                                                                        className={
                                                                            styles.scopeItem
                                                                        }
                                                                    >
                                                                        Toàn
                                                                        trường
                                                                    </span>
                                                                ) : hasManagerRole ? (
                                                                    <span
                                                                        className={
                                                                            styles.accountMeta
                                                                        }
                                                                    >
                                                                        Chưa gán
                                                                        khối
                                                                    </span>
                                                                ) : null}
                                                                {teacherProfileLabel ? (
                                                                    <span
                                                                        className={
                                                                            styles.scopeItem
                                                                        }
                                                                    >
                                                                        {
                                                                            teacherProfileLabel
                                                                        }
                                                                    </span>
                                                                ) : !hasAdminRole &&
                                                                  !hasManagerRole &&
                                                                  groupedScopes.length ===
                                                                      0 ? (
                                                                    <span
                                                                        className={
                                                                            styles.accountMeta
                                                                        }
                                                                    >
                                                                        Chưa
                                                                        liên kết
                                                                        hồ sơ GV
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                        );
                                                    })()}
                                                </td>
                                                <td>
                                                    <div
                                                        className={
                                                            styles.statusCell
                                                        }
                                                    >
                                                        <PillBadge
                                                            label={
                                                                accountStatusLabels[
                                                                    item.status
                                                                ]
                                                            }
                                                            tone={
                                                                accountStatusTones[
                                                                    item.status
                                                                ]
                                                            }
                                                        />
                                                        {item.must_change_password ? (
                                                            <PillBadge
                                                                label="Chờ đổi MK"
                                                                tone="amber"
                                                            />
                                                        ) : null}
                                                    </div>
                                                </td>
                                                <td
                                                    className={
                                                        styles.tableActionCell
                                                    }
                                                >
                                                    <div
                                                        className={
                                                            styles.rowActions
                                                        }
                                                    >
                                                        <button
                                                            type="button"
                                                            className="icon-btn"
                                                            title="Phân vai trò"
                                                            aria-label={`Phân vai trò cho ${item.login_name}`}
                                                            onClick={() =>
                                                                setRolesTarget(
                                                                    item,
                                                                )
                                                            }
                                                        >
                                                            <Icon name="shield" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="icon-btn"
                                                            title="Phạm vi quản lý"
                                                            aria-label={`Phạm vi quản lý cho ${item.login_name}`}
                                                            onClick={() =>
                                                                setScopesTarget(
                                                                    item,
                                                                )
                                                            }
                                                        >
                                                            <Icon name="access" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="icon-btn"
                                                            title="Thao tác khác"
                                                            aria-label={`Thao tác khác cho ${item.login_name}`}
                                                            aria-haspopup="menu"
                                                            aria-expanded={
                                                                actionMenu
                                                                    ?.account
                                                                    .id ===
                                                                item.id
                                                            }
                                                            onClick={(
                                                                event,
                                                            ) => {
                                                                if (
                                                                    actionMenu
                                                                        ?.account
                                                                        .id ===
                                                                    item.id
                                                                ) {
                                                                    setActionMenu(
                                                                        null,
                                                                    );
                                                                    return;
                                                                }
                                                                const trigger =
                                                                    event.currentTarget;
                                                                menuTriggerRef.current =
                                                                    trigger;
                                                                const rect =
                                                                    trigger.getBoundingClientRect();
                                                                setActionMenu({
                                                                    account:
                                                                        item,
                                                                    top:
                                                                        rect.bottom +
                                                                        6,
                                                                    right: Math.max(
                                                                        12,
                                                                        window.innerWidth -
                                                                            rect.right,
                                                                    ),
                                                                });
                                                            }}
                                                        >
                                                            <Icon name="dots" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={5}>
                                            <RoleStateCard
                                                kind={
                                                    hasActiveFilter
                                                        ? 'search'
                                                        : 'empty'
                                                }
                                                title={
                                                    hasActiveFilter
                                                        ? 'Không có tài khoản khớp bộ lọc'
                                                        : 'Chưa có tài khoản nào trong trường'
                                                }
                                                detail={
                                                    hasActiveFilter
                                                        ? 'Hãy thử thay đổi từ khóa, vai trò hoặc xóa bộ lọc để xem toàn bộ danh sách.'
                                                        : 'Bắt đầu bằng việc cấp tài khoản cho quản lý đào tạo hoặc giáo viên.'
                                                }
                                                actions={
                                                    hasActiveFilter ? (
                                                        <button
                                                            type="button"
                                                            className="btn"
                                                            onClick={
                                                                clearFilters
                                                            }
                                                        >
                                                            Xóa bộ lọc
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="btn primary"
                                                            onClick={() =>
                                                                setCreateOpen(
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            <Icon
                                                                name="plus"
                                                                size={16}
                                                            />
                                                            Cấp tài khoản
                                                        </button>
                                                    )
                                                }
                                            />
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <Pagination
                        offset={offset}
                        limit={ADMIN_ACCOUNT_PAGE_SIZE}
                        itemCount={rows.length}
                        hasNext={hasNext}
                        busy={accountsQuery.isFetching}
                        onPageChange={setOffset}
                    />
                </section>
            )}

            <CreateAdminAccountDialog
                open={createOpen}
                onOpenChange={setCreateOpen}
                teachers={teachers}
                grades={grades}
                academicYears={academicYears}
                onCreated={(created) =>
                    notify({
                        title: `Đã cấp tài khoản ${created.login_name}.`,
                        description:
                            'Người dùng có thể đăng nhập bằng tên đăng nhập và mật khẩu khởi tạo.',
                        tone: 'success',
                    })
                }
            />

            <EditAccountRolesDialog
                account={rolesTarget}
                currentUserId={currentUserId}
                onOpenChange={(open) => {
                    if (!open) setRolesTarget(null);
                }}
                onUpdated={(updated) =>
                    notify({
                        title: `Đã cập nhật vai trò cho ${updated.login_name}.`,
                        tone: 'success',
                    })
                }
            />

            <EditAccountScopesDialog
                account={scopesTarget}
                grades={grades}
                academicYears={academicYears}
                onOpenChange={(open) => {
                    if (!open) setScopesTarget(null);
                }}
                onUpdated={(updated) =>
                    notify({
                        title: `Đã cập nhật phạm vi cho ${updated.login_name}.`,
                        tone: 'success',
                    })
                }
            />

            <UpdateAccountStatusDialog
                account={statusTarget}
                currentUserId={currentUserId}
                onOpenChange={(open) => {
                    if (!open) setStatusTarget(null);
                }}
                onUpdated={(updated) =>
                    notify({
                        title: `Đã chuyển trạng thái ${updated.login_name} sang ${accountStatusLabels[updated.status]}.`,
                        tone: 'success',
                    })
                }
            />

            <ResetAccountPasswordDialog
                account={resetTarget}
                onOpenChange={(open) => {
                    if (!open) setResetTarget(null);
                }}
                onUpdated={(updated) =>
                    notify({
                        title: `Đã đặt lại mật khẩu cho ${updated.login_name}.`,
                        description:
                            'Các phiên đang mở của tài khoản đã được thu hồi.',
                        tone: 'success',
                    })
                }
            />

            {actionMenu ? (
                <div
                    ref={menuRef}
                    role="menu"
                    aria-label={`Thao tác khác cho ${actionMenu.account.login_name}`}
                    className={styles.rowMenuPopover}
                    style={{
                        top: `${actionMenu.top}px`,
                        right: `${actionMenu.right}px`,
                    }}
                >
                    <button
                        type="button"
                        role="menuitem"
                        className={styles.rowMenuItem}
                        onClick={() => {
                            const target = actionMenu.account;
                            setActionMenu(null);
                            setStatusTarget(target);
                        }}
                    >
                        <Icon name="lock" />
                        <span>Trạng thái tài khoản</span>
                    </button>
                    <button
                        type="button"
                        role="menuitem"
                        className={styles.rowMenuItem}
                        onClick={() => {
                            const target = actionMenu.account;
                            setActionMenu(null);
                            setResetTarget(target);
                        }}
                    >
                        <Icon name="reset" />
                        <span>Đặt lại mật khẩu</span>
                    </button>
                </div>
            ) : null}
        </div>
    );
}
