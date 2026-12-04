package vn.edu.tass.backend.payload.request;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ResetAccountPasswordRequest(
    @NotBlank(message = "Không được để trống mật khẩu mới") String newPassword,
    Boolean mustChangePassword
) {}
