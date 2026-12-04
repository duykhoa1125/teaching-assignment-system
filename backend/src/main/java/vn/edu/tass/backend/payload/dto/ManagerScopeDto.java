package vn.edu.tass.backend.payload.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ManagerScopeDto(
    long id,
    long gradeId,
    String gradeCode,
    String gradeName,
    long academicYearId,
    String yearCode,
    LocalDate validFrom,
    LocalDate validTo
) {}
