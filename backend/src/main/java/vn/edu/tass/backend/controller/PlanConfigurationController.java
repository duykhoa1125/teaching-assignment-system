package vn.edu.tass.backend.controller;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.tass.backend.payload.dto.OptimizationConfigOptionDto;
import vn.edu.tass.backend.payload.dto.RuleDefinitionOptionDto;
import vn.edu.tass.backend.payload.dto.RuleSetVersionOptionDto;
import vn.edu.tass.backend.repository.PlanConfigurationRepository;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PlanConfigurationController {
    private final PlanConfigurationRepository repository;

    @GetMapping("/optimization-configs")
    @PreAuthorize("@accessPolicy.canReadCatalog()")
    public List<OptimizationConfigOptionDto> listOptimizationConfigs(
        @RequestParam(name = "confirmed_only", defaultValue = "true") boolean confirmedOnly
    ) {
        return repository.findOptimizationConfigs(confirmedOnly);
    }

    @GetMapping("/rule-set-versions")
    @PreAuthorize("@accessPolicy.canReadCatalog()")
    public List<RuleSetVersionOptionDto> listRuleSetVersions(
        @RequestParam(name = "confirmed_only", defaultValue = "true") boolean confirmedOnly,
        @RequestParam(name = "institution_type", required = false) String institutionType
    ) {
        return repository.findRuleSetVersions(confirmedOnly, institutionType);
    }

    @GetMapping("/rule-definitions")
    @PreAuthorize("@accessPolicy.canReadCatalog()")
    public List<RuleDefinitionOptionDto> listRuleDefinitions(
        @RequestParam(name = "rule_set_version_id", required = false) Long ruleSetVersionId
    ) {
        return repository.findRuleDefinitions(ruleSetVersionId);
    }
}
