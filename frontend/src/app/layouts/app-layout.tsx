import {
    Fragment,
    useEffect,
    useRef,
    useState,
    type CSSProperties,
} from 'react';
import { flushSync } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Icon } from '@/shared/ui/icon';
import { BrandMark } from '@/shared/ui/brand-mark';
import { PageHeadingTarget } from '@/shared/ui/page-heading-context';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import { useToast } from '@/shared/ui/toast-context';
import { useTeacherPersonalQuery } from '@/features/session/queries';
import { PillBadge, RoleStateCard } from '@/features/session/role-ui';
import {
    accountPortraitSpec,
    activeHomePath,
    filterRoleNavigation,
    hasSchoolScope as checkSchoolScope,
    resolveGuardedPageTitle,
    resolveMockSchoolLabel,
    roleDefinitions,
    roleSearchDestinations,
} from '@/features/session/roles';
import { useSession } from '@/features/session/use-session';
import type { AuthRole } from '@/features/session/types';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { ShellModal } from './shell-modal';
import { ShellSearch } from './shell-search';
import './shell-interactions.css';
import './sidebar-collapse.css';
import './compact-page-header.css';

type QuickState = {
    left: number;
    top: number;
};

type RailTooltipState = {
    label: string;
    count?: number;
    top: number;
    left: number;
};

