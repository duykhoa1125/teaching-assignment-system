package vn.edu.tass.backend.payload.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.time.OffsetDateTime;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuthSessionResponse(
    long userId,
    long schoolId,
    Long teacherId,
    String loginName,
    String email,
    boolean emailLinked,
    OffsetDateTime emailLinkedAt,
    boolean canChangeUsername,
    OffsetDateTime usernameChangedAt,
    boolean canChangePassword,
    String displayName,
    String status,
    boolean mustChangePassword,
    OffsetDateTime passwordUpdatedAt,
    List<String> roles,
    String activeRole,
    List<ManagerScopeDto> managerScopes
) {}
