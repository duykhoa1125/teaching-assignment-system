package vn.edu.tass.backend.payload.request;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ChangePasswordRequest(
    @NotBlank(message = "Không được để trống mật khẩu hiện tại") String currentPassword,
    @NotBlank(message = "Không được để trống mật khẩu mới") String newPassword
) {}
