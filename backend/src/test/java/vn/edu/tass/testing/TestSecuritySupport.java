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
        TassUserPrincipal principal = new TassUserPrincipal(
            1L,
            1L,
            null,
            "test.admin",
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
        return SecurityMockMvcRequestPostProcessors.authentication(adminAuth());
    }

    public static RequestPostProcessor withAdminCsrf() {
        return request -> {
            SecurityMockMvcRequestPostProcessors.authentication(adminAuth()).postProcessRequest(request);
            SecurityMockMvcRequestPostProcessors.csrf().postProcessRequest(request);
            return request;
        };
    }
}
