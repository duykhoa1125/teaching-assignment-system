package vn.edu.tass.backend.integration;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.tass.backend.repository.UserAccountRepository;
import vn.edu.tass.backend.security.AdminBootstrapRunner;
import vn.edu.tass.backend.security.TassUserPrincipal;
import vn.edu.tass.backend.service.PlanActorResolver;
import vn.edu.tass.backend.solver.SolverRunCoordinator;

/** Opt-in PostgreSQL verification for Stage 2 security, session/CSRF, auth endpoints, and admin bootstrap. */
@EnabledIfSystemProperty(named = "plan.integration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowPostgresTest {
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
    @Autowired PlanActorResolver actorResolver;
    @Autowired UserAccountRepository userAccountRepository;
    @Autowired TransactionTemplate transactions;
    // Prevent duplicate PostgreSQL advisory lock contention with SolverRunPostgresTest in shared JVM runs.
    @MockitoBean SolverRunCoordinator solverRunCoordinator;

    private record CsrfState(Cookie cookie, String token) {}

    private long createAccount(String loginName, String rawPassword, String status, String email, List<String> roles) {
        String hash = passwordEncoder.encode(rawPassword);
        Long userId;
        if (email == null) {
            userId = jdbc.queryForObject("""
                INSERT INTO user_account(school_id, login_name, email, email_linked_at, display_name, credential_hash, status)
                VALUES (1, ?, NULL, NULL, ?, ?, ?)
                RETURNING id
                """, Long.class, loginName, "User " + loginName, hash, status);
        } else {
            userId = jdbc.queryForObject("""
                INSERT INTO user_account(school_id, login_name, email, email_linked_at, display_name, credential_hash, status)
                VALUES (1, ?, ?, now(), ?, ?, ?)
                RETURNING id
                """, Long.class, loginName, email, "User " + loginName, hash, status);
        }
        assertNotNull(userId);
        for (String roleCode : roles) {
            jdbc.update("""
                INSERT INTO user_role(user_id, role_id)
                SELECT ?, id FROM role WHERE role_code = ?
                """, userId, roleCode);
        }
        return userId;
    }

    private CsrfState fetchCsrf() throws Exception {
        MvcResult result = mvc.perform(get("/api/auth/csrf"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.header_name").value("X-XSRF-TOKEN"))
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andReturn();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(cookie);
        String token = json.readTree(result.getResponse().getContentAsString()).path("token").asText();
        assertEquals(token, cookie.getValue());
        return new CsrfState(cookie, token);
    }

    private CsrfState rotateCsrfIfPresent(MvcResult result, CsrfState fallback) {
        Cookie rotated = result.getResponse().getCookie("XSRF-TOKEN");
        return rotated != null ? new CsrfState(rotated, rotated.getValue()) : fallback;
    }

    @Test
    void fullAuthLifecycleSessionCsrfIdentityAndPasswordRules() throws Exception {
        org.mockito.Mockito.when(solverRunCoordinator.isReady()).thenReturn(true);
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String initialUsername = "auth.user." + suffix;
        String renamedUsername = "auth.renamed." + suffix;
        String existingUsername = "auth.taken." + suffix;
        String existingEmail = "taken." + suffix + "@School.Edu.VN";
        String initialPassword = "InitialPass!123";
        String secondPassword = "SecondPass!456";
        String thirdPassword = "ThirdPass!789";

        long userId = createAccount(initialUsername, initialPassword, "ACTIVE", null, List.of("ACADEMIC_MANAGER", "TEACHER"));
        createAccount(existingUsername, initialPassword, "ACTIVE", existingEmail.toLowerCase(), List.of("TEACHER"));
        long lockedUserId = createAccount("auth.locked." + suffix, initialPassword, "LOCKED", null, List.of("TEACHER"));
        createAccount("auth.disabled." + suffix, initialPassword, "DISABLED", null, List.of("TEACHER"));

        // 1. Public vs protected baseline
        mvc.perform(get("/internal/health")).andExpect(status().isOk());
        mvc.perform(get("/api/auth/session"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
        mvc.perform(get("/api/schools"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));

        CsrfState csrf = fetchCsrf();

        // 2. Missing CSRF -> 403 CSRF_INVALID; bad credentials / locked / disabled
        mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", initialUsername, "password", initialPassword))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("CSRF_INVALID"));

        mvc.perform(post("/api/auth/login")
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", initialUsername, "password", "WrongPass!999"))))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

        mvc.perform(post("/api/auth/login")
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", "auth.locked." + suffix, "password", initialPassword))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));

        mvc.perform(post("/api/auth/login")
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", "auth.disabled." + suffix, "password", initialPassword))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));

        // 3. Login with username (case-insensitive) when email is still NULL -> works normally
        MvcResult loginAResult = mvc.perform(post("/api/auth/login")
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", initialUsername.toUpperCase(), "password", initialPassword))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.user_id").value(userId))
            .andExpect(jsonPath("$.login_name").value(initialUsername))
            .andExpect(jsonPath("$.email").value(nullValue()))
            .andExpect(jsonPath("$.email_linked").value(false))
            .andExpect(jsonPath("$.can_change_username").value(true))
            .andExpect(jsonPath("$.can_change_password").value(false))
            .andExpect(jsonPath("$.active_role").value("ACADEMIC_MANAGER"))
            .andExpect(jsonPath("$.credential_hash").doesNotExist())
            .andReturn();
        MockHttpSession sessionA = (MockHttpSession) loginAResult.getRequest().getSession(false);
        assertNotNull(sessionA);
        CsrfState csrfA = rotateCsrfIfPresent(loginAResult, csrf);

        // Business read works before email linking
        mvc.perform(get("/api/schools").session(sessionA))
            .andExpect(status().isOk());

        // 4. Before email linking: change-password blocked (422 EMAIL_LINK_REQUIRED), change-username works ONCE
        mvc.perform(post("/api/auth/change-password")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("current_password", initialPassword, "new_password", secondPassword))))
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.code").value("EMAIL_LINK_REQUIRED"));

        mvc.perform(post("/api/auth/change-username")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("new_username", existingUsername))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_RESOURCE"));

        mvc.perform(post("/api/auth/change-username")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("new_username", renamedUsername.toUpperCase()))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.login_name").value(renamedUsername))
            .andExpect(jsonPath("$.can_change_username").value(false))
            .andExpect(jsonPath("$.can_change_password").value(false));

        mvc.perform(post("/api/auth/change-username")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("new_username", "another." + suffix))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("USERNAME_ALREADY_CHANGED"));

        // 5. Role selection (multi-role valid vs unassigned rejected)
        mvc.perform(post("/api/auth/select-role")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("role_code", "TEACHER"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active_role").value("TEACHER"));

        mvc.perform(post("/api/auth/select-role")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("role_code", "ADMINISTRATOR"))))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("ROLE_NOT_ASSIGNED"));

        // 6. Link personal email (any valid format, once only)
        mvc.perform(post("/api/auth/link-email")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", "not-an-email"))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mvc.perform(post("/api/auth/link-email")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", existingEmail))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_RESOURCE"));

        String linkedEmailMixed = "User." + suffix + "@Company.VN";
        String linkedEmailLower = linkedEmailMixed.toLowerCase();
        mvc.perform(post("/api/auth/link-email")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", linkedEmailMixed))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value(linkedEmailLower))
            .andExpect(jsonPath("$.email_linked").value(true))
            .andExpect(jsonPath("$.can_change_password").value(true));

        mvc.perform(post("/api/auth/link-email")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", "second." + suffix + "@gmail.com"))))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_LINKED"));

        // Open concurrent Session B using linked email (and confirm username login also works)
        CsrfState csrfBInit = fetchCsrf();
        MvcResult loginBResult = mvc.perform(post("/api/auth/login")
                .cookie(csrfBInit.cookie())
                .header("X-XSRF-TOKEN", csrfBInit.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", linkedEmailMixed, "password", initialPassword))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.login_name").value(renamedUsername))
            .andReturn();
        MockHttpSession sessionB = (MockHttpSession) loginBResult.getRequest().getSession(false);
        assertNotNull(sessionB);
        assertNotEquals(sessionA.getId(), sessionB.getId());

        // 7. Unlimited password changes after linking email + session rotation + sibling revocation
        mvc.perform(post("/api/auth/change-password")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("current_password", "Wrong!1234", "new_password", secondPassword))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_CURRENT_PASSWORD"));

        mvc.perform(post("/api/auth/change-password")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("current_password", initialPassword, "new_password", initialPassword))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        String sessionAIdBefore = sessionA.getId();
        mvc.perform(post("/api/auth/change-password")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("current_password", initialPassword, "new_password", secondPassword))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.must_change_password").value(false));
        assertNotEquals(sessionAIdBefore, sessionA.getId());

        // Session A remains valid after rotation; Session B is revoked immediately
        mvc.perform(get("/api/auth/session").session(sessionA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active_role").value("TEACHER"));
        mvc.perform(get("/api/auth/session").session(sessionB))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("SESSION_EXPIRED"));

        // Second consecutive password change works too (unlimited)
        mvc.perform(post("/api/auth/change-password")
                .session(sessionA)
                .cookie(csrfA.cookie())
                .header("X-XSRF-TOKEN", csrfA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("current_password", secondPassword, "new_password", thirdPassword))))
            .andExpect(status().isOk());

        // 8. Login by updated username + 3rd password, then logout
        CsrfState csrfCInit = fetchCsrf();
        MvcResult loginCResult = mvc.perform(post("/api/auth/login")
                .cookie(csrfCInit.cookie())
                .header("X-XSRF-TOKEN", csrfCInit.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", renamedUsername, "password", thirdPassword))))
            .andExpect(status().isOk())
            .andReturn();
        MockHttpSession sessionC = (MockHttpSession) loginCResult.getRequest().getSession(false);
        assertNotNull(sessionC);
        CsrfState csrfC = rotateCsrfIfPresent(loginCResult, csrfCInit);

        MvcResult logoutRes = mvc.perform(post("/api/auth/logout")
                .session(sessionC)
                .cookie(csrfC.cookie())
                .header("X-XSRF-TOKEN", csrfC.token()))
            .andExpect(status().isNoContent())
            .andReturn();
        assertTrue(sessionC.isInvalid());
        List<String> setCookies = logoutRes.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        assertTrue(setCookies.stream().anyMatch(h -> h.contains("TASS_SESSION=") && h.contains("Max-Age=0")));

        // 9. Live DB lock invalidates sessionA on next request
        jdbc.update("UPDATE user_account SET status = 'LOCKED' WHERE id = ?", userId);
        mvc.perform(get("/api/auth/session").session(sessionA))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));

        // 10. PrincipalPlanActorResolver accepts Authentication(TassUserPrincipal) and rejects raw Principal
        jdbc.update("UPDATE user_account SET status = 'ACTIVE' WHERE id = ?", userId);
        TassUserPrincipal principal = new TassUserPrincipal(
            userId, 1L, null, renamedUsername, linkedEmailLower, true, true,
            "Actor User", List.of("ACADEMIC_MANAGER"), "ACADEMIC_MANAGER", "ACTIVE", false
        );
        Principal authPrincipal = UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
        assertEquals(userId, actorResolver.requireActor(authPrincipal));
        var untrustedEx = assertThrows(
            vn.edu.tass.backend.exception.PlanOperationException.class,
            () -> actorResolver.requireActor(() -> renamedUsername)
        );
        assertEquals("AUTHENTICATION_REQUIRED", untrustedEx.getCode());

        // 10b. DB trigger USER_EMAIL_IMMUTABLE blocks altering or clearing a linked email
        var updateEmailEx = assertThrows(
            org.springframework.dao.DataIntegrityViolationException.class,
            () -> jdbc.update("UPDATE user_account SET email = ? WHERE id = ?", "tamper." + suffix + "@gmail.com", userId)
        );
        assertTrue(String.valueOf(updateEmailEx.getMostSpecificCause()).contains("USER_EMAIL_IMMUTABLE"));
        var clearEmailEx = assertThrows(
            org.springframework.dao.DataIntegrityViolationException.class,
            () -> jdbc.update("UPDATE user_account SET email = NULL WHERE id = ?", userId)
        );
        assertTrue(String.valueOf(clearEmailEx.getMostSpecificCause()).contains("USER_EMAIL_IMMUTABLE"));

        // 11. Audit trail recorded without leaking passwords
        List<String> actions = jdbc.queryForList("""
            SELECT action FROM audit_log
            WHERE actor_id = ?
            ORDER BY id ASC
            """, String.class, userId);
        assertTrue(actions.containsAll(List.of(
            "AUTH_LOGIN", "AUTH_CHANGE_USERNAME", "AUTH_LINK_EMAIL", "AUTH_CHANGE_PASSWORD", "AUTH_LOGOUT"
        )));
        Integer leakCount = jdbc.queryForObject("""
            SELECT count(*) FROM audit_log
            WHERE actor_id IN (?, ?)
              AND (COALESCE(before_json::text, '') LIKE ? OR COALESCE(after_json::text, '') LIKE ?)
            """, Integer.class, userId, lockedUserId, "%" + initialPassword + "%", "%" + secondPassword + "%");
        assertEquals(0, leakCount);
    }

    @Test
    void adminBootstrapRunnerCreatesIdempotentAdministratorOnNewSchool() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String schoolCode = "BOOT-" + suffix;
        Long schoolId = jdbc.queryForObject(
            "INSERT INTO school(school_code, name, status) VALUES (?, ?, 'ACTIVE') RETURNING id",
            Long.class, schoolCode, "Bootstrap School " + suffix
        );
        assertNotNull(schoolId);

        String adminLogin = "boot.admin." + suffix;
        String adminPass = "BootstrapAdmin!123";
        String adminEmail = "boot." + suffix + "@school.edu.vn";
        AdminBootstrapRunner runner = new AdminBootstrapRunner(
            userAccountRepository,
            passwordEncoder,
            transactions,
            adminLogin,
            adminPass,
            "Root Bootstrap Admin",
            schoolCode,
            adminEmail
        );

        assertTrue(runner.bootstrapIfConfigured());
        assertFalse(runner.bootstrapIfConfigured(), "Second run must be a no-op");

        var created = userAccountRepository.findByLoginOrEmail(adminLogin).orElseThrow();
        assertEquals(schoolId, created.schoolId());
        assertEquals(adminEmail, created.email());
        assertEquals("ACTIVE", created.status());
        assertTrue(passwordEncoder.matches(adminPass, created.credentialHash()));
        assertEquals(List.of("ADMINISTRATOR"), userAccountRepository.findRoleCodesByUserId(created.id()));

        Integer auditCount = jdbc.queryForObject(
            "SELECT count(*) FROM audit_log WHERE actor_id = ? AND action = 'ADMIN_BOOTSTRAP'",
            Integer.class, created.id()
        );
        assertEquals(1, auditCount);
    }
}
