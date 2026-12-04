package vn.edu.tass.backend.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.tass.backend.exception.AuthException;
import vn.edu.tass.backend.exception.NotFoundException;
import vn.edu.tass.backend.payload.dto.AdminAccountDto;
import vn.edu.tass.backend.payload.dto.ManagerScopeDto;
import vn.edu.tass.backend.payload.request.CreateAdminAccountRequest;
import vn.edu.tass.backend.payload.request.ManagerScopeInput;
import vn.edu.tass.backend.payload.request.ResetAccountPasswordRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountRolesRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountScopesRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountStatusRequest;
import vn.edu.tass.backend.repository.UserAccountRepository;
import vn.edu.tass.backend.repository.UserAccountRepository.AcademicYearWindow;
import vn.edu.tass.backend.repository.UserAccountRepository.AdminAccountRow;
import vn.edu.tass.backend.repository.UserAccountRepository.ManagerScopeRow;
import vn.edu.tass.backend.security.TassUserPrincipal;

@Service
public class AdminAccountService {
    private static final int MAX_DISPLAY_NAME_LENGTH = 150;
    private static final Set<String> ALLOWED_ROLES = Set.of("ADMINISTRATOR", "ACADEMIC_MANAGER", "TEACHER");
    private static final Set<String> ALLOWED_STATUSES = Set.of("ACTIVE", "LOCKED", "DISABLED");

    private final UserAccountRepository userAccounts;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final TransactionTemplate transactions;

    private record ScopeKey(long gradeId, long academicYearId) {}
    private record ResolvedRoles(List<String> codes, List<Long> ids) {}

    public AdminAccountService(
        UserAccountRepository userAccounts,
        PasswordEncoder passwordEncoder,
        AuthService authService,
        TransactionTemplate transactions
    ) {
        this.userAccounts = userAccounts;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
        this.transactions = transactions;
    }

