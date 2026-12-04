import type { Semester } from '../catalogs/types.ts';

export type Teacher = {
    id: number;
    school_id: number;
    teacher_code: string;
    full_name: string;
};
export type TeacherRequest = Omit<Teacher, 'id'>;
export type TeacherFilters = {
    school_id?: number;
    teacher_code?: string;
    q?: string;
    limit?: number;
    offset?: number;
};
export type School = {
    id: number;
    school_code: string;
    name: string;
    status: string;
};

export type TeacherEmployment = {
    id: number;
    teacher_id: number;
    department_id: number | null;
    semester_id: number;
    employment_status: string;
    position_code: string | null;
    valid_from: string;
    valid_to: string | null;
};

export type TeachingQualification = {
    id: number;
    teacher_id: number;
    subject_id: number;
    education_level_id: number;
    verification_status: string;
    verified_by: number | null;
    verified_at: string | null;
    evidence_ref: string | null;
    valid_from: string;
    valid_to: string | null;
};

export type TeachingExperience = {
    id: number;
    teacher_id: number;
    subject_id: number;
    grade_id: number;
    recorded_by: number | null;
    recorded_at: string | null;
    experience_status: string;
    years_of_experience: number | null;
    as_of_date: string | null;
    evidence_ref: string | null;
    source_import_id: number | null;
    verified_by: number | null;
    verified_at: string | null;
};

export type TeachingHistory = {
    id: number;
    teacher_id: number;
    academic_year_id: number;
    semester_id: number;
    class_id: number | null;
    subject_id: number;
    taught_from: string;
    taught_to: string;
    source_kind: string;
    source_import_id: number | null;
    source_plan_demand_id: number | null;
    evidence_ref: string | null;
    verification_status: string;
    verified_by: number | null;
    verified_at: string | null;
    recorded_by: number | null;
    recorded_at: string | null;
};

export type TeacherWorkloadBasis = {
    id: number;
    teacher_id: number;
    semester_id: number;
    education_level_id: number;
    position_code: string | null;
    base_periods_per_week: number;
    unit: string;
    valid_from: string;
    valid_to: string | null;
    profile_ref: string | null;
    rule_definition_id: number | null;
    source_import_id: number | null;
    verification_status: string;
    verified_by: number | null;
    verified_at: string | null;
};

export type TeacherDuty = {
    id: number;
    teacher_id: number;
    semester_id: number;
    rule_definition_id: number | null;
    duty_type: string;
    class_id: number | null;
    scope_description: string | null;
    valid_from: string;
    valid_to: string | null;
    reduction_value: number;
    verification_status: string;
    payment_status: string | null;
    evidence_ref: string | null;
    verified_by: number | null;
};

export type TeacherProfile = {
    teacher: Teacher;
    semester: Semester;
    employments: TeacherEmployment[];
    qualifications: TeachingQualification[];
    experiences: TeachingExperience[];
    teaching_histories: TeachingHistory[];
    workload_bases: TeacherWorkloadBasis[];
    duties: TeacherDuty[];
};
