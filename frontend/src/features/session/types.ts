import type { OverviewTeacherLoad } from '@/features/overview/types';
import type { WorkspaceContext } from '@/features/workspace/types';

export type AuthRole = 'ADMINISTRATOR' | 'ACADEMIC_MANAGER' | 'TEACHER';

export type AccountStatus = 'ACTIVE' | 'LOCKED' | 'DISABLED';

export type ManagerScope = {
    id: number;
    grade_id: number;
    grade_code: string;
    grade_name: string;
    academic_year_id: number;
    year_code: string;
    valid_from: string;
    valid_to: string | null;
};

export type AuthSessionResponse = {
    user_id: number;
    school_id: number;
    teacher_id: number | null;
    login_name: string;
    email: string | null;
    email_linked: boolean;
    email_linked_at: string | null;
    can_change_username: boolean;
    username_changed_at: string | null;
    can_change_password: boolean;
    display_name: string;
    status: AccountStatus;
    must_change_password: boolean;
    password_updated_at: string | null;
    roles: AuthRole[];
    active_role: AuthRole;
    manager_scopes: ManagerScope[];
};

export type AuthAccount = AuthSessionResponse;

export type MockSessionRecord = {
    userId: number;
    activeRole: AuthRole;
    lastActivity: number;
};

export type CsrfTokenResponse = {
    header_name: string;
    parameter_name: string;
    token: string;
};

export type LoginRequest = {
    login: string;
    password: string;
};

export type SelectRoleRequest = {
    role_code: AuthRole;
};

export type LinkEmailRequest = {
    email: string;
};

export type ChangeUsernameRequest = {
    new_username: string;
};

export type ChangePasswordRequest = {
    current_password: string;
    new_password: string;
};

export type AdminAuditPreview = {
    id: string;
    at: string;
    actor: string;
    role: string;
    action: string;
    object: string;
    result: string;
};

export type AdminOverviewResponse = {
    context_id: string;
    context_title: string;
    round: string;
    academic_year: string;
    phase: string;
    plan_version: number;
    accounts: AuthAccount[];
    stats: {
        accounts_total: number;
        accounts_active: number;
        accounts_locked: number;
        teachers_count: number;
        subjects_count: number;
        departments_count: number;
        classes_count: number;
        periods_count: number;
        rules_count: number;
        sources_count: number;
        aliases_count: number;
    };
    role_counts: Record<AuthRole, number>;
    recent_audit: AdminAuditPreview[];
};

export type TeacherFeedbackSummary = {
    id: string;
    title: string;
    detail: string;
    status: 'PENDING' | 'RESOLVED';
    updated_at: string;
    feedback_type?: 'GENERAL' | 'ASSIGNMENT' | 'REQUEST_SUBJECT_TOTAL';
    version_no?: number;
    subject?: string | null;
    desired_total?: number | null;
    demand_id?: number | null;
    source_id?: string | null;
    decision?: 'ACCEPTED' | 'DECLINED' | null;
    result?: string | null;
    resolved_by?: string | null;
    resolved_at?: string | null;
    result_version?: number | null;
};

export type TeacherReleasedVersionOption = {
    id: string;
    version_no: number;
    revision_no: number;
    at: string;
    phase: string;
    annual_warning: string | null;
};

export type TeacherPersonalOverviewResponse = {
    context_id: string;
    context_title: string;
    round: string;
    academic_year: string;
    phase:
        | 'DRAFT'
        | 'OPEN_FOR_FEEDBACK'
        | 'FEEDBACK_PROCESSING'
        | 'READY_TO_EXPORT'
        | 'EXPORTED';
    feedback_due_at: string | null;
    version_no?: number;
    revision_no?: number;
    released_versions?: TeacherReleasedVersionOption[];
    selected_release_id?: string | null;
    annual_warning?: string | null;
    teacher: OverviewTeacherLoad | null;
    feedback_items: TeacherFeedbackSummary[];
    resolved_feedback_count: number;
};

export type ForbiddenTarget = {
    title: string;
    requestedRole?: AuthRole | null;
    targetPath?: string | null;
};

export type WorkspaceContextList = WorkspaceContext[];