    public List<AdminAccountDto> list(
        TassUserPrincipal admin,
        String q,
        String roleCode,
        String status,
        Integer limit,
        Integer offset
    ) {
        requireAdmin(admin);
        int resolvedLimit = limit == null ? 20 : limit;
        int resolvedOffset = offset == null ? 0 : offset;
        if (resolvedLimit < 1 || resolvedLimit > 100 || resolvedOffset < 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Tham số limit (1..100) hoặc offset (>=0) không hợp lệ.");
        }
        String resolvedRole = null;
        if (roleCode != null && !roleCode.isBlank()) {
            resolvedRole = roleCode.trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_ROLES.contains(resolvedRole)) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Mã vai trò không hợp lệ.");
            }
        }
        String resolvedStatus = null;
        if (status != null && !status.isBlank()) {
            resolvedStatus = status.trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_STATUSES.contains(resolvedStatus)) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Trạng thái tài khoản không hợp lệ.");
            }
        }

        List<AdminAccountRow> rows = userAccounts.listAccountsBySchool(
            admin.getSchoolId(),
            q,
            resolvedRole,
            resolvedStatus,
            resolvedLimit,
            resolvedOffset
        );
        if (rows.isEmpty()) {
            return List.of();
        }
        List<Long> ids = rows.stream().map(AdminAccountRow::id).toList();
        Map<Long, List<String>> rolesByUser = userAccounts.findRoleCodesByUserIds(ids);
        Map<Long, List<ManagerScopeRow>> scopesByUser = userAccounts.findManagerScopesByUserIds(ids);
        return rows.stream()
            .map(row -> toDto(
                row,
                rolesByUser.getOrDefault(row.id(), List.of()),
                scopesByUser.getOrDefault(row.id(), List.of())
            ))
            .toList();
    }

    public AdminAccountDto getById(TassUserPrincipal admin, long id) {
        requireAdmin(admin);
        AdminAccountRow row = requireSameSchoolAccount(id, admin);
        return hydrateDto(row);
    }

    public AdminAccountDto create(TassUserPrincipal admin, CreateAdminAccountRequest request) {
        requireAdmin(admin);
        String loginName = request.loginName().trim().toLowerCase(Locale.ROOT);
        if (!AuthService.isValidLoginName(loginName)) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Tên đăng nhập phải dài 3-100 ký tự và chỉ gồm chữ thường, số hoặc . _ -"
            );
        }
        String displayName = request.displayName().trim();
        if (displayName.isEmpty() || displayName.length() > MAX_DISPLAY_NAME_LENGTH) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Tên hiển thị phải dài từ 1 đến 150 ký tự."
            );
        }
        if (!AuthService.isValidPassword(request.initialPassword())) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Mật khẩu khởi tạo phải dài từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng."
            );
        }

        ResolvedRoles resolvedRoles = validateAndResolveRoles(request.roles());
        List<ManagerScopeInput> scopes = request.managerScopes() == null ? List.of() : request.managerScopes();
        validateScopes(admin.getSchoolId(), scopes);

        if (userAccounts.existsByLoginNameCi(loginName)) {
            throw new AuthException(HttpStatus.CONFLICT, "DUPLICATE_RESOURCE", "Tên đăng nhập đã tồn tại.");
        }
        Long teacherId = request.teacherId();
        if (teacherId != null) {
            Long teacherSchoolId = userAccounts.findTeacherSchoolId(teacherId).orElse(null);
            if (teacherSchoolId == null || !teacherSchoolId.equals(admin.getSchoolId())) {
                throw new AuthException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_TEACHER",
                    "Giáo viên không tồn tại hoặc không thuộc trường đang quản lý."
                );
            }
            if (userAccounts.existsByTeacherId(teacherId)) {
                throw new AuthException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_RESOURCE",
                    "Giáo viên này đã được liên kết với một tài khoản khác."
                );
            }
        }

        String encodedPassword = passwordEncoder.encode(request.initialPassword());
        boolean mustChange = Boolean.TRUE.equals(request.mustChangePassword());
        Long createdId = transactions.execute(status -> {
            long newId = userAccounts.insertAccount(
                admin.getSchoolId(),
                teacherId,
                loginName,
                displayName,
                encodedPassword,
                mustChange
            );
            userAccounts.replaceRoles(newId, resolvedRoles.ids());
            if (!scopes.isEmpty()) {
                userAccounts.replaceManagerScopes(newId, scopes);
            }
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("login_name", loginName);
            after.put("display_name", displayName);
            after.put("school_id", admin.getSchoolId());
            after.put("teacher_id", teacherId);
            after.put("roles", resolvedRoles.codes());
            after.put("scope_count", scopes.size());
            after.put("must_change_password", mustChange);
            userAccounts.writeAudit(
                admin.getUserId(),
                "ADMIN_CREATE_ACCOUNT",
                "USER_ACCOUNT",
                Long.toString(newId),
                "SUCCESS",
                null,
                after
            );
            return newId;
        });
        if (createdId == null) {
            throw new IllegalStateException("Failed to create account");
        }
        return getById(admin, createdId);
    }

    public AdminAccountDto updateRoles(TassUserPrincipal admin, long id, UpdateAccountRolesRequest request) {
        requireAdmin(admin);
        AdminAccountRow target = requireSameSchoolAccount(id, admin);
        ResolvedRoles resolved = validateAndResolveRoles(request.roles());
        if (target.id() == admin.getUserId() && !resolved.codes().contains("ADMINISTRATOR")) {
            throw new AuthException(
                HttpStatus.CONFLICT,
                "SELF_ADMIN_ROLE_REQUIRED",
                "Không thể tự gỡ vai trò quản trị viên của chính mình."
            );
        }

        transactions.executeWithoutResult(status -> {
            List<String> beforeRoles = userAccounts.findRoleCodesByUserId(target.id());
            userAccounts.replaceRoles(target.id(), resolved.ids());
            userAccounts.writeAudit(
                admin.getUserId(),
                "ADMIN_UPDATE_ROLES",
                "USER_ACCOUNT",
                Long.toString(target.id()),
                "SUCCESS",
                Map.of("roles", beforeRoles),
                Map.of("roles", resolved.codes())
            );
        });
        return getById(admin, target.id());
    }

    public AdminAccountDto updateScopes(TassUserPrincipal admin, long id, UpdateAccountScopesRequest request) {
        requireAdmin(admin);
        AdminAccountRow target = requireSameSchoolAccount(id, admin);
        List<ManagerScopeInput> scopes = request.managerScopes();
        validateScopes(target.schoolId(), scopes);

        transactions.executeWithoutResult(status -> {
            int beforeCount = userAccounts.findManagerScopesByUserId(target.id()).size();
            userAccounts.replaceManagerScopes(target.id(), scopes);
            userAccounts.writeAudit(
                admin.getUserId(),
                "ADMIN_UPDATE_SCOPES",
                "USER_ACCOUNT",
                Long.toString(target.id()),
                "SUCCESS",
                Map.of("scope_count", beforeCount),
                Map.of("scope_count", scopes.size())
            );
        });
        return getById(admin, target.id());
    }

    public AdminAccountDto updateStatus(TassUserPrincipal admin, long id, UpdateAccountStatusRequest request) {
        requireAdmin(admin);
        AdminAccountRow target = requireSameSchoolAccount(id, admin);
        String nextStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_STATUSES.contains(nextStatus)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Trạng thái tài khoản chỉ nhận ACTIVE, LOCKED hoặc DISABLED.");
        }
        if (target.id() == admin.getUserId() && !"ACTIVE".equals(nextStatus)) {
            throw new AuthException(
                HttpStatus.CONFLICT,
                "SELF_STATUS_CHANGE_FORBIDDEN",
                "Không thể tự khóa hoặc vô hiệu hóa tài khoản đang đăng nhập của chính mình."
            );
        }

        transactions.executeWithoutResult(status -> {
            userAccounts.updateStatus(target.id(), nextStatus);
            userAccounts.writeAudit(
                admin.getUserId(),
                "ADMIN_UPDATE_STATUS",
                "USER_ACCOUNT",
                Long.toString(target.id()),
                "SUCCESS",
                Map.of("status", target.status()),
                Map.of("status", nextStatus)
            );
        });

        if (!"ACTIVE".equals(nextStatus)) {
            authService.expireAllSessions(target.id());
        }
        return getById(admin, target.id());
    }

    public AdminAccountDto resetPassword(TassUserPrincipal admin, long id, ResetAccountPasswordRequest request) {
        requireAdmin(admin);
        AdminAccountRow target = requireSameSchoolAccount(id, admin);
        if (!AuthService.isValidPassword(request.newPassword())) {
            throw new AuthException(
                HttpStatus.BAD_REQUEST,
                "INVALID_REQUEST",
                "Mật khẩu mới phải dài từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng."
            );
        }
        String encoded = passwordEncoder.encode(request.newPassword());
        boolean mustChange = Boolean.TRUE.equals(request.mustChangePassword());

        transactions.executeWithoutResult(status -> {
            userAccounts.resetPassword(target.id(), encoded, mustChange);
            userAccounts.writeAudit(
                admin.getUserId(),
                "ADMIN_RESET_PASSWORD",
                "USER_ACCOUNT",
                Long.toString(target.id()),
                "SUCCESS",
                null,
                Map.of("password_reset", true, "must_change_password", mustChange)
            );
        });

        authService.expireAllSessions(target.id());
        return getById(admin, target.id());
    }

    private void requireAdmin(TassUserPrincipal principal) {
        if (principal == null) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Cần đăng nhập để truy cập tài nguyên này.");
        }
        if (!principal.hasRole("ADMINISTRATOR")) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCESS_DENIED", "Chỉ quản trị viên mới được quản lý tài khoản.");
        }
    }

    private AdminAccountRow requireSameSchoolAccount(long id, TassUserPrincipal admin) {
        if (id <= 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "ID tài khoản phải là số nguyên dương.");
        }
        AdminAccountRow row = userAccounts.findAdminAccountById(id)
            .orElseThrow(() -> new NotFoundException("Không tìm thấy tài khoản #" + id));
        if (row.schoolId() != admin.getSchoolId()) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCESS_DENIED", "Không được truy cập tài khoản thuộc trường khác.");
        }
        return row;
    }

    private ResolvedRoles validateAndResolveRoles(List<String> rawRoles) {
        Set<String> uniqueCodes = new LinkedHashSet<>();
        for (String raw : rawRoles) {
            String normalized = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_ROLES.contains(normalized)) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Vai trò không hợp lệ: " + normalized);
            }
            uniqueCodes.add(normalized);
        }
        if (uniqueCodes.isEmpty()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Phải gán ít nhất một vai trò.");
        }
        List<Long> roleIds = new ArrayList<>();
        for (String code : uniqueCodes) {
            Long roleId = userAccounts.findRoleIdByCode(code)
                .orElseThrow(() -> new IllegalStateException("Missing system role in DB: " + code));
            roleIds.add(roleId);
        }
        return new ResolvedRoles(List.copyOf(uniqueCodes), List.copyOf(roleIds));
    }

    private void validateScopes(long schoolId, List<ManagerScopeInput> scopes) {
        Set<ScopeKey> seen = new LinkedHashSet<>();
        for (ManagerScopeInput scope : scopes) {
            if (scope.validTo() != null && scope.validTo().isBefore(scope.validFrom())) {
                throw new AuthException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_REQUEST",
                    "Ngày kết thúc hiệu lực phạm vi phải lớn hơn hoặc bằng ngày bắt đầu."
                );
            }
            ScopeKey key = new ScopeKey(scope.gradeId(), scope.academicYearId());
            if (!seen.add(key)) {
                throw new AuthException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_REQUEST",
                    "Trùng lặp cặp khối lớp và năm học trong danh sách phạm vi."
                );
            }
            if (!userAccounts.existsGradeById(scope.gradeId())) {
                throw new AuthException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_SCOPE",
                    "Không tìm thấy khối lớp #" + scope.gradeId()
                );
            }
            AcademicYearWindow year = userAccounts.findAcademicYearWindow(scope.academicYearId())
                .orElseThrow(() -> new AuthException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_SCOPE",
                    "Không tìm thấy năm học #" + scope.academicYearId()
                ));
            if (year.schoolId() != schoolId) {
                throw new AuthException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_SCOPE",
                    "Năm học không thuộc trường đang quản lý."
                );
            }
            boolean startsOutOfRange = scope.validFrom().isBefore(year.startsOn()) || scope.validFrom().isAfter(year.endsOn());
            boolean endsOutOfRange = scope.validTo() != null && scope.validTo().isAfter(year.endsOn());
            if (startsOutOfRange || endsOutOfRange) {
                throw new AuthException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_SCOPE",
                    "Khoảng hiệu lực phạm vi nằm ngoài khung thời gian của năm học."
                );
            }
        }
    }

    private AdminAccountDto hydrateDto(AdminAccountRow row) {
        List<String> roles = userAccounts.findRoleCodesByUserId(row.id());
        List<ManagerScopeRow> scopes = userAccounts.findManagerScopesByUserId(row.id());
        return toDto(row, roles, scopes);
    }

    private static AdminAccountDto toDto(
        AdminAccountRow row,
        List<String> roles,
        List<ManagerScopeRow> scopes
    ) {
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
        return new AdminAccountDto(
            row.id(),
            row.schoolId(),
            row.teacherId(),
            row.teacherCode(),
            row.teacherFullName(),
            row.loginName(),
            row.email(),
            row.email() != null,
            row.emailLinkedAt(),
            row.usernameChangedAt() != null,
            row.usernameChangedAt(),
            row.displayName(),
            row.status(),
            row.mustChangePassword(),
            row.passwordUpdatedAt(),
            roles,
            scopeDtos
        );
    }
}
