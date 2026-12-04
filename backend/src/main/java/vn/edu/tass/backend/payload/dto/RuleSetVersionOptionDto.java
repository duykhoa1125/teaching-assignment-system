package vn.edu.tass.backend.payload.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record RuleSetVersionOptionDto(
    Long id,
    String ruleSetCode,
    Integer versionNo,
    String institutionType,
    String status,
    LocalDate validFrom,
    LocalDate validTo,
    boolean confirmed,
    OffsetDateTime confirmedAt
) {
}
