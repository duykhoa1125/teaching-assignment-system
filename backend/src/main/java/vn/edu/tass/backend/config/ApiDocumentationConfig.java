package vn.edu.tass.backend.config;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.PathItem;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.Parameter;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;

@Configuration
public class ApiDocumentationConfig {
    private static final Map<String, String> RESOURCES = Map.ofEntries(
        Map.entry("schools", "Trường học"),
        Map.entry("academic-years", "Năm học"),
        Map.entry("semesters", "Học kỳ"),
        Map.entry("education-levels", "Cấp học"),
        Map.entry("grades", "Khối lớp"),
        Map.entry("classes", "Lớp học"),
        Map.entry("subjects", "Môn học"),
        Map.entry("teachers", "Giáo viên"),
        Map.entry("teaching-demands", "Nhu cầu giảng dạy"),
        Map.entry("departments", "Tổ chuyên môn"),
        Map.entry("teacher-employments", "Công tác giáo viên"),
        Map.entry("teaching-qualifications", "Chuyên môn giáo viên"),
        Map.entry("teaching-experiences", "Kinh nghiệm giảng dạy"),
        Map.entry("assignment-rounds", "Đợt phân công"),
        Map.entry("round-subject-scopes", "Phạm vi môn của đợt"),
        Map.entry("class-subject-applicabilities", "Áp dụng môn cho lớp"),
        Map.entry("required-demand-components", "Thành phần nhu cầu bắt buộc"),
        Map.entry("teacher-workload-bases", "Cơ sở định mức giáo viên"),
        Map.entry("teaching-histories", "Lịch sử thực dạy"),
        Map.entry("teacher-duties", "Nhiệm vụ giáo viên")
    );

    @Bean
    OpenAPI tassOpenApi() {
        return new OpenAPI().info(new Info()
            .title("TASS Backend API")
            .version("0.1.0")
            .description("Hệ thống Phân công Giảng dạy TASS: xác thực phiên cookie HttpOnly (TASS_SESSION) kèm CSRF token (XSRF-TOKEN / X-XSRF-TOKEN), "
                + "quản trị tài khoản (/api/admin/accounts), phân quyền RBAC 3 vai trò theo school_id và manager_scope, "
                + "20 nhóm CRUD dữ liệu đầu vào, hồ sơ tổng hợp giáo viên theo học kỳ và API plan/current DRAFT/refresh snapshot/readiness, sửa/khóa/mở khóa phân công theo dòng hoặc nhóm, đọc tải/metadata và lưu validation. "
                + "JSON dùng snake_case; ngày YYYY-MM-DD; thời điểm ISO 8601 có múi giờ. "
                + "Xem backend/docs/AUTH_API.md và backend/docs/API.md để biết hợp đồng, mã lỗi và ví dụ."));
    }

    @Bean
    OpenApiCustomizer inputCrudDocumentation(ObjectMapper mapper) throws IOException {
        Map<String, Map<String, Object>> examples;
        try (var input = new ClassPathResource("api-examples.json").getInputStream()) {
            examples = mapper.readValue(input, new TypeReference<>() {});
        }
        return openApi -> {
            if (openApi.getComponents() == null) {
                openApi.setComponents(new io.swagger.v3.oas.models.Components());
            }
            openApi.getComponents().addSchemas("ApiErrorResponse", new ObjectSchema()
                .addProperty("error", new StringSchema().example("Bad Request"))
                .addProperty("code", new StringSchema().example("INVALID_REQUEST"))
                .addProperty("message", new StringSchema().example("JSON hoặc tham số không hợp lệ")));
            openApi.getPaths().forEach((path, item) -> documentPath(path, item, examples));
            documentAuthOperations(openApi);
            documentAdminAccountOperations(openApi);
            documentTeacherProfile(openApi);
            documentPlanOperations(openApi);
            documentReadiness(openApi);
            documentSolverRuns(openApi);
            documentPlanResults(openApi);
            documentAssignmentMutations(openApi);
        };
    }