export function AppLayout() {
    const [headingTarget, setHeadingTarget] = useState<HTMLSpanElement | null>(
        null,
    );
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const notify = useToast();
    const {
        isMockMode,
        account,
        role,
        contexts,
        contextId,
        activeContext: context,
        isAuthenticated,
        logout,
        switchRole,
        switchContext,
        triggerForbidden,
        modal,
        setModal,
    } = useSession();

    const [mobileOpen, setMobileOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try {
            return (
                window.localStorage.getItem('tass-sidebar-collapsed') === 'true'
            );
        } catch {
            return false;
        }
    });
    const [quick, setQuick] = useState<QuickState | null>(null);
    const [railTip, setRailTip] = useState<RailTooltipState | null>(null);
    const shellRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLButtonElement>(null);
    const workspaceRef = useRef<HTMLButtonElement>(null);
    const searchRef = useRef<HTMLButtonElement>(null);
    const quickRef = useRef<HTMLDivElement>(null);
    const transitionRunning = useRef(false);

    function toggleSidebar() {
        setRailTip(null);
        setSidebarCollapsed((value) => !value);
    }

    function showRailTip(element: HTMLElement, label: string, count?: number) {
        if (!sidebarCollapsed || window.innerWidth <= 700 || quick) return;
        const rect = element.getBoundingClientRect();
        setRailTip({
            label,
            count,
            top: rect.top + rect.height / 2,
            left: Math.max(rect.right + 10, 82),
        });
    }

    useEffect(() => {
        const raf = requestAnimationFrame(() => {
            shellRef.current?.setAttribute('data-sidebar-ready', 'true');
        });
        return () => cancelAnimationFrame(raf);
    }, []);

    useEffect(() => {
        try {
            window.localStorage.setItem(
                'tass-sidebar-collapsed',
                String(sidebarCollapsed),
            );
        } catch {
            // The sidebar remains usable when browser storage is unavailable.
        }
    }, [sidebarCollapsed]);

    const teacherNotificationsQuery = useTeacherPersonalQuery(
        contextId,
        account?.teacher_id,
        isMockMode && role === 'TEACHER' && modal === 'notifications',
    );

    const roleDef = roleDefinitions[role];
    const hasSchoolScope = checkSchoolScope(account);
    const progress = context?.total
        ? Math.round((context.assigned / context.total) * 100)
        : 0;
    const unassigned = context ? context.total - context.assigned : 0;
    const portraitSpec = accountPortraitSpec(account);
    const hasMultiRole = Boolean(account && account.roles.length > 1);
    const roleListLabel = account
        ? account.roles.map((item) => roleDefinitions[item].label).join(', ')
        : roleDef.label;

    function closeMobile() {
        setMobileOpen(false);
        requestAnimationFrame(() => menuRef.current?.focus());
    }
    function openQuick(anchor: HTMLElement) {
        setRailTip(null);
        if (quick) {
            quickRef.current?.hidePopover?.();
            setQuick(null);
            workspaceRef.current?.focus();
            return;
        }
        const rect = anchor.getBoundingClientRect();
        setQuick({
            left: Math.max(14, Math.min(rect.left, innerWidth - 338)),
            top: Math.min(rect.bottom + 8, innerHeight - 260),
        });
    }
    function go(to: string) {
        setRailTip(null);
        quickRef.current?.hidePopover?.();
        setQuick(null);
        setModal(null);
        setMobileOpen(false);
        if (pathname === to) return;
        if (
            !document.startViewTransition ||
            matchMedia('(prefers-reduced-motion: reduce)').matches ||
            transitionRunning.current
        ) {
            navigate(to);
            return;
        }
        transitionRunning.current = true;
        try {
            const transition = document.startViewTransition(() =>
                flushSync(() => navigate(to)),
            );
            void transition.finished
                .catch(() => {})
                .finally(() => {
                    transitionRunning.current = false;
                });
        } catch {
            transitionRunning.current = false;
            navigate(to);
        }
    }
    useEffect(() => {
        if (!quick) return;
        const element = quickRef.current;
        if (!element) return;
        if (typeof element.showPopover === 'function') element.showPopover();
        else element.classList.add('popover-fallback');
        const rect = workspaceRef.current?.getBoundingClientRect();
        const height = element.getBoundingClientRect().height;
        if (rect)
            element.style.setProperty(
                '--quick-top',
                `${rect.bottom + height + 12 > innerHeight ? Math.max(12, rect.top - height - 8) : rect.bottom + 8}px`,
            );
        element.querySelector<HTMLElement>('button')?.focus();
        const dismiss = (event: PointerEvent) => {
            if (
                !element.contains(event.target as Node) &&
                !workspaceRef.current?.contains(event.target as Node)
            )
                setQuick(null);
        };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [quick]);
    useEffect(() => {
        if (mobileOpen) workspaceRef.current?.focus();
        const previous = document.body.style.overflow;
        if (mobileOpen || modal) document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [mobileOpen, modal]);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'k' &&
                !modal
            ) {
                event.preventDefault();
                setMobileOpen(false);
                setModal('search');
            }
            if (event.key === 'Escape' && quick) {
                event.preventDefault();
                quickRef.current?.hidePopover?.();
                setQuick(null);
                workspaceRef.current?.focus();
            }
            if (event.key === 'Escape' && mobileOpen && !quick && !modal)
                closeMobile();
            if (event.key === 'Tab' && mobileOpen && !quick && !modal) {
                const buttons = Array.from(
                    document.querySelectorAll<HTMLButtonElement>(
                        '#sidebar button:not(:disabled)',
                    ),
                ).filter((button) => button.getClientRects().length > 0);
                const first = buttons[0],
                    last = buttons.at(-1);
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        };
        let resizeTimer = 0;
        const onResize = () => {
            if (innerWidth > 700) setMobileOpen(false);
            quickRef.current?.hidePopover?.();
            setQuick(null);
            setRailTip(null);
            shellRef.current?.removeAttribute('data-sidebar-ready');
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                shellRef.current?.setAttribute('data-sidebar-ready', 'true');
            }, 120);
        };
        addEventListener('keydown', onKey);
        addEventListener('resize', onResize);
        return () => {
            window.clearTimeout(resizeTimer);
            removeEventListener('keydown', onKey);
            removeEventListener('resize', onResize);
        };
    }, [mobileOpen, quick, modal, setModal]);

    const homePath = activeHomePath(account, role, APP_CAPABILITIES);
    const schoolDisplayName = isMockMode
        ? resolveMockSchoolLabel(account?.school_id ?? 1)
        : account && account.school_id > 0
          ? `Trường #${account.school_id}`
          : 'Nhà trường';
    const workspaceLabel = `${context?.school ?? (account && account.school_id > 0 ? schoolDisplayName : 'Chưa chọn trường')} · ${context?.label ?? 'Chọn học kỳ và đợt phân công'}`;
    const accountLabel = `${account?.display_name ?? 'Chưa đăng nhập'} · ${roleDef.label}`;

    return (
        <div
            ref={shellRef}
            className={`tass-shell${mobileOpen ? ' mobile-nav-open' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}
        >
            <a className="sr-only" href="#main-content">
                Đi tới nội dung chính
            </a>
            <aside
                className={`sidebar${mobileOpen ? ' open' : ''}`}
                id="sidebar"
                aria-label="Điều hướng chính"
                onMouseLeave={() => setRailTip(null)}
                onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                        setRailTip(null);
                    }
                }}
            >
                <div className="brand">
                    <Link
                        to={homePath}
                        className="brand-home-link"
                        aria-label={`Về trang chủ ${roleDef.label}`}
                        title={
                            sidebarCollapsed
                                ? undefined
                                : `Về trang chủ (${roleDef.label})`
                        }
                        onMouseEnter={(event) =>
                            showRailTip(
                                event.currentTarget,
                                `Trang chủ · ${roleDef.label}`,
                            )
                        }
                        onFocus={(event) =>
                            showRailTip(
                                event.currentTarget,
                                `Trang chủ · ${roleDef.label}`,
                            )
                        }
                        onClick={() => {
                            setRailTip(null);
                            setMobileOpen(false);
                        }}
                    >
                        <span className="brandmark">
                            <BrandMark size={27} />
                        </span>
                        <span className="brand-copy">
                            <span className="brandword">
                                tass<span>.</span>
                            </span>
                        </span>
                    </Link>
                    <button
                        type="button"
                        className="icon-btn sidebar-mobile-close"
                        aria-label="Đóng điều hướng"
                        title="Đóng điều hướng"
                        onClick={closeMobile}
                    >
                        <Icon name="close" />
                    </button>
                </div>
                <button
                    type="button"
                    className="icon-btn sidebar-toggle"
                    aria-controls="sidebar"
                    aria-expanded={!sidebarCollapsed}
                    aria-label={
                        sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'
                    }
                    title={sidebarCollapsed ? undefined : 'Thu gọn sidebar'}
                    onMouseEnter={(event) =>
                        showRailTip(event.currentTarget, 'Mở rộng sidebar')
                    }
                    onFocus={(event) =>
                        showRailTip(event.currentTarget, 'Mở rộng sidebar')
                    }
                    onClick={() => {
                        quickRef.current?.hidePopover?.();
                        setQuick(null);
                        toggleSidebar();
                    }}
                >
                    <Icon name="chevron" />
                </button>
                <button
                    ref={workspaceRef}
                    className="workspace"
                    type="button"
                    aria-label="Chọn học kỳ và đợt phân công"
                    title={sidebarCollapsed ? undefined : workspaceLabel}
                    aria-haspopup="dialog"
                    aria-expanded={Boolean(quick)}
                    disabled={contexts.length === 0 || !hasSchoolScope}
                    onMouseEnter={(event) =>
                        showRailTip(event.currentTarget, workspaceLabel)
                    }
                    onFocus={(event) =>
                        showRailTip(event.currentTarget, workspaceLabel)
                    }
                    onClick={(event) => openQuick(event.currentTarget)}
                >
                    <span className="school-symbol">
                        <Icon name="schoolBuilding" />
                    </span>
                    <span className="grow stack">
                        <strong>
                            {!hasSchoolScope
                                ? 'Chưa có đơn vị'
                                : (context?.school ??
                                  (account && account.school_id > 0
                                      ? schoolDisplayName
                                      : 'Chưa chọn trường'))}
                        </strong>
                        <small>
                            {!hasSchoolScope
                                ? 'Liên hệ quản trị viên'
                                : (context?.label ??
                                  (isMockMode
                                      ? 'Đang tải học kỳ…'
                                      : 'Ngữ cảnh học kỳ'))}
                        </small>
                    </span>
                    <Icon name="down" />
                </button>
                <div className="nav-label">{roleDef.space}</div>
                <nav
                    className="nav"
                    aria-label={roleDef.space}
                    onScroll={() => setRailTip(null)}
                >
                    {filterRoleNavigation(role, APP_CAPABILITIES).map(
                        (item, index) => {
                            const itemCount =
                                role === 'ACADEMIC_MANAGER' && hasSchoolScope
                                    ? item.count === 'unassigned' &&
                                      unassigned > 0
                                        ? unassigned
                                        : item.count === 'feedback' &&
                                            context?.feedback
                                          ? context.feedback
                                          : undefined
                                    : undefined;
                            return (
                                <Fragment key={item.path}>
                                    {item.group && (
                                        <div className="mvp-nav-group">
                                            <span>{item.group}</span>
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        aria-label={item.label}
                                        title={
                                            sidebarCollapsed
                                                ? undefined
                                                : item.label
                                        }
                                        style={
                                            {
                                                '--nav-i': index,
                                            } as CSSProperties
                                        }
                                        className={
                                            pathname === item.path
                                                ? 'active'
                                                : ''
                                        }
                                        aria-current={
                                            pathname === item.path
                                                ? 'page'
                                                : undefined
                                        }
                                        disabled={!hasSchoolScope}
                                        onMouseEnter={(event) =>
                                            showRailTip(
                                                event.currentTarget,
                                                item.label,
                                                itemCount,
                                            )
                                        }
                                        onFocus={(event) =>
                                            showRailTip(
                                                event.currentTarget,
                                                item.label,
                                                itemCount,
                                            )
                                        }
                                        onClick={() => go(item.path)}
                                    >
                                        <Icon name={item.icon} />
                                        <span>{item.label}</span>
                                        {itemCount !== undefined && (
                                            <span className="count">
                                                {itemCount}
                                            </span>
                                        )}
                                    </button>
                                </Fragment>
                            );
                        },
                    )}
                </nav>
                <div className="sidebar-bottom">
                    {role === 'ACADEMIC_MANAGER' &&
                    hasSchoolScope &&
                    context ? (
                        <div
                            className="semester-box"
                            title={
                                sidebarCollapsed
                                    ? undefined
                                    : `${context.round} · Tiến độ phân công ${progress}%`
                            }
                            onMouseEnter={(event) =>
                                showRailTip(
                                    event.currentTarget,
                                    `${context.round} · Tiến độ phân công ${progress}%`,
                                )
                            }
                        >
                            <div className="between">
                                <strong>
                                    {context.round} · Tiến độ phân công
                                </strong>
                                <span className="mono">{progress}%</span>
                            </div>
                            <div
                                className="track"
                                role="progressbar"
                                aria-label="Tiến độ phân công"
                                aria-valuenow={progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <i style={{ width: `${progress}%` }} />
                            </div>
                        </div>
                    ) : null}

                    <button
                        type="button"
                        className="profile account-control"
                        aria-label="Tài khoản cá nhân"
                        aria-haspopup="dialog"
                        title={
                            sidebarCollapsed
                                ? undefined
                                : 'Hồ sơ, cài đặt và vai trò'
                        }
                        onMouseEnter={(event) =>
                            showRailTip(event.currentTarget, accountLabel)
                        }
                        onFocus={(event) =>
                            showRailTip(event.currentTarget, accountLabel)
                        }
                        onClick={() => {
                            setRailTip(null);
                            setMobileOpen(false);
                            if (!isAuthenticated) {
                                navigate('/login');
                                return;
                            }
                            setModal('profile');
                        }}
                    >
                        <PortraitAvatar
                            portraitKey={portraitSpec.portraitKey}
                            colorIndex={portraitSpec.colorIndex}
                        />
                        <span className="grow stack account-identity">
                            <strong>
                                {account?.display_name ?? 'Chưa đăng nhập'}
                            </strong>
                            <small>
                                {account ? roleDef.label : 'Mở trang đăng nhập'}
                            </small>
                        </span>
                        <Icon name="down" />
                    </button>
                </div>
            </aside>
            {railTip && sidebarCollapsed && !quick && !modal && (
                <div
                    className="rail-tooltip"
                    role="tooltip"
                    style={{ top: railTip.top, left: railTip.left }}
                >
                    <span>{railTip.label}</span>
                    {railTip.count !== undefined && (
                        <span className="rail-tooltip-count">
                            {railTip.count}
                        </span>
                    )}
                </div>
            )}
            <button
                type="button"
                className="nav-backdrop"
                aria-label="Đóng điều hướng"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={closeMobile}
            />
            <div className="app" inert={mobileOpen || undefined}>
                <header className="topbar">
                    <div className="header-page-main">
                        <button
                            ref={menuRef}
                            type="button"
                            className="icon-btn mobile-menu"
                            aria-expanded={mobileOpen}
                            aria-controls="sidebar"
                            aria-label="Mở điều hướng"
                            onClick={() => setMobileOpen(!mobileOpen)}
                        >
                            <Icon name="menu" />
                        </button>
                        <nav
                            className="breadcrumb header-breadcrumb"
                            aria-label="Đường dẫn trang"
                        >
                            <Link
                                to={homePath}
                                className="header-crumb-home"
                                aria-label={`Tổng quan ${roleDef.label}`}
                                title={roleDef.label}
                            >
                                <Icon name={roleDef.icon} />
                            </Link>
                            <span
                                className="header-crumb-sep"
                                aria-hidden="true"
                            >
                                /
                            </span>
                            <div className="header-title-group">
                                <h1
                                    id="breadcrumb"
                                    className="header-page-name"
                                    aria-current="page"
                                >
                                    {resolveGuardedPageTitle(
                                        pathname,
                                        role,
                                        hasSchoolScope,
                                    )}
                                </h1>
                                <span
                                    ref={setHeadingTarget}
                                    className="header-help-slot"
                                />
                            </div>
                        </nav>
                    </div>
                    <div className="top-actions">
                        <button
                            ref={searchRef}
                            type="button"
                            className="global-search"
                            aria-label="Tìm kiếm nhanh (Ctrl K)"
                            title="Tìm kiếm nhanh (Ctrl K)"
                            disabled={!hasSchoolScope}
                            onClick={() => setModal('search')}
                        >
                            <Icon name="search" />
                            <kbd>Ctrl K</kbd>
                        </button>
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label="Thông báo"
                            title="Thông báo"
                            disabled={!hasSchoolScope}
                            onClick={() => setModal('notifications')}
                        >
                            <Icon name="bell" />
                        </button>
                    </div>
                </header>

                <main id="main-content" className="main" tabIndex={-1}>
                    <div className="shell-page-body">
                        <PageHeadingTarget.Provider value={headingTarget}>
                            <Outlet context={context} />
                        </PageHeadingTarget.Provider>
                    </div>
                    <footer className="footer role-footer">
                        <span className="flex">
                            <i className="live-dot" />
                            {roleDef.label}
                            <span>·</span>
                            {hasSchoolScope
                                ? (context?.school ?? schoolDisplayName)
                                : 'Chưa có phạm vi'}
                        </span>
                        <span>
                            {isMockMode
                                ? 'Trải nghiệm HTML · Quyền mô phỏng'
                                : 'TASS Studio'}
                        </span>
                    </footer>
                </main>
            </div>
            {quick && (
                <div
                    ref={quickRef}
                    popover="auto"
                    className="quick-popover workspace-popover"
                    role="dialog"
                    aria-label="Chọn học kỳ và đợt phân công"
                    style={
                        {
                            '--quick-left': `${quick.left}px`,
                            '--quick-top': `${quick.top}px`,
                        } as CSSProperties
                    }
                    onToggle={(event) => {
                        if (
                            (event.nativeEvent as ToggleEvent).newState ===
                            'closed'
                        )
                            setQuick(null);
                    }}
                >
                    <div className="quick-head">
                        <div>
                            <h3>Học kỳ & đợt phân công</h3>
                            <p>Chọn không gian dữ liệu được cấp.</p>
                        </div>
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label="Đóng chọn học kỳ"
                            onClick={() => setQuick(null)}
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    <div className="quick-body">
                        <>
                            {contexts.map((item) => (
                                <button
                                    type="button"
                                    key={item.id}
                                    className={`context-option${item.id === contextId ? ' active' : ''}`}
                                    onClick={() => {
                                        setQuick(null);
                                        setMobileOpen(false);
                                        void switchContext(item.id);
                                    }}
                                >
                                    <span className="school-symbol">
                                        <Icon name="calendar" />
                                    </span>
                                    <span className="grow stack">
                                        <strong>{item.label}</strong>
                                        <small>
                                            {item.round} ·{' '}
                                            {item.id === contextId
                                                ? 'Đang làm việc'
                                                : 'Không gian dữ liệu riêng'}
                                        </small>
                                    </span>
                                    <Icon
                                        name={
                                            item.id === contextId
                                                ? 'check'
                                                : 'chevron'
                                        }
                                    />
                                </button>
                            ))}
                            <div className="mvp-note">
                                <Icon name="shield" />
                                <span>
                                    Mỗi không gian giữ dữ liệu đã lưu riêng. Các
                                    phiên bản chỉ đọc và PDF được giữ trong đúng
                                    đợt nguồn.
                                </span>
                            </div>
                        </>
                    </div>
                </div>
            )}
            <ShellModal
                open={modal === 'search'}
                onClose={() => setModal(null)}
                title="Tìm trong không gian của bạn."
                subtitle={roleDef.label}
            >
                {modal === 'search' && (
                    <ShellSearch
                        onNavigate={go}
                        destinations={roleSearchDestinations(
                            role,
                            hasSchoolScope,
                            APP_CAPABILITIES,
                        )}
                    />
                )}
            </ShellModal>
            <ShellModal
                open={modal === 'notifications'}
                onClose={() => setModal(null)}
                title={
                    role === 'TEACHER'
                        ? 'Cập nhật dành cho bạn'
                        : role === 'ADMINISTRATOR'
                          ? 'Thông tin quản trị'
                          : 'Điều cần bạn lưu tâm'
                }
                subtitle={
                    role === 'TEACHER'
                        ? (context?.label ?? 'Học kỳ hiện tại')
                        : role === 'ADMINISTRATOR'
                          ? (context?.school ?? schoolDisplayName)
                          : 'Phương án đang làm việc'
                }
            >
                {role === 'TEACHER' ? (
                    <>
                        <div className="modal-body">
                            <RoleStateCard
                                kind="success"
                                title={`${teacherNotificationsQuery.data?.resolved_feedback_count ?? 0} phản hồi đã có kết quả`}
                                detail="Chỉ hiển thị thông tin thuộc hồ sơ của bạn."
                            />
                        </div>
                        <div className="modal-footer">
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => go('/teacher/feedback')}
                            >
                                Xem phản hồi của tôi
                            </button>
                        </div>
                    </>
                ) : role === 'ADMINISTRATOR' ? (
                    <>
                        <div className="modal-body">
                            <RoleStateCard
                                kind="empty"
                                title="Không có thông báo quản trị mới"
                                detail="Bạn có thể kiểm tra trạng thái tài khoản trong không gian quản trị."
                            />
                        </div>
                        <div className="modal-footer">
                            <button
                                type="button"
                                className="btn primary"
                                onClick={() => go('/admin/accounts')}
                            >
                                Xem tài khoản
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="modal-body">
                        <div className="issue">
                            <span className="issue-symbol">
                                <Icon name="assignment" />
                            </span>
                            <div className="grow">
                                <strong>
                                    {unassigned} nhu cầu chưa phân công
                                </strong>
                                <p>Rà soát trong bảng phân công.</p>
                            </div>
                            <button
                                className="icon-btn"
                                type="button"
                                aria-label={`${unassigned} nhu cầu chưa phân công`}
                                onClick={() => go('/assignment')}
                            >
                                <Icon name="chevron" />
                            </button>
                        </div>
                        <div className="issue">
                            <span className="issue-symbol">
                                <Icon name="feedback" />
                            </span>
                            <div className="grow">
                                <strong>
                                    {context?.feedback ?? 0} phản hồi chờ xử lý
                                </strong>
                                <p>Ghi nhận kết quả từng ý kiến.</p>
                            </div>
                            <button
                                className="icon-btn"
                                type="button"
                                aria-label={`${context?.feedback ?? 0} phản hồi chờ xử lý`}
                                onClick={() => go('/feedback')}
                            >
                                <Icon name="chevron" />
                            </button>
                        </div>
                    </div>
                )}
            </ShellModal>
            <ShellModal
                open={modal === 'profile'}
                onClose={() => setModal(null)}
                title={account?.display_name ?? 'Chưa đăng nhập'}
                subtitle={account?.login_name ?? '—'}
            >
                <div className="modal-body">
                    <div className="account-portrait">
                        <div className="account-portrait-avatar">
                            <PortraitAvatar
                                portraitKey={portraitSpec.portraitKey}
                                colorIndex={portraitSpec.colorIndex}
                            />
                            {isMockMode ? (
                                <button
                                    className="account-avatar-edit"
                                    type="button"
                                    title="Đổi ảnh đại diện"
                                    aria-label="Đổi ảnh đại diện"
                                    onClick={() =>
                                        notify({
                                            title: 'Ảnh đại diện mẫu',
                                            description:
                                                'Thay ảnh sẽ được bổ sung ở màn hình hồ sơ.',
                                        })
                                    }
                                >
                                    <Icon name="edit" size={16} />
                                </button>
                            ) : null}
                        </div>
                        <div>
                            <h3>
                                {hasSchoolScope
                                    ? (context?.school ?? schoolDisplayName)
                                    : 'Chưa có phạm vi truy cập'}
                            </h3>
                            <p>
                                {hasMultiRole
                                    ? `Đang dùng: ${roleDef.label}`
                                    : roleDef.label}
                            </p>
                        </div>
                    </div>
                    <div className="detail-grid">
                        <div>
                            <small>
                                {hasMultiRole ? 'Vai trò đang dùng' : 'Vai trò'}
                            </small>
                            {roleDef.label}
                        </div>
                        {hasMultiRole ? (
                            <div>
                                <small>Vai trò được cấp</small>
                                {roleListLabel}
                            </div>
                        ) : null}
                    </div>
                </div>
                <div className="modal-footer">
                    {isAuthenticated ? (
                        <button
                            className="btn ghost account-logout-btn"
                            type="button"
                            onClick={() => void logout('logout')}
                        >
                            <Icon name="logout" />
                            Đăng xuất
                        </button>
                    ) : null}
                    <div className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button
                            className="btn"
                            type="button"
                            onClick={() => setModal('session')}
                        >
                            Phiên &amp; quyền
                        </button>
                        {hasMultiRole ? (
                            <button
                                className="btn"
                                type="button"
                                onClick={() => setModal('switcher')}
                            >
                                Chuyển vai trò
                            </button>
                        ) : null}
                        <button
                            className="btn primary"
                            type="button"
                            onClick={() => go('/settings')}
                        >
                            Hồ sơ &amp; cài đặt
                        </button>
                    </div>
                </div>
            </ShellModal>
            <ShellModal
                open={modal === 'session'}
                onClose={() => setModal(null)}
                title="Phiên làm việc & quyền truy cập"
                subtitle={account?.login_name ?? '—'}
            >
                <div className="modal-body">
                    <div className="detail-grid">
                        <div>
                            <small>Tài khoản</small>
                            {account?.display_name ?? 'Chưa đăng nhập'}
                        </div>
                        <div>
                            <small>Vai trò đang dùng</small>
                            {roleDef.label}
                        </div>
                        <div>
                            <small>Phạm vi</small>
                            {hasSchoolScope
                                ? (context?.school ?? schoolDisplayName)
                                : 'Chưa được gán'}
                        </div>
                        <div>
                            <small>Không hoạt động tối đa</small>
                            30 phút
                        </div>
                    </div>
                    <p className="modal-note">
                        Đăng xuất sẽ kết thúc phiên làm việc hiện tại.
                    </p>
                    {isMockMode ? (
                        <div className="session-simulation">
                            <span>Trải nghiệm trạng thái phiên</span>
                            <button
                                type="button"
                                className="btn small"
                                onClick={() => void logout('expired')}
                            >
                                <Icon name="clock" />
                                Giả lập hết phiên
                            </button>
                            <button
                                type="button"
                                className="btn small"
                                onClick={() =>
                                    triggerForbidden({
                                        title:
                                            role === 'ACADEMIC_MANAGER'
                                                ? 'Tài khoản & vai trò'
                                                : 'Phân công toàn trường',
                                        requestedRole:
                                            role === 'ACADEMIC_MANAGER'
                                                ? 'ADMINISTRATOR'
                                                : 'ACADEMIC_MANAGER',
                                        targetPath:
                                            role === 'ACADEMIC_MANAGER'
                                                ? '/admin/accounts'
                                                : '/assignment',
                                    })
                                }
                            >
                                <Icon name="shield" />
                                Thử màn hình ngoài quyền
                            </button>
                        </div>
                    ) : null}
                </div>
                <div className="modal-footer">
                    <button
                        className="btn"
                        type="button"
                        onClick={() => setModal(null)}
                    >
                        Đóng
                    </button>
                    {isAuthenticated ? (
                        <button
                            className="btn danger"
                            type="button"
                            onClick={() => void logout('logout')}
                        >
                            Đăng xuất
                        </button>
                    ) : null}
                </div>
            </ShellModal>
            <ShellModal
                open={modal === 'permissions'}
                onClose={() => setModal(null)}
                title="Quyền trong không gian hiện tại"
                subtitle={roleDef.label}
            >
                <div className="modal-body">
                    <div className="scope-account">
                        <PortraitAvatar
                            portraitKey={portraitSpec.portraitKey}
                            colorIndex={portraitSpec.colorIndex}
                        />
                        <div>
                            <strong>
                                {account?.display_name ?? 'Chưa đăng nhập'}
                            </strong>
                            <p>
                                {hasSchoolScope
                                    ? (context?.school ?? schoolDisplayName)
                                    : 'Chưa được cấp đơn vị'}
                            </p>
                        </div>
                    </div>
                    <div className="permission-list">
                        {roleDef.nav.map((item) => (
                            <div key={item.path}>
                                <Icon name={item.icon} />
                                <span>{item.label}</span>
                                <PillBadge
                                    label={
                                        hasSchoolScope
                                            ? 'Được truy cập'
                                            : 'Chưa có phạm vi'
                                    }
                                    tone={hasSchoolScope ? '' : 'amber'}
                                />
                            </div>
                        ))}
                    </div>
                    {isMockMode ? (
                        <p className="modal-note">
                            Chế độ HTML đang mô phỏng quyền giao diện. Xác thực
                            và bảo vệ dữ liệu thực sẽ được thực hiện tại máy chủ
                            khi tích hợp.
                        </p>
                    ) : null}
                </div>
                <div className="modal-footer">
                    <button
                        className="btn primary"
                        type="button"
                        onClick={() => setModal(null)}
                    >
                        Đã hiểu
                    </button>
                </div>
            </ShellModal>
            <ShellModal
                open={modal === 'switcher'}
                onClose={() => setModal(null)}
                title="Chọn không gian làm việc"
                subtitle={`Các vai trò được cấp cho ${account?.display_name ?? ''}`}
            >
                <div className="modal-body">
                    <div className="auth-role-choices">
                        {(account?.roles ?? []).map((roleKey: AuthRole) => {
                            const r = roleDefinitions[roleKey];
                            return (
                                <button
                                    key={roleKey}
                                    type="button"
                                    onClick={() => void switchRole(roleKey)}
                                >
                                    <span className="auth-role-symbol">
                                        <Icon name={r.icon} />
                                    </span>
                                    <span className="grow">
                                        <strong>{r.label}</strong>
                                        <p>{r.description}</p>
                                    </span>
                                    {role === roleKey ? (
                                        <PillBadge
                                            label="Đang dùng"
                                            tone="gray"
                                        />
                                    ) : (
                                        <Icon name="arrow" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="modal-footer">
                    <button
                        className="btn"
                        type="button"
                        onClick={() => setModal(null)}
                    >
                        Đóng
                    </button>
                </div>
            </ShellModal>
        </div>
    );
}
