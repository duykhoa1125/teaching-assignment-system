package vn.edu.tass.backend.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.tass.backend.payload.dto.AdminAccountDto;
import vn.edu.tass.backend.payload.request.CreateAdminAccountRequest;
import vn.edu.tass.backend.payload.request.ResetAccountPasswordRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountRolesRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountScopesRequest;
import vn.edu.tass.backend.payload.request.UpdateAccountStatusRequest;
import vn.edu.tass.backend.security.TassUserPrincipal;
import vn.edu.tass.backend.service.AdminAccountService;

@RestController
@RequestMapping("/api/admin/accounts")
@PreAuthorize("hasRole('ADMINISTRATOR')")
@Tag(name = "Quản trị tài khoản")
public class AdminAccountController {
    private final AdminAccountService adminAccounts;

    public AdminAccountController(AdminAccountService adminAccounts) {
        this.adminAccounts = adminAccounts;
    }

    @GetMapping
    @Operation(summary = "Liệt kê tài khoản thuộc trường của quản trị viên")
    public List<AdminAccountDto> list(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @RequestParam(name = "q", required = false) String q,
        @RequestParam(name = "role_code", required = false) String roleCode,
        @RequestParam(name = "status", required = false) String status,
        @RequestParam(name = "limit", required = false) Integer limit,
        @RequestParam(name = "offset", required = false) Integer offset
    ) {
        return adminAccounts.list(admin, q, roleCode, status, limit, offset);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem chi tiết một tài khoản thuộc trường")
    public AdminAccountDto getById(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @PathVariable("id") long id
    ) {
        return adminAccounts.getById(admin, id);
    }

    @PostMapping
    @Operation(summary = "Cấp tài khoản mới (không nhận email; user tự liên kết sau)")
    public ResponseEntity<AdminAccountDto> create(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @Valid @RequestBody CreateAdminAccountRequest request
    ) {
        AdminAccountDto created = adminAccounts.create(admin, request);
        return ResponseEntity.created(URI.create("/api/admin/accounts/" + created.id())).body(created);
    }

    @PutMapping("/{id}/roles")
    @Operation(summary = "Cập nhật danh sách vai trò của tài khoản")
    public AdminAccountDto updateRoles(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @PathVariable("id") long id,
        @Valid @RequestBody UpdateAccountRolesRequest request
    ) {
        return adminAccounts.updateRoles(admin, id, request);
    }

    @PutMapping("/{id}/scopes")
    @Operation(summary = "Cập nhật phạm vi quản lý khối và năm học của tài khoản")
    public AdminAccountDto updateScopes(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @PathVariable("id") long id,
        @Valid @RequestBody UpdateAccountScopesRequest request
    ) {
        return adminAccounts.updateScopes(admin, id, request);
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Cập nhật trạng thái tài khoản (ACTIVE, LOCKED, DISABLED) và thu hồi phiên khi khóa")
    public AdminAccountDto updateStatus(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @PathVariable("id") long id,
        @Valid @RequestBody UpdateAccountStatusRequest request
    ) {
        return adminAccounts.updateStatus(admin, id, request);
    }

    @PostMapping("/{id}/reset-password")
    @Operation(summary = "Đặt lại mật khẩu cho tài khoản và thu hồi mọi phiên đang hoạt động")
    public AdminAccountDto resetPassword(
        @AuthenticationPrincipal TassUserPrincipal admin,
        @PathVariable("id") long id,
        @Valid @RequestBody ResetAccountPasswordRequest request
    ) {
        return adminAccounts.resetPassword(admin, id, request);
    }
}
