-- Clean, isolated integration dataset (FE09_UNIFORM_V1) for FE-10 Stage 5 QA.
-- Scope-safe: never runs TRUNCATE, never modifies other schools, never seeds usable passwords.
\set ON_ERROR_STOP on

BEGIN;

DO $fe09_seed$
DECLARE
    v_school_id BIGINT;
    v_actor_id BIGINT;
    v_dept_id BIGINT;
    v_year_id BIGINT;
    v_semester_id BIGINT;
    v_level_id BIGINT;
    v_grade_id BIGINT;
    v_subject_id BIGINT;
    v_cfg_id BIGINT;
    v_rule_set_id BIGINT;
    v_rule_def_id BIGINT;
    v_class_1 BIGINT;
    v_class_2 BIGINT;
    v_teacher_1 BIGINT;
    v_teacher_2 BIGINT;
    v_period_id BIGINT;
    v_round_id BIGINT;
    v_scope_id BIGINT;
    v_app_1 BIGINT;
    v_app_2 BIGINT;
    v_demand_1 BIGINT;
    v_demand_2 BIGINT;
    v_demand_3 BIGINT;
BEGIN
    SELECT id INTO v_school_id FROM school WHERE school_code = 'FE09_UNIFORM_V1';
    IF v_school_id IS NOT NULL THEN
        RETURN;
    END IF;

    PERFORM set_config('timezone', 'Asia/Ho_Chi_Minh', true);

    INSERT INTO school (school_code, name, status)
    VALUES ('FE09_UNIFORM_V1', 'Trường THPT Tích Hợp FE10 (FE09_UNIFORM_V1)', 'ACTIVE')
    RETURNING id INTO v_school_id;

    INSERT INTO user_account (school_id, teacher_id, login_name, credential_hash, display_name, status)
    VALUES (
        v_school_id,
        NULL,
        'fe09.seed.actor',
        '!SEED_DISABLED_NO_LOGIN!',
        'FE09 Seed Technical Marker (Disabled)',
        'DISABLED'
    )
    RETURNING id INTO v_actor_id;

    INSERT INTO department (school_id, department_code, name, valid_from)
    VALUES (v_school_id, 'TOAN_UNIFORM', 'Tổ Toán Tích Hợp', DATE '2026-08-01')
    RETURNING id INTO v_dept_id;

    INSERT INTO academic_year (school_id, year_code, starts_on, ends_on)
    VALUES (v_school_id, '2026-2027', DATE '2026-08-01', DATE '2027-07-31')
    RETURNING id INTO v_year_id;

    INSERT INTO semester (academic_year_id, semester_no, starts_on, ends_on)
    VALUES (v_year_id, 1, DATE '2026-08-01', DATE '2026-12-31')
    RETURNING id INTO v_semester_id;

    INSERT INTO education_level (level_code, name)
    VALUES ('THPT', 'Trung học phổ thông')
    ON CONFLICT (level_code) DO NOTHING;
    SELECT id INTO STRICT v_level_id FROM education_level WHERE level_code = 'THPT';

    INSERT INTO grade (education_level_id, grade_code, name)
    VALUES (v_level_id, '10', 'Khối 10')
    ON CONFLICT (education_level_id, grade_code) DO NOTHING;
    SELECT id INTO STRICT v_grade_id
    FROM grade
    WHERE education_level_id = v_level_id AND grade_code = '10';

    INSERT INTO subject (subject_code, name, valid_from)
    VALUES ('TOAN', 'Toán', DATE '2025-08-01')
    ON CONFLICT (subject_code) DO NOTHING;
    SELECT id INTO STRICT v_subject_id FROM subject WHERE subject_code = 'TOAN';

    INSERT INTO optimization_config (
        config_code,
        version_no,
        criteria_weights_json,
        time_limit_seconds,
        confirmed_by,
        confirmed_at
    )
    VALUES (
        'FE09_UNIFORM_CFG',
        1,
        '{"contract_version":1,"demo_only":true,"objective_order":["Z","L1","M","experience","change"],"coverage_mode":"COMPONENTS","load_basis":"T-B","lock_policy":"KEEP_LOCKED","unassigned_policy":"DRAFT_ONLY","non_solver_budget_seconds":8,"stage_budgets":[{"name":"Z","seconds":6},{"name":"L1","seconds":8},{"name":"M","seconds":6},{"name":"experience","seconds":6},{"name":"change","seconds":4}],"experience":{"beta":1,"as_of_date":"2026-08-01","unknown_policy":"BLOCK","grade_weights":{"9":3,"12":3,"other":1},"penalty_bands":[{"min_years":0,"penalty":6},{"min_years":1,"penalty":4},{"min_years":3,"penalty":2},{"min_years":5,"penalty":0}]},"workload_policy":{"eligible_position_codes":["TEACHER"],"rule_evaluator":"ILLUSTRATIVE_MVP_V1"},"hard_limits":{"basis":"T","max_total_weekly":25,"source":"fe09:illustrative-cap","not_a_legal_threshold":true}}'::jsonb,
        45,
        v_actor_id,
        now()
    )
    ON CONFLICT (config_code, version_no) DO NOTHING;
    SELECT id INTO STRICT v_cfg_id
    FROM optimization_config
    WHERE config_code = 'FE09_UNIFORM_CFG' AND version_no = 1;

    INSERT INTO rule_set_version (
        rule_set_code,
        version_no,
        institution_type,
        status,
        valid_from,
        valid_to,
        confirmed_by,
        confirmed_at
    )
    VALUES (
        'FE09_UNIFORM_RULES',
        1,
        'THPT',
        'ACTIVE',
        DATE '2026-08-01',
        DATE '2026-12-31',
        v_actor_id,
        now()
    )
    ON CONFLICT (rule_set_code, version_no) DO NOTHING;
    SELECT id INTO STRICT v_rule_set_id
    FROM rule_set_version
    WHERE rule_set_code = 'FE09_UNIFORM_RULES' AND version_no = 1;

    INSERT INTO rule_definition (
        rule_set_version_id,
        rule_code,
        rule_type,
        source_document,
        source_clause,
        source_ref,
        conditions_json,
        value_and_unit_json,
        valid_from,
        valid_to
    )
    VALUES (
        v_rule_set_id,
        'FE09_BASE_THPT',
        'DEMO',
        'FE09 Uniform Integration Fixture',
        'Not a legal threshold',
        'fe09:rule:base_thpt',
        '{"demo_only":true,"institution_type":"THPT"}'::jsonb,
        '{"THPT":17,"unit":"PERIOD_PER_WEEK"}'::jsonb,
        DATE '2026-08-01',
        DATE '2026-12-31'
    )
    ON CONFLICT (rule_set_version_id, rule_code) DO NOTHING;
    SELECT id INTO STRICT v_rule_def_id
    FROM rule_definition
    WHERE rule_set_version_id = v_rule_set_id AND rule_code = 'FE09_BASE_THPT';

    INSERT INTO school_class (academic_year_id, grade_id, class_code, status)
    VALUES (v_year_id, v_grade_id, '10A1-U', 'ACTIVE')
    RETURNING id INTO v_class_1;

    INSERT INTO school_class (academic_year_id, grade_id, class_code, status)
    VALUES (v_year_id, v_grade_id, '10A2-U', 'ACTIVE')
    RETURNING id INTO v_class_2;

    INSERT INTO teacher (school_id, teacher_code, full_name)
    VALUES (v_school_id, 'GV_U01', 'Nguyễn Minh An')
    RETURNING id INTO v_teacher_1;

    INSERT INTO teacher (school_id, teacher_code, full_name)
    VALUES (v_school_id, 'GV_U02', 'Trần Thu Hà')
    RETURNING id INTO v_teacher_2;

    INSERT INTO teacher_employment (
        teacher_id, department_id, semester_id, employment_status, position_code, valid_from, valid_to
    )
    VALUES
        (v_teacher_1, v_dept_id, v_semester_id, 'TEACHING', 'TEACHER', DATE '2026-08-01', DATE '2026-12-31'),
        (v_teacher_2, v_dept_id, v_semester_id, 'TEACHING', 'TEACHER', DATE '2026-08-01', DATE '2026-12-31');

    INSERT INTO teaching_qualification (
        teacher_id, subject_id, education_level_id, verification_status, verified_by, verified_at, evidence_ref, valid_from, valid_to
    )
    VALUES
        (v_teacher_1, v_subject_id, v_level_id, 'VERIFIED', v_actor_id, now(), 'fe09:qual:u01', DATE '2026-08-01', DATE '2026-12-31'),
        (v_teacher_2, v_subject_id, v_level_id, 'VERIFIED', v_actor_id, now(), 'fe09:qual:u02', DATE '2026-08-01', DATE '2026-12-31');

    INSERT INTO teaching_experience (
        teacher_id, subject_id, grade_id, recorded_by, experience_status, years_of_experience, as_of_date, evidence_ref, verified_by, verified_at
    )
    VALUES
        (v_teacher_1, v_subject_id, v_grade_id, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2026-08-01', 'fe09:exp:u01', v_actor_id, now()),
        (v_teacher_2, v_subject_id, v_grade_id, v_actor_id, 'NO_EXPERIENCE', 0, DATE '2026-08-01', 'fe09:exp:u02', v_actor_id, now());

    INSERT INTO teacher_workload_basis (
        teacher_id, semester_id, education_level_id, position_code, base_periods_per_week, unit, valid_from, valid_to, profile_ref, rule_definition_id, verification_status, verified_by, verified_at
    )
    VALUES
        (v_teacher_1, v_semester_id, v_level_id, 'TEACHER', 17, 'PERIOD_PER_WEEK', DATE '2026-08-01', DATE '2026-12-31', 'fe09:basis:u01', v_rule_def_id, 'VERIFIED', v_actor_id, now()),
        (v_teacher_2, v_semester_id, v_level_id, 'TEACHER', 17, 'PERIOD_PER_WEEK', DATE '2026-08-01', DATE '2026-12-31', 'fe09:basis:u02', v_rule_def_id, 'VERIFIED', v_actor_id, now());

    INSERT INTO calculation_period (semester_id, period_code, starts_on, ends_on, planned_teaching_weeks, actual_teaching_weeks)
    VALUES (v_semester_id, 'FE09_WHOLE', DATE '2026-08-01', DATE '2026-12-31', 18, NULL)
    RETURNING id INTO v_period_id;

    INSERT INTO school_context (semester_id, institution_type, class_counts_json, staffed_positions_json, verification_status, evidence_ref)
    VALUES (v_semester_id, 'THPT', '{"grade_10":2}'::jsonb, '{"teacher_count":2}'::jsonb, 'VERIFIED', 'fe09:school-context');

    INSERT INTO assignment_round (semester_id, round_code, status, scope_confirmed_by, scope_confirmed_at)
    VALUES (v_semester_id, 'FE09_RD01', 'PREPARING', v_actor_id, now())
    RETURNING id INTO v_round_id;

    INSERT INTO round_subject_scope (round_id, grade_id, subject_id, confirmed_by, confirmed_at)
    VALUES (v_round_id, v_grade_id, v_subject_id, v_actor_id, now())
    RETURNING id INTO v_scope_id;

    INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at)
    VALUES (v_scope_id, v_class_1, 'APPLICABLE', NULL, v_actor_id, v_actor_id, now())
    RETURNING id INTO v_app_1;

    INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at)
    VALUES (v_scope_id, v_class_2, 'APPLICABLE', NULL, v_actor_id, v_actor_id, now())
    RETURNING id INTO v_app_2;

    INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
    VALUES (v_semester_id, v_class_1, v_subject_id, 4, 'ACTIVE', v_actor_id, 'STANDARD', DATE '2026-08-01', DATE '2026-12-31', 'PERIOD_PER_WEEK')
    RETURNING id INTO v_demand_1;

    INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
    VALUES (v_semester_id, v_class_1, v_subject_id, 2, 'ACTIVE', v_actor_id, 'ENRICHMENT', DATE '2026-08-01', DATE '2026-12-31', 'PERIOD_PER_WEEK')
    RETURNING id INTO v_demand_2;

    INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
    VALUES (v_semester_id, v_class_2, v_subject_id, 4, 'ACTIVE', v_actor_id, 'STANDARD', DATE '2026-08-01', DATE '2026-12-31', 'PERIOD_PER_WEEK')
    RETURNING id INTO v_demand_3;

    INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
    VALUES
        (v_app_1, 'STANDARD', DATE '2026-08-01', DATE '2026-12-31', v_demand_1, v_actor_id, now()),
        (v_app_1, 'ENRICHMENT', DATE '2026-08-01', DATE '2026-12-31', v_demand_2, v_actor_id, now()),
        (v_app_2, 'STANDARD', DATE '2026-08-01', DATE '2026-12-31', v_demand_3, v_actor_id, now());

    UPDATE class_subject_applicability
    SET components_confirmed_by = v_actor_id,
        components_confirmed_at = now()
    WHERE id IN (v_app_1, v_app_2);

    INSERT INTO teacher_period_workload (
        teacher_id,
        calculation_period_id,
        record_type,
        teaching_periods,
        converted_periods,
        target_periods,
        overtime_periods,
        verification_status,
        evidence_ref,
        input_confirmation_json,
        input_confirmed_by,
        input_confirmed_at
    )
    VALUES
        (
            v_teacher_1,
            v_period_id,
            'OUTSIDE_SCOPE_WEEKLY',
            0,
            NULL,
            NULL,
            NULL,
            'VERIFIED',
            'fe09:outside:u01',
            jsonb_build_object(
                'contract_version', 1,
                'round_id', v_round_id,
                'in_scope_demand_ids', jsonb_build_array(v_demand_1, v_demand_2, v_demand_3),
                'outside_demand_ids', '[]'::jsonb,
                'reduction_items', '[]'::jsonb,
                'conversion_items', '[]'::jsonb,
                'evidence_ref', 'fe09:inventory:u01'
            ),
            v_actor_id,
            now()
        ),
        (
            v_teacher_2,
            v_period_id,
            'OUTSIDE_SCOPE_WEEKLY',
            0,
            NULL,
            NULL,
            NULL,
            'VERIFIED',
            'fe09:outside:u02',
            jsonb_build_object(
                'contract_version', 1,
                'round_id', v_round_id,
                'in_scope_demand_ids', jsonb_build_array(v_demand_1, v_demand_2, v_demand_3),
                'outside_demand_ids', '[]'::jsonb,
                'reduction_items', '[]'::jsonb,
                'conversion_items', '[]'::jsonb,
                'evidence_ref', 'fe09:inventory:u02'
            ),
            v_actor_id,
            now()
        );
