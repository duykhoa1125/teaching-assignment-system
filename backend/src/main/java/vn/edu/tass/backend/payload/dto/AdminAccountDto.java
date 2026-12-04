package vn.edu.tass.backend.payload.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.time.OffsetDateTime;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminAccountDto(
    long id,
    long schoolId,
    Long teacherId,
    String teacherCode,
    String teacherFullName,
    String loginName,
    String email,
    boolean emailLinked,
    OffsetDateTime emailLinkedAt,
    boolean usernameChanged,
    OffsetDateTime usernameChangedAt,
    String displayName,
    String status,
    boolean mustChangePassword,
    OffsetDateTime passwordUpdatedAt,
    List<String> roles,
    List<ManagerScopeDto> managerScopes
) {}
