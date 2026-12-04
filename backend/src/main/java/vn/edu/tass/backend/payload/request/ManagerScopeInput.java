package vn.edu.tass.backend.payload.request;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ManagerScopeInput(
    @NotNull(message = "Không được để trống khối lớp") @Positive Long gradeId,
    @NotNull(message = "Không được để trống năm học") @Positive Long academicYearId,
    @NotNull(message = "Không được để trống ngày bắt đầu hiệu lực") LocalDate validFrom,
    LocalDate validTo
) {}
