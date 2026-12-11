-- Realistic multi-grade, multi-subject, workload-formula (B, R, C, F, T, Q) & shortage test datasets
-- Added into school FE09_UNIFORM_V1 across separate semesters so each round has its own isolated calculation_period!
--   - HK1 2026-2027: FE09_RD01           (existing tiny smoke test - untouched)
--   - HK2 2026-2027: REAL_MULTI_BALANCED (9 classes, Grades 10-12, Math + Physics, R/C/F/decimal/ON_LEAVE/exp weight)
--   - HK1 2027-2028: REAL_SHORTAGE_CAP   (9 classes, Chemistry 27 periods vs 1 teacher cap 21 -> Z=2 unassigned!)
\set ON_ERROR_STOP on

BEGIN;

DO $real_seed$
DECLARE
    v_school_id BIGINT;
    v_actor_id BIGINT;
    v_year_2627 BIGINT;
    v_year_2728 BIGINT;
    v_sem_hk2 BIGINT;      -- HK2 2026-2027 (2027-01-01 .. 2027-05-31) -> REAL_MULTI_BALANCED
    v_sem_2728 BIGINT;     -- HK1 2027-2028 (2027-08-01 .. 2027-12-31) -> REAL_SHORTAGE_CAP
    v_per_hk2 BIGINT;
    v_per_2728 BIGINT;
    v_level_id BIGINT;
    v_g10 BIGINT; v_g11 BIGINT; v_g12 BIGINT;
    v_subj_toan BIGINT; v_subj_ly BIGINT; v_subj_hoa BIGINT;
    v_dept_toan BIGINT; v_dept_ly BIGINT; v_dept_hoa BIGINT;
    v_mgr_user_id BIGINT;

    -- Dedicated rule_set_version & optimization_config covering 2027-01-01 .. 2028-12-31
    v_rsv_real BIGINT;
    v_rule_base BIGINT;
    v_rule_homeroom BIGINT;
    v_rule_head BIGINT;
    v_rule_hsg BIGINT;
    v_cfg_real BIGINT;

    -- Classes for 2026-2027 (HK2) and 2027-2028 (HK1)
    v_c10a1 BIGINT; v_c10a2 BIGINT; v_c10a3 BIGINT;
    v_c11a1 BIGINT; v_c11a2 BIGINT; v_c11a3 BIGINT;
    v_c12a1 BIGINT; v_c12a2 BIGINT; v_c12a3 BIGINT;

    v_s10a1 BIGINT; v_s10a2 BIGINT; v_s10a3 BIGINT;
    v_s11a1 BIGINT; v_s11a2 BIGINT; v_s11a3 BIGINT;
    v_s12a1 BIGINT; v_s12a2 BIGINT; v_s12a3 BIGINT;

    -- Teachers (new + original GV_U01/GV_U02)
    v_t_toan1 BIGINT; v_t_toan2 BIGINT; v_t_toan3 BIGINT; v_t_toan4 BIGINT;
    v_t_ly1 BIGINT;   v_t_ly2 BIGINT;   v_t_ly3 BIGINT;
    v_t_hoa1 BIGINT;  v_t_hoa2 BIGINT;
    v_t_u01 BIGINT;   v_t_u02 BIGINT;

    -- Duties & Conversions
    v_duty_toan1_hk2 BIGINT;
    v_duty_ly1_hk2 BIGINT;
    v_conv_toan2_hk2 BIGINT;
    v_conv_ly2_hk2 BIGINT;
    v_duty_hoa1_2728 BIGINT;

    -- Rounds & loops
    v_rd_bal BIGINT;
    v_rd_short BIGINT;
    v_sc BIGINT; v_app BIGINT; v_d BIGINT;
    v_bal_demands BIGINT[] := ARRAY[]::BIGINT[];
    v_short_demands BIGINT[] := ARRAY[]::BIGINT[];
    v_grade_id BIGINT;
    v_cls_arr BIGINT[];
    v_cls_id BIGINT;
    v_i INT;
    v_t BIGINT;
    v_red_json JSONB;
    v_conv_json JSONB;
    v_f_val NUMERIC(5,2);
