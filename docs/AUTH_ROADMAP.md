# Lộ trình triển khai Auth & RBAC cho Backend — 04/12/2026

Tài liệu này chốt thiết kế kiến trúc và lộ trình triển khai xác thực, quản trị tài khoản và phân quyền (RBAC) cho backend TASS trên nhánh `feat/backend-auth`.

## 1. Thông tin chung và phạm vi

- **Ngày chốt:** 04/12/2026.
- **Nhánh phát triển:** `feat/backend-auth` (tách từ `dev`; toàn bộ 5 chặng được triển khai và commit tuần tự trên **cùng một nhánh `feat/backend-auth`**, sau đó mở Pull Request vào `dev` theo [quy trình Git](git-flow.md)).
- **Phạm vi đợt triển khai này:** **Chỉ Backend** — gồm SQL migration, hạ tầng Spring Security, Auth API, Admin Account Management API, áp dụng RBAC cho toàn bộ API hiện có, bộ kiểm thử PostgreSQL/MockMvc và cập nhật OpenAPI/tài liệu API.
- **Ngoài phạm vi đợt này:** Nối màn hình Login, khôi phục phiên, đổi mật khẩu và quản trị tài khoản trên giao diện React thuộc đợt tích hợp Frontend `FE-10` theo kế hoạch tại [FE09_API_INTEGRATION.md](../frontend/docs/FE09_API_INTEGRATION.md). Không mở luồng tự đăng ký tài khoản hoặc tự thay đổi `username`/`email`.

## 2. Các quyết định kiến trúc đã chốt

| Hạng mục | Quyết định đã chốt | Ghi chú kỹ thuật & lý do |
| --- | --- | --- |
| Cơ chế phiên & CSRF | `HttpOnly` Session Cookie (`SameSite=Lax`, timeout 30 phút không hoạt động, `Secure` cấu hình qua env) + CSRF (`CookieCsrfTokenRepository.withHttpOnlyFalse()` + `SpaCsrfTokenRequestHandler`, cookie `XSRF-TOKEN` / header `X-XSRF-TOKEN`) | Tận dụng proxy `/api` cùng origin của Nginx/Vite và `credentials: 'same-origin'` sẵn có; quản lý phiên bằng `HttpSession` + `SessionRegistry` phù hợp mô hình 1 backend / 48 bảng PostgreSQL. |
| Định danh đăng nhập | Một trường `login` cho phép nhập `username` (`login_name`) hoặc `email` (Gmail/email trường), chuẩn hóa chữ thường, so khớp `LOWER(login_name)` hoặc `LOWER(email)` | Hỗ trợ đăng nhập linh hoạt bằng cả hai định danh; email chấp nhận mọi định dạng email hợp lệ để dùng được cả `@gmail.com` lẫn email nhà trường sau này. |
| Tính bất biến | `login_name` và `email` **bất biến tuyệt đối** sau khi tạo bởi cả người dùng lẫn `ADMINISTRATOR` | Chặn ở request/DTO validation, không mở API cập nhật hai trường này, và gắn trigger `BEFORE UPDATE` ở PostgreSQL để bảo vệ ở tầng dữ liệu. |
| Cấp phát & quản trị tài khoản | Không tự đăng ký; triển khai luôn API `ADMINISTRATOR` quản lý tài khoản (cấp mới, đổi vai trò/phạm vi, khóa/mở khóa, reset mật khẩu) + bootstrap tài khoản Admin đầu tiên qua biến môi trường | Không hardcode mật khẩu trong repository; giữ nguyên các tài khoản `DISABLED` trong `backend/sql/02_seed.sql` theo nguyên tắc không kích hoạt mật khẩu demo giả. |
| Chính sách mật khẩu & thu hồi phiên | Hash bằng BCrypt (`PasswordEncoder`); cho phép đăng nhập và tự đổi mật khẩu trong Cài đặt, không bắt buộc đổi lần đầu (có sẵn cột `must_change_password` và `password_updated_at`) | Đổi mật khẩu thành công → giữ phiên hiện tại (rotate session ID) và hủy mọi phiên khác của cùng `user_id`; Admin khóa tài khoản hoặc reset mật khẩu → hủy ngay toàn bộ phiên đang hoạt động của tài khoản đó. |
| Ma trận phân quyền RBAC | Tách theo 3 vai trò khớp ma trận UI (`ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`), kiểm tra `school_id` và hỗ trợ tài khoản đa vai trò (`user_role` + `active_role`) | Bảo đảm `ADMINISTRATOR` quản trị tài khoản/danh mục/hồ sơ GV, `ACADEMIC_MANAGER` phụ trách chuẩn bị đợt/nhu cầu và toàn quyền Plan/Solver theo `manager_scope`, `TEACHER` chỉ đọc dữ liệu cá nhân. |