END $fe09_seed$;

COMMIT;

SELECT jsonb_build_object(
    'dataset_version', 'FE09_UNIFORM_V1',
    'school_code', s.school_code,
    'school_id', s.id,
    'academic_year_id', y.id,
    'semester_id', se.id,
    'round_id', r.id,
    'round_code', r.round_code,
    'scope_id', sc.id,
    'class_ids', (SELECT jsonb_agg(c.id ORDER BY c.class_code) FROM school_class c WHERE c.academic_year_id = y.id),
    'teacher_ids', (SELECT jsonb_agg(t.id ORDER BY t.teacher_code) FROM teacher t WHERE t.school_id = s.id),
    'demand_ids', (SELECT jsonb_agg(d.id ORDER BY d.id) FROM teaching_demand d WHERE d.semester_id = se.id),
    'optimization_config', jsonb_build_object('id', cfg.id, 'config_code', cfg.config_code, 'version_no', cfg.version_no),
    'rule_set_version', jsonb_build_object('id', rsv.id, 'rule_set_code', rsv.rule_set_code, 'version_no', rsv.version_no, 'institution_type', rsv.institution_type),
    'generated_at', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM')
)::text
FROM school s
JOIN academic_year y ON y.school_id = s.id AND y.year_code = '2026-2027'
JOIN semester se ON se.academic_year_id = y.id AND se.semester_no = 1
JOIN assignment_round r ON r.semester_id = se.id AND r.round_code = 'FE09_RD01'
JOIN round_subject_scope sc ON sc.round_id = r.id
JOIN optimization_config cfg ON cfg.config_code = 'FE09_UNIFORM_CFG' AND cfg.version_no = 1
JOIN rule_set_version rsv ON rsv.rule_set_code = 'FE09_UNIFORM_RULES' AND rsv.version_no = 1
WHERE s.school_code = 'FE09_UNIFORM_V1';
