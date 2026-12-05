package vn.edu.tass.backend.payload.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record RuleDefinitionOptionDto(
    long id,
    long ruleSetVersionId,
    String ruleSetCode,
    String ruleCode,
    String ruleType,
    String sourceDocument,
    LocalDate validFrom,
    LocalDate validTo
) {}
