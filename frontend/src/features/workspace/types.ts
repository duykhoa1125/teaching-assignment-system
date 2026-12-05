export type WorkspaceContext = {
    id: string;
    label: string;
    round: string;
    school: string;
    assigned: number;
    total: number;
    feedback: number;
    school_id?: number;
    academic_year_id?: number;
    semester_id?: number;
    round_id?: number;
};

export type WorkspacePreview = {
    contexts: WorkspaceContext[];
    account: { name: string; email: string; role: string; roleCode: string };
};
