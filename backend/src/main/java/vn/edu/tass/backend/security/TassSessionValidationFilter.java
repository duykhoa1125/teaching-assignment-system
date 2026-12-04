package vn.edu.tass.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.edu.tass.backend.payload.dto.ApiErrorResponse;
import vn.edu.tass.backend.repository.UserAccountRepository;

/**
 * Enforces immediate session revocation and account status checks for active HttpSessions.
 */
public class TassSessionValidationFilter extends OncePerRequestFilter {
    private final SessionRegistry sessionRegistry;
    private final UserAccountRepository userAccounts;
    private final ObjectMapper json;

    public TassSessionValidationFilter(
        SessionRegistry sessionRegistry,
        UserAccountRepository userAccounts,
        ObjectMapper json
    ) {
        this.sessionRegistry = sessionRegistry;
        this.userAccounts = userAccounts;
        this.json = json;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        if (session != null) {
            SessionInformation info = sessionRegistry.getSessionInformation(session.getId());
            if (info != null && info.isExpired()) {
                invalidateSession(session);
                if (isPublicSessionRecoveryEndpoint(request)) {
                    filterChain.doFilter(request, response);
                    return;
                }
                writeUnauthorized(response, "SESSION_EXPIRED", "Phiên đăng nhập đã hết hiệu lực hoặc đã bị thu hồi.");
                return;
            }
            if (info != null) {
                Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                if (auth != null && auth.getPrincipal() instanceof TassUserPrincipal principal) {
                    String status = userAccounts.findStatusById(principal.getUserId()).orElse(null);
                    if (!"ACTIVE".equals(status)) {
                        invalidateSession(session);
                        if (isPublicSessionRecoveryEndpoint(request)) {
                            filterChain.doFilter(request, response);
                            return;
                        }
                        writeUnauthorized(
                            response,
                            "AUTHENTICATION_REQUIRED",
                            "Tài khoản không còn hoạt động; vui lòng đăng nhập lại."
                        );
                        return;
                    }
                }
            }
        }
        filterChain.doFilter(request, response);
    }

    private void invalidateSession(HttpSession session) {
        sessionRegistry.removeSessionInformation(session.getId());
        try {
            session.invalidate();
        } catch (IllegalStateException ignored) {
            // Session may already be invalidated concurrently.
        }
        SecurityContextHolder.clearContext();
    }

    private static boolean isPublicSessionRecoveryEndpoint(HttpServletRequest request) {
        String path = request.getRequestURI();
        return "/api/auth/login".equals(path) || "/api/auth/csrf".equals(path) || "/internal/health".equals(path);
    }

    private void writeUnauthorized(HttpServletResponse response, String code, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        json.writeValue(response.getWriter(), new ApiErrorResponse("Unauthorized", code, message));
    }
}
