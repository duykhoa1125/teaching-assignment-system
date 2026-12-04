package vn.edu.tass.backend.payload.request;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record LoginRequest(
    @NotBlank(message = "Không được để trống tên đăng nhập hoặc email") String login,
    @NotBlank(message = "Không được để trống mật khẩu") String password
) {}