## 3. Lộ trình triển khai 5 chặng

### Chặng 1 — Migration DB & Hợp đồng bảng `user_account`

- **Tệp thay đổi:**
  - Tạo mới `backend/sql/10_auth_accounts_email.sql` (idempotent, chạy lặp được trên DB đã có sau `09_manual_assignment_unlock.sql`).
  - Đồng bộ cấu trúc tương ứng vào `backend/sql/01_schema.sql` (vẫn giữ đúng **48 bảng**).
- **Nội dung triển khai:**
  - Bổ sung trên bảng `user_account`: `email VARCHAR(255)`, `display_name VARCHAR(150)` (hiển thị cho Admin/Manager không gắn `teacher_id`), `must_change_password BOOLEAN NOT NULL DEFAULT FALSE`, `password_updated_at TIMESTAMPTZ`.
  - Tạo unique index không phân biệt hoa/thường trên `LOWER(login_name)` và partial unique index trên `LOWER(email) WHERE email IS NOT NULL` (tương thích seed cũ, đồng thời API tạo mới bắt buộc có `email` hợp lệ).
  - Chuẩn hóa ràng buộc `CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED'))` trên `user_account`.
  - Tạo trigger `BEFORE UPDATE` trên `user_account` từ chối mọi thay đổi `login_name` hoặc `email` khi đã có giá trị.
  - Bảo đảm bảng `role` có đủ 3 mã chuẩn: `ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`.
- **Điều kiện nghiệm thu:**
  - Migration chạy sạch trên DB mới và DB cũ sau migration `09`; chạy lặp không lỗi.
  - PostgreSQL chặn `UPDATE` đổi `login_name`/`email` và chặn trùng `email`/`login_name` khác hoa/thường.
  - Giữ nguyên `backend/sql/02_seed.sql` ở trạng thái `DISABLED`.

### Chặng 2 — Spring Security, Session, CSRF, Auth API & Bootstrap

- **Dependency & cấu hình:**
  - Thêm `spring-boot-starter-security` và `spring-security-test` (scope `test`) vào `backend/pom.xml`.
  - Tạo `SecurityConfig`:
    - Cấu hình JSON error handler thống nhất chuẩn `ApiErrorResponse` (`401 AUTHENTICATION_REQUIRED`, `403 ACCESS_DENIED` / `CSRF_INVALID`), tắt `formLogin` và `httpBasic` mặc định.
    - Bật CSRF bằng `CookieCsrfTokenRepository.withHttpOnlyFalse()` và `SpaCsrfTokenRequestHandler` (`XSRF-TOKEN` / `X-XSRF-TOKEN`).
    - Chỉ mở public cho: `POST /api/auth/login`, `GET /api/auth/csrf`, `/internal/health`, và Swagger/OpenAPI theo cấu hình dev.
    - Cấu hình phiên: `HttpOnly=true`, `SameSite=Lax`, `Secure` theo biến môi trường, `server.servlet.session.timeout=30m`, `sessionFixation().changeSessionId()`, kết nối `SessionRegistry` để quản lý/thu hồi phiên theo `user_id`.
- **Principal & Actor Resolver:**
  - Tạo `TassUserPrincipal` chứa `userId`, `schoolId`, `teacherId`, `loginName`, `email`, `displayName`, `roles`, `activeRole`, `status`.
  - Cập nhật `PrincipalPlanActorResolver` đọc trực tiếp từ `TassUserPrincipal` (giữ fallback tạm theo `Principal.getName()` trong giai đoạn chuyển tiếp các test hiện có trước Chặng 5).
