package vn.edu.tass.backend.service.impl;

import java.util.List;
import java.time.LocalDate;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.tass.backend.entity.Department;
import vn.edu.tass.backend.mapper.DepartmentMapper;
import vn.edu.tass.backend.payload.dto.DepartmentDto;
import vn.edu.tass.backend.payload.request.DepartmentRequest;
import vn.edu.tass.backend.repository.DepartmentRepository;
import vn.edu.tass.backend.security.SecurityContextScope;
import vn.edu.tass.backend.service.DepartmentService;
import vn.edu.tass.backend.utils.CrudParameters;
import vn.edu.tass.backend.utils.InputSpecifications;
import vn.edu.tass.backend.utils.InputRecordRules;
import vn.edu.tass.backend.utils.OffsetLimitPageable;

@Service
public class DepartmentServiceImpl implements DepartmentService {
    private final DepartmentRepository repository;
    private final DepartmentMapper mapper;

    public DepartmentServiceImpl(DepartmentRepository repository, DepartmentMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DepartmentDto> retrieveAllDepartment(int limit, int offset) {
        CrudParameters.requirePage(limit, offset);
        Long schoolId = SecurityContextScope.currentSchoolId().orElse(null);
        if (schoolId != null) {
            return repository.findAll(Specification.allOf(InputSpecifications.equal("schoolId", schoolId)),
                new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
        }
        return repository.findAll(new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<DepartmentDto> searchDepartment(int limit, int offset, Long schoolId, LocalDate asOf) {
        CrudParameters.requirePage(limit, offset);
        InputSpecifications.requirePositive(schoolId, "school_id");
        Long effectiveSchoolId = SecurityContextScope.currentSchoolId().orElse(schoolId);
        Specification<Department> filters = Specification.allOf(
            InputSpecifications.equal("schoolId", effectiveSchoolId),
            InputSpecifications.activeOn("validFrom", "validTo", asOf));
        return repository.findAll(filters, new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public DepartmentDto retrieveById(long id) {
        return mapper.toDto(find(id));
    }

    @Override
    @Transactional
    public DepartmentDto createDepartment(DepartmentRequest request) {
        InputRecordRules.optionalEnd(request.getValidFrom(), request.getValidTo(), "valid_from", "valid_to");
        Department entity = mapper.toEntity(request);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public DepartmentDto updateDepartment(long id, DepartmentRequest request) {
        InputRecordRules.optionalEnd(request.getValidFrom(), request.getValidTo(), "valid_from", "valid_to");
        Department entity = find(id);
        mapper.applyRequest(request, entity);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public void deleteDepartment(long id) {
        repository.delete(find(id));
        repository.flush();
    }

    private Department find(long id) {
        CrudParameters.requireId(id);
        return repository.findById(id)
            .orElseThrow(() -> new vn.edu.tass.backend.exception.NotFoundException("department id=" + id + " does not exist"));
    }
}
