package vn.edu.tass.backend.service.impl;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.tass.backend.entity.TeachingHistory;
import vn.edu.tass.backend.exception.NotFoundException;
import vn.edu.tass.backend.mapper.TeachingHistoryMapper;
import vn.edu.tass.backend.payload.dto.TeachingHistoryDto;
import vn.edu.tass.backend.payload.request.TeachingHistoryRequest;
import vn.edu.tass.backend.repository.TeachingHistoryRepository;
import vn.edu.tass.backend.security.SecurityContextScope;
import vn.edu.tass.backend.service.TeachingHistoryService;
import vn.edu.tass.backend.utils.CrudParameters;
import vn.edu.tass.backend.utils.InputSpecifications;
import vn.edu.tass.backend.utils.OffsetLimitPageable;
import vn.edu.tass.backend.utils.InputRecordRules;

@Service
public class TeachingHistoryServiceImpl implements TeachingHistoryService {
    private final TeachingHistoryRepository repository;
    private final TeachingHistoryMapper mapper;

    public TeachingHistoryServiceImpl(TeachingHistoryRepository repository, TeachingHistoryMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<TeachingHistoryDto> retrieveAllTeachingHistory(int limit, int offset) {
        CrudParameters.requirePage(limit, offset);
        Long schoolId = SecurityContextScope.currentSchoolId().orElse(null);
        if (schoolId != null) {
            return repository.findAll(Specification.allOf(InputSpecifications.byTeacherSchool(schoolId)),
                new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
        }
        return repository.findAll(new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<TeachingHistoryDto> searchTeachingHistory(int limit, int offset, Long teacherId, Long semesterId, Long classId, Long subjectId, String verificationStatus, LocalDate asOf) {
        CrudParameters.requirePage(limit, offset);
        InputSpecifications.requirePositive(teacherId, "teacher_id");
        InputSpecifications.requirePositive(semesterId, "semester_id");
        InputSpecifications.requirePositive(classId, "class_id");
        InputSpecifications.requirePositive(subjectId, "subject_id");
        Specification<TeachingHistory> filters = Specification.allOf(
            InputSpecifications.equal("teacherId", teacherId),
            InputSpecifications.equal("semesterId", semesterId),
            InputSpecifications.equal("classId", classId),
            InputSpecifications.equal("subjectId", subjectId),
            InputSpecifications.equal("verificationStatus", InputSpecifications.optionalText(verificationStatus, "verification_status")),
            InputSpecifications.activeOn("taughtFrom", "taughtTo", asOf),
            InputSpecifications.byTeacherSchool(SecurityContextScope.currentSchoolId().orElse(null)));
        return repository.findAll(filters, new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public TeachingHistoryDto retrieveById(long id) {
        return mapper.toDto(find(id));
    }

    @Override
    @Transactional
    public TeachingHistoryDto createTeachingHistory(TeachingHistoryRequest request) {
        Long recordedBy = SecurityContextScope.resolveRequiredActor(request.getRecordedBy());
        Long verifiedBy = SecurityContextScope.resolveOptionalActor(request.getVerifiedBy(), request.getVerifiedAt());
        validateHistory(request, verifiedBy);
        TeachingHistory entity = mapper.toEntity(request);
        entity.setRecordedBy(recordedBy);
        entity.setVerifiedBy(verifiedBy);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public TeachingHistoryDto updateTeachingHistory(long id, TeachingHistoryRequest request) {
        Long recordedBy = SecurityContextScope.resolveRequiredActor(request.getRecordedBy());
        Long verifiedBy = SecurityContextScope.resolveOptionalActor(request.getVerifiedBy(), request.getVerifiedAt());
        validateHistory(request, verifiedBy);
        TeachingHistory entity = find(id);
        mapper.applyRequest(request, entity);
        entity.setRecordedBy(recordedBy);
        entity.setVerifiedBy(verifiedBy);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    private static void validateHistory(TeachingHistoryRequest request, Long verifiedBy) {
        InputRecordRules.dates(request.getTaughtFrom(), request.getTaughtTo(), "taught_from", "taught_to");
        if (!java.util.Set.of("EXTERNAL_RECORD", "CONFIRMED_ACTUAL").contains(
                request.getSourceKind() == null ? "" : request.getSourceKind())) {
            throw new vn.edu.tass.backend.exception.BadRequestException("source_kind is invalid");
        }
        InputRecordRules.verification(request.getVerificationStatus(), verifiedBy, request.getVerifiedAt());
        if (request.getSourcePlanDemandId() != null && !"CONFIRMED_ACTUAL".equals(request.getSourceKind())) {
            throw new vn.edu.tass.backend.exception.BadRequestException("source_plan_demand_id requires CONFIRMED_ACTUAL source_kind");
        }
    }

    @Override
    @Transactional
    public void deleteTeachingHistory(long id) {
        repository.delete(find(id));
        repository.flush();
    }

    private TeachingHistory find(long id) {
        CrudParameters.requireId(id);
        return repository.findById(id)
            .orElseThrow(() -> new NotFoundException("teaching_history id=" + id + " does not exist"));
    }
}
