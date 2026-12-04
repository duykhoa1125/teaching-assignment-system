package vn.edu.tass.backend.payload.dto;

import java.time.OffsetDateTime;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record OptimizationConfigOptionDto(
    Long id,
    String configCode,
    Integer versionNo,
    Integer timeLimitSeconds,
    boolean confirmed,
    OffsetDateTime confirmedAt
) {
}
