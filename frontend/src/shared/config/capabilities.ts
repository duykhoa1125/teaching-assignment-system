import { resolveDataSource } from './data-source.ts';

export type DataSourceMode = 'mock' | 'api';

export interface AppCapabilities {
    readonly dataSource: DataSourceMode;
    readonly isMockMode: boolean;
    readonly overviewDashboard: boolean;
    readonly adminOverview: boolean;
    readonly rulesManagement: boolean;
    readonly sourcesManagement: boolean;
    readonly auditLog: boolean;
    readonly feedbackWorkflow: boolean;
    readonly snapshotHistory: boolean;
    readonly documentExport: boolean;
    readonly planWorkspaceBundle: boolean;
}

export type RuntimeEnvLike = {
    DEV?: boolean;
    MODE?: string;
    VITE_DATA_SOURCE?: string;
};

export function resolveRuntimeDataSource(
    envOverride?: RuntimeEnvLike,
): DataSourceMode {
    const env =
        envOverride ??
        (typeof import.meta !== 'undefined' && import.meta.env
            ? (import.meta.env as RuntimeEnvLike)
            : undefined);
    if (!env) return 'api';
    const command = env.DEV ? 'serve' : 'build';
    const mode = typeof env.MODE === 'string' ? env.MODE : 'production';
    const configured =
        typeof env.VITE_DATA_SOURCE === 'string'
            ? env.VITE_DATA_SOURCE
            : undefined;
    return resolveDataSource(command, mode, configured);
}

export function createAppCapabilities(
    dataSource: DataSourceMode,
): AppCapabilities {
    const isStage2MockEnabled = dataSource === 'mock';
    return {
        dataSource,
        isMockMode: isStage2MockEnabled,
        overviewDashboard: isStage2MockEnabled,
        adminOverview: isStage2MockEnabled,
        rulesManagement: isStage2MockEnabled,
        sourcesManagement: isStage2MockEnabled,
        auditLog: isStage2MockEnabled,
        feedbackWorkflow: isStage2MockEnabled,
        snapshotHistory: isStage2MockEnabled,
        documentExport: isStage2MockEnabled,
        planWorkspaceBundle: isStage2MockEnabled,
    };
}

export const APP_CAPABILITIES: AppCapabilities = createAppCapabilities(
    resolveRuntimeDataSource(),
);