BEGIN
    SELECT id INTO STRICT v_school_id FROM school WHERE school_code = 'FE09_UNIFORM_V1';
    SELECT id INTO STRICT v_actor_id FROM user_account WHERE school_id = v_school_id AND login_name = 'fe09.seed.actor';
    SELECT id INTO STRICT v_year_2627 FROM academic_year WHERE school_id = v_school_id AND year_code = '2026-2027';
    SELECT id INTO STRICT v_level_id FROM education_level WHERE level_code = 'THPT';
    SELECT id INTO STRICT v_dept_toan FROM department WHERE school_id = v_school_id AND department_code = 'TOAN_UNIFORM';
    SELECT id INTO STRICT v_t_u01 FROM teacher WHERE school_id = v_school_id AND teacher_code = 'GV_U01';
    SELECT id INTO STRICT v_t_u02 FROM teacher WHERE school_id = v_school_id AND teacher_code = 'GV_U02';

    -- Idempotency check
    IF EXISTS (SELECT 1 FROM assignment_round WHERE round_code = 'REAL_MULTI_BALANCED') THEN
        RETURN;
    END IF;

    PERFORM set_config('timezone', 'Asia/Ho_Chi_Minh', true);
    PERFORM set_config('tass.actor_id', v_actor_id::text, true);

    -- 1. Academic Year 2027-2028 & Two New Semesters
    INSERT INTO semester (academic_year_id, semester_no, starts_on, ends_on)
    VALUES (v_year_2627, 2, DATE '2027-01-01', DATE '2027-05-31')
    RETURNING id INTO v_sem_hk2;

    INSERT INTO academic_year (school_id, year_code, starts_on, ends_on)
    VALUES (v_school_id, '2027-2028', DATE '2027-08-01', DATE '2028-07-31')
    RETURNING id INTO v_year_2728;

    INSERT INTO semester (academic_year_id, semester_no, starts_on, ends_on)
    VALUES (v_year_2728, 1, DATE '2027-08-01', DATE '2027-12-31')
    RETURNING id INTO v_sem_2728;

    -- 2. Grades 10, 11, 12
    INSERT INTO grade (education_level_id, grade_code, name) VALUES
        (v_level_id, '10', 'Khối 10'),
        (v_level_id, '11', 'Khối 11'),
        (v_level_id, '12', 'Khối 12')
    ON CONFLICT (education_level_id, grade_code) DO NOTHING;

    SELECT id INTO STRICT v_g10 FROM grade WHERE education_level_id = v_level_id AND grade_code = '10';
    SELECT id INTO STRICT v_g11 FROM grade WHERE education_level_id = v_level_id AND grade_code = '11';
    SELECT id INTO STRICT v_g12 FROM grade WHERE education_level_id = v_level_id AND grade_code = '12';

    -- 3. Grant manager.fe09 scopes across Grades 10-12 for BOTH 2026-2027 and 2027-2028
    SELECT id INTO v_mgr_user_id FROM user_account WHERE school_id = v_school_id AND login_name = 'manager.fe09';
    IF v_mgr_user_id IS NOT NULL THEN
        INSERT INTO manager_scope (user_id, grade_id, academic_year_id, valid_from, valid_to)
        SELECT v_mgr_user_id, g_id, v_year_2627, DATE '2026-08-01', DATE '2027-07-31'
        FROM unnest(ARRAY[v_g10, v_g11, v_g12]) AS g_id
        WHERE NOT EXISTS (SELECT 1 FROM manager_scope ms WHERE ms.user_id = v_mgr_user_id AND ms.grade_id = g_id AND ms.academic_year_id = v_year_2627);

        INSERT INTO manager_scope (user_id, grade_id, academic_year_id, valid_from, valid_to)
        SELECT v_mgr_user_id, g_id, v_year_2728, DATE '2027-08-01', DATE '2028-07-31'
        FROM unnest(ARRAY[v_g10, v_g11, v_g12]) AS g_id
        WHERE NOT EXISTS (SELECT 1 FROM manager_scope ms WHERE ms.user_id = v_mgr_user_id AND ms.grade_id = g_id AND ms.academic_year_id = v_year_2728);
    END IF;

    -- 4. Subjects & Departments
    INSERT INTO subject (subject_code, name, valid_from) VALUES
        ('TOAN', 'Toán', DATE '2025-08-01'),
        ('VAT_LY', 'Vật lý', DATE '2025-08-01'),
        ('HOA_HOC', 'Hóa học', DATE '2025-08-01')
    ON CONFLICT (subject_code) DO NOTHING;

    SELECT id INTO STRICT v_subj_toan FROM subject WHERE subject_code = 'TOAN';
    SELECT id INTO STRICT v_subj_ly   FROM subject WHERE subject_code = 'VAT_LY';
    SELECT id INTO STRICT v_subj_hoa  FROM subject WHERE subject_code = 'HOA_HOC';

    INSERT INTO department (school_id, department_code, name, valid_from)
    VALUES (v_school_id, 'LY_REAL', 'Tổ Vật lý', DATE '2026-08-01')
    ON CONFLICT (school_id, department_code) DO NOTHING;
    SELECT id INTO STRICT v_dept_ly FROM department WHERE school_id = v_school_id AND department_code = 'LY_REAL';

    INSERT INTO department (school_id, department_code, name, valid_from)
    VALUES (v_school_id, 'HOA_REAL', 'Tổ Hóa học', DATE '2026-08-01')
    ON CONFLICT (school_id, department_code) DO NOTHING;
    SELECT id INTO STRICT v_dept_hoa FROM department WHERE school_id = v_school_id AND department_code = 'HOA_REAL';

    -- 5. Rule Set Version & Optimization Config for Realistic Scenarios (valid 2027-01-01 .. 2028-12-31)
    INSERT INTO rule_set_version (
        rule_set_code, version_no, institution_type, status, valid_from, valid_to, confirmed_by, confirmed_at
    ) VALUES (
        'REAL_THPT_RULES_V1', 1, 'THPT', 'ACTIVE', DATE '2027-01-01', DATE '2028-12-31', v_actor_id, now()
    ) ON CONFLICT (rule_set_code, version_no) DO NOTHING;
    SELECT id INTO STRICT v_rsv_real FROM rule_set_version WHERE rule_set_code = 'REAL_THPT_RULES_V1' AND version_no = 1;

    INSERT INTO rule_definition (
        rule_set_version_id, rule_code, rule_type, source_document, source_clause, source_ref,
        conditions_json, value_and_unit_json, valid_from, valid_to
    ) VALUES
        (v_rsv_real, 'REAL_BASE_THPT', 'DEMO', 'Thông tư 05/2025/TT-BGDĐT (Minh họa)', 'Định mức chuẩn GV THPT (17 tiết/tuần)', 'real:rule:base_thpt',
         '{"demo_only":true,"institution_type":"THPT"}'::jsonb, '{"THPT":17,"unit":"PERIOD_PER_WEEK"}'::jsonb, DATE '2027-01-01', DATE '2028-12-31'),
        (v_rsv_real, 'REAL_RED_HOMEROOM', 'DEMO', 'Thông tư 05/2025/TT-BGDĐT (Minh họa)', 'Giảm trừ GV Chủ nhiệm THPT (4 tiết/tuần)', 'real:rule:homeroom',
         '{"demo_only":true,"duty_type":"HOMEROOM"}'::jsonb, '{"value":4,"unit":"PERIOD_PER_WEEK"}'::jsonb, DATE '2027-01-01', DATE '2028-12-31'),
        (v_rsv_real, 'REAL_RED_DEPT_HEAD', 'DEMO', 'Thông tư 05/2025/TT-BGDĐT (Minh họa)', 'Giảm trừ Tổ trưởng chuyên môn (3 tiết/tuần)', 'real:rule:dept_head',
         '{"demo_only":true,"duty_type":"DEPARTMENT_HEAD"}'::jsonb, '{"value":3,"unit":"PERIOD_PER_WEEK"}'::jsonb, DATE '2027-01-01', DATE '2028-12-31'),
        (v_rsv_real, 'REAL_CONV_HSG', 'DEMO', 'Quy chế nội bộ trường (Minh họa)', 'Quy đổi bồi dưỡng HSG hệ số 1.5', 'real:rule:conv_hsg',
         '{"demo_only":true,"activity_type":"EXCELLENT_STUDENT_COACHING"}'::jsonb, '{"factor":1.5,"max_factor":2.0,"unit":"PERIOD_PER_WEEK"}'::jsonb, DATE '2027-01-01', DATE '2028-12-31')
    ON CONFLICT (rule_set_version_id, rule_code) DO NOTHING;

    SELECT id INTO STRICT v_rule_base     FROM rule_definition WHERE rule_set_version_id = v_rsv_real AND rule_code = 'REAL_BASE_THPT';
    SELECT id INTO STRICT v_rule_homeroom FROM rule_definition WHERE rule_set_version_id = v_rsv_real AND rule_code = 'REAL_RED_HOMEROOM';
    SELECT id INTO STRICT v_rule_head     FROM rule_definition WHERE rule_set_version_id = v_rsv_real AND rule_code = 'REAL_RED_DEPT_HEAD';
    SELECT id INTO STRICT v_rule_hsg      FROM rule_definition WHERE rule_set_version_id = v_rsv_real AND rule_code = 'REAL_CONV_HSG';

    INSERT INTO optimization_config (
        config_code, version_no, criteria_weights_json, time_limit_seconds, confirmed_by, confirmed_at
    ) VALUES (
        'REAL_FIVE_STAGE_CFG', 1,
        '{"contract_version":1,"demo_only":true,"objective_order":["Z","L1","M","experience","change"],"coverage_mode":"COMPONENTS","load_basis":"T-B","lock_policy":"KEEP_LOCKED","unassigned_policy":"DRAFT_ONLY","non_solver_budget_seconds":8,"stage_budgets":[{"name":"Z","seconds":6},{"name":"L1","seconds":8},{"name":"M","seconds":6},{"name":"experience","seconds":6},{"name":"change","seconds":4}],"experience":{"beta":1,"as_of_date":"2027-01-01","unknown_policy":"BLOCK","grade_weights":{"9":3,"12":3,"other":1},"penalty_bands":[{"min_years":0,"penalty":6},{"min_years":1,"penalty":4},{"min_years":3,"penalty":2},{"min_years":5,"penalty":0}]},"workload_policy":{"eligible_position_codes":["TEACHER"],"rule_evaluator":"ILLUSTRATIVE_MVP_V1"},"hard_limits":{"basis":"T","max_total_weekly":25,"source":"real:cap-25","not_a_legal_threshold":true}}'::jsonb,
        45, v_actor_id, now()
    ) ON CONFLICT (config_code, version_no) DO NOTHING;
    SELECT id INTO STRICT v_cfg_real FROM optimization_config WHERE config_code = 'REAL_FIVE_STAGE_CFG' AND version_no = 1;

    -- 6. Classes: 9 classes in 2026-2027 (HK2) and 9 classes in 2027-2028 (HK1)
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g10, '10A1', 'ACTIVE') RETURNING id INTO v_c10a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g10, '10A2', 'ACTIVE') RETURNING id INTO v_c10a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g10, '10A3', 'ACTIVE') RETURNING id INTO v_c10a3;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g11, '11A1', 'ACTIVE') RETURNING id INTO v_c11a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g11, '11A2', 'ACTIVE') RETURNING id INTO v_c11a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g11, '11A3', 'ACTIVE') RETURNING id INTO v_c11a3;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g12, '12A1', 'ACTIVE') RETURNING id INTO v_c12a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g12, '12A2', 'ACTIVE') RETURNING id INTO v_c12a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2627, v_g12, '12A3', 'ACTIVE') RETURNING id INTO v_c12a3;

    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g10, '10A1', 'ACTIVE') RETURNING id INTO v_s10a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g10, '10A2', 'ACTIVE') RETURNING id INTO v_s10a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g10, '10A3', 'ACTIVE') RETURNING id INTO v_s10a3;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g11, '11A1', 'ACTIVE') RETURNING id INTO v_s11a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g11, '11A2', 'ACTIVE') RETURNING id INTO v_s11a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g11, '11A3', 'ACTIVE') RETURNING id INTO v_s11a3;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g12, '12A1', 'ACTIVE') RETURNING id INTO v_s12a1;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g12, '12A2', 'ACTIVE') RETURNING id INTO v_s12a2;
    INSERT INTO school_class (academic_year_id, grade_id, class_code, status) VALUES (v_year_2728, v_g12, '12A3', 'ACTIVE') RETURNING id INTO v_s12a3;

    -- 7. Create 9 Realistic Teachers (clean human names so UI matrix cards display properly)
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_TOAN_01', 'Lê Hoàng Nam')    RETURNING id INTO v_t_toan1;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_TOAN_02', 'Phạm Thị Lan')    RETURNING id INTO v_t_toan2;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_TOAN_03', 'Võ Quốc Bảo')     RETURNING id INTO v_t_toan3;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_TOAN_04', 'Đỗ Ngọc Mai')     RETURNING id INTO v_t_toan4;

    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_LY_01',   'Nguyễn Văn Hùng') RETURNING id INTO v_t_ly1;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_LY_02',   'Trần Mỹ Linh')    RETURNING id INTO v_t_ly2;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_LY_03',   'Bùi Thanh Tùng')  RETURNING id INTO v_t_ly3;

    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_HOA_01',  'Hoàng Minh Châu') RETURNING id INTO v_t_hoa1;
    INSERT INTO teacher (school_id, teacher_code, full_name) VALUES (v_school_id, 'GV_HOA_02',  'Đặng Thu Thảo')   RETURNING id INTO v_t_hoa2;

    -- 7a. Qualifications (valid 2027-01-01 .. 2028-12-31 for all 11 teachers in school)
    INSERT INTO teaching_qualification (teacher_id, subject_id, education_level_id, verification_status, verified_by, verified_at, evidence_ref, valid_from, valid_to) VALUES
        (v_t_u01,   v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:u01',   DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_u02,   v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:u02',   DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_toan1, v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:toan1', DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_toan2, v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:toan2', DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_toan3, v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:toan3', DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_toan4, v_subj_toan, v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:toan4', DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_ly1,   v_subj_ly,   v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:ly1',   DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_ly2,   v_subj_ly,   v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:ly2',   DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_ly3,   v_subj_ly,   v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:ly3',   DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_hoa1,  v_subj_hoa,  v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:hoa1',  DATE '2027-01-01', DATE '2028-12-31'),
        (v_t_hoa2,  v_subj_hoa,  v_level_id, 'VERIFIED', v_actor_id, now(), 'real:qual:hoa2',  DATE '2027-01-01', DATE '2028-12-31');

    -- 7b. Experience records as_of_date = 2027-01-01 across Grades 10, 11, 12
    INSERT INTO teaching_experience (teacher_id, subject_id, grade_id, recorded_by, experience_status, years_of_experience, as_of_date, evidence_ref, verified_by, verified_at) VALUES
        -- Original GV_U01 & GV_U02 (INACTIVE in HK2 & 27-28, still record cleanly)
        (v_t_u01, v_subj_toan, v_g10, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2027-01-01', 'real:exp:u1:10', v_actor_id, now()),
        (v_t_u01, v_subj_toan, v_g11, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2027-01-01', 'real:exp:u1:11', v_actor_id, now()),
        (v_t_u01, v_subj_toan, v_g12, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2027-01-01', 'real:exp:u1:12', v_actor_id, now()),
        (v_t_u02, v_subj_toan, v_g10, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:u2:10', v_actor_id, now()),
        (v_t_u02, v_subj_toan, v_g11, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:u2:11', v_actor_id, now()),
        (v_t_u02, v_subj_toan, v_g12, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:u2:12', v_actor_id, now()),
        -- Math teachers
        (v_t_toan1, v_subj_toan, v_g10, v_actor_id, 'HAS_EXPERIENCE', 5, DATE '2027-01-01', 'real:exp:t1:10', v_actor_id, now()),
        (v_t_toan1, v_subj_toan, v_g11, v_actor_id, 'HAS_EXPERIENCE', 6, DATE '2027-01-01', 'real:exp:t1:11', v_actor_id, now()),
        (v_t_toan1, v_subj_toan, v_g12, v_actor_id, 'HAS_EXPERIENCE', 8, DATE '2027-01-01', 'real:exp:t1:12', v_actor_id, now()),
        (v_t_toan2, v_subj_toan, v_g10, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2027-01-01', 'real:exp:t2:10', v_actor_id, now()),
        (v_t_toan2, v_subj_toan, v_g11, v_actor_id, 'HAS_EXPERIENCE', 5, DATE '2027-01-01', 'real:exp:t2:11', v_actor_id, now()),
        (v_t_toan2, v_subj_toan, v_g12, v_actor_id, 'HAS_EXPERIENCE', 5, DATE '2027-01-01', 'real:exp:t2:12', v_actor_id, now()),
        (v_t_toan3, v_subj_toan, v_g10, v_actor_id, 'HAS_EXPERIENCE', 2, DATE '2027-01-01', 'real:exp:t3:10', v_actor_id, now()),
        (v_t_toan3, v_subj_toan, v_g11, v_actor_id, 'HAS_EXPERIENCE', 2, DATE '2027-01-01', 'real:exp:t3:11', v_actor_id, now()),
        (v_t_toan3, v_subj_toan, v_g12, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:t3:12', v_actor_id, now()),
        (v_t_toan4, v_subj_toan, v_g10, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:t4:10', v_actor_id, now()),
        (v_t_toan4, v_subj_toan, v_g11, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:t4:11', v_actor_id, now()),
        (v_t_toan4, v_subj_toan, v_g12, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:t4:12', v_actor_id, now()),
        -- Physics teachers
        (v_t_ly1,   v_subj_ly,   v_g10, v_actor_id, 'HAS_EXPERIENCE', 3, DATE '2027-01-01', 'real:exp:l1:10', v_actor_id, now()),
        (v_t_ly1,   v_subj_ly,   v_g11, v_actor_id, 'HAS_EXPERIENCE', 4, DATE '2027-01-01', 'real:exp:l1:11', v_actor_id, now()),
        (v_t_ly1,   v_subj_ly,   v_g12, v_actor_id, 'HAS_EXPERIENCE', 6, DATE '2027-01-01', 'real:exp:l1:12', v_actor_id, now()),
        (v_t_ly2,   v_subj_ly,   v_g10, v_actor_id, 'HAS_EXPERIENCE', 1, DATE '2027-01-01', 'real:exp:l2:10', v_actor_id, now()),
        (v_t_ly2,   v_subj_ly,   v_g11, v_actor_id, 'HAS_EXPERIENCE', 1, DATE '2027-01-01', 'real:exp:l2:11', v_actor_id, now()),
        (v_t_ly2,   v_subj_ly,   v_g12, v_actor_id, 'NO_EXPERIENCE',  0, DATE '2027-01-01', 'real:exp:l2:12', v_actor_id, now()),
        -- Chemistry teacher
        (v_t_hoa1,  v_subj_hoa,  v_g10, v_actor_id, 'HAS_EXPERIENCE', 6, DATE '2027-01-01', 'real:exp:h1:10', v_actor_id, now()),
        (v_t_hoa1,  v_subj_hoa,  v_g11, v_actor_id, 'HAS_EXPERIENCE', 6, DATE '2027-01-01', 'real:exp:h1:11', v_actor_id, now()),
        (v_t_hoa1,  v_subj_hoa,  v_g12, v_actor_id, 'HAS_EXPERIENCE', 6, DATE '2027-01-01', 'real:exp:h1:12', v_actor_id, now());

    -- =========================================================================
    -- SEMESTER HK2 2026-2027: REAL_MULTI_BALANCED
    -- =========================================================================
    INSERT INTO calculation_period (semester_id, period_code, starts_on, ends_on, planned_teaching_weeks, actual_teaching_weeks)
    VALUES (v_sem_hk2, 'HK2_2627_WHOLE', DATE '2027-01-01', DATE '2027-05-31', 17, NULL)
    RETURNING id INTO v_per_hk2;

    INSERT INTO school_context (semester_id, institution_type, class_counts_json, staffed_positions_json, verification_status, evidence_ref)
    VALUES (v_sem_hk2, 'THPT', '{"grade_10":3,"grade_11":3,"grade_12":3}'::jsonb, '{"teacher_count":9}'::jsonb, 'VERIFIED', 'real:ctx:hk2');

    -- Employments for ALL 11 teachers in HK2 (GV_U01/GV_U02/GV_HOA_02 = INACTIVE/ON_LEAVE so only Math 4 + Physics 2 teach)
    INSERT INTO teacher_employment (teacher_id, department_id, semester_id, employment_status, position_code, valid_from, valid_to) VALUES
        (v_t_u01,   v_dept_toan, v_sem_hk2, 'INACTIVE', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_u02,   v_dept_toan, v_sem_hk2, 'INACTIVE', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_toan1, v_dept_toan, v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_toan2, v_dept_toan, v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_toan3, v_dept_toan, v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_toan4, v_dept_toan, v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_ly1,   v_dept_ly,   v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_ly2,   v_dept_ly,   v_sem_hk2, 'TEACHING', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_ly3,   v_dept_ly,   v_sem_hk2, 'ON_LEAVE', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_hoa1,  v_dept_hoa,  v_sem_hk2, 'INACTIVE', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31'),
        (v_t_hoa2,  v_dept_hoa,  v_sem_hk2, 'ON_LEAVE', 'TEACHER', DATE '2027-01-01', DATE '2027-05-31');

    -- Workload basis B = 17 for all 11 teachers in HK2
    INSERT INTO teacher_workload_basis (
        teacher_id, semester_id, education_level_id, position_code, base_periods_per_week, unit,
        valid_from, valid_to, profile_ref, rule_definition_id, verification_status, verified_by, verified_at
    )
    SELECT t_id, v_sem_hk2, v_level_id, 'TEACHER', 17, 'PERIOD_PER_WEEK', DATE '2027-01-01', DATE '2027-05-31',
           'real:basis:hk2:' || t_id, v_rule_base, 'VERIFIED', v_actor_id, now()
    FROM unnest(ARRAY[v_t_u01, v_t_u02, v_t_toan1, v_t_toan2, v_t_toan3, v_t_toan4, v_t_ly1, v_t_ly2, v_t_ly3, v_t_hoa1, v_t_hoa2]) AS t_id;

    -- Duties (R) & Converted Activities (C) in HK2
    INSERT INTO teacher_duty (
        teacher_id, semester_id, rule_definition_id, duty_type, class_id, scope_description,
        valid_from, valid_to, reduction_value, verification_status, payment_status, evidence_ref, verified_by
    ) VALUES (
        v_t_toan1, v_sem_hk2, v_rule_homeroom, 'HOMEROOM', v_c12a1, 'Chủ nhiệm lớp 12A1 (R=4)',
        DATE '2027-01-01', DATE '2027-05-31', 4, 'VERIFIED', 'REDUCED_IN_QUOTA', 'real:duty:hk2:toan1', v_actor_id
    ) RETURNING id INTO v_duty_toan1_hk2;

    INSERT INTO teacher_duty (
        teacher_id, semester_id, rule_definition_id, duty_type, class_id, scope_description,
        valid_from, valid_to, reduction_value, verification_status, payment_status, evidence_ref, verified_by
    ) VALUES (
        v_t_ly1, v_sem_hk2, v_rule_head, 'DEPARTMENT_HEAD', NULL, 'Tổ trưởng Tổ Vật lý (R=3)',
        DATE '2027-01-01', DATE '2027-05-31', 3, 'VERIFIED', 'REDUCED_IN_QUOTA', 'real:duty:hk2:ly1', v_actor_id
    ) RETURNING id INTO v_duty_ly1_hk2;

    INSERT INTO converted_activity (
        teacher_id, calculation_period_id, rule_definition_id, activity_type, quantity, original_unit,
        approved_factor, converted_periods, include_in_workload, payment_status, verification_status, evidence_ref, approved_by
    ) VALUES (
        v_t_toan2, v_per_hk2, v_rule_hsg, 'EXCELLENT_STUDENT_COACHING', 2, 'PERIOD_PER_WEEK',
        1.5, 3.0, TRUE, 'INCLUDED_IN_WORKLOAD', 'VERIFIED', 'real:conv:hk2:toan2', v_actor_id
    ) RETURNING id INTO v_conv_toan2_hk2;

    INSERT INTO converted_activity (
        teacher_id, calculation_period_id, rule_definition_id, activity_type, quantity, original_unit,
        approved_factor, converted_periods, include_in_workload, payment_status, verification_status, evidence_ref, approved_by
    ) VALUES (
        v_t_ly2, v_per_hk2, v_rule_hsg, 'EXCELLENT_STUDENT_COACHING', 1, 'PERIOD_PER_WEEK',
        1.5, 1.5, TRUE, 'INCLUDED_IN_WORKLOAD', 'VERIFIED', 'real:conv:hk2:ly2', v_actor_id
    ) RETURNING id INTO v_conv_ly2_hk2;

    -- Round REAL_MULTI_BALANCED
    INSERT INTO assignment_round (semester_id, round_code, status, scope_confirmed_by, scope_confirmed_at)
    VALUES (v_sem_hk2, 'REAL_MULTI_BALANCED', 'PREPARING', v_actor_id, now())
    RETURNING id INTO v_rd_bal;

    FOREACH v_grade_id IN ARRAY ARRAY[v_g10, v_g11, v_g12] LOOP
        IF v_grade_id = v_g10 THEN v_cls_arr := ARRAY[v_c10a1, v_c10a2, v_c10a3];
        ELSIF v_grade_id = v_g11 THEN v_cls_arr := ARRAY[v_c11a1, v_c11a2, v_c11a3];
        ELSE v_cls_arr := ARRAY[v_c12a1, v_c12a2, v_c12a3];
        END IF;

        -- Math Scope
        INSERT INTO round_subject_scope (round_id, grade_id, subject_id, confirmed_by, confirmed_at)
        VALUES (v_rd_bal, v_grade_id, v_subj_toan, v_actor_id, now()) RETURNING id INTO v_sc;

        FOR v_i IN 1..3 LOOP
            v_cls_id := v_cls_arr[v_i];
            INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
            VALUES (v_sc, v_cls_id, 'APPLICABLE', NULL, v_actor_id, v_actor_id, now(), v_actor_id, now()) RETURNING id INTO v_app;

            -- STANDARD 4t
            INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
            VALUES (v_sem_hk2, v_cls_id, v_subj_toan, 4, 'ACTIVE', v_actor_id, 'STANDARD', DATE '2027-01-01', DATE '2027-05-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
            INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
            VALUES (v_app, 'STANDARD', DATE '2027-01-01', DATE '2027-05-31', v_d, v_actor_id, now());
            v_bal_demands := array_append(v_bal_demands, v_d);

            IF v_grade_id = v_g12 THEN
                -- Grade 12 ENRICHMENT 2t
                INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
                VALUES (v_sem_hk2, v_cls_id, v_subj_toan, 2, 'ACTIVE', v_actor_id, 'ENRICHMENT', DATE '2027-01-01', DATE '2027-05-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
                INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
                VALUES (v_app, 'ENRICHMENT', DATE '2027-01-01', DATE '2027-05-31', v_d, v_actor_id, now());
                v_bal_demands := array_append(v_bal_demands, v_d);
            ELSIF v_i = 1 THEN
                -- 10A1 & 11A1 SPECIALIZED_TOPIC 1.5t (decimal periods!)
                INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
                VALUES (v_sem_hk2, v_cls_id, v_subj_toan, 1.5, 'ACTIVE', v_actor_id, 'SPECIALIZED_TOPIC', DATE '2027-01-01', DATE '2027-05-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
                INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
                VALUES (v_app, 'SPECIALIZED_TOPIC', DATE '2027-01-01', DATE '2027-05-31', v_d, v_actor_id, now());
                v_bal_demands := array_append(v_bal_demands, v_d);
            END IF;
        END LOOP;

        IF v_grade_id = v_g10 THEN
            INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
            SELECT v_sc, sc_u.id, 'NOT_APPLICABLE', 'Lớp thuộc đợt smoke FE09_RD01', v_actor_id, v_actor_id, now(), v_actor_id, now()
            FROM school_class sc_u WHERE sc_u.academic_year_id = v_year_2627 AND sc_u.class_code IN ('10A1-U', '10A2-U');
        END IF;

        -- Physics Scope (A1, A2 APPLICABLE; A3 NOT_APPLICABLE)
        INSERT INTO round_subject_scope (round_id, grade_id, subject_id, confirmed_by, confirmed_at)
        VALUES (v_rd_bal, v_grade_id, v_subj_ly, v_actor_id, now()) RETURNING id INTO v_sc;

        FOR v_i IN 1..3 LOOP
            v_cls_id := v_cls_arr[v_i];
            IF v_i <= 2 THEN
                INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
                VALUES (v_sc, v_cls_id, 'APPLICABLE', NULL, v_actor_id, v_actor_id, now(), v_actor_id, now()) RETURNING id INTO v_app;

                INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
                VALUES (v_sem_hk2, v_cls_id, v_subj_ly, 3, 'ACTIVE', v_actor_id, 'STANDARD', DATE '2027-01-01', DATE '2027-05-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
                INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
                VALUES (v_app, 'STANDARD', DATE '2027-01-01', DATE '2027-05-31', v_d, v_actor_id, now());
                v_bal_demands := array_append(v_bal_demands, v_d);

                IF v_grade_id = v_g12 THEN
                    INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
                    VALUES (v_sem_hk2, v_cls_id, v_subj_ly, 1.5, 'ACTIVE', v_actor_id, 'SPECIALIZED_TOPIC', DATE '2027-01-01', DATE '2027-05-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
                    INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
                    VALUES (v_app, 'SPECIALIZED_TOPIC', DATE '2027-01-01', DATE '2027-05-31', v_d, v_actor_id, now());
                    v_bal_demands := array_append(v_bal_demands, v_d);
                END IF;
            ELSE
                INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
                VALUES (v_sc, v_cls_id, 'NOT_APPLICABLE', 'Lớp tổ hợp Xã hội không học Vật lý', v_actor_id, v_actor_id, now(), v_actor_id, now());
            END IF;
        END LOOP;

        IF v_grade_id = v_g10 THEN
            INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
            SELECT v_sc, sc_u.id, 'NOT_APPLICABLE', 'Lớp thuộc đợt smoke FE09_RD01', v_actor_id, v_actor_id, now(), v_actor_id, now()
            FROM school_class sc_u WHERE sc_u.academic_year_id = v_year_2627 AND sc_u.class_code IN ('10A1-U', '10A2-U');
        END IF;
    END LOOP;

    -- Confirmed Workload Inventory for ALL 11 teachers in HK2 (REAL_MULTI_BALANCED)
    FOREACH v_t IN ARRAY ARRAY[v_t_u01, v_t_u02, v_t_toan1, v_t_toan2, v_t_toan3, v_t_toan4, v_t_ly1, v_t_ly2, v_t_ly3, v_t_hoa1, v_t_hoa2] LOOP
        v_f_val := CASE WHEN v_t = v_t_toan2 THEN 2.0 ELSE 0.0 END; -- GV_TOAN_02 has F=2 outside-scope periods!
        v_red_json := CASE
            WHEN v_t = v_t_toan1 THEN jsonb_build_array(jsonb_build_object('source_table', 'teacher_duty', 'source_id', v_duty_toan1_hk2, 'item_key', 'red:toan1:cn12a1'))
            WHEN v_t = v_t_ly1   THEN jsonb_build_array(jsonb_build_object('source_table', 'teacher_duty', 'source_id', v_duty_ly1_hk2,   'item_key', 'red:ly1:head'))
            ELSE '[]'::jsonb
        END;
        v_conv_json := CASE
            WHEN v_t = v_t_toan2 THEN jsonb_build_array(jsonb_build_object('source_table', 'converted_activity', 'source_id', v_conv_toan2_hk2, 'item_key', 'conv:toan2:hsg'))
            WHEN v_t = v_t_ly2   THEN jsonb_build_array(jsonb_build_object('source_table', 'converted_activity', 'source_id', v_conv_ly2_hk2,   'item_key', 'conv:ly2:hsg'))
            ELSE '[]'::jsonb
        END;

        INSERT INTO teacher_period_workload (
            teacher_id, calculation_period_id, record_type, teaching_periods, converted_periods,
            target_periods, overtime_periods, verification_status, evidence_ref,
            input_confirmation_json, input_confirmed_by, input_confirmed_at
        ) VALUES (
            v_t, v_per_hk2, 'OUTSIDE_SCOPE_WEEKLY', v_f_val, NULL, NULL, NULL, 'VERIFIED',
            'real:outside:hk2:' || v_t,
            jsonb_build_object(
                'contract_version', 1,
                'round_id', v_rd_bal,
                'in_scope_demand_ids', to_jsonb(v_bal_demands),
                'outside_demand_ids', '[]'::jsonb,
                'reduction_items', v_red_json,
                'conversion_items', v_conv_json,
                'evidence_ref', 'real:inv:hk2:' || v_t
            ),
            v_actor_id, now()
        );
    END LOOP;

    -- =========================================================================
    -- SEMESTER HK1 2027-2028: REAL_SHORTAGE_CAP (Chemistry 9 classes x 3t = 27t vs 1 teacher cap 21t -> Z=2!)
    -- =========================================================================
    INSERT INTO calculation_period (semester_id, period_code, starts_on, ends_on, planned_teaching_weeks, actual_teaching_weeks)
    VALUES (v_sem_2728, 'HK1_2728_WHOLE', DATE '2027-08-01', DATE '2027-12-31', 18, NULL)
    RETURNING id INTO v_per_2728;

    INSERT INTO school_context (semester_id, institution_type, class_counts_json, staffed_positions_json, verification_status, evidence_ref)
    VALUES (v_sem_2728, 'THPT', '{"grade_10":3,"grade_11":3,"grade_12":3}'::jsonb, '{"teacher_count":2}'::jsonb, 'VERIFIED', 'real:ctx:2728');

    -- Only GV_HOA_01 TEACHING; GV_HOA_02 ON_LEAVE; others INACTIVE for this Chemistry shortage scenario
    INSERT INTO teacher_employment (teacher_id, department_id, semester_id, employment_status, position_code, valid_from, valid_to) VALUES
        (v_t_u01,   v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_u02,   v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_toan1, v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_toan2, v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_toan3, v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_toan4, v_dept_toan, v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_ly1,   v_dept_ly,   v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_ly2,   v_dept_ly,   v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_ly3,   v_dept_ly,   v_sem_2728, 'INACTIVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_hoa1,  v_dept_hoa,  v_sem_2728, 'TEACHING', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31'),
        (v_t_hoa2,  v_dept_hoa,  v_sem_2728, 'ON_LEAVE', 'TEACHER', DATE '2027-08-01', DATE '2027-12-31');

    INSERT INTO teacher_workload_basis (
        teacher_id, semester_id, education_level_id, position_code, base_periods_per_week, unit,
        valid_from, valid_to, profile_ref, rule_definition_id, verification_status, verified_by, verified_at
    )
    SELECT t_id, v_sem_2728, v_level_id, 'TEACHER', 17, 'PERIOD_PER_WEEK', DATE '2027-08-01', DATE '2027-12-31',
           'real:basis:2728:' || t_id, v_rule_base, 'VERIFIED', v_actor_id, now()
    FROM unnest(ARRAY[v_t_u01, v_t_u02, v_t_toan1, v_t_toan2, v_t_toan3, v_t_toan4, v_t_ly1, v_t_ly2, v_t_ly3, v_t_hoa1, v_t_hoa2]) AS t_id;

    -- GV_HOA_01 is Homeroom of 11A1 (R=4), cap T<=25 -> max A=21 (7 classes x 3t = 21t; 2 classes = 6t unassigned!)
    INSERT INTO teacher_duty (
        teacher_id, semester_id, rule_definition_id, duty_type, class_id, scope_description,
        valid_from, valid_to, reduction_value, verification_status, payment_status, evidence_ref, verified_by
    ) VALUES (
        v_t_hoa1, v_sem_2728, v_rule_homeroom, 'HOMEROOM', v_s11a1, 'Chủ nhiệm lớp 11A1 (R=4, trần T<=25 -> tối đa A=21t)',
        DATE '2027-08-01', DATE '2027-12-31', 4, 'VERIFIED', 'REDUCED_IN_QUOTA', 'real:duty:2728:hoa1', v_actor_id
    ) RETURNING id INTO v_duty_hoa1_2728;

    INSERT INTO assignment_round (semester_id, round_code, status, scope_confirmed_by, scope_confirmed_at)
    VALUES (v_sem_2728, 'REAL_SHORTAGE_CAP', 'PREPARING', v_actor_id, now())
    RETURNING id INTO v_rd_short;

    FOREACH v_grade_id IN ARRAY ARRAY[v_g10, v_g11, v_g12] LOOP
        IF v_grade_id = v_g10 THEN v_cls_arr := ARRAY[v_s10a1, v_s10a2, v_s10a3];
        ELSIF v_grade_id = v_g11 THEN v_cls_arr := ARRAY[v_s11a1, v_s11a2, v_s11a3];
        ELSE v_cls_arr := ARRAY[v_s12a1, v_s12a2, v_s12a3];
        END IF;

        INSERT INTO round_subject_scope (round_id, grade_id, subject_id, confirmed_by, confirmed_at)
        VALUES (v_rd_short, v_grade_id, v_subj_hoa, v_actor_id, now()) RETURNING id INTO v_sc;

        FOR v_i IN 1..3 LOOP
            v_cls_id := v_cls_arr[v_i];
            INSERT INTO class_subject_applicability (scope_id, class_id, status, reason, updated_by, confirmed_by, confirmed_at, components_confirmed_by, components_confirmed_at)
            VALUES (v_sc, v_cls_id, 'APPLICABLE', NULL, v_actor_id, v_actor_id, now(), v_actor_id, now()) RETURNING id INTO v_app;

            INSERT INTO teaching_demand (semester_id, class_id, subject_id, periods_per_week, status, updated_by, demand_type, valid_from, valid_to, unit)
            VALUES (v_sem_2728, v_cls_id, v_subj_hoa, 3, 'ACTIVE', v_actor_id, 'STANDARD', DATE '2027-08-01', DATE '2027-12-31', 'PERIOD_PER_WEEK') RETURNING id INTO v_d;
            INSERT INTO required_demand_component (applicability_id, demand_type, valid_from, valid_to, demand_id, confirmed_by, confirmed_at)
            VALUES (v_app, 'STANDARD', DATE '2027-08-01', DATE '2027-12-31', v_d, v_actor_id, now());
            v_short_demands := array_append(v_short_demands, v_d);
        END LOOP;
    END LOOP;

    -- Confirmed Workload Inventory for ALL 11 teachers in HK1 2027-2028 (REAL_SHORTAGE_CAP)
    FOREACH v_t IN ARRAY ARRAY[v_t_u01, v_t_u02, v_t_toan1, v_t_toan2, v_t_toan3, v_t_toan4, v_t_ly1, v_t_ly2, v_t_ly3, v_t_hoa1, v_t_hoa2] LOOP
        v_red_json := CASE
            WHEN v_t = v_t_hoa1 THEN jsonb_build_array(jsonb_build_object('source_table', 'teacher_duty', 'source_id', v_duty_hoa1_2728, 'item_key', 'red:hoa1:cn11a1'))
            ELSE '[]'::jsonb
        END;

        INSERT INTO teacher_period_workload (
            teacher_id, calculation_period_id, record_type, teaching_periods, converted_periods,
            target_periods, overtime_periods, verification_status, evidence_ref,
            input_confirmation_json, input_confirmed_by, input_confirmed_at
        ) VALUES (
            v_t, v_per_2728, 'OUTSIDE_SCOPE_WEEKLY', 0, NULL, NULL, NULL, 'VERIFIED',
            'real:outside:2728:' || v_t,
            jsonb_build_object(
                'contract_version', 1,
                'round_id', v_rd_short,
                'in_scope_demand_ids', to_jsonb(v_short_demands),
                'outside_demand_ids', '[]'::jsonb,
                'reduction_items', v_red_json,
                'conversion_items', '[]'::jsonb,
                'evidence_ref', 'real:inv:2728:' || v_t
            ),
            v_actor_id, now()
        );
    END LOOP;

    -- Confirm component sets AFTER inserting all required_demand_component rows
    UPDATE class_subject_applicability csa
    SET components_confirmed_by = v_actor_id,
        components_confirmed_at = now()
    FROM round_subject_scope sc
    WHERE csa.scope_id = sc.id
      AND sc.round_id IN (v_rd_bal, v_rd_short);
END $real_seed$;

COMMIT;

SELECT r.round_code, r.id AS round_id, y.year_code, se.semester_no,
       (SELECT count(*) FROM round_subject_scope sc WHERE sc.round_id = r.id) AS scopes,
       (SELECT count(*) FROM teaching_demand d WHERE d.semester_id = se.id) AS demands
FROM assignment_round r
JOIN semester se ON se.id = r.semester_id
JOIN academic_year y ON y.id = se.academic_year_id
JOIN school s ON s.id = y.school_id
WHERE s.school_code = 'FE09_UNIFORM_V1'
ORDER BY r.id;