- **Auth API (`AuthController` + `AuthService` + `UserAccountRepository` dùng `JdbcTemplate`):**
  - `GET /api/auth/csrf`: cấp/làm mới CSRF token cho SPA và Swagger UI.
  - `POST /api/auth/login`: nhận `{ "login", "password" }`, tra `LOWER(login_name)` hoặc `LOWER(email)`, đối chiếu BCrypt, kiểm tra trạng thái (`401 INVALID_CREDENTIALS`, `403 ACCOUNT_LOCKED` / `ACCOUNT_DISABLED`), tạo session và ghi `audit_log`; trả thông tin tài khoản (không có `credential_hash`), danh sách `roles`, `manager_scopes` và `active_role`.
  - `GET /api/auth/session`: trả phiên hiện tại, vai trò đang chọn, `manager_scopes`, `must_change_password`; trả `401` khi chưa đăng nhập hoặc tài khoản vừa chuyển khỏi `ACTIVE`.
  - `POST /api/auth/select-role`: cho phép tài khoản đa vai trò chọn/chuyển `active_role` nằm trong `user_role` của chính tài khoản đó (`403` nếu vai trò không được cấp).
  - `POST /api/auth/logout`: hủy `HttpSession`, xóa cookie phiên, ghi `audit_log`.
  - `POST /api/auth/change-password`: nhận `{ "current_password", "new_password" }`, kiểm tra mật khẩu hiện tại và độ mạnh mật khẩu mới (khác mật khẩu cũ), cập nhật `credential_hash`, `password_updated_at`, `must_change_password=false`, rotate session ID hiện tại, hủy mọi session khác của cùng `user_id` qua `SessionRegistry` và ghi `audit_log`.
- **Bootstrap Admin (`AdminBootstrapRunner`):**
  - Đọc biến môi trường (`TASS_BOOTSTRAP_ADMIN_LOGIN`, `TASS_BOOTSTRAP_ADMIN_EMAIL`, `TASS_BOOTSTRAP_ADMIN_PASSWORD`, `TASS_BOOTSTRAP_SCHOOL_CODE`): chỉ tạo khi trường chưa có tài khoản `ADMINISTRATOR` hoặc chưa tồn tại bản ghi tương ứng; không ghi đè mật khẩu đang có.
- **Điều kiện nghiệm thu:**
  - Đăng nhập thành công bằng cả `username` và `email` (không phân biệt hoa/thường); sai mật khẩu trả `401`, tài khoản khóa trả `403`, thao tác ghi thiếu CSRF trả `403`.
  - Đổi mật khẩu xong giữ phiên hiện tại với session ID mới, phiên trình duyệt thứ hai bị `401`.

### Chặng 3 — API Quản trị Tài khoản

- **Controller mới (`AdminAccountController` tại `/api/admin/accounts`):**
  - Chỉ cho phép vai trò `ADMINISTRATOR` thao tác trong phạm vi `school_id` của chính mình (truy cập khác trường trả `403`/`404` theo policy thống nhất).
- **Danh sách endpoint:**
  - `GET /api/admin/accounts`: liệt kê tài khoản trong trường (lọc `q`, `role_code`, `status`, `limit`/`offset`), trả metadata tài khoản, `roles`, `manager_scopes` (tuyệt đối không trả `credential_hash`).
  - `GET /api/admin/accounts/{id}`: chi tiết 1 tài khoản trong trường.
  - `POST /api/admin/accounts`: tạo tài khoản mới với `{ login_name, email, display_name, initial_password, teacher_id?, roles, manager_scopes? }`:
    - Validate định dạng `login_name` và `email`, chuẩn hóa chữ thường, từ chối trùng (`409 DUPLICATE_RESOURCE`).
    - Nếu gắn `teacher_id`, kiểm tra giáo viên thuộc cùng `school_id` và chưa liên kết tài khoản khác (`409` / `422`).
    - Hash `initial_password` bằng BCrypt, chèn `user_account` + `user_role` + `manager_scope` trong cùng transaction, ghi `audit_log`.
  - `PUT /api/admin/accounts/{id}/roles` & `PUT /api/admin/accounts/{id}/scopes`: cập nhật tập vai trò và phạm vi khối/năm học (chặn Admin tự gỡ vai trò `ADMINISTRATOR` của chính mình).
  - `PATCH /api/admin/accounts/{id}/status`: chuyển trạng thái `ACTIVE` / `LOCKED` / `DISABLED` (chặn tự khóa chính mình); khi không còn `ACTIVE`, hủy ngay toàn bộ phiên đang hoạt động của tài khoản qua `SessionRegistry` và ghi `audit_log`.
  - `POST /api/admin/accounts/{id}/reset-password`: cấp mật khẩu mới (hash BCrypt, cập nhật `password_updated_at`), hủy toàn bộ phiên đang hoạt động của tài khoản đó và ghi `audit_log`.
