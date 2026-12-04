package vn.edu.tass.backend.service.impl;

import java.security.Principal;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.edu.tass.backend.exception.PlanOperationException;
import vn.edu.tass.backend.security.TassUserPrincipal;
import vn.edu.tass.backend.service.PlanActorResolver;

/**
 * Resolves the database actor ID exclusively from an authenticated TassUserPrincipal.
 */
@Component
public class PrincipalPlanActorResolver implements PlanActorResolver {
    private final JdbcTemplate jdbc;

    public PrincipalPlanActorResolver(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override
    public long requireActor(Principal principal) {
        if (principal == null) {
            throw new PlanOperationException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Cần đăng nhập để truy cập phương án.");
        }
        TassUserPrincipal tassPrincipal = extractTassPrincipal(principal);
        if (tassPrincipal == null) {
            throw new PlanOperationException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Cần đăng nhập để truy cập phương án.");
        }
        var activeIds = jdbc.queryForList(
            "SELECT id FROM user_account WHERE id=? AND status='ACTIVE'", Long.class, tassPrincipal.getUserId());
        if (activeIds.size() != 1) {
            throw new PlanOperationException(HttpStatus.FORBIDDEN, "PLAN_ACCESS_DENIED", "Tài khoản không hoạt động hoặc chưa được liên kết.");
        }
        return activeIds.get(0);
    }

    private static TassUserPrincipal extractTassPrincipal(Principal principal) {
        if (principal instanceof TassUserPrincipal tup) {
            return tup;
        }
        if (principal instanceof Authentication auth && auth.getPrincipal() instanceof TassUserPrincipal tup) {
            return tup;
        }
        return null;
    }
}
