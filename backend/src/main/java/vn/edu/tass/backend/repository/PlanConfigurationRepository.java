package vn.edu.tass.backend.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.edu.tass.backend.payload.dto.OptimizationConfigOptionDto;
import vn.edu.tass.backend.payload.dto.RuleSetVersionOptionDto;

@Repository
public class PlanConfigurationRepository {
    private final JdbcTemplate jdbc;

    public PlanConfigurationRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<OptimizationConfigOptionDto> findOptimizationConfigs(boolean confirmedOnly) {
        StringBuilder sql = new StringBuilder("""
            SELECT id, config_code, version_no, time_limit_seconds, confirmed_by, confirmed_at
            FROM optimization_config
            """);
        if (confirmedOnly) {
            sql.append(" WHERE confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL");
        }
        sql.append(" ORDER BY config_code ASC, version_no DESC, id DESC");
        return jdbc.query(sql.toString(), (rs, rowNum) -> {
            OffsetDateTime confirmedAt = rs.getObject("confirmed_at", OffsetDateTime.class);
            boolean confirmed = rs.getObject("confirmed_by") != null && confirmedAt != null;
            return new OptimizationConfigOptionDto(
                rs.getLong("id"),
                rs.getString("config_code"),
                rs.getInt("version_no"),
                rs.getInt("time_limit_seconds"),
                confirmed,
                confirmedAt
            );
        });
    }

    public List<RuleSetVersionOptionDto> findRuleSetVersions(
        boolean confirmedOnly,
        String institutionType
    ) {
        String normalizedType =
            institutionType != null && !institutionType.isBlank()
                ? institutionType.trim()
                : null;
        StringBuilder sql = new StringBuilder("""
            SELECT id, rule_set_code, version_no, institution_type, status, valid_from, valid_to,
                   confirmed_by, confirmed_at
            FROM rule_set_version
            WHERE 1 = 1
            """);
        if (confirmedOnly) {
            sql.append(" AND confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL");
        }
        if (normalizedType != null) {
            sql.append(" AND UPPER(institution_type) = UPPER(?)");
        }
        sql.append(" ORDER BY rule_set_code ASC, version_no DESC, id DESC");

        Object[] params = normalizedType != null
            ? new Object[] { normalizedType }
            : new Object[] {};
        return jdbc.query(sql.toString(), (rs, rowNum) -> {
            OffsetDateTime confirmedAt = rs.getObject("confirmed_at", OffsetDateTime.class);
            boolean confirmed = rs.getObject("confirmed_by") != null && confirmedAt != null;
            return new RuleSetVersionOptionDto(
                rs.getLong("id"),
                rs.getString("rule_set_code"),
                rs.getInt("version_no"),
                rs.getString("institution_type"),
                rs.getString("status"),
                rs.getObject("valid_from", LocalDate.class),
                rs.getObject("valid_to", LocalDate.class),
                confirmed,
                confirmedAt
            );
        }, params);
    }
}
