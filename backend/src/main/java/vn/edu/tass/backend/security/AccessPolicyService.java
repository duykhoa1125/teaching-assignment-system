package vn.edu.tass.backend.security;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.edu.tass.backend.payload.request.AcademicYearRequest;
import vn.edu.tass.backend.payload.request.AssignmentRoundRequest;
import vn.edu.tass.backend.payload.request.ClassSubjectApplicabilityRequest;
import vn.edu.tass.backend.payload.request.DepartmentRequest;
import vn.edu.tass.backend.payload.request.RequiredDemandComponentRequest;
import vn.edu.tass.backend.payload.request.RoundSubjectScopeRequest;
import vn.edu.tass.backend.payload.request.SchoolClassRequest;
import vn.edu.tass.backend.payload.request.SemesterRequest;
import vn.edu.tass.backend.payload.request.TeacherDutyRequest;
import vn.edu.tass.backend.payload.request.TeacherEmploymentRequest;
import vn.edu.tass.backend.payload.request.TeacherRequest;
import vn.edu.tass.backend.payload.request.TeacherWorkloadBasisRequest;
import vn.edu.tass.backend.payload.request.TeachingDemandRequest;
import vn.edu.tass.backend.payload.request.TeachingExperienceRequest;
import vn.edu.tass.backend.payload.request.TeachingHistoryRequest;
import vn.edu.tass.backend.payload.request.TeachingQualificationRequest;

/**
 * Central RBAC, school_id isolation, and manager_scope authorization policy used via @PreAuthorize.
 */
@Service("accessPolicy")
public class AccessPolicyService {
    private final JdbcTemplate jdbc;
    private final DataSource dataSource;
    private volatile Boolean postgresDb;

    private record RoundScopeContext(long schoolId, long academicYearId, long gradeId) {}
    private record ClassContext(long schoolId, long gradeId) {}
    private record SemesterContext(long schoolId, long academicYearId) {}

    public AccessPolicyService(JdbcTemplate jdbc, DataSource dataSource) {
        this.jdbc = jdbc;
        this.dataSource = dataSource;
    }

    public boolean canReadCatalog() {
        return hasAnyRole("ADMINISTRATOR", "ACADEMIC_MANAGER");
    }

    public boolean canWriteCatalog() {
        return hasAnyRole("ADMINISTRATOR");
    }

    public boolean canReadRoundPrep() {
        return hasAnyRole("ADMINISTRATOR", "ACADEMIC_MANAGER");
    }

    public boolean canWriteRoundPrep() {
        return hasAnyRole("ACADEMIC_MANAGER");
    }

    public boolean canAccessPlan() {
        return hasAnyRole("ACADEMIC_MANAGER");
    }