    private static void documentAuthOperations(OpenAPI api) {
        Map<String, Map<String, Object>> authExamples = Map.of(
            "/api/auth/login", Map.of("login", "gv.nguyen.a", "password", "mat-khau-vi-du"),
            "/api/auth/select-role", Map.of("role_code", "ACADEMIC_MANAGER"),
            "/api/auth/link-email", Map.of("email", "giaovien@school.edu.vn"),
            "/api/auth/change-username", Map.of("new_username", "nguyen.van.a"),
            "/api/auth/change-password", Map.of("current_password", "mat-khau-cu-vi-du", "new_password", "mat-khau-moi-vi-du")
        );
        for (String path : List.of(
            "/api/auth/csrf", "/api/auth/login", "/api/auth/session", "/api/auth/select-role",
            "/api/auth/link-email", "/api/auth/change-username", "/api/auth/change-password", "/api/auth/logout"
        )) {
            PathItem item = api.getPaths().get(path);
            if (item == null) continue;
            item.readOperationsMap().forEach((method, operation) -> {
                operation.setTags(List.of("Xác thực & Phiên"));
                ApiResponses responses = operation.getResponses();
                if (responses == null) {
                    responses = new ApiResponses();
                    operation.setResponses(responses);
                }
                if (path.endsWith("/csrf")) {
                    return;
                }
                if (path.endsWith("/login")) {
                    responses.addApiResponse("400", error("Thiếu tên đăng nhập/mật khẩu hoặc JSON không hợp lệ.", "Bad Request", "INVALID_REQUEST"));
                    responses.addApiResponse("401", error("Sai tên đăng nhập hoặc mật khẩu.", "Unauthorized", "INVALID_CREDENTIALS"));
                    responses.addApiResponse("403", error("Tài khoản LOCKED/DISABLED hoặc thiếu/sai CSRF token.", "Forbidden", "CSRF_INVALID"));
                } else if (path.endsWith("/session")) {
                    responses.addApiResponse("401", error("Chưa đăng nhập hoặc phiên đã hết hạn/thu hồi.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
                } else if (path.endsWith("/logout")) {
                    responses.remove("200");
                    responses.addApiResponse("204", new ApiResponse().description("Đã đăng xuất và xóa cookie TASS_SESSION."));
                    responses.addApiResponse("401", error("Chưa đăng nhập.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
                    responses.addApiResponse("403", error("Thiếu hoặc sai mã CSRF token.", "Forbidden", "CSRF_INVALID"));
                } else {
                    responses.addApiResponse("400", error("Dữ liệu đầu vào hoặc mật khẩu hiện tại không hợp lệ.", "Bad Request",
                        path.endsWith("/change-password") ? "INVALID_CURRENT_PASSWORD" : "INVALID_REQUEST"));
                    responses.addApiResponse("401", error("Chưa đăng nhập hoặc phiên đã hết hạn.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
                    responses.addApiResponse("403", error("Thiếu/sai CSRF token hoặc chưa được cấp vai trò.", "Forbidden",
                        path.endsWith("/select-role") ? "ROLE_NOT_ASSIGNED" : "CSRF_INVALID"));
                    if (path.endsWith("/link-email")) {
                        responses.addApiResponse("409", error("Tài khoản đã liên kết email hoặc email đã thuộc tài khoản khác.", "Conflict", "EMAIL_ALREADY_LINKED"));
                    } else if (path.endsWith("/change-username")) {
                        responses.addApiResponse("409", error("Đã từng đổi tên đăng nhập hoặc tên mới đã tồn tại.", "Conflict", "USERNAME_ALREADY_CHANGED"));
                    } else if (path.endsWith("/change-password")) {
                        responses.addApiResponse("422", error("Phải liên kết email cá nhân trước khi tự đổi mật khẩu.", "Unprocessable Entity", "EMAIL_LINK_REQUIRED"));
                    }
                }
                addRequestExample(operation, authExamples.get(path));
            });
        }
    }

    private static void documentAdminAccountOperations(OpenAPI api) {
        Map<String, Map<String, Object>> adminExamples = Map.of(
            "/api/admin/accounts", Map.of(
                "login_name", "gv.nguyen.a",
                "display_name", "Nguyễn Văn A",
                "initial_password", "mat-khau-khoi-tao-vi-du",
                "roles", List.of("ACADEMIC_MANAGER", "TEACHER"),
                "manager_scopes", List.of(Map.of("grade_id", 1, "academic_year_id", 1, "valid_from", "2026-08-01", "valid_to", "2027-07-31")),
                "must_change_password", true
            ),
            "/api/admin/accounts/{id}/roles", Map.of("roles", List.of("ADMINISTRATOR", "ACADEMIC_MANAGER")),
            "/api/admin/accounts/{id}/scopes", Map.of("manager_scopes", List.of(Map.of("grade_id", 1, "academic_year_id", 1, "valid_from", "2026-08-01", "valid_to", "2027-07-31"))),
            "/api/admin/accounts/{id}/status", Map.of("status", "LOCKED"),
            "/api/admin/accounts/{id}/reset-password", Map.of("new_password", "mat-khau-reset-vi-du", "must_change_password", true)
        );
        for (String path : List.of(
            "/api/admin/accounts", "/api/admin/accounts/{id}", "/api/admin/accounts/{id}/roles",
            "/api/admin/accounts/{id}/scopes", "/api/admin/accounts/{id}/status", "/api/admin/accounts/{id}/reset-password"
        )) {
            PathItem item = api.getPaths().get(path);
            if (item == null) continue;
            item.readOperationsMap().forEach((method, operation) -> {
                operation.setTags(List.of("Quản trị tài khoản"));
                ApiResponses responses = operation.getResponses();
                if (responses == null) {
                    responses = new ApiResponses();
                    operation.setResponses(responses);
                }
                if (path.equals("/api/admin/accounts") && method == PathItem.HttpMethod.POST) {
                    ApiResponse success = responses.remove("200");
                    responses.addApiResponse("201", (success == null ? new ApiResponse() : success)
                        .description("Đã tạo tài khoản (chưa gắn email); header Location trỏ đến /api/admin/accounts/{id}."));
                    responses.addApiResponse("409", error("Tên đăng nhập hoặc teacher_id đã được sử dụng.", "Conflict", "DUPLICATE_RESOURCE"));
                    responses.addApiResponse("422", error("Giáo viên hoặc phạm vi khối/năm học không hợp lệ.", "Unprocessable Entity", "INVALID_SCOPE"));
                } else {
                    responses.addApiResponse("404", error("Không tìm thấy tài khoản.", "Not Found", "RESOURCE_NOT_FOUND"));
                }
                if (path.endsWith("/roles")) {
                    responses.addApiResponse("409", error("Không thể tự gỡ vai trò ADMINISTRATOR của chính mình.", "Conflict", "SELF_ADMIN_ROLE_REQUIRED"));
                } else if (path.endsWith("/scopes")) {
                    responses.addApiResponse("422", error("Khối lớp hoặc năm học không hợp lệ.", "Unprocessable Entity", "INVALID_SCOPE"));
                } else if (path.endsWith("/status")) {
                    responses.addApiResponse("409", error("Không thể tự khóa hoặc vô hiệu hóa chính mình.", "Conflict", "SELF_STATUS_CHANGE_FORBIDDEN"));
                }
                responses.addApiResponse("400", error("Dữ liệu hoặc tham số phân trang không hợp lệ.", "Bad Request", "INVALID_REQUEST"));
                responses.addApiResponse("401", error("Cần đăng nhập.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
                responses.addApiResponse("403", error("Yêu cầu vai trò ADMINISTRATOR cùng trường và CSRF token hợp lệ.", "Forbidden", "ACCESS_DENIED"));
                if (method == PathItem.HttpMethod.POST || method == PathItem.HttpMethod.PUT || method == PathItem.HttpMethod.PATCH) {
                    addRequestExample(operation, adminExamples.get(path));
                }
            });
        }
    }

    private static void documentTeacherProfile(OpenAPI api) {
        PathItem item = api.getPaths().get("/api/teachers/{id}/profile");
        if (item == null || item.getGet() == null) return;
        Operation operation = item.getGet();
        operation.setTags(List.of("Hồ sơ giáo viên"));
        ApiResponses responses = operation.getResponses();
        if (responses == null) {
            responses = new ApiResponses();
            operation.setResponses(responses);
        }
        responses.addApiResponse("400", error("ID giáo viên hoặc semester_id không hợp lệ/khác trường.", "Bad Request", "INVALID_REQUEST"));
        responses.addApiResponse("401", error("Cần đăng nhập.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
        responses.addApiResponse("403", error("Khác trường hoặc tài khoản TEACHER xem hồ sơ người khác.", "Forbidden", "ACCESS_DENIED"));
        responses.addApiResponse("404", error("Không tìm thấy giáo viên hoặc học kỳ.", "Not Found", "RESOURCE_NOT_FOUND"));
    }

    private static void documentAssignmentMutations(OpenAPI api) {
        String base="/api/plan-versions/{id}/assignments";
        for(String suffix:List.of("/{assignmentId}","/{assignmentId}/lock","/{assignmentId}/unlock","/locks","/unlocks")) {
            var item=api.getPaths().get(base+suffix); if(item==null) continue;
            item.readOperationsMap().forEach((method,operation)->{
                operation.setTags(List.of("Manual assignments"));
                var responses=operation.getResponses(); if(responses==null) { responses=new ApiResponses(); operation.setResponses(responses); }
                if(responses.get("200")!=null) responses.get("200").description("Atomic operation completed. Inspect changed_count and actual version.revision_no. No-op does not increase revision.");
                responses.addApiResponse("400",error("Malformed body, missing explicit teacher_id, invalid selector, duplicate IDs or missing reasons.","Bad Request","INVALID_REQUEST"));
                responses.addApiResponse("401",error("Trusted principal required; actor is never read from body.","Unauthorized","AUTHENTICATION_REQUIRED"));
                responses.addApiResponse("403",error("Academic manager scope required.","Forbidden","PLAN_ACCESS_DENIED"));
                responses.addApiResponse("404",error("Version/assignment/group not found in this version.","Not Found","RESOURCE_NOT_FOUND"));
                responses.addApiResponse("409",error("CURRENT_DRAFT_REQUIRED, REVISION_CONFLICT, STALE_INPUT, ASSIGNMENT_LOCKED, ASSIGNMENT_NOT_ASSIGNED, LOCK_CONFLICT or CONCURRENT_MODIFICATION. Pure unlock allows stale source.","Conflict","REVISION_CONFLICT"));
                responses.addApiResponse("422",error("Ineligible assignment, hard workload violation or unsupported/missing captured source. Partial coverage and missing annual data alone do not block a valid edit.","Unprocessable Entity","ASSIGNMENT_HARD_VIOLATION"));
                if(operation.getRequestBody()!=null && operation.getRequestBody().getContent()!=null) {
                    var media=operation.getRequestBody().getContent().get("application/json");
                    if(media!=null) {
                        if(suffix.equals("/{assignmentId}")) media.setExample(Map.of("expected_revision",7,"teacher_id",12,"change_reason","Điều chỉnh phân công đã thống nhất"));
                        else if(suffix.equals("/locks")||suffix.equals("/unlocks")) media.setExample(Map.of("expected_revision",7,"class_id",10,"subject_id",2,"reason","Giữ phân công chính khóa và tăng cường đã xác nhận"));
                        else media.setExample(Map.of("expected_revision",7,"reason","Xác nhận phân công thành phần"));
                    }
                }
            });
        }
    }

    private static void documentPlanResults(OpenAPI api) {
        for(String suffix:List.of("assignments","workloads","optimization","validation")) {
            var item=api.getPaths().get("/api/plan-versions/{id}/"+suffix); if(item==null) continue;
            item.readOperationsMap().forEach((method,operation)->{
                operation.setTags(List.of("Saved plan results"));
                var responses=operation.getResponses(); if(responses==null) { responses=new ApiResponses(); operation.setResponses(responses); }
                if(method==PathItem.HttpMethod.POST) {
                    var ok=responses.remove("200"); responses.addApiResponse("201",ok==null?new ApiResponse().description("Immutable validation report created; inspect overall_status."):ok.description("Validation report created; Location identifies this report. May contain violations or missing data."));
                    responses.addApiResponse("409",error("CURRENT_VERSION_REQUIRED, REVISION_CONFLICT, STALE_INPUT or CONCURRENT_MODIFICATION.","Conflict","REVISION_CONFLICT"));
                }
                responses.addApiResponse("400",error("Invalid ID/filter/pagination/body. limit 1..200, offset >=0.","Bad Request","INVALID_REQUEST"));
                responses.addApiResponse("401",error("Trusted principal required.","Unauthorized","AUTHENTICATION_REQUIRED"));
                responses.addApiResponse("403",error("Manager scope required; these are not Teacher portal endpoints.","Forbidden","PLAN_ACCESS_DENIED"));
                responses.addApiResponse("404",error("Version/report not found.","Not Found","RESOURCE_NOT_FOUND"));
                if(suffix.equals("workloads")||method==PathItem.HttpMethod.POST) responses.addApiResponse("422",error("Captured source cannot be normalized/validated; unsupported segmentation or missing confirmed workload source.","Unprocessable Entity","UNSUPPORTED_DEMAND_INTERVAL"));
            });
        }
    }

    private static void documentSolverRuns(OpenAPI api) {
        for (String path:List.of("/api/plan-versions/{id}/solver-runs","/api/solver-runs/{id}","/api/solver-runs/{id}/cancel")) {
            var item=api.getPaths().get(path); if(item==null) continue;
            item.readOperationsMap().forEach((method,operation)->{
                operation.setTags(List.of("Solver runs"));
                var responses=operation.getResponses();
                if(responses==null) { responses=new ApiResponses(); operation.setResponses(responses); }
                if(path.endsWith("/solver-runs")) {
                    var success=responses.remove("200");
                    responses.addApiResponse("202",success==null?new ApiResponse().description("Queued; Location points to run."):success.description("Accepted; poll Location for status."));
                    responses.addApiResponse("409",error("SOLVER_RUN_ACTIVE includes Location of active run. Also CURRENT_DRAFT_REQUIRED, REVISION_CONFLICT, STALE_INPUT, SNAPSHOT_REFRESH_REQUIRED or LOCK_CONFLICT.","Conflict","SOLVER_RUN_ACTIVE")
                        .addHeaderObject("Location",new io.swagger.v3.oas.models.headers.Header().description("Present for SOLVER_RUN_ACTIVE: URL to poll existing run.").schema(new StringSchema())));
                    responses.addApiResponse("422",error("Readiness or normalized solver input failed.","Unprocessable Entity","SOLVER_NOT_READY"));
                    responses.addApiResponse("503",error("Bounded queue full or coordinator unavailable. Retry after polling existing runs.","Service Unavailable","SOLVER_QUEUE_FULL"));
                }
                responses.addApiResponse("400",error("Invalid request.","Bad Request","INVALID_REQUEST"));
                responses.addApiResponse("401",error("Trusted authenticated principal required.","Unauthorized","AUTHENTICATION_REQUIRED"));
                responses.addApiResponse("403",error("Manager scope required.","Forbidden","PLAN_ACCESS_DENIED"));
                responses.addApiResponse("404",error("Version/run missing.","Not Found","RESOURCE_NOT_FOUND"));
            });
        }
    }

    private static void documentReadiness(OpenAPI openApi) {
        PathItem item=openApi.getPaths().get("/api/assignment-rounds/{id}/readiness");
        if (item==null || item.getGet()==null) return;
        Operation operation=item.getGet();
        operation.setTags(List.of("Chuẩn bị phân công"));
        operation.setSummary("Kiểm tra dữ liệu và phạm vi có thể chạy solver");
        operation.setDescription("Đọc nhất quán theo source token, không tạo snapshot hoặc sửa dữ liệu. "
            + "semester_id và scope_summaries tổng hợp trạng thái lớp–môn, thành phần bắt buộc theo từng phạm vi môn–khối. "
            + "Gửi cả optimization_config_id và rule_set_version_id hoặc bỏ cả hai để dùng current snapshot. "
            + "Thiếu ứng viên là cảnh báo; thiếu tải tuần hoặc khoảng hiệu lực chưa hỗ trợ chặn solver. "
            + "can_run_solver là tiền kiểm nguồn (preflight_only=true), chưa thay InputValidator/hậu kiểm; "
            + "can_open_feedback và can_export xét coverage, validation còn mới và vòng đời riêng. "
            + "Yêu cầu principal tin cậy, tài khoản ACTIVE, vai trò/phạm vi quản lý như plan API.");
        documentParameters(operation);
        ApiResponses responses=operation.getResponses();
        if (responses==null) { responses=new ApiResponses(); operation.setResponses(responses); }
        responses.addApiResponse("400",error("ID sai hoặc chỉ gửi một ID cấu hình/quy tắc.","Bad Request","INVALID_REQUEST"));
        responses.addApiResponse("401",error("Chưa có principal xác thực.","Unauthorized","AUTHENTICATION_REQUIRED"));
        responses.addApiResponse("403",error("Không có quyền quản lý phạm vi đợt.","Forbidden","PLAN_ACCESS_DENIED"));
        responses.addApiResponse("404",error("Không tìm thấy đợt.","Not Found","RESOURCE_NOT_FOUND"));
    }

    private static void documentPlanOperations(OpenAPI openApi) {
        for (String path : List.of("/api/assignment-rounds/{id}/plan", "/api/plan-versions/{id}",
                "/api/plan-versions/{id}/refresh-snapshot")) {
            PathItem item = openApi.getPaths().get(path);
            if (item == null) continue;
            item.readOperationsMap().forEach((method, operation) -> {
                operation.setTags(List.of("Phương án phân công"));
                boolean create = method == PathItem.HttpMethod.POST && path.endsWith("/plan");
                boolean refresh = path.endsWith("/refresh-snapshot");
                operation.setSummary(create ? "Tạo plan và current DRAFT đầu tiên"
                    : refresh ? "Làm mới snapshot của current DRAFT" : "Đọc phương án và metadata snapshot");
                operation.setDescription("Yêu cầu phiên đăng nhập đã xác thực (TASS_SESSION), tài khoản ACTIVE, vai trò ACADEMIC_MANAGER "
                    + "và phạm vi quản lý phủ toàn đợt. "
                    + "Snapshot do server chụp từ DB, chưa phải đầu vào solver. "
                    + (refresh ? "expected_revision phải khớp; giữ khóa hợp lệ, xung đột khóa rollback toàn bộ. " : "")
                    + "revision_no trả về là giá trị thực do trigger quản lý.");
                documentParameters(operation);
                ApiResponses responses = operation.getResponses();
                if (responses == null) { responses = new ApiResponses(); operation.setResponses(responses); }
                if (create) {
                    ApiResponse success = responses.remove("200");
                    responses.addApiResponse("201", success == null ? new ApiResponse().description("Đã tạo DRAFT; Location trỏ đến version.")
                        : success.description("Đã tạo DRAFT; Location trỏ đến version."));
                }
                responses.addApiResponse("400", error("Request không hợp lệ hoặc chứa trường actor/snapshot không được nhận.", "Bad Request", "INVALID_REQUEST"));
                responses.addApiResponse("401", error("Chưa có principal xác thực.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
                responses.addApiResponse("403", error("Tài khoản/vai trò/phạm vi không hợp lệ.", "Forbidden", "PLAN_ACCESS_DENIED"));
                responses.addApiResponse("404", error("Không tìm thấy đợt/plan/version.", "Not Found", "RESOURCE_NOT_FOUND"));
                if (method == PathItem.HttpMethod.POST) {
                    responses.addApiResponse("409", error("PLAN_ALREADY_EXISTS, CURRENT_DRAFT_REQUIRED, REVISION_CONFLICT, LOCK_CONFLICT hoặc CONCURRENT_MODIFICATION.", "Conflict", create ? "PLAN_ALREADY_EXISTS" : "REVISION_CONFLICT"));
                    responses.addApiResponse("422", error("Cấu hình/quy tắc chưa được xác nhận hoặc không phủ học kỳ.", "Unprocessable Entity", "CONFIGURATION_NOT_CONFIRMED"));
                }
            });
        }
    }

    private static void documentPath(String path, PathItem item, Map<String, Map<String, Object>> examples) {
        if (!path.startsWith("/api/")) return;
        String resource = path.substring("/api/".length()).split("/")[0];
        String label = RESOURCES.get(resource);
        if (label == null) return;
        if (!path.equals("/api/" + resource) && !path.equals("/api/" + resource + "/{id}")) return;
        boolean byId = path.endsWith("/{id}");
        item.readOperationsMap().forEach((method, operation) -> {
            operation.setTags(List.of(label));
            operation.setSummary(summary(method, byId, label));
            operation.setDescription(description(method, byId));
            documentParameters(operation);
            if (method == PathItem.HttpMethod.GET && !byId) documentStatusFilter(resource, operation);
            if (method == PathItem.HttpMethod.POST || method == PathItem.HttpMethod.PUT) {
                addRequestExample(operation, examples.get(resource));
            }
            documentResponses(operation, method, byId);
        });
    }

    private static void documentStatusFilter(String resource, Operation operation) {
        String field;
        List<String> values;
        switch (resource) {
            case "teaching-demands" -> {
                field = "status";
                values = List.of("ACTIVE", "INACTIVE");
            }
            case "teacher-employments" -> {
                field = "employment_status";
                values = List.of("TEACHING", "ON_LEAVE", "INACTIVE");
            }
            case "teaching-qualifications" -> {
                field = "verification_status";
                values = List.of("PENDING", "VERIFIED", "INACTIVE");
            }
            default -> { return; }
        }
        if (operation.getParameters() == null) return;
        operation.getParameters().stream().filter(p -> field.equals(p.getName())).forEach(p -> {
            p.setSchema(new StringSchema()._enum(values));
            p.setDescription("Lọc chính xác theo trạng thái được hỗ trợ.");
        });
    }

    private static String summary(PathItem.HttpMethod method, boolean byId, String label) {
        return switch (method) {
            case GET -> byId ? "Xem " + label.toLowerCase() + " theo ID" : "Liệt kê " + label.toLowerCase();
            case POST -> "Tạo " + label.toLowerCase();
            case PUT -> "Cập nhật " + label.toLowerCase();
            case DELETE -> "Xóa " + label.toLowerCase();
            default -> method.name() + " " + label;
        };
    }

    private static String description(PathItem.HttpMethod method, boolean byId) {
        if (method == PathItem.HttpMethod.GET && !byId) {
            return "Danh sách sắp theo id tăng dần; có thể kết hợp bộ lọc với limit/offset. "
                + "as_of (nếu có) tính cả ngày bắt đầu và kết thúc.";
        }
        if (method == PathItem.HttpMethod.PUT) {
            return "Thay các trường trong request; gửi lại toàn bộ trường bắt buộc. "
                + "Trường tùy chọn bị bỏ qua sẽ thành null.";
        }
        if (method == PathItem.HttpMethod.POST) {
            return "Tạo bản ghi mới. Location trỏ đến URL của bản ghi vừa tạo.";
        }
        if (method == PathItem.HttpMethod.DELETE) {
            return "Xóa bản ghi. Bản ghi đang được tham chiếu sẽ trả 409.";
        }
        return "Trả một bản ghi hoặc 404 nếu không tồn tại.";
    }

    private static void documentParameters(Operation operation) {
        if (operation.getParameters() == null) return;
        for (Parameter parameter : operation.getParameters()) {
            if (parameter.getSchema() == null) continue;
            switch (parameter.getName()) {
                case "limit" -> {
                    parameter.setDescription("Số bản ghi mỗi lần, từ 1 đến 100; mặc định 20.");
                    parameter.getSchema().setMinimum(java.math.BigDecimal.ONE);
                    parameter.getSchema().setMaximum(java.math.BigDecimal.valueOf(100));
                }
                case "offset" -> {
                    parameter.setDescription("Số bản ghi bỏ qua, không âm; mặc định 0.");
                    parameter.getSchema().setMinimum(java.math.BigDecimal.ZERO);
                }
                case "id" -> {
                    parameter.setDescription("ID bản ghi, số nguyên dương.");
                    parameter.getSchema().setMinimum(java.math.BigDecimal.ONE);
                }
                case "as_of" -> parameter.setDescription("Ngày cần xét hiệu lực, dạng YYYY-MM-DD; tính cả hai đầu khoảng.");
                case "q" -> parameter.setDescription("Tìm theo tên, không phân biệt chữ hoa/thường.");
                default -> {
                    if (parameter.getName().endsWith("_id")) {
                        parameter.setDescription("Lọc chính xác theo ID liên quan.");
                        parameter.getSchema().setMinimum(java.math.BigDecimal.ONE);
                    } else {
                        parameter.setDescription("Lọc chính xác theo giá trị.");
                    }
                }
            }
        }
    }

    private static void addRequestExample(Operation operation, Map<String, Object> example) {
        if (example == null || operation.getRequestBody() == null
                || operation.getRequestBody().getContent() == null) return;
        MediaType json = operation.getRequestBody().getContent().get("application/json");
        if (json != null) json.setExample(example);
    }

    private static void documentResponses(Operation operation, PathItem.HttpMethod method, boolean byId) {
        ApiResponses responses = operation.getResponses();
        if (responses == null) {
            responses = new ApiResponses();
            operation.setResponses(responses);
        }
        if (method == PathItem.HttpMethod.POST) {
            ApiResponse success = responses.remove("200");
            if (success == null) success = new ApiResponse();
            success.setDescription("Đã tạo; header Location chứa URL bản ghi.");
            responses.addApiResponse("201", success);
        } else if (method == PathItem.HttpMethod.DELETE) {
            responses.remove("200");
            responses.addApiResponse("204", new ApiResponse().description("Đã xóa, không có body."));
        } else if (responses.get("200") != null) {
            responses.get("200").setDescription(method == PathItem.HttpMethod.GET
                ? (byId ? "Bản ghi theo ID." : "Danh sách bản ghi.")
                : "Bản ghi sau cập nhật.");
        }
        responses.addApiResponse("400", error("Request hoặc tham số không hợp lệ.", "Bad Request", "INVALID_REQUEST"));
        responses.addApiResponse("401", error("Cần đăng nhập hoặc phiên đã hết hạn.", "Unauthorized", "AUTHENTICATION_REQUIRED"));
        responses.addApiResponse("403", error("Không đủ quyền vai trò, khác trường/phạm vi hoặc thiếu/sai CSRF token.", "Forbidden", "ACCESS_DENIED"));
        if (byId) {
            responses.addApiResponse("404", error("Không tìm thấy bản ghi.", "Not Found", "RESOURCE_NOT_FOUND"));
        }
        if (method == PathItem.HttpMethod.POST || method == PathItem.HttpMethod.PUT
                || method == PathItem.HttpMethod.DELETE) {
            responses.addApiResponse("409", error("Trùng dữ liệu, vi phạm khóa ngoại hoặc chồng khoảng hiệu lực.", "Conflict", "DUPLICATE_RESOURCE"));
            responses.addApiResponse("422", error("Vi phạm ràng buộc dữ liệu PostgreSQL.", "Unprocessable Entity", "DATA_CONSTRAINT"));
        }
    }

    private static ApiResponse error(String description, String status, String code) {
        Map<String, String> example = new LinkedHashMap<>();
        example.put("error", status);
        example.put("code", code);
        example.put("message", description);
        return new ApiResponse().description(description).content(new Content().addMediaType(
            "application/json", new MediaType()
                .schema(new Schema<>().$ref("#/components/schemas/ApiErrorResponse"))
                .example(example)));
    }
}