- **Bảo đảm bất biến:** Không cung cấp endpoint `PUT`/`PATCH` cập nhật `login_name` hoặc `email`; mọi field lạ bị `spring.jackson.deserialization.fail-on-unknown-properties=true` từ chối `400`.
- **Điều kiện nghiệm thu:**
  - Admin tạo tài khoản, gán đa vai trò/phạm vi, khóa và reset mật khẩu hoạt động nguyên tử; người dùng đang đăng nhập bị thu hồi phiên ngay khi bị khóa hoặc reset mật khẩu.

### Chặng 4 — Áp dụng RBAC & Phạm vi trường (`school_id`) cho toàn bộ API hiện có

- **Lớp kiểm tra quyền dùng chung (`AccessPolicyService` + `@PreAuthorize`):**
  - **Nhóm Danh mục & Hồ sơ giáo viên (15 tài nguyên CRUD):** `schools`, `academic-years`, `semesters`, `education-levels`, `grades`, `classes`, `subjects`, `departments`, `teachers`, `teacher-employments`, `teaching-qualifications`, `teaching-experiences`, `teaching-histories`, `teacher-workload-bases`, `teacher-duties`:
    - Ghi (`POST`/`PUT`/`DELETE`): chỉ `ADMINISTRATOR` (kiểm tra đúng `school_id` với các thực thể thuộc trường).
    - Đọc (`GET`): `ADMINISTRATOR` và `ACADEMIC_MANAGER` (lọc và kiểm tra theo `school_id` của phiên, tránh đọc chéo trường).
  - **Nhóm Chuẩn bị đợt & Nhu cầu (5 tài nguyên CRUD):** `assignment-rounds`, `round-subject-scopes`, `class-subject-applicabilities`, `required-demand-components`, `teaching-demands`:
    - Đọc & Ghi: `ACADEMIC_MANAGER` thuộc cùng trường (với các thao tác gắn đợt/khối có kiểm tra phạm vi phù hợp).
    - `ADMINISTRATOR`: chỉ đọc, không sửa dữ liệu chuẩn bị đợt hoặc nhu cầu.
  - **Hồ sơ giáo viên tổng hợp (`GET /api/teachers/{id}/profile`):**
    - `ADMINISTRATOR` & `ACADEMIC_MANAGER`: đọc hồ sơ giáo viên thuộc trường mình.
    - `TEACHER`: chỉ được đọc khi `id == currentUser.teacherId`; truy cập giáo viên khác trả `403`.
  - **Nhóm Plan / Readiness / Solver / Results / Manual Mutation:**
    - Giữ nguyên rule `ACADEMIC_MANAGER` + `manager_scope` phủ toàn bộ khối của đợt trong [PLAN_API.md](../backend/docs/PLAN_API.md), chuyển nguồn `Principal` sang `TassUserPrincipal` đã xác thực.
- **Xử lý actor phía server (đồng bộ `DTO-01`):**
  - Nguồn ghi `tass.actor_id` và các cột người cập nhật/xác nhận lấy từ `currentUser.userId` đã xác thực phía server; ghi nhận rõ thay đổi hợp đồng với các trường `updated_by`/`recorded_by` trong tài liệu API để đồng bộ khi nối `FE-10`.
