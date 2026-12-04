package vn.edu.tass.testing;

import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import vn.edu.tass.backend.security.TassUserPrincipal;

/** Test helpers for authenticated MockMvc calls with TassUserPrincipal and CSRF tokens. */
public final class TestSecuritySupport {
    private TestSecuritySupport() {}

    public static Authentication adminAuth() {
        return adminAuth(1L);
    }

    public static Authentication adminAuth(long schoolId) {
        TassUserPrincipal principal = new TassUserPrincipal(
            1L,
            schoolId,
            null,
            "test.admin." + schoolId,
            null,
            false,
            false,
            "Test Admin",
            List.of("ADMINISTRATOR", "ACADEMIC_MANAGER"),
            "ADMINISTRATOR",
            "ACTIVE",
            false
        );
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
    }

    public static RequestPostProcessor withAdmin() {
        return withAdmin(1L);
    }

    public static RequestPostProcessor withAdmin(long schoolId) {
        return SecurityMockMvcRequestPostProcessors.authentication(adminAuth(schoolId));
    }

    public static RequestPostProcessor withAdminCsrf() {
        return withAdminCsrf(1L);
    }

    public static RequestPostProcessor withAdminCsrf(long schoolId) {
        return request -> {
            SecurityMockMvcRequestPostProcessors.authentication(adminAuth(schoolId)).postProcessRequest(request);
            SecurityMockMvcRequestPostProcessors.csrf().postProcessRequest(request);
            return request;
        };
    }

    public static Authentication managerAuth(long userId, long schoolId, String loginName) {
        TassUserPrincipal principal = new TassUserPrincipal(
            userId,
            schoolId,
            null,
            loginName,
            null,
            false,
            false,
            "Test Manager",
            List.of("ACADEMIC_MANAGER"),
            "ACADEMIC_MANAGER",
            "ACTIVE",
            false
        );
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
    }

    public static RequestPostProcessor withAuth(Authentication auth) {
        return SecurityMockMvcRequestPostProcessors.authentication(auth);
    }

    public static RequestPostProcessor withAuthCsrf(Authentication auth) {
        return request -> {
            SecurityMockMvcRequestPostProcessors.authentication(auth).postProcessRequest(request);
            SecurityMockMvcRequestPostProcessors.csrf().postProcessRequest(request);
            return request;
        };
    }

    public static RequestPostProcessor withManagerCsrf(long userId, long schoolId, String loginName) {
        return withAuthCsrf(managerAuth(userId, schoolId, loginName));
    }
}
