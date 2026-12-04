package vn.edu.tass.backend.controller;

import java.net.URI;
import java.util.List;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.tass.backend.payload.dto.GradeDto;
import vn.edu.tass.backend.payload.request.GradeRequest;
import vn.edu.tass.backend.service.GradeService;

@RestController
@RequestMapping("/api/grades")
public class GradeController {
    private final GradeService service;

    public GradeController(GradeService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("@accessPolicy.canReadCatalog()")
    public List<GradeDto> retrieveAllGrade(@RequestParam(defaultValue = "20") int limit,
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(name = "education_level_id", required = false) Long educationLevelId) {
        if (educationLevelId == null) return service.retrieveAllGrade(limit, offset);
        return service.searchGrade(limit, offset, educationLevelId);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@accessPolicy.canReadCatalog()")
    public GradeDto retrieveById(@PathVariable long id) {
        return service.retrieveById(id);
    }

    @PostMapping
    @PreAuthorize("@accessPolicy.canWriteCatalog()")
    public ResponseEntity<GradeDto> createGrade(@Valid @RequestBody GradeRequest request) {
        GradeDto created = service.createGrade(request);
        return ResponseEntity.created(URI.create("/api/grades/" + created.getId())).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@accessPolicy.canWriteCatalog()")
    public GradeDto updateGrade(@PathVariable long id, @Valid @RequestBody GradeRequest request) {
        return service.updateGrade(id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@accessPolicy.canWriteCatalog()")
    public ResponseEntity<Void> deleteGrade(@PathVariable long id) {
        service.deleteGrade(id);
        return ResponseEntity.noContent().build();
    }
}
