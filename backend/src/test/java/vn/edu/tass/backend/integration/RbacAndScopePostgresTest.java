package vn.edu.tass.backend.integration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import vn.edu.tass.backend.solver.SolverRunCoordinator;

/** Opt-in PostgreSQL verification for Stage 4 RBAC matrix, school_id isolation, manager_scope, and DTO-01 actor stamping. */
@EnabledIfSystemProperty(named = "plan.integration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
class RbacAndScopePostgresTest {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String url = System.getProperty("plan.test.url");
        if (url == null || url.isBlank()) {
            throw new IllegalStateException("plan.test.url must name a disposable PostgreSQL database");
        }
        properties.add("spring.datasource.url", () -> url);
        properties.add("spring.datasource.username", () -> System.getProperty("plan.test.user", "tass"));
        properties.add("spring.datasource.password", () -> System.getProperty("plan.test.password", ""));
        properties.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "none");
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder passwordEncoder;
    @MockitoBean SolverRunCoordinator solverRunCoordinator;

    private record ClientSession(MockHttpSession session, Cookie xsrfCookie, String xsrfToken) {}

    private long createAccount(long schoolId, Long teacherId, String loginName, String rawPassword, List<String> roles) {
        String hash = passwordEncoder.encode(rawPassword);
        Long userId = jdbc.queryForObject("""
            INSERT INTO user_account(school_id, teacher_id, login_name, email, email_linked_at, display_name, credential_hash, status)
            VALUES (?, ?, ?, NULL, NULL, ?, ?, 'ACTIVE')
            RETURNING id
            """, Long.class, schoolId, teacherId, loginName, "User " + loginName, hash);
        assertNotNull(userId);
        for (String roleCode : roles) {
            jdbc.update("""
                INSERT INTO user_role(user_id, role_id)
                SELECT ?, id FROM role WHERE role_code = ?
                """, userId, roleCode);
        }
        return userId;
    }

    private ClientSession login(String loginName, String password) throws Exception {
        MvcResult csrfRes = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        Cookie xsrfCookie = csrfRes.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(xsrfCookie);
        MvcResult loginRes = mvc.perform(post("/api/auth/login")
                .cookie(xsrfCookie)
                .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", loginName, "password", password))))
            .andExpect(status().isOk())
            .andReturn();
        MockHttpSession session = (MockHttpSession) loginRes.getRequest().getSession(false);
        assertNotNull(session);
        Cookie rotated = loginRes.getResponse().getCookie("XSRF-TOKEN");
        Cookie active = rotated != null ? rotated : xsrfCookie;
        return new ClientSession(session, active, active.getValue());
    }

    @Test
    void rbacMatrixSchoolIsolationManagerScopeAndServerActorStamping() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String pass = "RbacPass!123";

        // Seed school 2 fixtures + isolated school 1 fixtures
        Long school2 = jdbc.queryForObject(
            "INSERT INTO school(school_code, name, status) VALUES (?, ?, 'ACTIVE') RETURNING id",
            Long.class, "RBAC-S2-" + suffix, "School Two " + suffix
        );
        assertNotNull(school2);
        Long school2Teacher = jdbc.queryForObject(
            "INSERT INTO teacher(school_id, teacher_code, full_name) VALUES (?, ?, ?) RETURNING id",
            Long.class, school2, "T2-" + suffix, "School2 Teacher " + suffix
        );
        Long school2Year = jdbc.queryForObject(
            "INSERT INTO academic_year(school_id, year_code, starts_on, ends_on) VALUES (?, '2026-2027', '2026-08-01', '2027-07-31') RETURNING id",
            Long.class, school2
        );
        Long school2Semester = jdbc.queryForObject(
            "INSERT INTO semester(academic_year_id, semester_no, starts_on, ends_on) VALUES (?, 1, '2026-08-01', '2026-12-31') RETURNING id",
            Long.class, school2Year
        );
        Long school2Round = jdbc.queryForObject(
            "INSERT INTO assignment_round(semester_id, round_code, status) VALUES (?, ?, 'PREPARING') RETURNING id",
            Long.class, school2Semester, "S2-RND-" + suffix
        );

        Long ownTeacherId = jdbc.queryForObject(
            "INSERT INTO teacher(school_id, teacher_code, full_name) VALUES (1, ?, ?) RETURNING id",
            Long.class, "T1A-" + suffix, "Teacher Own " + suffix
        );
        Long otherSameSchoolTeacherId = jdbc.queryForObject(
            "INSERT INTO teacher(school_id, teacher_code, full_name) VALUES (1, ?, ?) RETURNING id",
            Long.class, "T1B-" + suffix, "Teacher OtherSame " + suffix
        );
        Long classGrade1Id = jdbc.queryForObject(
            "INSERT INTO school_class(academic_year_id, grade_id, class_code, status) VALUES (1, 1, ?, 'ACTIVE') RETURNING id",
            Long.class, "10RB-" + suffix
        );
        Long classGrade2Id = jdbc.queryForObject(
            "INSERT INTO school_class(academic_year_id, grade_id, class_code, status) VALUES (1, 2, ?, 'ACTIVE') RETURNING id",
            Long.class, "08RB-" + suffix
        );
        assertNotNull(school2Teacher);
        assertNotNull(school2Round);
        assertNotNull(ownTeacherId);
        assertNotNull(otherSameSchoolTeacherId);
        assertNotNull(classGrade1Id);
        assertNotNull(classGrade2Id);

        createAccount(1L, null, "rbac.adm1." + suffix, pass, List.of("ADMINISTRATOR"));
        long manager1Id = createAccount(1L, null, "rbac.mgr1." + suffix, pass, List.of("ACADEMIC_MANAGER"));
        // Restrict manager1 strictly to grade 1 in AY 1
        jdbc.update("""
            INSERT INTO manager_scope(user_id, grade_id, academic_year_id, valid_from, valid_to)
            VALUES (?, 1, 1, '2026-08-01', '2027-07-31')
            """, manager1Id);
        createAccount(1L, ownTeacherId, "rbac.tch1." + suffix, pass, List.of("TEACHER"));
        createAccount(school2, null, "rbac.adm2." + suffix, pass, List.of("ADMINISTRATOR"));

        ClientSession admin1 = login("rbac.adm1." + suffix, pass);
        ClientSession manager1 = login("rbac.mgr1." + suffix, pass);
        ClientSession teacher1 = login("rbac.tch1." + suffix, pass);
        ClientSession admin2 = login("rbac.adm2." + suffix, pass);

        // 1. 15-resource catalog/teacher matrix
        mvc.perform(get("/api/teachers").session(admin1.session())).andExpect(status().isOk());
        mvc.perform(get("/api/teachers").session(manager1.session())).andExpect(status().isOk());
        mvc.perform(get("/api/teachers").session(teacher1.session())).andExpect(status().isForbidden());
        mvc.perform(get("/api/subjects").session(teacher1.session())).andExpect(status().isForbidden());

        MvcResult createdDeptRes = mvc.perform(post("/api/departments")
                .session(admin1.session())
                .cookie(admin1.xsrfCookie())
                .header("X-XSRF-TOKEN", admin1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "school_id", 1,
                    "department_code", "DEP-" + suffix,
                    "name", "Dept " + suffix,
                    "valid_from", "2026-08-01"
                ))))
            .andExpect(status().isCreated())
            .andReturn();
        long dept1Id = json.readTree(createdDeptRes.getResponse().getContentAsString()).path("id").asLong();

        mvc.perform(post("/api/departments")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "school_id", 1,
                    "department_code", "DEP-M-" + suffix,
                    "name", "Denied",
                    "valid_from", "2026-08-01"
                ))))
            .andExpect(status().isForbidden());
        mvc.perform(delete("/api/departments/{id}", dept1Id)
                .session(teacher1.session())
                .cookie(teacher1.xsrfCookie())
                .header("X-XSRF-TOKEN", teacher1.xsrfToken()))
            .andExpect(status().isForbidden());

        // 2. 5-resource round-prep & demand matrix + manager_scope enforcement
        mvc.perform(post("/api/assignment-rounds")
                .session(admin1.session())
                .cookie(admin1.xsrfCookie())
                .header("X-XSRF-TOKEN", admin1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "semester_id", 1,
                    "round_code", "ADM-DENY-" + suffix,
                    "status", "DRAFT"
                ))))
            .andExpect(status().isForbidden());

        MvcResult roundRes = mvc.perform(post("/api/assignment-rounds")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "semester_id", 1,
                    "round_code", "MGR-RND-" + suffix,
                    "status", "PREPARING"
                ))))
            .andExpect(status().isCreated())
            .andReturn();
        long round1Id = json.readTree(roundRes.getResponse().getContentAsString()).path("id").asLong();

        // Admin can READ round prep but cannot WRITE
        mvc.perform(get("/api/assignment-rounds/{id}", round1Id).session(admin1.session())).andExpect(status().isOk());
        mvc.perform(get("/api/assignment-rounds/{id}", round1Id).session(teacher1.session())).andExpect(status().isForbidden());

        // Manager1 has scope for grade 1 -> allowed; grade 2 -> forbidden
        MvcResult scope1Res = mvc.perform(post("/api/round-subject-scopes")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "round_id", round1Id,
                    "grade_id", 1,
                    "subject_id", 1
                ))))
            .andExpect(status().isCreated())
            .andReturn();
        long scope1Id = json.readTree(scope1Res.getResponse().getContentAsString()).path("id").asLong();

        mvc.perform(post("/api/round-subject-scopes")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "round_id", round1Id,
                    "grade_id", 2,
                    "subject_id", 1
                ))))
            .andExpect(status().isForbidden());

        // TeachingDemand in grade 2 (outside manager_scope) -> 403
        mvc.perform(post("/api/teaching-demands")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "semester_id", 1,
                    "class_id", classGrade2Id,
                    "subject_id", 1,
                    "periods_per_week", 2,
                    "status", "ACTIVE",
                    "demand_type", "STANDARD",
                    "valid_from", "2026-09-01",
                    "valid_to", "2026-12-31",
                    "unit", "PERIOD_PER_WEEK"
                ))))
            .andExpect(status().isForbidden());

        // 3. Teacher profile matrix
        mvc.perform(get("/api/teachers/{id}/profile", ownTeacherId).session(admin1.session()).param("semester_id", "1"))
            .andExpect(status().isOk());
        mvc.perform(get("/api/teachers/{id}/profile", ownTeacherId).session(manager1.session()).param("semester_id", "1"))
            .andExpect(status().isOk());
        mvc.perform(get("/api/teachers/{id}/profile", ownTeacherId).session(teacher1.session()).param("semester_id", "1"))
            .andExpect(status().isOk());
        mvc.perform(get("/api/teachers/{id}/profile", otherSameSchoolTeacherId).session(teacher1.session()).param("semester_id", "1"))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/teachers/{id}/profile", school2Teacher).session(admin1.session()).param("semester_id", "1"))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/semesters").session(teacher1.session()))
            .andExpect(status().isOk());
        mvc.perform(get("/api/academic-years").session(teacher1.session()).param("school_id", "1"))
            .andExpect(status().isOk());
        mvc.perform(get("/api/academic-years").session(teacher1.session()).param("school_id", String.valueOf(school2)))
            .andExpect(status().isForbidden());

        // 4. Plan / Readiness endpoints denied for ADMINISTRATOR and TEACHER
        mvc.perform(get("/api/assignment-rounds/{id}/readiness", round1Id).session(admin1.session()))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/assignment-rounds/{id}/plan", round1Id).session(admin1.session()))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/assignment-rounds/{id}/readiness", round1Id).session(teacher1.session()))
            .andExpect(status().isForbidden());

        // 5. Cross-school IDOR isolation
        mvc.perform(get("/api/schools/{id}", school2).session(admin1.session())).andExpect(status().isForbidden());
        mvc.perform(get("/api/teachers/{id}", school2Teacher).session(admin1.session())).andExpect(status().isForbidden());
        mvc.perform(get("/api/teachers").session(admin1.session()).param("school_id", String.valueOf(school2)))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/assignment-rounds/{id}", school2Round).session(manager1.session()))
            .andExpect(status().isForbidden());
        mvc.perform(delete("/api/teachers/{id}", ownTeacherId)
                .session(admin2.session())
                .cookie(admin2.xsrfCookie())
                .header("X-XSRF-TOKEN", admin2.xsrfToken()))
            .andExpect(status().isForbidden());

        MvcResult s2TeachersRes = mvc.perform(get("/api/teachers").session(admin2.session()).param("limit", "100"))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode s2Teachers = json.readTree(s2TeachersRes.getResponse().getContentAsString());
        assertEquals(1, s2Teachers.size());
        assertEquals(school2Teacher.longValue(), s2Teachers.get(0).path("id").asLong());

        // 6. Server-sourced actor stamping (DTO-01) overrides omitted or spoofed actor IDs
        MvcResult demandRes = mvc.perform(post("/api/teaching-demands")
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.ofEntries(
                    Map.entry("semester_id", 1),
                    Map.entry("class_id", classGrade1Id),
                    Map.entry("subject_id", 1),
                    Map.entry("periods_per_week", 3),
                    Map.entry("status", "ACTIVE"),
                    Map.entry("updated_by", 999999),
                    Map.entry("demand_type", "STANDARD"),
                    Map.entry("valid_from", "2026-09-01"),
                    Map.entry("valid_to", "2026-12-31"),
                    Map.entry("unit", "PERIOD_PER_WEEK")
                ))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.updated_by").value(manager1Id))
            .andReturn();
        assertTrue(json.readTree(demandRes.getResponse().getContentAsString()).path("updated_by").asLong() == manager1Id);

        mvc.perform(put("/api/round-subject-scopes/{id}", scope1Id)
                .session(manager1.session())
                .cookie(manager1.xsrfCookie())
                .header("X-XSRF-TOKEN", manager1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "round_id", round1Id,
                    "grade_id", 1,
                    "subject_id", 1,
                    "confirmed_at", "2026-10-01T09:00:00+07:00"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.confirmed_by").value(manager1Id));

        long admin1Id = jdbc.queryForObject(
            "SELECT id FROM user_account WHERE login_name = ?",
            Long.class, "rbac.adm1." + suffix
        );
        mvc.perform(post("/api/teaching-histories")
                .session(admin1.session())
                .cookie(admin1.xsrfCookie())
                .header("X-XSRF-TOKEN", admin1.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.ofEntries(
                    Map.entry("teacher_id", ownTeacherId),
                    Map.entry("academic_year_id", 1),
                    Map.entry("semester_id", 1),
                    Map.entry("class_id", classGrade1Id),
                    Map.entry("subject_id", 1),
                    Map.entry("taught_from", "2026-09-01"),
                    Map.entry("taught_to", "2026-12-31"),
                    Map.entry("source_kind", "EXTERNAL_RECORD"),
                    Map.entry("evidence_ref", "HR-DTO01"),
                    Map.entry("verification_status", "VERIFIED"),
                    Map.entry("verified_by", 999999),
                    Map.entry("verified_at", "2026-10-01T09:00:00+07:00")
                ))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.recorded_by").value(admin1Id))
            .andExpect(jsonPath("$.verified_by").value(admin1Id));
    }
}
