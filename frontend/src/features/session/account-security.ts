import { ApiError } from '../../shared/api/http.ts';

export const USERNAME_PATTERN = /^[a-z0-9._-]+$/;
export const EMAIL_PATTERN =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeUsernameInput(raw: string): string {
    return raw.trim().toLowerCase();
}

export function normalizeEmailInput(raw: string): string {
    return raw.trim().toLowerCase();
}

export function validateChangeUsername(
    raw: string,
    currentLoginName: string,
): string | null {
    const normalized = normalizeUsernameInput(raw);
    if (!normalized) {
        return 'Vui lòng nhập tên đăng nhập mới.';
    }
    if (normalized.length < 3 || normalized.length > 100) {
        return 'Tên đăng nhập phải dài từ 3 đến 100 ký tự.';
    }
    if (!USERNAME_PATTERN.test(normalized)) {
        return 'Chỉ được dùng chữ thường a–z, chữ số 0–9 và ký tự ., _, -.';
    }
    if (normalized === currentLoginName.trim().toLowerCase()) {
        return 'Tên đăng nhập mới phải khác tên đăng nhập hiện tại.';
    }
    return null;
}

export function validateLinkEmail(raw: string): string | null {
    const normalized = normalizeEmailInput(raw);
    if (!normalized) {
        return 'Vui lòng nhập địa chỉ email cá nhân.';
    }
    if (normalized.length > 255) {
        return 'Địa chỉ email không được vượt quá 255 ký tự.';
    }
    if (!EMAIL_PATTERN.test(normalized)) {
        return 'Địa chỉ email không đúng định dạng.';
    }
    return null;
}

export type ChangePasswordValidationErrors = {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
};

export function validateChangePassword(input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}): ChangePasswordValidationErrors {
    const errors: ChangePasswordValidationErrors = {};
    if (!input.currentPassword) {
        errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
    }
    if (!input.newPassword || !input.newPassword.trim()) {
        errors.newPassword = 'Mật khẩu mới không được để trống.';
    } else if (input.newPassword.length < 8 || input.newPassword.length > 128) {
        errors.newPassword = 'Mật khẩu mới phải dài từ 8 đến 128 ký tự.';
    } else if (input.newPassword === input.currentPassword) {
        errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    }
    if (!input.confirmPassword) {
        errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
    } else if (input.confirmPassword !== input.newPassword) {
        errors.confirmPassword = 'Xác nhận mật khẩu chưa khớp.';
    }
    return errors;
}

export function formatSecurityApiError(error: unknown): string {
    if (error instanceof ApiError) {
        switch (error.code) {
            case 'USERNAME_ALREADY_CHANGED':
                return 'Tài khoản này đã sử dụng hết 1 lần đổi tên đăng nhập.';
            case 'EMAIL_ALREADY_LINKED':
                return 'Email cá nhân đã được liên kết cố định trước đó và không thể thay đổi.';
            case 'DUPLICATE_RESOURCE':
                return (
                    error.message ||
                    'Tên đăng nhập hoặc email đã được sử dụng bởi tài khoản khác.'
                );
            case 'EMAIL_LINK_REQUIRED':
                return 'Bạn cần liên kết email cá nhân trước khi đổi mật khẩu.';
            case 'INVALID_CURRENT_PASSWORD':
                return 'Mật khẩu hiện tại không chính xác.';
            case 'INVALID_REQUEST':
                return error.message || 'Thông tin gửi lên chưa hợp lệ.';
            case 'CSRF_INVALID':
                return 'Mã bảo mật CSRF không còn hợp lệ. Vui lòng thử lại.';
            case 'AUTHENTICATION_REQUIRED':
            case 'SESSION_EXPIRED':
                return 'Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.';
            default:
                return (
                    error.message || 'Không thể cập nhật thiết lập tài khoản.'
                );
        }
    }
    if (error instanceof Error && error.message.trim()) {
        return error.message;
    }
    return 'Không thể cập nhật thiết lập tài khoản.';
}
