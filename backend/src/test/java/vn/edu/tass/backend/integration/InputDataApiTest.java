package vn.edu.tass.backend.integration;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import static vn.edu.tass.testing.TestSecuritySupport.withAdmin;
import static vn.edu.tass.testing.TestSecuritySupport.withAdminCsrf;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:tass_input_api;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.flyway.enabled=false"
})
@AutoConfigureMockMvc
@Transactional
class InputDataApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void publishesSwaggerAndCompleteCrudContract() throws Exception {
        String response = mvc.perform(get("/v3/api-docs"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode spec = json.readTree(response);
        assertEquals("TASS Backend API", spec.path("info").path("title").asText());
        assertEquals(74, spec.path("paths").size());
        assertTrue(spec.path("paths").path("/api/optimization-configs").has("get"));
        assertTrue(spec.path("paths").path("/api/rule-set-versions").has("get"));
        assertTrue(spec.path("paths").path("/api/rule-definitions").has("get"));
        assertTrue(spec.path("paths").path("/api/auth/login").has("post"));
        assertEquals("Xác thực & Phiên", spec.path("paths").path("/api/auth/login").path("post").path("tags").get(0).asText());
        assertTrue(spec.path("paths").path("/api/auth/logout").path("post").path("responses").has("204"));
        assertTrue(spec.path("paths").path("/api/auth/change-password").path("post").path("responses").has("422"));
        assertTrue(spec.path("paths").path("/api/auth/link-email").path("post").path("responses").has("409"));
        assertTrue(spec.path("paths").path("/api/auth/change-username").path("post").path("responses").has("409"));
        assertTrue(spec.path("paths").path("/api/admin/accounts").has("get"));
        assertTrue(spec.path("paths").path("/api/admin/accounts").has("post"));
        assertEquals("Quản trị tài khoản", spec.path("paths").path("/api/admin/accounts").path("post").path("tags").get(0).asText());
        assertTrue(spec.path("paths").path("/api/admin/accounts").path("post").path("responses").has("201"));
        assertTrue(spec.path("paths").path("/api/admin/accounts").path("post").path("responses").has("403"));
        assertFalse(spec.path("paths").path("/api/admin/accounts").path("post")
            .path("requestBody").path("content").path("application/json").path("example").has("email"));
        assertTrue(spec.path("paths").path("/api/teachers/{id}/profile").has("get"));
        assertTrue(spec.path("paths").path("/api/teachers/{id}/profile").path("get").path("responses").has("403"));
        for(String suffix:java.util.List.of("/{assignmentId}","/{assignmentId}/lock","/{assignmentId}/unlock","/locks","/unlocks")) {
            var operation=spec.path("paths").path("/api/plan-versions/{id}/assignments"+suffix).path(suffix.equals("/{assignmentId}")?"patch":"post");
            for(String code:java.util.List.of("200","400","401","403","404","409","422")) assertTrue(operation.path("responses").has(code),suffix+" response "+code);
            assertFalse(operation.path("responses").has("201"));
            assertTrue(operation.path("requestBody").path("content").path("application/json").path("example").isObject());
            assertEquals("Manual assignments",operation.path("tags").get(0).asText());
        }
        assertTrue(spec.path("paths").path("/internal/health").isMissingNode());
        assertTrue(spec.path("paths").path("/api/plan-versions/{id}/validation").path("post").path("responses").has("201"));
        for(String suffix:new String[]{"assignments","workloads","optimization","validation"}) {
            assertTrue(spec.path("paths").path("/api/plan-versions/{id}/"+suffix).path("get").path("responses").has("403"));
        }
        assertTrue(spec.path("paths").path("/api/plan-versions/{id}/solver-runs").path("post").path("responses").has("202"));
        assertTrue(spec.path("paths").path("/api/plan-versions/{id}/solver-runs").path("post").path("responses").has("503"));
        for (String resource : new String[]{
                "schools", "academic-years", "semesters", "education-levels", "grades",
                "classes", "subjects", "teachers", "teaching-demands", "departments",
                "teacher-employments", "teaching-qualifications", "teaching-experiences",
                "assignment-rounds", "round-subject-scopes", "class-subject-applicabilities",
                "required-demand-components", "teacher-workload-bases", "teaching-histories",
                "teacher-duties"}) {
            JsonNode collection = spec.path("paths").path("/api/" + resource);
            JsonNode item = spec.path("paths").path("/api/" + resource + "/{id}");
            assertTrue(collection.has("get") && collection.has("post"), resource);
            assertTrue(item.has("get") && item.has("put") && item.has("delete"), resource);
            assertTrue(collection.path("post").path("responses").has("201"), resource);
            assertTrue(collection.path("get").path("responses").has("401"), resource);
            assertTrue(collection.path("post").path("responses").has("403"), resource);
            assertTrue(item.path("delete").path("responses").has("204"), resource);
            assertTrue(item.path("get").path("responses").has("404"), resource);
            assertTrue(collection.path("post").path("requestBody").path("content")
                .path("application/json").path("example").isObject(), resource);
        }
        assertEquals("GV_NEW", spec.path("paths").path("/api/teachers").path("post")
            .path("requestBody").path("content").path("application/json")
            .path("example").path("teacher_code").asText());
        assertTrue(spec.path("components").path("schemas").path("TeacherRequest")
            .path("properties").has("school_id"));
        assertEquals("STANDARD", spec.path("components").path("schemas")
            .path("TeachingDemandRequest").path("properties").path("demand_type")
            .path("enum").get(0).asText());
        assertTrue(spec.path("components").path("schemas").path("ApiErrorResponse")
            .path("properties").has("code"));
        assertTrue(spec.path("paths").path("/api/departments").path("get")
            .path("parameters").toString().contains("school_id"));
        mvc.perform(get("/swagger-ui.html")).andExpect(status().is3xxRedirection());
        mvc.perform(get("/v3/api-docs.yaml")).andExpect(status().isOk());
    }

    @Test
    void statusContractsRejectUnknownValuesAndPublishAllowedValues() throws Exception {
        String[][] invalidBodies = {
            {"teaching-demands", """
                {"semester_id":1,"class_id":1,"subject_id":1,"periods_per_week":2,
                 "status":"UNKNOWN","updated_by":1,"demand_type":"STANDARD",
                 "valid_from":"2026-08-01","valid_to":"2026-12-31","unit":"PERIOD_PER_WEEK"}
                """},
            {"teacher-employments", """
                {"teacher_id":1,"department_id":1,"semester_id":1,"employment_status":"MATERNITY_LEAVE",
                 "position_code":"TEACHER","valid_from":"2026-08-01"}
                """},
            {"teaching-qualifications", """
                {"teacher_id":1,"subject_id":1,"education_level_id":1,
                 "verification_status":"REJECTED","valid_from":"2026-08-01"}
                """}
        };
        for (String[] entry : invalidBodies) {
            mvc.perform(post("/api/" + entry[0]).with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON)
                    .content(entry[1]))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        }
        mvc.perform(get("/api/teaching-demands").with(withAdmin()).param("status", "UNKNOWN"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/teacher-employments").with(withAdmin()).param("employment_status", "MATERNITY_LEAVE"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/teaching-qualifications").with(withAdmin()).param("verification_status", "REJECTED"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/teacher-employments").with(withAdmin()).param("employment_status", "ON_LEAVE"))
            .andExpect(status().isOk());

        JsonNode spec = json.readTree(mvc.perform(get("/v3/api-docs"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertTrue(spec.path("components").path("schemas").path("TeachingDemandRequest")
            .path("properties").path("status").path("enum").toString().contains("INACTIVE"));
        assertTrue(spec.path("components").path("schemas").path("TeacherEmploymentRequest")
            .path("properties").path("employment_status").path("enum").toString().contains("ON_LEAVE"));
        assertTrue(spec.path("components").path("schemas").path("TeachingQualificationRequest")
            .path("properties").path("verification_status").path("enum").toString().contains("INACTIVE"));
        assertTrue(spec.path("paths").path("/api/teacher-employments").path("get")
            .path("parameters").toString().contains("ON_LEAVE"));
    }

    @Test
    void contextualFiltersAndPreWriteValidationReturnStableErrors() throws Exception {
        long department = create("departments", """
            {"school_id":1,"department_code":"MATH","name":"Math","valid_from":"2026-09-01","valid_to":"2026-12-31"}
            """);
        create(2L, "departments", """
            {"school_id":2,"department_code":"LIT","name":"Literature","valid_from":"2026-09-01"}
            """);
        mvc.perform(get("/api/departments").with(withAdmin()).param("school_id", "1").param("as_of", "2026-12-31"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(department))
            .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/departments").with(withAdmin()).param("as_of", "2027-01-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/departments").with(withAdmin(2L)).param("as_of", "2027-01-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/departments").with(withAdmin()).param("school_id", "2"))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/departments").with(withAdmin()).param("school_id", "0"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(post("/api/academic-years").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"school_id":1,"year_code":"BAD","starts_on":"2027-09-01","ends_on":"2027-08-31"}
            """))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(post("/api/academic-years").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"school_id":1,"year_code":"CODE_EXCEEDING_THIRTY_CHARACTERS_123",
             "starts_on":"2027-08-01","ends_on":"2028-07-31"}
            """))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"))
            .andExpect(jsonPath("$.message").value(containsString("year_code")));
        mvc.perform(post("/api/round-subject-scopes").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"round_id":1,"grade_id":1,"subject_id":1,"confirmed_by":1}
            """))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(post("/api/assignment-rounds").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"semester_id":1,"round_code":"BAD","status":"DRAFT",
             "opens_at":"2026-10-02T09:00:00+07:00","closes_at":"2026-10-01T09:00:00+07:00"}
            """))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(post("/api/teaching-qualifications").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"teacher_id":1,"subject_id":1,"education_level_id":1,
             "verification_status":"VERIFIED","verified_by":1,"valid_from":"2026-09-01"}
            """))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void allNewContextualFiltersResolveAgainstJpaFields() throws Exception {
        String[][] cases = {
            {"academic-years", "school_id", "1"},
            {"semesters", "academic_year_id", "1"},
            {"grades", "education_level_id", "1"},
            {"departments", "as_of", "2026-10-01"},
            {"teacher-employments", "department_id", "1"},
            {"teaching-qualifications", "education_level_id", "1"},
            {"teaching-experiences", "as_of_date", "2026-10-01"},
            {"assignment-rounds", "semester_id", "1"},
            {"round-subject-scopes", "grade_id", "1"},
            {"class-subject-applicabilities", "scope_id", "1"},
            {"required-demand-components", "applicability_id", "1"}
        };
        for (String[] entry : cases) {
            mvc.perform(get("/api/" + entry[0]).with(withAdmin()).param(entry[1], entry[2]))
                .andExpect(status().isOk());
        }
    }

    @Test
    void listsFilterAndPageTeachersSubjectsClassesAndDemands() throws Exception {
        long yearId = create("academic-years", """
            {"school_id":1,"year_code":"2026-2027","starts_on":"2026-08-01","ends_on":"2027-07-31"}
            """);
        long semesterId = create("semesters", """
            {"academic_year_id":%d,"semester_no":1,"starts_on":"2026-08-01","ends_on":"2026-12-31"}
            """.formatted(yearId));
        long teacher = create("teachers", """
            {"school_id":1,"teacher_code":"GV-A","full_name":"Nguyen An"}
            """);
        create("teachers", """
            {"school_id":1,"teacher_code":"GV-A2","full_name":"Pham Binh"}
            """);
        create(2L, "teachers", """
            {"school_id":2,"teacher_code":"GV-B","full_name":"Tran Binh"}
            """);
        mvc.perform(get("/api/teachers").with(withAdmin()).param("school_id", "1").param("q", "an"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(teacher))
            .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/teachers").with(withAdmin()).param("school_id", "0"))
            .andExpect(status().isBadRequest());
        mvc.perform(get("/api/teachers").with(withAdmin()).param("limit", "1").param("offset", "1"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].teacher_code").value("GV-A2"));

        long subject = create("subjects", """
            {"subject_code":"MATH","name":"Toan","valid_from":"2026-09-01","valid_to":"2026-12-31"}
            """);
        mvc.perform(get("/api/subjects").with(withAdmin()).param("as_of", "2026-09-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(subject));
        mvc.perform(get("/api/subjects").with(withAdmin()).param("as_of", "2027-01-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(post("/api/subjects").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"subject_code":"BAD","name":"Bad","valid_from":"2026-12-31","valid_to":"2026-09-01"}
            """)).andExpect(status().isBadRequest());

        long classId = create("classes", """
            {"academic_year_id":%d,"grade_id":1,"class_code":"10A","status":"ACTIVE"}
            """.formatted(yearId));
        mvc.perform(get("/api/classes").with(withAdmin()).param("grade_id", "1").param("status", "ACTIVE"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(classId));

        long demand = create("teaching-demands", """
            {"semester_id":%d,"class_id":%d,"subject_id":%d,"periods_per_week":4.5,
            "status":"ACTIVE","updated_by":1,"demand_type":"STANDARD",
            "valid_from":"2026-09-01","valid_to":"2026-12-31","unit":"PERIOD_PER_WEEK"}
            """.formatted(semesterId, classId, subject));
        mvc.perform(get("/api/teaching-demands").with(withAdmin()).param("semester_id", String.valueOf(semesterId))
            .param("demand_type", "STANDARD").param("as_of", "2026-12-31"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(demand));
        mvc.perform(get("/api/teaching-demands").with(withAdmin()).param("as_of", "2027-01-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void maintainsWorkloadBasisHistoryAndDutyWithValidation() throws Exception {
        long teacherId = create("teachers", """
            {"school_id":1,"teacher_code":"GV-W1","full_name":"Nguyen Workload"}
            """);
        long basis = create("teacher-workload-bases", """
            {"teacher_id":%d,"semester_id":1,"education_level_id":1,"position_code":"TEACHER",
            "base_periods_per_week":19,"unit":"PERIOD_PER_WEEK","valid_from":"2026-09-01",
            "valid_to":"2026-12-31","profile_ref":"HR-1","verification_status":"PENDING"}
            """.formatted(teacherId));
        mvc.perform(get("/api/teacher-workload-bases").with(withAdmin()).param("teacher_id", String.valueOf(teacherId))
            .param("as_of", "2026-12-31"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(basis));
        mvc.perform(get("/api/teacher-workload-bases").with(withAdmin()).param("as_of", "2027-01-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(put("/api/teacher-workload-bases/" + basis).with(withAdminCsrf())
            .contentType(MediaType.APPLICATION_JSON).content("""
            {"teacher_id":%d,"semester_id":1,"education_level_id":1,"position_code":"TEACHER",
            "base_periods_per_week":17,"unit":"PERIOD_PER_WEEK","valid_from":"2026-09-01",
            "valid_to":"2026-12-31","profile_ref":"HR-2","verification_status":"PENDING"}
            """.formatted(teacherId))).andExpect(status().isOk()).andExpect(jsonPath("$.profile_ref").value("HR-2"));
        mvc.perform(post("/api/teacher-workload-bases").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"teacher_id":%d,"semester_id":1,"education_level_id":1,"position_code":"TEACHER",
            "base_periods_per_week":19,"unit":"HOURS","valid_from":"2026-09-01",
            "valid_to":"2026-12-31","profile_ref":"HR","verification_status":"PENDING"}
            """.formatted(teacherId))).andExpect(status().isBadRequest());

        long history = create("teaching-histories", """
            {"teacher_id":%d,"academic_year_id":1,"semester_id":1,"class_id":1,
            "subject_id":1,"taught_from":"2026-09-01","taught_to":"2026-12-31",
            "source_kind":"EXTERNAL_RECORD","evidence_ref":"HR-1",
            "verification_status":"PENDING","recorded_by":1}
            """.formatted(teacherId));
        mvc.perform(get("/api/teaching-histories").with(withAdmin()).param("teacher_id", String.valueOf(teacherId))
            .param("as_of", "2026-10-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(history));
        mvc.perform(post("/api/teaching-histories").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"teacher_id":%d,"academic_year_id":1,"semester_id":1,"class_id":1,
            "subject_id":1,"taught_from":"2026-09-01","taught_to":"2026-12-31",
            "source_kind":"EXTERNAL_RECORD","evidence_ref":"HR-1",
            "verification_status":"VERIFIED","recorded_by":1}
            """.formatted(teacherId))).andExpect(status().isBadRequest());

        long duty = create("teacher-duties", """
            {"teacher_id":%d,"semester_id":1,"rule_definition_id":1,"duty_type":"HOMEROOM",
            "class_id":1,"scope_description":"10A","valid_from":"2026-09-01",
            "reduction_value":2.5,"verification_status":"PENDING","payment_status":"UNPAID"}
            """.formatted(teacherId));
        mvc.perform(get("/api/teacher-duties").with(withAdmin()).param("teacher_id", String.valueOf(teacherId))
            .param("as_of", "2026-10-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(duty));
        mvc.perform(post("/api/teacher-duties").with(withAdminCsrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"teacher_id":%d,"semester_id":1,"rule_definition_id":1,"duty_type":"HOMEROOM",
            "scope_description":"10A","valid_from":"2026-09-01",
            "verification_status":"PENDING","payment_status":"UNPAID"}
            """.formatted(teacherId))).andExpect(status().isBadRequest());

        for (String path : new String[]{"teacher-workload-bases/" + basis,
                "teaching-histories/" + history, "teacher-duties/" + duty}) {
            mvc.perform(delete("/api/" + path).with(withAdminCsrf())).andExpect(status().isNoContent());
            mvc.perform(get("/api/" + path).with(withAdmin())).andExpect(status().isNotFound());
        }
    }

    private long create(String resource, String body) throws Exception {
        return create(1L, resource, body);
    }

    private long create(long schoolId, String resource, String body) throws Exception {
        String response = mvc.perform(post("/api/" + resource).with(withAdminCsrf(schoolId))
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(response);
        return node.get("id").longValue();
    }
}
