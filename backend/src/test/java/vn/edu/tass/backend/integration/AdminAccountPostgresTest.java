package vn.edu.tass.backend.integration;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.nullValue;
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

/** Opt-in PostgreSQL verification for Stage 3 Admin Account Management API (/api/admin/accounts). */
@EnabledIfSystemProperty(named = "plan.integration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
class AdminAccountPostgresTest {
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

    private long createAccount(long schoolId, String loginName, String rawPassword, List<String> roles) {
        String hash = passwordEncoder.encode(rawPassword);
        Long userId = jdbc.queryForObject("""
            INSERT INTO user_account(school_id, login_name, email, email_linked_at, display_name, credential_hash, status)
            VALUES (?, ?, NULL, NULL, ?, ?, 'ACTIVE')
            RETURNING id
            """, Long.class, schoolId, loginName, "Display " + loginName, hash);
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
        Cookie activeCookie = rotated != null ? rotated : xsrfCookie;
        return new ClientSession(session, activeCookie, activeCookie.getValue());
    }

    @Test
    void adminAccountCrudRoleScopeStatusAndPasswordResetLifecycle() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String adminPass = "AdminPass!123";
        String userInitPass = "UserInit!123";
        String userResetPass = "UserReset!456";

        Long otherSchoolId = jdbc.queryForObject(
            "INSERT INTO school(school_code, name, status) VALUES (?, ?, 'ACTIVE') RETURNING id",
            Long.class, "OTH-" + suffix, "Other School " + suffix
        );
        assertNotNull(otherSchoolId);
        Long otherYearId = jdbc.queryForObject(
            "INSERT INTO academic_year(school_id, year_code, starts_on, ends_on) VALUES (?, '2026-2027', '2026-08-01', '2027-07-31') RETURNING id",
            Long.class, otherSchoolId
        );
        assertNotNull(otherYearId);
        Long sameSchoolTeacherId = jdbc.queryForObject(
            "INSERT INTO teacher(school_id, teacher_code, full_name) VALUES (1, ?, ?) RETURNING id",
            Long.class, "T1-" + suffix, "Teacher Same School " + suffix
        );
        Long otherSchoolTeacherId = jdbc.queryForObject(
            "INSERT INTO teacher(school_id, teacher_code, full_name) VALUES (?, ?, ?) RETURNING id",
            Long.class, otherSchoolId, "T2-" + suffix, "Teacher Other School " + suffix
        );
        assertNotNull(sameSchoolTeacherId);
        assertNotNull(otherSchoolTeacherId);

        String adminLogin = "adm." + suffix;
        long adminId = createAccount(1L, adminLogin, adminPass, List.of("ADMINISTRATOR"));
        String managerLogin = "mgr." + suffix;
        createAccount(1L, managerLogin, adminPass, List.of("ACADEMIC_MANAGER"));
        String teacherLogin = "tch." + suffix;
        createAccount(1L, teacherLogin, adminPass, List.of("TEACHER"));
        long otherSchoolAccountId = createAccount(otherSchoolId, "ext." + suffix, adminPass, List.of("TEACHER"));

        ClientSession adminSession = login(adminLogin, adminPass);
        ClientSession managerSession = login(managerLogin, adminPass);
        ClientSession teacherSession = login(teacherLogin, adminPass);

        // 1. Non-admin roles rejected with 403 ACCESS_DENIED
        mvc.perform(get("/api/admin/accounts").session(managerSession.session()))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(get("/api/admin/accounts").session(teacherSession.session()))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(post("/api/admin/accounts")
                .session(managerSession.session())
                .cookie(managerSession.xsrfCookie())
                .header("X-XSRF-TOKEN", managerSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", "denied." + suffix,
                    "display_name", "Denied",
                    "initial_password", userInitPass,
                    "roles", List.of("TEACHER")
                ))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        // 2. Unknown field (e.g., email) rejected on admin create (fail-on-unknown-properties=true)
        mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "login_name": "reject.email.%s",
                      "display_name": "Should Reject",
                      "initial_password": "%s",
                      "email": "forged@gmail.com",
                      "roles": ["TEACHER"]
                    }
                    """.formatted(suffix, userInitPass)))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        // 3. Create account without email, with same-school teacher + roles + manager_scope
        String targetLogin = "Staff.New." + suffix;
        String targetLoginLower = targetLogin.toLowerCase();
        MvcResult createRes = mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", targetLogin,
                    "display_name", "  Nguyen Van Moi  ",
                    "initial_password", userInitPass,
                    "teacher_id", sameSchoolTeacherId,
                    "roles", List.of("ACADEMIC_MANAGER", "TEACHER"),
                    "manager_scopes", List.of(Map.of(
                        "grade_id", 1,
                        "academic_year_id", 1,
                        "valid_from", "2026-08-01",
                        "valid_to", "2027-07-31"
                    )),
                    "must_change_password", true
                ))))
            .andExpect(status().isCreated())
            .andExpect(header().exists("Location"))
            .andExpect(jsonPath("$.school_id").value(1))
            .andExpect(jsonPath("$.teacher_id").value(sameSchoolTeacherId))
            .andExpect(jsonPath("$.teacher_code").value("T1-" + suffix))
            .andExpect(jsonPath("$.login_name").value(targetLoginLower))
            .andExpect(jsonPath("$.display_name").value("Nguyen Van Moi"))
            .andExpect(jsonPath("$.email").value(nullValue()))
            .andExpect(jsonPath("$.email_linked").value(false))
            .andExpect(jsonPath("$.username_changed").value(false))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.must_change_password").value(true))
            .andExpect(jsonPath("$.roles.length()").value(2))
            .andExpect(jsonPath("$.manager_scopes.length()").value(1))
            .andExpect(jsonPath("$.credential_hash").doesNotExist())
            .andReturn();
        long createdId = json.readTree(createRes.getResponse().getContentAsString()).path("id").asLong();

        // 4. Reject duplicate login_name, duplicate teacher_id, cross-school teacher, and invalid/cross-school scopes
        mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", targetLoginLower,
                    "display_name", "Dup Login",
                    "initial_password", userInitPass,
                    "roles", List.of("TEACHER")
                ))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_RESOURCE"));

        mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", "dup.teacher." + suffix,
                    "display_name", "Dup Teacher",
                    "initial_password", userInitPass,
                    "teacher_id", sameSchoolTeacherId,
                    "roles", List.of("TEACHER")
                ))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_RESOURCE"));

        mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", "other.teacher." + suffix,
                    "display_name", "Other School Teacher",
                    "initial_password", userInitPass,
                    "teacher_id", otherSchoolTeacherId,
                    "roles", List.of("TEACHER")
                ))))
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.code").value("INVALID_TEACHER"));

        mvc.perform(post("/api/admin/accounts")
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "login_name", "bad.scope." + suffix,
                    "display_name", "Bad Scope",
                    "initial_password", userInitPass,
                    "roles", List.of("ACADEMIC_MANAGER"),
                    "manager_scopes", List.of(Map.of(
                        "grade_id", 1,
                        "academic_year_id", otherYearId,
                        "valid_from", "2026-08-01",
                        "valid_to", "2027-07-31"
                    ))
                ))))
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.code").value("INVALID_SCOPE"));

        // 5. List filtering & isolation + getById same school / cross-school / not-found
        mvc.perform(get("/api/admin/accounts")
                .session(adminSession.session())
                .param("q", targetLoginLower)
                .param("role_code", "ACADEMIC_MANAGER")
                .param("status", "ACTIVE"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(createdId));

        MvcResult listAllRes = mvc.perform(get("/api/admin/accounts")
                .session(adminSession.session())
                .param("limit", "100"))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode listArray = json.readTree(listAllRes.getResponse().getContentAsString());
        for (JsonNode item : listArray) {
            assertEquals(1L, item.path("school_id").asLong());
            assertNotEquals(otherSchoolAccountId, item.path("id").asLong());
        }

        mvc.perform(get("/api/admin/accounts/{id}", createdId).session(adminSession.session()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(createdId));
        mvc.perform(get("/api/admin/accounts/{id}", otherSchoolAccountId).session(adminSession.session()))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(get("/api/admin/accounts/{id}", 999999999L).session(adminSession.session()))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));

        // 6. Role updates & self-admin protection
        mvc.perform(put("/api/admin/accounts/{id}/roles", adminId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("roles", List.of("ACADEMIC_MANAGER")))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("SELF_ADMIN_ROLE_REQUIRED"));

        mvc.perform(put("/api/admin/accounts/{id}/roles", createdId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("roles", List.of("ACADEMIC_MANAGER")))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.roles.length()").value(1))
            .andExpect(jsonPath("$.roles", hasItem("ACADEMIC_MANAGER")));

        // 7. Scope replacement & cross-school check
        mvc.perform(put("/api/admin/accounts/{id}/scopes", createdId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("manager_scopes", List.of(
                    Map.of("grade_id", 2, "academic_year_id", 1, "valid_from", "2026-09-01", "valid_to", "2027-06-30")
                )))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.manager_scopes.length()").value(1))
            .andExpect(jsonPath("$.manager_scopes[0].grade_id").value(2));

        mvc.perform(put("/api/admin/accounts/{id}/scopes", otherSchoolAccountId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("manager_scopes", List.of()))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        // 8. Lock target account (email still NULL) -> immediate session revocation + self-lock prevention
        ClientSession targetSession1 = login(targetLoginLower, userInitPass);
        mvc.perform(get("/api/auth/session").session(targetSession1.session())).andExpect(status().isOk());

        mvc.perform(patch("/api/admin/accounts/{id}/status", adminId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "LOCKED"))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("SELF_STATUS_CHANGE_FORBIDDEN"));

        mvc.perform(patch("/api/admin/accounts/{id}/status", createdId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "LOCKED"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("LOCKED"));

        // Locked user's active session fails immediately and cannot re-login
        mvc.perform(get("/api/auth/session").session(targetSession1.session()))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("SESSION_EXPIRED"));

        MvcResult csrfRetry = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        Cookie xsrfRetry = csrfRetry.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(xsrfRetry);
        mvc.perform(post("/api/auth/login")
                .cookie(xsrfRetry)
                .header("X-XSRF-TOKEN", xsrfRetry.getValue())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", targetLoginLower, "password", userInitPass))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));

        // Unlock and log in again
        mvc.perform(patch("/api/admin/accounts/{id}/status", createdId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "ACTIVE"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ACTIVE"));

        ClientSession targetSession2 = login(targetLoginLower, userInitPass);

        // 9. Reset password (works when email is still NULL) -> immediate session revocation
        mvc.perform(post("/api/admin/accounts/{id}/reset-password", createdId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("new_password", userResetPass, "must_change_password", false))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.must_change_password").value(false))
            .andExpect(jsonPath("$.email").value(nullValue()));

        mvc.perform(get("/api/auth/session").session(targetSession2.session()))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("SESSION_EXPIRED"));

        MvcResult csrfAfterReset = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        Cookie xsrfAfterReset = csrfAfterReset.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(xsrfAfterReset);
        mvc.perform(post("/api/auth/login")
                .cookie(xsrfAfterReset)
                .header("X-XSRF-TOKEN", xsrfAfterReset.getValue())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", targetLoginLower, "password", userInitPass))))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

        login(targetLoginLower, userResetPass);

        // 10. Cross-school mutation guards
        mvc.perform(put("/api/admin/accounts/{id}/roles", otherSchoolAccountId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("roles", List.of("TEACHER")))))
            .andExpect(status().isForbidden());
        mvc.perform(patch("/api/admin/accounts/{id}/status", otherSchoolAccountId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "LOCKED"))))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/accounts/{id}/reset-password", otherSchoolAccountId)
                .session(adminSession.session())
                .cookie(adminSession.xsrfCookie())
                .header("X-XSRF-TOKEN", adminSession.xsrfToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("new_password", userResetPass))))
            .andExpect(status().isForbidden());

        // 11. Audit logs recorded without leaking raw passwords
        List<String> adminActions = jdbc.queryForList(
            "SELECT action FROM audit_log WHERE actor_id = ? AND entity_ref = ? ORDER BY id ASC",
            String.class, adminId, Long.toString(createdId)
        );
        assertTrue(adminActions.containsAll(List.of(
            "ADMIN_CREATE_ACCOUNT",
            "ADMIN_UPDATE_ROLES",
            "ADMIN_UPDATE_SCOPES",
            "ADMIN_UPDATE_STATUS",
            "ADMIN_RESET_PASSWORD"
        )));
        Integer secretLeaks = jdbc.queryForObject("""
            SELECT count(*) FROM audit_log
            WHERE actor_id = ?
              AND (COALESCE(before_json::text, '') LIKE ? OR COALESCE(after_json::text, '') LIKE ?
                   OR COALESCE(after_json::text, '') LIKE ?)
            """, Integer.class, adminId, "%" + userInitPass + "%", "%" + userInitPass + "%", "%" + userResetPass + "%");
        assertEquals(0, secretLeaks);
    }
}