    public boolean canReadCatalogWithSchool(Long schoolId) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null || (!principal.hasRole("ADMINISTRATOR") && !principal.hasRole("ACADEMIC_MANAGER"))) {
            return false;
        }
        if (schoolId == null || schoolId <= 0) {
            return true;
        }
        return schoolId.equals(principal.getSchoolId());
    }

    public boolean canReadOwnSchoolTermCatalog() {
        return hasAnyRole("ADMINISTRATOR", "ACADEMIC_MANAGER", "TEACHER");
    }

    public boolean canReadOwnSchoolTermCatalog(Long schoolId) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null
            || (!principal.hasRole("ADMINISTRATOR")
                && !principal.hasRole("ACADEMIC_MANAGER")
                && !principal.hasRole("TEACHER"))) {
            return false;
        }
        if (schoolId == null || schoolId <= 0) {
            return true;
        }
        return schoolId.equals(principal.getSchoolId());
    }

    // ---- 15-resource catalog & teacher entities ----

    public boolean canReadSchool(long id) {
        return canAccessSchoolEntity(true, false, id);
    }

    public boolean canWriteSchool(long id) {
        return canAccessSchoolEntity(false, true, id);
    }

    public boolean canReadAcademicYear(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> singleLong(
            "SELECT school_id FROM academic_year WHERE id = ?", id));
    }

    public boolean canWriteAcademicYear(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> singleLong(
            "SELECT school_id FROM academic_year WHERE id = ?", id));
    }

    public boolean canWriteAcademicYearRequest(AcademicYearRequest request) {
        return canWriteForSchoolId(request == null ? null : request.getSchoolId());
    }

    public boolean canReadDepartment(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> singleLong(
            "SELECT school_id FROM department WHERE id = ?", id));
    }

    public boolean canWriteDepartment(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> singleLong(
            "SELECT school_id FROM department WHERE id = ?", id));
    }

    public boolean canWriteDepartmentRequest(DepartmentRequest request) {
        return canWriteForSchoolId(request == null ? null : request.getSchoolId());
    }

    public boolean canReadTeacher(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> singleLong(
            "SELECT school_id FROM teacher WHERE id = ?", id));
    }

    public boolean canWriteTeacher(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> singleLong(
            "SELECT school_id FROM teacher WHERE id = ?", id));
    }

    public boolean canWriteTeacherRequest(TeacherRequest request) {
        return canWriteForSchoolId(request == null ? null : request.getSchoolId());
    }

    public boolean canReadSemester(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> singleLong("""
            SELECT ay.school_id FROM semester s
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE s.id = ?
            """, id));
    }

    public boolean canWriteSemester(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> singleLong("""
            SELECT ay.school_id FROM semester s
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE s.id = ?
            """, id));
    }

    public boolean canWriteSemesterRequest(SemesterRequest request) {
        return canWriteForParentSchool(request == null ? null : request.getAcademicYearId(),
            ayId -> singleLong("SELECT school_id FROM academic_year WHERE id = ?", ayId));
    }

    public boolean canReadSchoolClass(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> singleLong("""
            SELECT ay.school_id FROM school_class sc
            JOIN academic_year ay ON ay.id = sc.academic_year_id
            WHERE sc.id = ?
            """, id));
    }

    public boolean canWriteSchoolClass(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> singleLong("""
            SELECT ay.school_id FROM school_class sc
            JOIN academic_year ay ON ay.id = sc.academic_year_id
            WHERE sc.id = ?
            """, id));
    }

    public boolean canWriteSchoolClassRequest(SchoolClassRequest request) {
        return canWriteForParentSchool(request == null ? null : request.getAcademicYearId(),
            ayId -> singleLong("SELECT school_id FROM academic_year WHERE id = ?", ayId));
    }

    public boolean canReadTeacherEmployment(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teacher_employment", id));
    }

    public boolean canWriteTeacherEmployment(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teacher_employment", id));
    }

    public boolean canWriteTeacherEmploymentRequest(TeacherEmploymentRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool)
            && checkOptionalParentSchool(request.getDepartmentId(), this::departmentSchool)
            && checkOptionalParentSchool(request.getSemesterId(), this::semesterSchool);
    }

    public boolean canReadTeachingQualification(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teaching_qualification", id));
    }

    public boolean canWriteTeachingQualification(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teaching_qualification", id));
    }

    public boolean canWriteTeachingQualificationRequest(TeachingQualificationRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool);
    }

    public boolean canReadTeachingExperience(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teaching_experience", id));
    }

    public boolean canWriteTeachingExperience(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teaching_experience", id));
    }

    public boolean canWriteTeachingExperienceRequest(TeachingExperienceRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool);
    }

    public boolean canReadTeachingHistory(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teaching_history", id));
    }

    public boolean canWriteTeachingHistory(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teaching_history", id));
    }

    public boolean canWriteTeachingHistoryRequest(TeachingHistoryRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool)
            && checkOptionalParentSchool(request.getAcademicYearId(), this::academicYearSchool)
            && checkOptionalParentSchool(request.getSemesterId(), this::semesterSchool)
            && checkOptionalParentSchool(request.getClassId(), this::classSchool);
    }

    public boolean canReadTeacherWorkloadBasis(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teacher_workload_basis", id));
    }

    public boolean canWriteTeacherWorkloadBasis(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teacher_workload_basis", id));
    }

    public boolean canWriteTeacherWorkloadBasisRequest(TeacherWorkloadBasisRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool)
            && checkOptionalParentSchool(request.getSemesterId(), this::semesterSchool);
    }

    public boolean canReadTeacherDuty(long id) {
        return canAccessByResolvedSchool(true, false, id, () -> teacherChildSchool("teacher_duty", id));
    }

    public boolean canWriteTeacherDuty(long id) {
        return canAccessByResolvedSchool(false, true, id, () -> teacherChildSchool("teacher_duty", id));
    }

    public boolean canWriteTeacherDutyRequest(TeacherDutyRequest request) {
        if (!canWriteCatalog()) return false;
        if (request == null) return true;
        return checkOptionalParentSchool(request.getTeacherId(), this::teacherSchool)
            && checkOptionalParentSchool(request.getSemesterId(), this::semesterSchool)
            && checkOptionalParentSchool(request.getClassId(), this::classSchool);
    }

    // ---- Teacher Profile ----

    public boolean canReadTeacherProfile(long teacherId) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null) {
            return false;
        }
        if (teacherId <= 0) {
            return hasAnyRole("ADMINISTRATOR", "ACADEMIC_MANAGER", "TEACHER");
        }
        if (principal.hasRole("ADMINISTRATOR") || principal.hasRole("ACADEMIC_MANAGER")) {
            Long schoolId = teacherSchool(teacherId);
            return schoolId == null || schoolId.equals(principal.getSchoolId());
        }
        if (principal.hasRole("TEACHER")) {
            return principal.getTeacherId() != null && principal.getTeacherId().equals(teacherId);
        }
        return false;
    }

    // ---- 5-resource Round Prep & Demand (ACADEMIC_MANAGER write + school_id + manager_scope) ----

    public boolean canReadAssignmentRound(long id) {
        return canAccessRoundPrepById(id, () -> singleLong("""
            SELECT ay.school_id FROM assignment_round ar
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE ar.id = ?
            """, id));
    }

    public boolean canWriteAssignmentRound(long id) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (id <= 0) return true;
        SemesterContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id
            FROM assignment_round ar
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE ar.id = ?
            """, (rs, n) -> new SemesterContext(rs.getLong("school_id"), rs.getLong("academic_year_id")), id);
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasAnyScopeInYear(principal.getUserId(), ctx.academicYearId());
    }

    public boolean canWriteAssignmentRoundRequest(AssignmentRoundRequest request) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (request == null || request.getSemesterId() == null || request.getSemesterId() <= 0) return true;
        SemesterContext ctx = semesterContext(request.getSemesterId());
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasAnyScopeInYear(principal.getUserId(), ctx.academicYearId());
    }

    public boolean canReadRoundSubjectScope(long id) {
        return canAccessRoundPrepById(id, () -> singleLong("""
            SELECT ay.school_id FROM round_subject_scope rss
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE rss.id = ?
            """, id));
    }

    public boolean canWriteRoundSubjectScope(long id) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (id <= 0) return true;
        RoundScopeContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, rss.grade_id
            FROM round_subject_scope rss
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE rss.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), id);
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), ctx.gradeId(), ctx.academicYearId());
    }

    public boolean canWriteRoundSubjectScopeRequest(RoundSubjectScopeRequest request) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (request == null || request.getRoundId() == null || request.getRoundId() <= 0
                || request.getGradeId() == null || request.getGradeId() <= 0) {
            return true;
        }
        SemesterContext roundCtx = roundSemesterContext(request.getRoundId());
        if (roundCtx == null) return true;
        if (roundCtx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), request.getGradeId(), roundCtx.academicYearId());
    }

    public boolean canReadClassSubjectApplicability(long id) {
        return canAccessRoundPrepById(id, () -> singleLong("""
            SELECT ay.school_id FROM class_subject_applicability csa
            JOIN round_subject_scope rss ON rss.id = csa.scope_id
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE csa.id = ?
            """, id));
    }

    public boolean canWriteClassSubjectApplicability(long id) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (id <= 0) return true;
        RoundScopeContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, rss.grade_id
            FROM class_subject_applicability csa
            JOIN round_subject_scope rss ON rss.id = csa.scope_id
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE csa.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), id);
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), ctx.gradeId(), ctx.academicYearId());
    }

    public boolean canWriteClassSubjectApplicabilityRequest(ClassSubjectApplicabilityRequest request) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (request == null) return true;
        if (!checkOptionalParentSchool(request.getClassId(), this::classSchool)) {
            return false;
        }
        if (request.getScopeId() == null || request.getScopeId() <= 0) return true;
        RoundScopeContext scopeCtx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, rss.grade_id
            FROM round_subject_scope rss
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE rss.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), request.getScopeId());
        if (scopeCtx == null) return true;
        if (scopeCtx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), scopeCtx.gradeId(), scopeCtx.academicYearId());
    }

    public boolean canReadRequiredDemandComponent(long id) {
        return canAccessRoundPrepById(id, () -> singleLong("""
            SELECT ay.school_id FROM required_demand_component rdc
            JOIN class_subject_applicability csa ON csa.id = rdc.applicability_id
            JOIN round_subject_scope rss ON rss.id = csa.scope_id
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE rdc.id = ?
            """, id));
    }

    public boolean canWriteRequiredDemandComponent(long id) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (id <= 0) return true;
        RoundScopeContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, rss.grade_id
            FROM required_demand_component rdc
            JOIN class_subject_applicability csa ON csa.id = rdc.applicability_id
            JOIN round_subject_scope rss ON rss.id = csa.scope_id
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE rdc.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), id);
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), ctx.gradeId(), ctx.academicYearId());
    }

    public boolean canWriteRequiredDemandComponentRequest(RequiredDemandComponentRequest request) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (request == null || request.getApplicabilityId() == null || request.getApplicabilityId() <= 0) return true;
        RoundScopeContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, rss.grade_id
            FROM class_subject_applicability csa
            JOIN round_subject_scope rss ON rss.id = csa.scope_id
            JOIN assignment_round ar ON ar.id = rss.round_id
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE csa.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), request.getApplicabilityId());
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), ctx.gradeId(), ctx.academicYearId());
    }

    public boolean canReadTeachingDemand(long id) {
        return canAccessRoundPrepById(id, () -> singleLong("""
            SELECT ay.school_id FROM teaching_demand td
            JOIN semester s ON s.id = td.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE td.id = ?
            """, id));
    }

    public boolean canWriteTeachingDemand(long id) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (id <= 0) return true;
        RoundScopeContext ctx = queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id, sc.grade_id
            FROM teaching_demand td
            JOIN semester s ON s.id = td.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            JOIN school_class sc ON sc.id = td.class_id
            WHERE td.id = ?
            """, (rs, n) -> new RoundScopeContext(
            rs.getLong("school_id"), rs.getLong("academic_year_id"), rs.getLong("grade_id")), id);
        if (ctx == null) return true;
        if (ctx.schoolId() != principal.getSchoolId()) return false;
        return !isPostgres() || hasManagerScope(principal.getUserId(), ctx.gradeId(), ctx.academicYearId());
    }

    public boolean canWriteTeachingDemandRequest(TeachingDemandRequest request) {
        TassUserPrincipal principal = academicManagerPrincipal();
        if (principal == null) return false;
        if (request == null) return true;
        SemesterContext semCtx = (request.getSemesterId() != null && request.getSemesterId() > 0)
            ? semesterContext(request.getSemesterId()) : null;
        if (semCtx != null && semCtx.schoolId() != principal.getSchoolId()) {
            return false;
        }
        ClassContext classCtx = (request.getClassId() != null && request.getClassId() > 0)
            ? classContext(request.getClassId()) : null;
        if (classCtx != null && classCtx.schoolId() != principal.getSchoolId()) {
            return false;
        }
        if (semCtx == null || classCtx == null) {
            return true;
        }
        return !isPostgres() || hasManagerScope(principal.getUserId(), classCtx.gradeId(), semCtx.academicYearId());
    }

    // ---- Internal helpers ----

    private boolean hasAnyRole(String... roleCodes) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null) {
            return false;
        }
        for (String roleCode : roleCodes) {
            if (principal.hasRole(roleCode)) {
                return true;
            }
        }
        return false;
    }

    private TassUserPrincipal academicManagerPrincipal() {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null || !principal.hasRole("ACADEMIC_MANAGER")) {
            return null;
        }
        return principal;
    }

    private boolean canAccessSchoolEntity(boolean read, boolean write, long id) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null) return false;
        boolean allowedRole = write
            ? principal.hasRole("ADMINISTRATOR")
            : (principal.hasRole("ADMINISTRATOR") || principal.hasRole("ACADEMIC_MANAGER"));
        if (!allowedRole) return false;
        if (id <= 0) return true;
        Long existingSchoolId = singleLong("SELECT id FROM school WHERE id = ?", id);
        return existingSchoolId == null || existingSchoolId.equals(principal.getSchoolId());
    }

    private boolean canAccessByResolvedSchool(
        boolean read,
        boolean write,
        long id,
        java.util.function.Supplier<Long> schoolLookup
    ) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null) return false;
        boolean allowedRole = write
            ? principal.hasRole("ADMINISTRATOR")
            : (principal.hasRole("ADMINISTRATOR") || principal.hasRole("ACADEMIC_MANAGER"));
        if (!allowedRole) return false;
        if (id <= 0) return true;
        Long entitySchoolId = schoolLookup.get();
        return entitySchoolId == null || entitySchoolId.equals(principal.getSchoolId());
    }

    private boolean canAccessRoundPrepById(long id, java.util.function.Supplier<Long> schoolLookup) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null) return false;
        if (!principal.hasRole("ADMINISTRATOR") && !principal.hasRole("ACADEMIC_MANAGER")) return false;
        if (id <= 0) return true;
        Long entitySchoolId = schoolLookup.get();
        return entitySchoolId == null || entitySchoolId.equals(principal.getSchoolId());
    }

    private boolean canWriteForSchoolId(Long requestSchoolId) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null || !principal.hasRole("ADMINISTRATOR")) return false;
        if (requestSchoolId == null || requestSchoolId <= 0) return true;
        return requestSchoolId.equals(principal.getSchoolId());
    }

    private boolean canWriteForParentSchool(Long parentId, java.util.function.LongFunction<Long> parentSchoolLookup) {
        TassUserPrincipal principal = SecurityContextScope.currentPrincipal().orElse(null);
        if (principal == null || !principal.hasRole("ADMINISTRATOR")) return false;
        if (parentId == null || parentId <= 0) return true;
        Long parentSchoolId = parentSchoolLookup.apply(parentId);
        return parentSchoolId == null || parentSchoolId.equals(principal.getSchoolId());
    }

    private boolean checkOptionalParentSchool(Long parentId, java.util.function.LongFunction<Long> lookup) {
        if (parentId == null || parentId <= 0) return true;
        Long schoolId = SecurityContextScope.currentSchoolId().orElse(null);
        if (schoolId == null) return false;
        Long parentSchoolId = lookup.apply(parentId);
        return parentSchoolId == null || parentSchoolId.equals(schoolId);
    }

    private Long teacherSchool(long teacherId) {
        return singleLong("SELECT school_id FROM teacher WHERE id = ?", teacherId);
    }

    private Long departmentSchool(long departmentId) {
        return singleLong("SELECT school_id FROM department WHERE id = ?", departmentId);
    }

    private Long academicYearSchool(long academicYearId) {
        return singleLong("SELECT school_id FROM academic_year WHERE id = ?", academicYearId);
    }

    private Long semesterSchool(long semesterId) {
        return singleLong("""
            SELECT ay.school_id FROM semester s
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE s.id = ?
            """, semesterId);
    }

    private Long classSchool(long classId) {
        return singleLong("""
            SELECT ay.school_id FROM school_class sc
            JOIN academic_year ay ON ay.id = sc.academic_year_id
            WHERE sc.id = ?
            """, classId);
    }

    private Long teacherChildSchool(String tableName, long id) {
        return singleLong(
            "SELECT t.school_id FROM " + tableName + " child JOIN teacher t ON t.id = child.teacher_id WHERE child.id = ?",
            id
        );
    }

    private SemesterContext semesterContext(long semesterId) {
        return queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id
            FROM semester s
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE s.id = ?
            """, (rs, n) -> new SemesterContext(rs.getLong("school_id"), rs.getLong("academic_year_id")), semesterId);
    }

    private SemesterContext roundSemesterContext(long roundId) {
        return queryOne("""
            SELECT ay.school_id, ay.id AS academic_year_id
            FROM assignment_round ar
            JOIN semester s ON s.id = ar.semester_id
            JOIN academic_year ay ON ay.id = s.academic_year_id
            WHERE ar.id = ?
            """, (rs, n) -> new SemesterContext(rs.getLong("school_id"), rs.getLong("academic_year_id")), roundId);
    }

    private ClassContext classContext(long classId) {
        return queryOne("""
            SELECT ay.school_id, sc.grade_id
            FROM school_class sc
            JOIN academic_year ay ON ay.id = sc.academic_year_id
            WHERE sc.id = ?
            """, (rs, n) -> new ClassContext(rs.getLong("school_id"), rs.getLong("grade_id")), classId);
    }

    private boolean hasAnyScopeInYear(long userId, long academicYearId) {
        Boolean exists = jdbc.queryForObject("""
            SELECT EXISTS(
                SELECT 1 FROM manager_scope ms
                JOIN academic_year ay ON ay.id = ms.academic_year_id
                WHERE ms.user_id = ? AND ms.academic_year_id = ?
                  AND ms.valid_from <= ay.ends_on
                  AND (ms.valid_to IS NULL OR ms.valid_to >= ay.starts_on)
            )
            """, Boolean.class, userId, academicYearId);
        return Boolean.TRUE.equals(exists);
    }

    private boolean hasManagerScope(long userId, long gradeId, long academicYearId) {
        Boolean exists = jdbc.queryForObject("""
            SELECT EXISTS(
                SELECT 1 FROM manager_scope ms
                JOIN academic_year ay ON ay.id = ms.academic_year_id
                WHERE ms.user_id = ? AND ms.grade_id = ? AND ms.academic_year_id = ?
                  AND ms.valid_from <= ay.ends_on
                  AND (ms.valid_to IS NULL OR ms.valid_to >= ay.starts_on)
            )
            """, Boolean.class, userId, gradeId, academicYearId);
        return Boolean.TRUE.equals(exists);
    }

    private Long singleLong(String sql, Object... args) {
        List<Long> rows = jdbc.queryForList(sql, Long.class, args);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private <T> T queryOne(String sql, org.springframework.jdbc.core.RowMapper<T> mapper, Object... args) {
        List<T> rows = jdbc.query(sql, mapper, args);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private boolean isPostgres() {
        Boolean cached = this.postgresDb;
        if (cached != null) {
            return cached;
        }
        try (Connection conn = dataSource.getConnection()) {
            boolean pg = "PostgreSQL".equalsIgnoreCase(conn.getMetaData().getDatabaseProductName());
            this.postgresDb = pg;
            return pg;
        } catch (SQLException e) {
            return false;
        }
    }
}
