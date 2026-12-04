package vn.edu.tass.backend.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.tass.backend.exception.AuthException;
import vn.edu.tass.backend.payload.dto.AuthSessionResponse;
import vn.edu.tass.backend.payload.dto.ManagerScopeDto;
import vn.edu.tass.backend.payload.request.ChangePasswordRequest;
import vn.edu.tass.backend.payload.request.ChangeUsernameRequest;
import vn.edu.tass.backend.payload.request.LinkEmailRequest;
import vn.edu.tass.backend.payload.request.LoginRequest;
import vn.edu.tass.backend.payload.request.SelectRoleRequest;
import vn.edu.tass.backend.repository.UserAccountRepository;
import vn.edu.tass.backend.repository.UserAccountRepository.ManagerScopeRow;
import vn.edu.tass.backend.repository.UserAccountRepository.UserAccountRecord;
import vn.edu.tass.backend.security.TassUserPrincipal;

@Service
public class AuthService {
    public static final Pattern LOGIN_NAME_PATTERN = Pattern.compile("^[a-z0-9._-]+$");
    public static final Pattern EMAIL_PATTERN = Pattern.compile(
        "^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
            + "(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$"
    );
    public static final int MIN_LOGIN_LENGTH = 3;
    public static final int MAX_LOGIN_LENGTH = 100;
    public static final int MAX_EMAIL_LENGTH = 255;
    public static final int MIN_PASSWORD_LENGTH = 8;
    public static final int MAX_PASSWORD_LENGTH = 128;

    private static final List<String> ROLE_PRIORITY = List.of("ADMINISTRATOR", "ACADEMIC_MANAGER", "TEACHER");

    private final UserAccountRepository userAccounts;
    private final PasswordEncoder passwordEncoder;
    private final SessionRegistry sessionRegistry;
    private final SecurityContextRepository securityContextRepository;
    private final CookieCsrfTokenRepository csrfTokenRepository;
    private final TransactionTemplate transactions;
    private final String sessionCookieName;
    private final boolean sessionCookieSecure;

    public AuthService(
        UserAccountRepository userAccounts,
        PasswordEncoder passwordEncoder,
        SessionRegistry sessionRegistry,
        SecurityContextRepository securityContextRepository,
        CookieCsrfTokenRepository csrfTokenRepository,
        TransactionTemplate transactions,
        @Value("${server.servlet.session.cookie.name:TASS_SESSION}") String sessionCookieName,
        @Value("${server.servlet.session.cookie.secure:false}") boolean sessionCookieSecure
    ) {
        this.userAccounts = userAccounts;
        this.passwordEncoder = passwordEncoder;
        this.sessionRegistry = sessionRegistry;
        this.securityContextRepository = securityContextRepository;
        this.csrfTokenRepository = csrfTokenRepository;
        this.transactions = transactions;
        this.sessionCookieName = sessionCookieName;
        this.sessionCookieSecure = sessionCookieSecure;
    }

