package vn.edu.tass.backend.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.tass.backend.payload.dto.AuthSessionResponse;
import vn.edu.tass.backend.payload.dto.CsrfTokenResponse;
import vn.edu.tass.backend.payload.request.ChangePasswordRequest;
import vn.edu.tass.backend.payload.request.ChangeUsernameRequest;
import vn.edu.tass.backend.payload.request.LinkEmailRequest;
import vn.edu.tass.backend.payload.request.LoginRequest;
import vn.edu.tass.backend.payload.request.SelectRoleRequest;
import vn.edu.tass.backend.security.TassUserPrincipal;
import vn.edu.tass.backend.service.AuthService;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Xác thực & Phiên")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @GetMapping("/csrf")
    @Operation(summary = "Cấp hoặc làm mới CSRF token cho SPA và Swagger UI")
    public CsrfTokenResponse csrf(CsrfToken csrfToken) {
        return new CsrfTokenResponse(
            csrfToken.getHeaderName(),
            csrfToken.getParameterName(),
            csrfToken.getToken()
        );
    }

    @PostMapping("/login")
    @Operation(summary = "Đăng nhập bằng tên đăng nhập hoặc email đã liên kết")
    public AuthSessionResponse login(
        @Valid @RequestBody LoginRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.login(request, httpRequest, httpResponse);
    }

    @GetMapping("/session")
    @Operation(summary = "Lấy thông tin phiên đăng nhập hiện tại")
    public AuthSessionResponse session(
        @AuthenticationPrincipal TassUserPrincipal principal,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.getSession(principal, httpRequest, httpResponse);
    }

    @PostMapping("/select-role")
    @Operation(summary = "Chuyển vai trò đang sử dụng trong phiên cho tài khoản đa vai trò")
    public AuthSessionResponse selectRole(
        @AuthenticationPrincipal TassUserPrincipal principal,
        @Valid @RequestBody SelectRoleRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.selectRole(principal, request, httpRequest, httpResponse);
    }

    @PostMapping("/link-email")
    @Operation(summary = "Liên kết email cá nhân (một lần duy nhất)")
    public AuthSessionResponse linkEmail(
        @AuthenticationPrincipal TassUserPrincipal principal,
        @Valid @RequestBody LinkEmailRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.linkEmail(principal, request, httpRequest, httpResponse);
    }

    @PostMapping("/change-username")
    @Operation(summary = "Đổi tên đăng nhập cá nhân (một lần duy nhất)")
    public AuthSessionResponse changeUsername(
        @AuthenticationPrincipal TassUserPrincipal principal,
        @Valid @RequestBody ChangeUsernameRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.changeUsername(principal, request, httpRequest, httpResponse);
    }

    @PostMapping("/change-password")
    @Operation(summary = "Đổi mật khẩu (yêu cầu đã liên kết email, không giới hạn số lần)")
    public AuthSessionResponse changePassword(
        @AuthenticationPrincipal TassUserPrincipal principal,
        @Valid @RequestBody ChangePasswordRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        return authService.changePassword(principal, request, httpRequest, httpResponse);
    }

    @PostMapping("/logout")
    @Operation(summary = "Đăng xuất và hủy phiên hiện tại")
    public ResponseEntity<Void> logout(
        @AuthenticationPrincipal TassUserPrincipal principal,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        authService.logout(principal, httpRequest, httpResponse);
        return ResponseEntity.noContent().build();
    }
}
