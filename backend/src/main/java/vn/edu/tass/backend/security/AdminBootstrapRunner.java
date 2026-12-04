package vn.edu.tass.backend.security;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.tass.backend.repository.UserAccountRepository;
import vn.edu.tass.backend.service.AuthService;

/**
 * Optionally provisions the initial ADMINISTRATOR account from environment variables.
 * Never overwrites existing passwords and safely no-ops if variables are unset.
 */
@Component
public class AdminBootstrapRunner implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);

    private final UserAccountRepository userAccounts;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactions;
    private final String login;
    private final String password;
    private final String displayName;
    private final String schoolCode;
    private final String email;

    public AdminBootstrapRunner(
        UserAccountRepository userAccounts,
        PasswordEncoder passwordEncoder,
        TransactionTemplate transactions,
        @Value("${tass.bootstrap.admin.login:}") String login,
        @Value("${tass.bootstrap.admin.password:}") String password,
        @Value("${tass.bootstrap.admin.display-name:Quản trị viên hệ thống}") String displayName,
        @Value("${tass.bootstrap.admin.school-code:}") String schoolCode,
        @Value("${tass.bootstrap.admin.email:}") String email
    ) {
        this.userAccounts = userAccounts;
        this.passwordEncoder = passwordEncoder;
        this.transactions = transactions;
        this.login = login;
        this.password = password;
        this.displayName = displayName;
        this.schoolCode = schoolCode;
        this.email = email;
    }

    @Override
    public void run(ApplicationArguments args) {
        bootstrapIfConfigured();
    }

    public boolean bootstrapIfConfigured() {
        if (login == null || login.isBlank() || password == null || password.isBlank()) {
            return false;
        }
        String normalizedLogin = login.trim().toLowerCase(Locale.ROOT);
        if (!AuthService.isValidLoginName(normalizedLogin)) {
            throw new IllegalStateException("TASS_BOOTSTRAP_ADMIN_LOGIN violates ^[a-z0-9._-]+$ (length 3-100)");
        }
        if (!AuthService.isValidPassword(password)) {
            throw new IllegalStateException("TASS_BOOTSTRAP_ADMIN_PASSWORD must be 8-128 non-blank characters");
        }
        String normalizedEmail = (email == null || email.isBlank()) ? null : email.trim().toLowerCase(Locale.ROOT);
        if (normalizedEmail != null && !AuthService.isValidEmail(normalizedEmail)) {
            throw new IllegalStateException("TASS_BOOTSTRAP_ADMIN_EMAIL is not a valid email address");
        }
        String normalizedDisplayName = (displayName == null || displayName.isBlank())
            ? "Quản trị viên hệ thống"
            : displayName.trim();

        Long schoolId = (schoolCode != null && !schoolCode.isBlank())
            ? userAccounts.findSchoolIdByCode(schoolCode.trim()).orElse(null)
            : userAccounts.findFirstSchoolId().orElse(null);
        if (schoolId == null) {
            log.warn("Skipping admin bootstrap because target school does not exist yet (schoolCode={}).", schoolCode);
            return false;
        }
        if (userAccounts.hasAdministratorInSchool(schoolId)) {
            return false;
        }
        if (userAccounts.existsByLoginNameCi(normalizedLogin)) {
            return false;
        }
        if (normalizedEmail != null && userAccounts.existsByEmailCi(normalizedEmail)) {
            return false;
        }

        String encodedPassword = passwordEncoder.encode(password);
        transactions.executeWithoutResult(status -> {
            long adminRoleId = userAccounts.findRoleIdByCode("ADMINISTRATOR")
                .orElseThrow(() -> new IllegalStateException("Missing ADMINISTRATOR role in role table"));
            long userId = userAccounts.insertBootstrapAccount(
                schoolId,
                normalizedLogin,
                normalizedEmail,
                normalizedDisplayName,
                encodedPassword
            );
            userAccounts.assignRole(userId, adminRoleId);
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("login_name", normalizedLogin);
            after.put("school_id", schoolId);
            after.put("email_linked", normalizedEmail != null);
            userAccounts.writeAudit(
                userId,
                "ADMIN_BOOTSTRAP",
                "USER_ACCOUNT",
                Long.toString(userId),
                "SUCCESS",
                null,
                after
            );
        });
        log.info("Bootstrapped initial ADMINISTRATOR account '{}' for schoolId={}.", normalizedLogin, schoolId);
        return true;
    }
}