    public AuthSessionResponse login(LoginRequest request, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        String normalizedLogin = request.login().trim().toLowerCase(Locale.ROOT);
        UserAccountRecord account = userAccounts.findByLoginOrEmail(normalizedLogin).orElse(null);
        if (account == null || !matchesPassword(request.password(), account.credentialHash())) {
            userAccounts.writeAudit(
                account != null ? account.id() : null,
                "AUTH_LOGIN",
                "USER_ACCOUNT",
                account != null ? Long.toString(account.id()) : normalizedLogin,
                "FAILURE",
                null,
                Map.of("reason", "INVALID_CREDENTIALS")
            );
            throw new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không đúng.");
        }
        if ("LOCKED".equals(account.status())) {
            userAccounts.writeAudit(
                account.id(),
                "AUTH_LOGIN",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "DENIED",
                null,
                Map.of("status", account.status())
            );
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCOUNT_LOCKED", "Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.");
        }
        if (!"ACTIVE".equals(account.status())) {
            userAccounts.writeAudit(
                account.id(),
                "AUTH_LOGIN",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "DENIED",
                null,
                Map.of("status", account.status())
            );
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED", "Tài khoản chưa được kích hoạt hoặc đã bị vô hiệu hóa.");
        }

        List<String> roles = userAccounts.findRoleCodesByUserId(account.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(account.id());
        String activeRole = pickDefaultActiveRole(roles);

        HttpSession existingSession = httpRequest.getSession(false);
        if (existingSession != null) {
            sessionRegistry.removeSessionInformation(existingSession.getId());
            existingSession.invalidate();
        }
        HttpSession session = httpRequest.getSession(true);
        TassUserPrincipal principal = toPrincipal(account, roles, activeRole);
        saveAuthentication(principal, httpRequest, httpResponse);
        sessionRegistry.registerNewSession(session.getId(), principal);

        CsrfToken rotated = csrfTokenRepository.generateToken(httpRequest);
        csrfTokenRepository.saveToken(rotated, httpRequest, httpResponse);

        userAccounts.writeAudit(
            account.id(),
            "AUTH_LOGIN",
            "USER_ACCOUNT",
            Long.toString(account.id()),
            "SUCCESS",
            null,
            Map.of("login_via", normalizedLogin.contains("@") ? "email" : "username")
        );
        return toSessionResponse(account, roles, activeRole, scopes);
    }

    public AuthSessionResponse getSession(
        TassUserPrincipal principal,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        UserAccountRecord account = requireActiveAccount(principal, httpRequest);
        List<String> roles = userAccounts.findRoleCodesByUserId(account.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(account.id());
        String activeRole = resolveActiveRole(principal.getActiveRole(), roles);
        if (httpRequest.getSession(false) != null) {
            saveAuthentication(toPrincipal(account, roles, activeRole), httpRequest, httpResponse);
        }
        return toSessionResponse(account, roles, activeRole, scopes);
    }

    public AuthSessionResponse selectRole(
        TassUserPrincipal principal,
        SelectRoleRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        UserAccountRecord account = requireActiveAccount(principal, httpRequest);
        List<String> roles = userAccounts.findRoleCodesByUserId(account.id());
        String requestedRole = request.roleCode().trim().toUpperCase(Locale.ROOT);
        if (!roles.contains(requestedRole)) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ROLE_NOT_ASSIGNED", "Tài khoản không được cấp vai trò này.");
        }
        saveAuthentication(toPrincipal(account, roles, requestedRole), httpRequest, httpResponse);
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(account.id());
        return toSessionResponse(account, roles, requestedRole, scopes);
    }

    public AuthSessionResponse linkEmail(
        TassUserPrincipal principal,
        LinkEmailRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (!isValidEmail(normalizedEmail)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Định dạng email không hợp lệ.");
        }
        UserAccountRecord account = requireActiveAccount(principal, httpRequest);
        if (account.email() != null) {
            throw new AuthException(HttpStatus.CONFLICT, "EMAIL_ALREADY_LINKED", "Email cá nhân chỉ được liên kết một lần duy nhất.");
        }
        if (userAccounts.existsByEmailCi(normalizedEmail)) {
            throw new AuthException(HttpStatus.CONFLICT, "DUPLICATE_RESOURCE", "Email này đã được liên kết với một tài khoản khác.");
        }

        transactions.executeWithoutResult(status -> {
            int updated = userAccounts.linkEmail(account.id(), normalizedEmail);
            if (updated != 1) {
                throw new AuthException(HttpStatus.CONFLICT, "EMAIL_ALREADY_LINKED", "Email cá nhân chỉ được liên kết một lần duy nhất.");
            }
            Map<String, Object> before = new LinkedHashMap<>();
            before.put("email", null);
            userAccounts.writeAudit(
                account.id(),
                "AUTH_LINK_EMAIL",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "SUCCESS",
                before,
                Map.of("email", normalizedEmail)
            );
        });

        UserAccountRecord refreshed = requireActiveAccount(principal, httpRequest);
        List<String> roles = userAccounts.findRoleCodesByUserId(refreshed.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(refreshed.id());
        String activeRole = resolveActiveRole(principal.getActiveRole(), roles);
        saveAuthentication(toPrincipal(refreshed, roles, activeRole), httpRequest, httpResponse);
        return toSessionResponse(refreshed, roles, activeRole, scopes);
    }

    public AuthSessionResponse changeUsername(
        TassUserPrincipal principal,
        ChangeUsernameRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String normalizedUsername = request.newUsername().trim().toLowerCase(Locale.ROOT);
        if (!isValidLoginName(normalizedUsername)) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Tên đăng nhập phải dài 3-100 ký tự và chỉ gồm chữ thường, số hoặc . _ -"
            );
        }
        UserAccountRecord account = requireActiveAccount(principal, httpRequest);
        if (account.usernameChangedAt() != null) {
            throw new AuthException(HttpStatus.CONFLICT, "USERNAME_ALREADY_CHANGED", "Tên đăng nhập chỉ được đổi một lần duy nhất.");
        }
        if (normalizedUsername.equals(account.loginName())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Tên đăng nhập mới phải khác tên đăng nhập hiện tại.");
        }
        if (userAccounts.existsByLoginNameCi(normalizedUsername)) {
            throw new AuthException(HttpStatus.CONFLICT, "DUPLICATE_RESOURCE", "Tên đăng nhập đã tồn tại.");
        }

        transactions.executeWithoutResult(status -> {
            int updated = userAccounts.changeUsername(account.id(), normalizedUsername);
            if (updated != 1) {
                throw new AuthException(HttpStatus.CONFLICT, "USERNAME_ALREADY_CHANGED", "Tên đăng nhập chỉ được đổi một lần duy nhất.");
            }
            userAccounts.writeAudit(
                account.id(),
                "AUTH_CHANGE_USERNAME",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "SUCCESS",
                Map.of("login_name", account.loginName()),
                Map.of("login_name", normalizedUsername)
            );
        });

        UserAccountRecord refreshed = requireActiveAccount(principal, httpRequest);
        List<String> roles = userAccounts.findRoleCodesByUserId(refreshed.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(refreshed.id());
        String activeRole = resolveActiveRole(principal.getActiveRole(), roles);
        saveAuthentication(toPrincipal(refreshed, roles, activeRole), httpRequest, httpResponse);
        return toSessionResponse(refreshed, roles, activeRole, scopes);
    }

    public AuthSessionResponse changePassword(
        TassUserPrincipal principal,
        ChangePasswordRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        UserAccountRecord account = requireActiveAccount(principal, httpRequest);
        if (account.email() == null) {
            throw new AuthException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                "EMAIL_LINK_REQUIRED",
                "Vui lòng liên kết email cá nhân trước khi đổi mật khẩu."
            );
        }
        if (!matchesPassword(request.currentPassword(), account.credentialHash())) {
            userAccounts.writeAudit(
                account.id(),
                "AUTH_CHANGE_PASSWORD",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "FAILURE",
                null,
                Map.of("reason", "INVALID_CURRENT_PASSWORD")
            );
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không đúng.");
        }
        if (!isValidPassword(request.newPassword())) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Mật khẩu mới phải dài từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng."
            );
        }
        if (passwordEncoder.matches(request.newPassword(), account.credentialHash())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        String encoded = passwordEncoder.encode(request.newPassword());
        transactions.executeWithoutResult(status -> {
            userAccounts.updatePassword(account.id(), encoded);
            userAccounts.writeAudit(
                account.id(),
                "AUTH_CHANGE_PASSWORD",
                "USER_ACCOUNT",
                Long.toString(account.id()),
                "SUCCESS",
                null,
                Map.of("password_updated", true)
            );
        });

        UserAccountRecord refreshed = requireActiveAccount(principal, httpRequest);
        List<String> roles = userAccounts.findRoleCodesByUserId(refreshed.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(refreshed.id());
        String activeRole = resolveActiveRole(principal.getActiveRole(), roles);
        TassUserPrincipal updatedPrincipal = toPrincipal(refreshed, roles, activeRole);

        HttpSession session = httpRequest.getSession(false);
        if (session != null) {
            String oldSessionId = session.getId();
            String newSessionId = httpRequest.changeSessionId();
            sessionRegistry.removeSessionInformation(oldSessionId);
            saveAuthentication(updatedPrincipal, httpRequest, httpResponse);
            sessionRegistry.registerNewSession(newSessionId, updatedPrincipal);
            expireOtherSessions(account.id(), newSessionId);
        } else {
            saveAuthentication(updatedPrincipal, httpRequest, httpResponse);
            expireAllSessions(account.id());
        }

        return toSessionResponse(refreshed, roles, activeRole, scopes);
    }

    public void logout(TassUserPrincipal principal, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        if (principal != null) {
            userAccounts.writeAudit(
                principal.getUserId(),
                "AUTH_LOGOUT",
                "USER_ACCOUNT",
                Long.toString(principal.getUserId()),
                "SUCCESS",
                null,
                null
            );
        }
        HttpSession session = httpRequest.getSession(false);
        if (session != null) {
            sessionRegistry.removeSessionInformation(session.getId());
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        ResponseCookie expiredCookie = ResponseCookie.from(sessionCookieName, "")
            .path("/")
            .httpOnly(true)
            .sameSite("Lax")
            .secure(sessionCookieSecure)
            .maxAge(0)
            .build();
        httpResponse.addHeader(HttpHeaders.SET_COOKIE, expiredCookie.toString());
    }

    public void expireAllSessions(long userId) {
        expireOtherSessions(userId, null);
    }

    public void expireOtherSessions(long userId, String keepSessionId) {
        TassUserPrincipal lookupKey = new TassUserPrincipal(
            userId, 0L, null, "", null, false, false, null, List.of(), null, "ACTIVE", false
        );
        List<SessionInformation> sessions = sessionRegistry.getAllSessions(lookupKey, false);
        for (SessionInformation info : sessions) {
            if (keepSessionId == null || !keepSessionId.equals(info.getSessionId())) {
                info.expireNow();
            }
        }
    }

    public static boolean isValidLoginName(String normalizedLoginName) {
        return normalizedLoginName != null
            && normalizedLoginName.length() >= MIN_LOGIN_LENGTH
            && normalizedLoginName.length() <= MAX_LOGIN_LENGTH
            && LOGIN_NAME_PATTERN.matcher(normalizedLoginName).matches();
    }

    public static boolean isValidEmail(String normalizedEmail) {
        return normalizedEmail != null
            && normalizedEmail.length() <= MAX_EMAIL_LENGTH
            && EMAIL_PATTERN.matcher(normalizedEmail).matches();
    }

    public static boolean isValidPassword(String password) {
        return password != null
            && !password.isBlank()
            && password.length() >= MIN_PASSWORD_LENGTH
            && password.length() <= MAX_PASSWORD_LENGTH;
    }

    private UserAccountRecord requireActiveAccount(TassUserPrincipal principal, HttpServletRequest httpRequest) {
        if (principal == null) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Cần đăng nhập để truy cập tài nguyên này.");
        }
        UserAccountRecord account = userAccounts.findById(principal.getUserId()).orElse(null);
        if (account == null || !"ACTIVE".equals(account.status())) {
            HttpSession session = httpRequest.getSession(false);
            if (session != null) {
                sessionRegistry.removeSessionInformation(session.getId());
                session.invalidate();
            }
            SecurityContextHolder.clearContext();
            throw new AuthException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Tài khoản không còn hoạt động; vui lòng đăng nhập lại.");
        }
        return account;
    }

    private void saveAuthentication(
        TassUserPrincipal principal,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        UsernamePasswordAuthenticationToken auth = UsernamePasswordAuthenticationToken.authenticated(
            principal,
            null,
            principal.getAuthorities()
        );
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);
    }

    private boolean matchesPassword(String rawPassword, String storedHash) {
        if (rawPassword == null || storedHash == null) {
            return false;
        }
        if (!(storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$"))) {
            return false;
        }
        return passwordEncoder.matches(rawPassword, storedHash);
    }

    private static String pickDefaultActiveRole(List<String> roles) {
        for (String preferred : ROLE_PRIORITY) {
            if (roles.contains(preferred)) {
                return preferred;
            }
        }
        return roles.isEmpty() ? null : roles.get(0);
    }

    private static String resolveActiveRole(String currentActiveRole, List<String> roles) {
        if (currentActiveRole != null && roles.contains(currentActiveRole)) {
            return currentActiveRole;
        }
        return pickDefaultActiveRole(roles);
    }

    private static TassUserPrincipal toPrincipal(UserAccountRecord account, List<String> roles, String activeRole) {
        return new TassUserPrincipal(
            account.id(),
            account.schoolId(),
            account.teacherId(),
            account.loginName(),
            account.email(),
            account.email() != null,
            account.usernameChangedAt() != null,
            account.displayName(),
            roles,
            activeRole,
            account.status(),
            account.mustChangePassword()
        );
    }

    private static AuthSessionResponse toSessionResponse(
        UserAccountRecord account,
        List<String> roles,
        String activeRole,
        List<ManagerScopeRow> scopes
    ) {
        boolean emailLinked = account.email() != null;
        boolean canChangeUsername = account.usernameChangedAt() == null;
        List<ManagerScopeDto> scopeDtos = scopes.stream()
            .map(s -> new ManagerScopeDto(
                s.id(),
                s.gradeId(),
                s.gradeCode(),
                s.gradeName(),
                s.academicYearId(),
                s.yearCode(),
                s.validFrom(),
                s.validTo()
            ))
            .toList();
        return new AuthSessionResponse(
            account.id(),
            account.schoolId(),
            account.teacherId(),
            account.loginName(),
            account.email(),
            emailLinked,
            account.emailLinkedAt(),
            canChangeUsername,
            account.usernameChangedAt(),
            emailLinked,
            account.displayName(),
            account.status(),
            account.mustChangePassword(),
            account.passwordUpdatedAt(),
            roles,
            activeRole,
            scopeDtos
        );
    }
}
