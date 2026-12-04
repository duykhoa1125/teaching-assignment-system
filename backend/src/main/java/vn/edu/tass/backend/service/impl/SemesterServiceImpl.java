package vn.edu.tass.backend.service.impl;

import java.util.List;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.tass.backend.entity.Semester;
import vn.edu.tass.backend.mapper.SemesterMapper;
import vn.edu.tass.backend.payload.dto.SemesterDto;
import vn.edu.tass.backend.payload.request.SemesterRequest;
import vn.edu.tass.backend.repository.SemesterRepository;
import vn.edu.tass.backend.security.SecurityContextScope;
import vn.edu.tass.backend.service.SemesterService;
import vn.edu.tass.backend.utils.CrudParameters;
import vn.edu.tass.backend.utils.InputSpecifications;
import vn.edu.tass.backend.utils.InputRecordRules;
import vn.edu.tass.backend.utils.OffsetLimitPageable;

@Service
public class SemesterServiceImpl implements SemesterService {
    private final SemesterRepository repository;
    private final SemesterMapper mapper;

    public SemesterServiceImpl(SemesterRepository repository, SemesterMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<SemesterDto> retrieveAllSemester(int limit, int offset) {
        CrudParameters.requirePage(limit, offset);
        Long schoolId = SecurityContextScope.currentSchoolId().orElse(null);
        if (schoolId != null) {
            return repository.findAll(Specification.allOf(InputSpecifications.byAcademicYearSchool(schoolId)),
                new OffsetLimitPageable(limit, offset)).stream().map(mapper::toDto).toList();
        }
        return repository.findAll(new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<SemesterDto> searchSemester(int limit, int offset, Long academicYearId) {
        CrudParameters.requirePage(limit, offset);
        InputSpecifications.requirePositive(academicYearId, "academic_year_id");
        Specification<Semester> filters = Specification.allOf(
            InputSpecifications.equal("academicYearId", academicYearId),
            InputSpecifications.byAcademicYearSchool(SecurityContextScope.currentSchoolId().orElse(null)));
        return repository.findAll(filters, new OffsetLimitPageable(limit, offset)).stream()
            .map(mapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public SemesterDto retrieveById(long id) {
        return mapper.toDto(find(id));
    }

    @Override
    @Transactional
    public SemesterDto createSemester(SemesterRequest request) {
        InputRecordRules.dates(request.getStartsOn(), request.getEndsOn(), "starts_on", "ends_on");
        requireSemesterNo(request);
        Semester entity = mapper.toEntity(request);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public SemesterDto updateSemester(long id, SemesterRequest request) {
        InputRecordRules.dates(request.getStartsOn(), request.getEndsOn(), "starts_on", "ends_on");
        requireSemesterNo(request);
        Semester entity = find(id);
        mapper.applyRequest(request, entity);
        return mapper.toDto(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public void deleteSemester(long id) {
        repository.delete(find(id));
        repository.flush();
    }

    private Semester find(long id) {
        CrudParameters.requireId(id);
        return repository.findById(id)
            .orElseThrow(() -> new vn.edu.tass.backend.exception.NotFoundException("semester id=" + id + " does not exist"));
    }

    private static void requireSemesterNo(SemesterRequest request) {
        if (request.getSemesterNo() == null || request.getSemesterNo() < 1) {
            throw new vn.edu.tass.backend.exception.BadRequestException("semester_no must be positive");
        }
    }
}
