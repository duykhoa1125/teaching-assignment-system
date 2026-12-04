package vn.edu.tass.backend.payload.request;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Positive;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateAdminAccountRequest(
    @NotBlank(message = "Không được để trống tên đăng nhập") String loginName,
    @NotBlank(message = "Không được để trống tên hiển thị") String displayName,
    @NotBlank(message = "Không được để trống mật khẩu khởi tạo") String initialPassword,
    @Positive Long teacherId,
    @NotEmpty(message = "Phải gán ít nhất một vai trò") List<@NotBlank String> roles,
    @Valid List<ManagerScopeInput> managerScopes,
    Boolean mustChangePassword
) {}
