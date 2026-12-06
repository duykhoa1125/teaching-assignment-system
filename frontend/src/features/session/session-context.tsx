import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type PropsWithChildren,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { clearCachedCsrfToken, subscribeUnauthorized } from '@/shared/api/csrf';
import { ApiError } from '@/shared/api/http';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { clearActiveToasts } from '@/shared/ui/toast-bus';
import { useToast } from '@/shared/ui/toast-context';
import { catalogsApi } from '@/features/catalogs/api';
import { teachersApi } from '@/features/teachers/api';
import { readWorkspacePreview } from '@/features/workspace/api';
import {
    applyContextToSearchParams,
    buildRealWorkspaceContexts,
    parseContextUrlParams,
    resolveActiveWorkspaceContext,
} from '@/features/workspace/context-builder';
import type { WorkspaceContext } from '@/features/workspace/types';
import { sessionApi } from './api';
import { sessionQueryKeys, useAuthSessionQuery } from './queries';
import {
    activeHomePath,
    AUTH_CHECK_INTERVAL_MS,
    AUTH_IDLE_MS,
    AUTH_TOUCH_THROTTLE_MS,
    isSessionRecordValid,
    roleAllowsPath,
    roleDefinitions,
} from './roles';
import {
    clearStoredSession,
    readStoredContextId,
    readStoredSession,
    subscribeMockReset,
    writeStoredContextId,
    writeStoredSession,
} from './storage';
import type {
    AuthAccount,
    AuthRole,
    AuthSessionResponse,
    ForbiddenTarget,
} from './types';
import {
    SessionContext,
    type AuthScreenView,
    type SessionContextValue,
} from './use-session';

const IS_MOCK_MODE = import.meta.env.VITE_DATA_SOURCE === 'mock';

function readInitialAuthMeta(): {
    hasMockMeta: boolean;
    notice: string;
    contextId: string;
} {
    if (!IS_MOCK_MODE) {
        return { hasMockMeta: false, notice: '', contextId: 'hk1' };
    }
    const stored = readStoredSession();
    const contextId = readStoredContextId();
    if (!stored) {
        return { hasMockMeta: false, notice: '', contextId };
    }
    const now = Date.now();
    if (
        !Number.isFinite(stored.lastActivity) ||
        stored.lastActivity > now + 5000 ||
        now - stored.lastActivity >= AUTH_IDLE_MS
    ) {
        clearStoredSession();
        return {
            hasMockMeta: false,
            notice: 'Phiên làm việc đã hết hạn. Đăng nhập lại để tiếp tục.',
            contextId,
        };
    }
    return { hasMockMeta: true, notice: '', contextId };
}

