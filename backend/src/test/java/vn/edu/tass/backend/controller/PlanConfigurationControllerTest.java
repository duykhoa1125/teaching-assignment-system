package vn.edu.tass.backend.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.edu.tass.backend.exception.ApiExceptionHandler;
import vn.edu.tass.backend.payload.dto.OptimizationConfigOptionDto;
import vn.edu.tass.backend.payload.dto.RuleSetVersionOptionDto;
import vn.edu.tass.backend.repository.PlanConfigurationRepository;

class PlanConfigurationControllerTest {
    private PlanConfigurationRepository repository;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        repository = Mockito.mock(PlanConfigurationRepository.class);
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
        mockMvc = MockMvcBuilders.standaloneSetup(new PlanConfigurationController(repository))
            .setControllerAdvice(new ApiExceptionHandler())
            .setMessageConverters(new MappingJackson2HttpMessageConverter(mapper))
            .build();
    }

    @Test
    void optimizationConfigsReturnsSnakeCaseConfirmedListAndRequiresCatalogReadAccess() throws Exception {
        Method method = PlanConfigurationController.class.getMethod(
            "listOptimizationConfigs", boolean.class);
        PreAuthorize auth = method.getAnnotation(PreAuthorize.class);
        assertNotNull(auth);
        assertEquals("@accessPolicy.canReadCatalog()", auth.value());

        OffsetDateTime confirmedAt = OffsetDateTime.parse("2026-08-01T08:00:00+07:00");
        when(repository.findOptimizationConfigs(true)).thenReturn(List.of(
            new OptimizationConfigOptionDto(1L, "FIVE_STAGE_DEFAULT", 1, 30, true, confirmedAt)
        ));

        mockMvc.perform(get("/api/optimization-configs"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(1))
            .andExpect(jsonPath("$[0].config_code").value("FIVE_STAGE_DEFAULT"))
            .andExpect(jsonPath("$[0].version_no").value(1))
            .andExpect(jsonPath("$[0].time_limit_seconds").value(30))
            .andExpect(jsonPath("$[0].confirmed").value(true));

        verify(repository).findOptimizationConfigs(true);
    }

    @Test
    void ruleSetVersionsPassesQueryFiltersAndReturnsSnakeCaseList() throws Exception {
        Method method = PlanConfigurationController.class.getMethod(
            "listRuleSetVersions", boolean.class, String.class);
        PreAuthorize auth = method.getAnnotation(PreAuthorize.class);
        assertNotNull(auth);
        assertEquals("@accessPolicy.canReadCatalog()", auth.value());

        OffsetDateTime confirmedAt = OffsetDateTime.parse("2026-08-01T08:00:00+07:00");
        when(repository.findRuleSetVersions(false, "THPT")).thenReturn(List.of(
            new RuleSetVersionOptionDto(
                2L,
                "RULE_THPT_2026",
                1,
                "THPT",
                "ACTIVE",
                LocalDate.of(2026, 8, 1),
                LocalDate.of(2027, 7, 31),
                true,
                confirmedAt
            )
        ));

        mockMvc.perform(
                get("/api/rule-set-versions")
                    .param("confirmed_only", "false")
                    .param("institution_type", "THPT")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(2))
            .andExpect(jsonPath("$[0].rule_set_code").value("RULE_THPT_2026"))
            .andExpect(jsonPath("$[0].version_no").value(1))
            .andExpect(jsonPath("$[0].institution_type").value("THPT"))
            .andExpect(jsonPath("$[0].status").value("ACTIVE"))
            .andExpect(jsonPath("$[0].confirmed").value(true));

        verify(repository).findRuleSetVersions(false, "THPT");
    }
}
