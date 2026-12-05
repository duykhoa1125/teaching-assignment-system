package vn.edu.tass.backend.utils;

import jakarta.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.util.Arrays;
import org.springframework.data.jpa.domain.Specification;
import vn.edu.tass.backend.entity.AcademicYear;
import vn.edu.tass.backend.entity.AssignmentRound;
import vn.edu.tass.backend.entity.ClassSubjectApplicability;
import vn.edu.tass.backend.entity.RoundSubjectScope;
import vn.edu.tass.backend.entity.Semester;
import vn.edu.tass.backend.entity.Teacher;
import vn.edu.tass.backend.exception.BadRequestException;

public final class InputSpecifications {
    private InputSpecifications() {}

    public static void requirePositive(Long value, String name) {
        if (value != null && value < 1) {
            throw new BadRequestException(name + " must be positive");
        }
    }

    public static String optionalText(String value, String name) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) throw new BadRequestException(name + " must not be blank");
        return trimmed;
    }

    public static <T> Specification<T> equal(String field, Object value) {
        return value == null ? null : (root, query, cb) -> cb.equal(root.get(field), value);
    }

    public static <T> Specification<T> containsIgnoreCase(String field, String value) {
        return containsAnyIgnoreCase(value, field);
    }

    public static <T> Specification<T> containsAnyIgnoreCase(String value, String... fields) {
        if (value == null || fields == null || fields.length == 0) return null;
        String pattern = "%" + escapeLike(value.toLowerCase(java.util.Locale.ROOT)) + "%";
        return (root, query, cb) -> {
            Predicate[] predicates = Arrays.stream(fields)
                .map(field -> cb.like(cb.lower(root.get(field)), pattern, '\\'))
                .toArray(Predicate[]::new);
            return predicates.length == 1 ? predicates[0] : cb.or(predicates);
        };
    }

    private static String escapeLike(String lower) {
        return lower.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    public static <T> Specification<T> activeOn(String from, String to, LocalDate date) {
        if (date == null) return null;
        return (root, query, cb) -> cb.and(
            cb.lessThanOrEqualTo(root.get(from), date),
            cb.or(cb.isNull(root.get(to)), cb.greaterThanOrEqualTo(root.get(to), date)));
    }

    public static <T> Specification<T> byAcademicYearSchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var ay = query.subquery(Long.class);
            var ayRoot = ay.from(AcademicYear.class);
            ay.select(ayRoot.get("id")).where(cb.equal(ayRoot.get("schoolId"), schoolId));
            return root.get("academicYearId").in(ay);
        };
    }

    public static <T> Specification<T> byTeacherSchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var teacher = query.subquery(Long.class);
            var teacherRoot = teacher.from(Teacher.class);
            teacher.select(teacherRoot.get("id")).where(cb.equal(teacherRoot.get("schoolId"), schoolId));
            return root.get("teacherId").in(teacher);
        };
    }

    public static <T> Specification<T> bySemesterSchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var ay = query.subquery(Long.class);
            var ayRoot = ay.from(AcademicYear.class);
            ay.select(ayRoot.get("id")).where(cb.equal(ayRoot.get("schoolId"), schoolId));

            var sem = query.subquery(Long.class);
            var semRoot = sem.from(Semester.class);
            sem.select(semRoot.get("id")).where(semRoot.get("academicYearId").in(ay));
            return root.get("semesterId").in(sem);
        };
    }

    public static <T> Specification<T> byRoundSchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var ay = query.subquery(Long.class);
            var ayRoot = ay.from(AcademicYear.class);
            ay.select(ayRoot.get("id")).where(cb.equal(ayRoot.get("schoolId"), schoolId));

            var sem = query.subquery(Long.class);
            var semRoot = sem.from(Semester.class);
            sem.select(semRoot.get("id")).where(semRoot.get("academicYearId").in(ay));

            var round = query.subquery(Long.class);
            var roundRoot = round.from(AssignmentRound.class);
            round.select(roundRoot.get("id")).where(roundRoot.get("semesterId").in(sem));
            return root.get("roundId").in(round);
        };
    }

    public static <T> Specification<T> byScopeSchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var ay = query.subquery(Long.class);
            var ayRoot = ay.from(AcademicYear.class);
            ay.select(ayRoot.get("id")).where(cb.equal(ayRoot.get("schoolId"), schoolId));

            var sem = query.subquery(Long.class);
            var semRoot = sem.from(Semester.class);
            sem.select(semRoot.get("id")).where(semRoot.get("academicYearId").in(ay));

            var round = query.subquery(Long.class);
            var roundRoot = round.from(AssignmentRound.class);
            round.select(roundRoot.get("id")).where(roundRoot.get("semesterId").in(sem));

            var scope = query.subquery(Long.class);
            var scopeRoot = scope.from(RoundSubjectScope.class);
            scope.select(scopeRoot.get("id")).where(scopeRoot.get("roundId").in(round));
            return root.get("scopeId").in(scope);
        };
    }

    public static <T> Specification<T> byApplicabilitySchool(Long schoolId) {
        if (schoolId == null) return null;
        return (root, query, cb) -> {
            var ay = query.subquery(Long.class);
            var ayRoot = ay.from(AcademicYear.class);
            ay.select(ayRoot.get("id")).where(cb.equal(ayRoot.get("schoolId"), schoolId));

            var sem = query.subquery(Long.class);
            var semRoot = sem.from(Semester.class);
            sem.select(semRoot.get("id")).where(semRoot.get("academicYearId").in(ay));

            var round = query.subquery(Long.class);
            var roundRoot = round.from(AssignmentRound.class);
            round.select(roundRoot.get("id")).where(roundRoot.get("semesterId").in(sem));

            var scope = query.subquery(Long.class);
            var scopeRoot = scope.from(RoundSubjectScope.class);
            scope.select(scopeRoot.get("id")).where(scopeRoot.get("roundId").in(round));

            var app = query.subquery(Long.class);
            var appRoot = app.from(ClassSubjectApplicability.class);
            app.select(appRoot.get("id")).where(appRoot.get("scopeId").in(scope));
            return root.get("applicabilityId").in(app);
        };
    }
}
