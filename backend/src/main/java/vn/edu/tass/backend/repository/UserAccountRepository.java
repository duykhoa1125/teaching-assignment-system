package vn.edu.tass.backend.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Repository;

/**
 * JDBC repository for authentication, account identity updates, scopes, and audit logging.
 * Uses JdbcTemplate to preserve the strict 20-bean JpaRepository contract.
 */
@Repository
public class UserAccountRepository {
    private static final String BASE_SELECT = """
        SELECT id, school_id, teacher_id, login_name, email, email_linked_at,
               username_changed_at, display_name, credential_hash, status,
               must_change_password, password_updated_at
        FROM user_account
        """;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public UserAccountRepository(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record UserAccountRecord(
        long id,
        long schoolId,
        Long teacherId,
        String loginName,
        String email,
        OffsetDateTime emailLinkedAt,
        OffsetDateTime usernameChangedAt,
        String displayName,
        String credentialHash,
        String status,
        boolean mustChangePassword,
        OffsetDateTime passwordUpdatedAt
    ) {}

    public record ManagerScopeRow(
        long id,
        long gradeId,
        String gradeCode,
        String gradeName,
        long academicYearId,
        String yearCode,
        LocalDate validFrom,
        LocalDate validTo
    ) {}

    public Optional<UserAccountRecord> findByLoginOrEmail(String normalizedLogin) {
        var rows = jdbc.query(
            BASE_SELECT + " WHERE lower(login_name) = ? OR (email IS NOT NULL AND lower(email) = ?)",
            UserAccountRepository::mapAccount,
            normalizedLogin,
            normalizedLogin
        );
        return rows.stream().findFirst();
    }

    public Optional<UserAccountRecord> findById(long userId) {
        var rows = jdbc.query(BASE_SELECT + " WHERE id = ?", UserAccountRepository::mapAccount, userId);
        return rows.stream().findFirst();
    }

    public Optional<String> findStatusById(long userId) {
        var rows = jdbc.queryForList("SELECT status FROM user_account WHERE id = ?", String.class, userId);
        return rows.stream().findFirst();
    }

    public List<String> findRoleCodesByUserId(long userId) {
        return jdbc.queryForList("""
            SELECT r.role_code
            FROM user_role ur
            JOIN role r ON r.id = ur.role_id
            WHERE ur.user_id = ?
            ORDER BY r.id
            """, String.class, userId);
    }

    public List<ManagerScopeRow> findManagerScopesByUserId(long userId) {
        return jdbc.query("""
            SELECT ms.id, ms.grade_id, g.grade_code, g.name AS grade_name,
                   ms.academic_year_id, ay.year_code, ms.valid_from, ms.valid_to
            FROM manager_scope ms
            JOIN grade g ON g.id = ms.grade_id
            JOIN academic_year ay ON ay.id = ms.academic_year_id
            WHERE ms.user_id = ?
            ORDER BY ay.starts_on DESC, g.grade_code ASC, ms.id ASC
            """, (rs, rowNum) -> new ManagerScopeRow(
            rs.getLong("id"),
            rs.getLong("grade_id"),
            rs.getString("grade_code"),
            rs.getString("grade_name"),
            rs.getLong("academic_year_id"),
            rs.getString("year_code"),
            rs.getObject("valid_from", LocalDate.class),
            rs.getObject("valid_to", LocalDate.class)
        ), userId);
    }

    public boolean existsByLoginNameCi(String normalizedLoginName) {
        Boolean exists = jdbc.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM user_account WHERE lower(login_name) = ?)",
            Boolean.class,
            normalizedLoginName
        );
        return Boolean.TRUE.equals(exists);
    }

    public boolean existsByEmailCi(String normalizedEmail) {
        Boolean exists = jdbc.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM user_account WHERE email IS NOT NULL AND lower(email) = ?)",
            Boolean.class,
            normalizedEmail
        );
        return Boolean.TRUE.equals(exists);
    }

    public int linkEmail(long userId, String normalizedEmail) {
        return jdbc.update("""
            UPDATE user_account
            SET email = ?, email_linked_at = now()
            WHERE id = ? AND email IS NULL AND email_linked_at IS NULL
            """, normalizedEmail, userId);
    }

    public int changeUsername(long userId, String normalizedUsername) {
        return jdbc.update("""
            UPDATE user_account
            SET login_name = ?, username_changed_at = now()
            WHERE id = ? AND username_changed_at IS NULL
            """, normalizedUsername, userId);
    }

    public int updatePassword(long userId, String encodedPassword) {
        return jdbc.update("""
            UPDATE user_account
            SET credential_hash = ?, password_updated_at = now(), must_change_password = FALSE
            WHERE id = ?
            """, encodedPassword, userId);
    }

    public Optional<Long> findSchoolIdByCode(String schoolCode) {
        var rows = jdbc.queryForList("SELECT id FROM school WHERE school_code = ?", Long.class, schoolCode);
        return rows.stream().findFirst();
    }

    public Optional<Long> findFirstSchoolId() {
        var rows = jdbc.queryForList("SELECT id FROM school ORDER BY id ASC LIMIT 1", Long.class);
        return rows.stream().findFirst();
    }

    public boolean hasAdministratorInSchool(long schoolId) {
        Boolean exists = jdbc.queryForObject("""
            SELECT EXISTS(
                SELECT 1
                FROM user_account ua
                JOIN user_role ur ON ur.user_id = ua.id
                JOIN role r ON r.id = ur.role_id
                WHERE ua.school_id = ? AND r.role_code = 'ADMINISTRATOR'
            )
            """, Boolean.class, schoolId);
        return Boolean.TRUE.equals(exists);
    }

    public Optional<Long> findRoleIdByCode(String roleCode) {
        var rows = jdbc.queryForList("SELECT id FROM role WHERE role_code = ?", Long.class, roleCode);
        return rows.stream().findFirst();
    }

    public long insertBootstrapAccount(
        long schoolId,
        String loginName,
        String email,
        String displayName,
        String encodedPassword
    ) {
        if (email != null) {
            Long id = jdbc.queryForObject("""
                INSERT INTO user_account(
                    school_id, teacher_id, login_name, email, email_linked_at,
                    display_name, credential_hash, status, must_change_password, password_updated_at
                ) VALUES (?, NULL, ?, ?, now(), ?, ?, 'ACTIVE', FALSE, now())
                RETURNING id
                """, Long.class, schoolId, loginName, email, displayName, encodedPassword);
            if (id == null) {
                throw new IllegalStateException("Failed to insert bootstrap administrator account");
            }
            return id;
        }
        Long id = jdbc.queryForObject("""
            INSERT INTO user_account(
                school_id, teacher_id, login_name, email, email_linked_at,
                display_name, credential_hash, status, must_change_password, password_updated_at
            ) VALUES (?, NULL, ?, NULL, NULL, ?, ?, 'ACTIVE', FALSE, now())
            RETURNING id
            """, Long.class, schoolId, loginName, displayName, encodedPassword);
        if (id == null) {
            throw new IllegalStateException("Failed to insert bootstrap administrator account");
        }
        return id;
    }

    public void assignRole(long userId, long roleId) {
        jdbc.update("INSERT INTO user_role(user_id, role_id) VALUES (?, ?) ON CONFLICT (user_id, role_id) DO NOTHING",
            userId, roleId);
    }

    public void writeAudit(
        Long actorId,
        String action,
        String entityType,
        String entityRef,
        String outcome,
        Map<String, Object> before,
        Map<String, Object> after
    ) {
        jdbc.update("""
            INSERT INTO audit_log(actor_id, action, entity_type, entity_ref, outcome, before_json, after_json)
            VALUES (?, ?, ?, ?, ?, ?::jsonb, ?::jsonb)
            """,
            new SqlParameterValue(Types.BIGINT, actorId),
            action,
            entityType,
            entityRef,
            outcome,
            new SqlParameterValue(Types.VARCHAR, toJson(before)),
            new SqlParameterValue(Types.VARCHAR, toJson(after))
        );
    }

    private String toJson(Map<String, Object> value) {
        if (value == null) {
            return null;
        }
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize audit payload", e);
        }
    }

    private static UserAccountRecord mapAccount(ResultSet rs, int rowNum) throws SQLException {
        return new UserAccountRecord(
            rs.getLong("id"),
            rs.getLong("school_id"),
            rs.getObject("teacher_id", Long.class),
            rs.getString("login_name"),
            rs.getString("email"),
            rs.getObject("email_linked_at", OffsetDateTime.class),
            rs.getObject("username_changed_at", OffsetDateTime.class),
            rs.getString("display_name"),
            rs.getString("credential_hash"),
            rs.getString("status"),
            rs.getBoolean("must_change_password"),
            rs.getObject("password_updated_at", OffsetDateTime.class)
        );
    }
}
