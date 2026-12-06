package vn.edu.tass.backend.service.impl;

import java.util.List;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.EntityManager;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.tass.backend.entity.AssignmentRound;
import vn.edu.tass.backend.exception.PlanOperationException;
import vn.edu.tass.backend.mapper.AssignmentRoundMapper;
import vn.edu.tass.backend.payload.dto.AssignmentRoundDto;
import vn.edu.tass.backend.payload.request.AssignmentRoundRequest;
import vn.edu.tass.backend.repository.AssignmentRoundRepository;
import vn.edu.tass.backend.security.SecurityContextScope;
import vn.edu.tass.backend.service.AssignmentRoundService;
import vn.edu.tass.backend.utils.CrudParameters;
import vn.edu.tass.backend.utils.InputSpecifications;
import vn.edu.tass.backend.utils.InputRecordRules;
import vn.edu.tass.backend.utils.OffsetLimitPageable;

@Service
public class AssignmentRoundServiceImpl implements AssignmentRoundService {
    private final AssignmentRoundRepository repository;
    private final AssignmentRoundMapper mapper;
    private final EntityManager entityManager;

    public AssignmentRoundServiceImpl(AssignmentRoundRepository repository, AssignmentRoundMapper mapper,
            EntityManager entityManager) {
        this.repository = repository;
        this.mapper = mapper;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AssignmentRoundDto> retrieveAllAssignmentRound(int limit, int offset) {
        CrudParameters.requirePage(limit, offset);
        Long schoolId = SecurityContextScope.currentSchoolId().orElse(null);
        if (schoolId != null) {
            return repository.findAll(Specification.allOf(InputSpecifications.bySemesterSchool(schoolId)),
                new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
        }
        return repository.findAll(new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AssignmentRoundDto> searchAssignmentRound(int limit, int offset, Long semesterId, String status) {
        CrudParameters.requirePage(limit, offset);
        InputSpecifications.requirePositive(semesterId, "semester_id");
        Specification<AssignmentRound> filters = Specification.allOf(
            InputSpecifications.equal("semesterId", semesterId),
            InputSpecifications.equal("status", InputSpecifications.optionalText(status, "status")),
            InputSpecifications.bySemesterSchool(SecurityContextScope.currentSchoolId().orElse(null)));
        return repository.findAll(filters, new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public AssignmentRoundDto retrieveById(long id) {
        return mapper.toDto(find(id));
    }

    @Override
    @Transactional
    public AssignmentRoundDto createAssignmentRound(AssignmentRoundRequest request) {
        Long scopeConfirmedBy = SecurityContextScope.resolveOptionalActor(
            request.getScopeConfirmedBy(), request.getScopeConfirmedAt());
        validate(request, scopeConfirmedBy);
        AssignmentRound entity = mapper.toEntity(request);
        entity.setScopeConfirmedBy(scopeConfirmedBy);
        AssignmentRound saved = repository.saveAndFlush(entity);
        entityManager.refresh(saved);
        return mapper.toDto(saved);
    }

    @Override
    @Transactional
    public AssignmentRoundDto updateAssignmentRound(long id, AssignmentRoundRequest request) {
        Long scopeConfirmedBy = SecurityContextScope.resolveOptionalActor(
            request.getScopeConfirmedBy(), request.getScopeConfirmedAt());
        validate(request, scopeConfirmedBy);
        AssignmentRound entity = find(id);
        mapper.applyRequest(request, entity);
        entity.setScopeConfirmedBy(scopeConfirmedBy);
        AssignmentRound saved = repository.saveAndFlush(entity);
        entityManager.refresh(saved);
        return mapper.toDto(saved);
    }

    @Override
    @Transactional
    public void deleteAssignmentRound(long id) {
        AssignmentRound round = find(id);
        if (!"DRAFT".equalsIgnoreCase(round.getStatus())) {
            throw new PlanOperationException(
                HttpStatus.CONFLICT,
                "ROUND_NOT_DRAFT",
                "Chỉ được xóa đợt phân công khi đang ở trạng thái Bản nháp.");
        }
        repository.delete(round);
        repository.flush();
    }

    private AssignmentRound find(long id) {
        CrudParameters.requireId(id);
        return repository.findById(id)
            .orElseThrow(() -> new vn.edu.tass.backend.exception.NotFoundException("assignment_round id=" + id + " does not exist"));
    }

    private static void validate(AssignmentRoundRequest request, Long scopeConfirmedBy) {
        InputRecordRules.confirmation(scopeConfirmedBy, request.getScopeConfirmedAt(), "scope confirmation");
        InputRecordRules.orderedTimes(request.getOpensAt(), request.getClosesAt(), "opens_at", "closes_at");
    }
}
