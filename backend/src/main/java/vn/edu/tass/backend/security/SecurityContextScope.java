package vn.edu.tass.backend.security;

import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.edu.tass.backend.exception.BadRequestException;

/** Reads trusted user identity and school scope from the active Spring Security context. */
public final class SecurityContextScope {
    private SecurityContextScope() {}

    public static Optional<TassUserPrincipal> currentPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return Optional.empty();
        }
        if (auth.getPrincipal() instanceof TassUserPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public static Optional<Long> currentUserId() {
        return currentPrincipal().map(TassUserPrincipal::getUserId);
    }

    public static Optional<Long> currentSchoolId() {
        return currentPrincipal().map(TassUserPrincipal::getSchoolId);
    }

    public static Long resolveRequiredActor(Long requestedBy) {
        Long authenticatedId = currentUserId().orElse(null);
        if (authenticatedId != null) {
            return authenticatedId;
        }
        if (requestedBy == null) {
            throw new BadRequestException("actor user id is required");
        }
        return requestedBy;
    }

    public static Long resolveOptionalActor(Long requestedBy, OffsetDateTime timestamp) {
        if (timestamp == null) {
            return requestedBy;
        }
        return currentUserId().orElse(requestedBy);
    }

    public static Long resolveVerifiedActor(String verificationStatus, Long requestedBy, OffsetDateTime verifiedAt) {
        if (verifiedAt != null || "VERIFIED".equals(verificationStatus)) {
            return currentUserId().orElse(requestedBy);
        }
        return requestedBy;
    }
}
