package vn.edu.tass.backend.security;

import java.io.Serial;
import java.io.Serializable;
import java.security.Principal;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * Authenticated session principal for TASS.
 * Equality and hashCode use solely userId so SessionRegistry matches all sessions
 * of an account across username changes, email linking, and role switching.
 */
public final class TassUserPrincipal implements UserDetails, Principal, Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    private final long userId;
    private final long schoolId;
    private final Long teacherId;
    private final String loginName;
    private final String email;
    private final boolean emailLinked;
    private final boolean usernameChanged;
    private final String displayName;
    private final List<String> roles;
    private final String activeRole;
    private final String status;
    private final boolean mustChangePassword;

    public TassUserPrincipal(
        long userId,
        long schoolId,
        Long teacherId,
        String loginName,
        String email,
        boolean emailLinked,
        boolean usernameChanged,
        String displayName,
        List<String> roles,
        String activeRole,
        String status,
        boolean mustChangePassword
    ) {
        this.userId = userId;
        this.schoolId = schoolId;
        this.teacherId = teacherId;
        this.loginName = loginName;
        this.email = email;
        this.emailLinked = emailLinked;
        this.usernameChanged = usernameChanged;
        this.displayName = displayName;
        this.roles = List.copyOf(roles);
        this.activeRole = activeRole;
        this.status = status;
        this.mustChangePassword = mustChangePassword;
    }

    public long getUserId() { return userId; }
    public long getSchoolId() { return schoolId; }
    public Long getTeacherId() { return teacherId; }
    public String getLoginName() { return loginName; }
    public String getEmail() { return email; }
    public boolean isEmailLinked() { return emailLinked; }
    public boolean isUsernameChanged() { return usernameChanged; }
    public String getDisplayName() { return displayName; }
    public List<String> getRoles() { return roles; }
    public String getActiveRole() { return activeRole; }
    public String getStatus() { return status; }
    public boolean isMustChangePassword() { return mustChangePassword; }

    public boolean hasRole(String roleCode) {
        return roles.contains(roleCode);
    }

    public TassUserPrincipal withActiveRole(String nextActiveRole) {
        return new TassUserPrincipal(
            userId, schoolId, teacherId, loginName, email, emailLinked,
            usernameChanged, displayName, roles, nextActiveRole, status, mustChangePassword
        );
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return roles.stream().map(role -> new SimpleGrantedAuthority("ROLE_" + role)).toList();
    }

    @Override
    public String getPassword() {
        return null;
    }

    @Override
    public String getUsername() {
        return loginName;
    }

    @Override
    public String getName() {
        return loginName;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !"LOCKED".equals(status);
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return "ACTIVE".equals(status);
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof TassUserPrincipal that)) {
            return false;
        }
        return this.userId == that.userId;
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(userId);
    }
}