- **Điều kiện nghiệm thu:**
  - Toàn bộ endpoint hiện có đều yêu cầu phiên hợp lệ (trừ các endpoint public đã liệt kê ở Chặng 2) và kiểm tra đúng ma trận 3 vai trò + `school_id`.

### Chặng 5 — Kiểm thử, Hồi quy & Tài liệu bàn giao cho FE-10

- **Cập nhật bộ test hiện có:**
  - Bổ sung principal, role tương ứng và CSRF token cho `InputDataApiTest`, `TeacherProfileApiTest`, `PostgresCrudIntegrationTest`, `PerEntityCrudTest` và các suite Plan/Readiness/Solver/Mutation.
- **Viết mới `AuthAndAdminAccountPostgresTest` trên PostgreSQL thật:**
  - Login bằng `username` và `email` (cả chữ hoa/thường), sai mật khẩu (`401`), tài khoản `LOCKED`/`DISABLED` (`403`), thao tác ghi thiếu CSRF (`403`).
  - Đổi mật khẩu: mật khẩu cũ không đăng nhập lại được, phiên hiện tại giữ nguyên với session ID mới, phiên thứ hai bị `401`.
  - Kiểm tra bất biến `login_name`/`email` qua API và trigger SQL.
  - Admin tạo tài khoản, gán đa vai trò + `manager_scope`, khóa tài khoản (thu hồi session tức thì), reset mật khẩu (thu hồi session tức thì), chặn đọc/sửa tài khoản khác trường.
  - Kiểm tra chéo ma trận RBAC giữa `ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER` và kiểm tra IDOR khác `school_id`/`teacher_id`.
- **Tài liệu bàn giao:**
  - Tạo `backend/docs/AUTH_API.md` mô tả đầy đủ endpoint, cookie/CSRF, mã lỗi, DTO session và quy tắc bất biến.
  - Cập nhật [API.md](../backend/docs/API.md) và `ApiDocumentationConfig.java` (Swagger/OpenAPI).
- **Điều kiện nghiệm thu:**
  - Toàn bộ bộ test backend cũ + `AuthAndAdminAccountPostgresTest` đạt trên JDK 17 + PostgreSQL thật; OpenAPI/Swagger phản ánh đầy đủ nhóm Auth & Admin Accounts.

## 4. Ràng buộc kỹ thuật và lưu ý

1. **Ràng buộc số lượng `JpaRepository`:** `BackendContextTest` kiểm tra chính xác `20` bean `JpaRepository`. Do đó repository cho `user_account`, `role`, `user_role`, `manager_scope` và truy vấn auth/admin sử dụng `JdbcTemplate`/`NamedParameterJdbcTemplate`, nhất quán với `AssignmentPlanRepository` và `RoundReadinessRepository`.
2. **Dependency & kiểm chứng Maven:** Việc thêm `spring-boot-starter-security` vào `backend/pom.xml` cần mạng ở lần build đầu để tải artifact về Maven cache; nhân dịp này chạy lại `mvn verify` trên JDK 17 để xác nhận reactor build trọn vẹn.
3. **Swagger UI khi bật Session & CSRF:** Khi thử API ghi trên `/swagger-ui.html` (cùng origin), cần gọi `POST /api/auth/login` trước và cấu hình gửi kèm `X-XSRF-TOKEN` từ cookie `XSRF-TOKEN`.
4. **Dữ liệu seed & tài khoản kiểm thử:** Không bật mật khẩu mẫu hoặc chuyển trạng thái `ACTIVE` trong `backend/sql/02_seed.sql`; tạo tài khoản thật qua `AdminBootstrapRunner` hoặc bộ nạp dataset tích hợp riêng ở bước `FE09-D`.

## 5. Tài liệu liên quan

- [Backlog hiện hành](BACKLOG.md)
- [Quy trình Git](git-flow.md)
- [Tài liệu API backend](../backend/docs/API.md)
- [Hợp đồng Plan API](../backend/docs/PLAN_API.md)
- [Kế hoạch tích hợp Frontend FE-09](../frontend/docs/FE09_API_INTEGRATION.md)