export function SessionProvider({ children }: PropsWithChildren) {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const client = useQueryClient();
    const notify = useToast();

    const initial = useMemo(() => readInitialAuthMeta(), []);
    const [preloadedContexts, setPreloadedContexts] = useState<
        WorkspaceContext[]
    >([]);
    const [contextId, setContextId] = useState<string>(initial.contextId);
    const [authView, setAuthView] = useState<AuthScreenView>('login');
    const [authNotice, setAuthNotice] = useState<string>(initial.notice);
    const [loginDraft, setLoginDraft] = useState<string>('');
    const [pendingAccount, setPendingAccount] = useState<AuthAccount | null>(
        null,
    );
    const [deniedTarget, setDeniedTarget] = useState<ForbiddenTarget | null>(
        null,
    );
    const [modal, setModal] = useState<SessionContextValue['modal']>(null);

    const lastWriteRef = useRef<number>(0);
    const loggingOutRef = useRef<boolean>(false);

    const sessionQueryEnabled =
        pathname !== '/dev/ui' &&
        (IS_MOCK_MODE ? initial.hasMockMeta || authView === 'login' : true);
    const sessionQuery = useAuthSessionQuery(sessionQueryEnabled);

    const account =
        sessionQuery.data && sessionQuery.data.status === 'ACTIVE'
            ? sessionQuery.data
            : null;
    const activeRole: AuthRole = account?.active_role ?? 'ACADEMIC_MANAGER';
    const accountSchoolId = account?.school_id ?? 0;

    const realContextsQuery = useQuery({
        queryKey: ['workspace-contexts', accountSchoolId],
        enabled:
            !IS_MOCK_MODE &&
            Boolean(account) &&
            accountSchoolId > 0 &&
            activeRole !== 'TEACHER',
        queryFn: async ({ signal }) => {
            const [schools, academicYears, semesters, rounds] =
                await Promise.all([
                    teachersApi.schools(signal),
                    catalogsApi.listAcademicYears(
                        { school_id: accountSchoolId, limit: 100, offset: 0 },
                        signal,
                    ),
                    catalogsApi.listSemesters(
                        { limit: 100, offset: 0 },
                        signal,
                    ),
                    catalogsApi.listRounds({ limit: 100, offset: 0 }, signal),
                ]);
            return buildRealWorkspaceContexts({
                schools,
                academicYears,
                semesters,
                rounds,
                schoolId: accountSchoolId,
                managerScopes: account?.manager_scopes,
            });
        },
    });

    const contexts = useMemo(
        () =>
            IS_MOCK_MODE ? preloadedContexts : (realContextsQuery.data ?? []),
        [preloadedContexts, realContextsQuery.data],
    );

    // Preload mock layout contexts ONLY in mock mode.
    useEffect(() => {
        if (!IS_MOCK_MODE || preloadedContexts.length > 0) return;
        let cancelled = false;
        void readWorkspacePreview()
            .then((preview) => {
                if (!cancelled) setPreloadedContexts(preview.contexts);
            })
            .catch(() => {
                // Handled gracefully when layout reloads.
            });
        return () => {
            cancelled = true;
        };
    }, [preloadedContexts.length]);

    const clearBusinessQueries = useCallback(
        async (preserveWorkspaceContexts = false) => {
            await client.cancelQueries();
            client.removeQueries({
                predicate: (query) =>
                    query.queryKey[0] !== 'mock-layout' &&
                    query.queryKey[0] !== 'auth-session' &&
                    (!preserveWorkspaceContexts ||
                        query.queryKey[0] !== 'workspace-contexts'),
            });
        },
        [client],
    );

    const logout = useCallback(
        async (reason: 'logout' | 'expired' = 'logout') => {
            if (loggingOutRef.current) return;
            loggingOutRef.current = true;
            try {
                if (account?.login_name) setLoginDraft(account.login_name);
                await client.cancelQueries();
                await sessionApi.logout().catch(() => {});
                clearActiveToasts();
                clearCachedCsrfToken();
                setModal(null);
                setPendingAccount(null);
                setDeniedTarget(null);
                if (IS_MOCK_MODE) clearStoredSession();
                client.setQueryData(sessionQueryKeys.session, null);
                client.removeQueries({
                    predicate: (query) =>
                        query.queryKey[0] !== 'mock-layout' &&
                        query.queryKey[0] !== 'auth-session',
                });
                setAuthView('login');
                setAuthNotice(
                    reason === 'expired'
                        ? 'Phiên làm việc đã hết hạn. Dữ liệu đã lưu vẫn được giữ. Đăng nhập lại để tiếp tục.'
                        : 'Bạn đã đăng xuất khỏi TASS.',
                );
                if (pathname !== '/dev/ui' && pathname !== '/login') {
                    navigate('/login', { replace: true });
                }
            } finally {
                loggingOutRef.current = false;
            }
        },
        [account?.login_name, client, navigate, pathname],
    );

    // Subscribe to HTTP 401 unauthorized events from any feature request.
    useEffect(() => {
        return subscribeUnauthorized(() => {
            if (loggingOutRef.current) return;
            if (account) {
                void logout('expired');
            }
        });
    }, [account, logout]);

    // Handle 401 or invalidated account/role from GET /api/auth/session.
    useEffect(() => {
        const err = sessionQuery.error;
        if (err instanceof ApiError && err.status === 401) {
            if (account) {
                void logout('expired');
            } else if (IS_MOCK_MODE) {
                clearStoredSession();
            }
            return;
        }
        if (IS_MOCK_MODE && sessionQuery.data) {
            const meta = readStoredSession();
            if (meta && !isSessionRecordValid(meta, sessionQuery.data)) {
                void logout('expired');
            }
        }
    }, [sessionQuery.error, sessionQuery.data, account, logout]);

    // Mock-mode client idle tracker (real API mode uses server session timeout 30m).
    useEffect(() => {
        if (!IS_MOCK_MODE || !account) return;
        const initialMeta = readStoredSession();
        if (!lastWriteRef.current) {
            lastWriteRef.current = initialMeta?.lastActivity ?? Date.now();
        }
        const touch = () => {
            const now = Date.now();
            const currentMeta = readStoredSession();
            if (
                !currentMeta ||
                !Number.isFinite(currentMeta.lastActivity) ||
                now - currentMeta.lastActivity >= AUTH_IDLE_MS
            ) {
                void logout('expired');
                return;
            }
            if (now - lastWriteRef.current > AUTH_TOUCH_THROTTLE_MS) {
                writeStoredSession({
                    userId: account.user_id,
                    activeRole: account.active_role,
                    lastActivity: now,
                });
                lastWriteRef.current = now;
            }
        };
        const checkExpiry = () => {
            const stored = readStoredSession();
            if (
                !stored ||
                !Number.isFinite(stored.lastActivity) ||
                Date.now() - stored.lastActivity >= AUTH_IDLE_MS
            ) {
                void logout('expired');
            }
        };
        const onVisibility = () => {
            if (!document.hidden) checkExpiry();
        };
        document.addEventListener('pointerdown', touch, true);
        document.addEventListener('keydown', touch, true);
        document.addEventListener('visibilitychange', onVisibility);
        const timer = window.setInterval(checkExpiry, AUTH_CHECK_INTERVAL_MS);
        return () => {
            document.removeEventListener('pointerdown', touch, true);
            document.removeEventListener('keydown', touch, true);
            document.removeEventListener('visibilitychange', onVisibility);
            window.clearInterval(timer);
        };
    }, [account, logout]);

    // Subscribe to /dev/ui "Reset mock" so session + context reset in sync with mockStore.
    useEffect(() => {
        if (!IS_MOCK_MODE) return;
        return subscribeMockReset(() => {
            setModal(null);
            setPendingAccount(null);
            setDeniedTarget(null);
            client.setQueryData(sessionQueryKeys.session, null);
            client.removeQueries({ queryKey: sessionQueryKeys.session });
            setContextId('hk1');
            setAuthView('login');
            setAuthNotice('');
            setLoginDraft('');
        });
    }, [client]);

    const applyAuthenticated = useCallback(
        async (nextSession: AuthSessionResponse, redirectHome = true) => {
            if (IS_MOCK_MODE) {
                const now = Date.now();
                writeStoredSession({
                    userId: nextSession.user_id,
                    activeRole: nextSession.active_role,
                    lastActivity: now,
                });
                lastWriteRef.current = now;
            }
            client.setQueryData(sessionQueryKeys.session, nextSession);
            setPendingAccount(null);
            setDeniedTarget(null);
            setAuthView('login');
            setAuthNotice('');
            setModal(null);
            await clearBusinessQueries();
            if (redirectHome) {
                navigate(
                    activeHomePath(
                        nextSession,
                        nextSession.active_role,
                        APP_CAPABILITIES,
                    ),
                    { replace: true },
                );
            }
        },
        [clearBusinessQueries, client, navigate],
    );

    const updateSession = useCallback(
        (nextSession: AuthSessionResponse) => {
            if (IS_MOCK_MODE) {
                writeStoredSession({
                    userId: nextSession.user_id,
                    activeRole: nextSession.active_role,
                    lastActivity: Date.now(),
                });
            }
            client.setQueryData(sessionQueryKeys.session, nextSession);
        },
        [client],
    );

    const refreshSession = useCallback(async () => {
        try {
            const refreshed = await sessionApi.readSession();
            updateSession(refreshed);
            return refreshed;
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                await logout('expired');
            }
            return null;
        }
    }, [logout, updateSession]);

    const login = useCallback(
        async (
            rawLogin: string,
            password: string,
        ): Promise<AuthSessionResponse | null> => {
            setLoginDraft(rawLogin.trim().toLowerCase());
            try {
                const result = await sessionApi.login({
                    login: rawLogin,
                    password,
                });
                if (result.roles.length > 1) {
                    if (IS_MOCK_MODE) {
                        writeStoredSession({
                            userId: result.user_id,
                            activeRole: result.active_role,
                            lastActivity: Date.now(),
                        });
                    }
                    setPendingAccount(result);
                    setAuthView('choose');
                    setAuthNotice('');
                    return result;
                }
                await applyAuthenticated(result, true);
                return result;
            } catch (error) {
                if (
                    error instanceof ApiError &&
                    error.status === 403 &&
                    (error.code === 'ACCOUNT_LOCKED' ||
                        error.code === 'ACCOUNT_DISABLED')
                ) {
                    setPendingAccount(null);
                    setAuthView('locked');
                    setAuthNotice(error.message);
                    return null;
                }
                throw error;
            }
        },
        [applyAuthenticated],
    );

    const choosePendingRole = useCallback(
        async (targetRole: AuthRole) => {
            if (!pendingAccount) return;
            const result = await sessionApi.selectRole({
                role_code: targetRole,
            });
            await applyAuthenticated(result, true);
        },
        [applyAuthenticated, pendingAccount],
    );

    const switchRole = useCallback(
        async (targetRole: AuthRole) => {
            if (!account) return;
            if (!account.roles.includes(targetRole)) {
                setModal(null);
                setDeniedTarget({
                    title: roleDefinitions[targetRole].label,
                    requestedRole: targetRole,
                });
                navigate('/forbidden');
                return;
            }
            const result = await sessionApi.selectRole({
                role_code: targetRole,
            });
            await applyAuthenticated(result, true);
        },
        [account, applyAuthenticated, navigate],
    );

    const switchContext = useCallback(
        async (nextContextId: string) => {
            const currentResolvedId =
                (!IS_MOCK_MODE
                    ? resolveActiveWorkspaceContext(
                          contexts,
                          contextId,
                          parseContextUrlParams(search),
                      )?.id
                    : undefined) ?? contextId;
            if (nextContextId === currentResolvedId) return;
            await clearBusinessQueries(true);
            if (IS_MOCK_MODE) writeStoredContextId(nextContextId);
            setContextId(nextContextId);
            setModal(null);
            const found = contexts.find((c) => c.id === nextContextId);
            const nextSearch =
                !IS_MOCK_MODE && found
                    ? applyContextToSearchParams(search, found)
                    : undefined;
            const currentRole: AuthRole =
                account?.active_role ?? 'ACADEMIC_MANAGER';
            if (account) {
                const target = roleAllowsPath(currentRole, pathname)
                    ? pathname === '/teachers' ||
                      pathname === '/' ||
                      pathname.startsWith('/admin') ||
                      pathname.startsWith('/teacher')
                        ? activeHomePath(account, currentRole, APP_CAPABILITIES)
                        : pathname
                    : activeHomePath(account, currentRole, APP_CAPABILITIES);
                if (pathname !== target) {
                    navigate(
                        nextSearch !== undefined
                            ? { pathname: target, search: nextSearch }
                            : target,
                    );
                } else if (nextSearch !== undefined) {
                    navigate(
                        { pathname, search: nextSearch },
                        { replace: true },
                    );
                }
            }
            if (found) {
                notify({
                    title: `Đã chuyển sang ${found.label}.`,
                    tone: 'success',
                });
            }
        },
        [
            account,
            clearBusinessQueries,
            contextId,
            contexts,
            navigate,
            notify,
            pathname,
            search,
        ],
    );

    const triggerForbidden = useCallback(
        (target: ForbiddenTarget) => {
            setModal(null);
            setDeniedTarget(target);
            navigate('/forbidden');
        },
        [navigate],
    );

    const resetAuthScreen = useCallback(() => {
        setAuthView('login');
        setPendingAccount(null);
        setAuthNotice('');
    }, []);

    const activeContext = useMemo(
        () =>
            IS_MOCK_MODE
                ? contexts.find((item) => item.id === contextId)
                : resolveActiveWorkspaceContext(
                      contexts,
                      contextId,
                      parseContextUrlParams(search),
                  ),
        [contextId, contexts, search],
    );
    const resolvedContextId = activeContext?.id ?? contextId;
    const isAuthenticated = Boolean(account);
    const isValidatingSession =
        sessionQueryEnabled && sessionQuery.isPending && !account;

    const value = useMemo<SessionContextValue>(
        () => ({
            isMockMode: IS_MOCK_MODE,
            account,
            role: activeRole,
            contexts,
            contextId: resolvedContextId,
            activeContext,
            isAuthenticated,
            isValidatingSession,
            authView,
            authNotice,
            loginDraft,
            pendingAccount,
            deniedTarget,
            setAuthNotice,
            setLoginDraft,
            resetAuthScreen,
            login,
            choosePendingRole,
            switchRole,
            updateSession,
            refreshSession,
            logout,
            switchContext,
            triggerForbidden,
            modal,
            setModal,
        }),
        [
            account,
            activeRole,
            contexts,
            resolvedContextId,
            activeContext,
            isAuthenticated,
            isValidatingSession,
            authView,
            authNotice,
            loginDraft,
            pendingAccount,
            deniedTarget,
            resetAuthScreen,
            login,
            choosePendingRole,
            switchRole,
            updateSession,
            refreshSession,
            logout,
            switchContext,
            triggerForbidden,
            modal,
        ],
    );

    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
}
