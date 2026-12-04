# Lộ trình triển khai Auth & RBAC cho Backend — 04/12/2026

Tài liệu này chốt thiết kế kiến trúc và lộ trình triển khai xác thực, quản trị tài khoản và phân quyền (RBAC) cho backend TASS trên nhánh `feat/backend-auth`.

## 1. Thông tin chung và phạm vi

- **Ngày chốt:** 04/12/2026.
- **Nhánh phát triển:** `feat/backend-auth` (tách từ `dev`; toàn bộ 5 chặng được triển khai và commit tuần tự trên **cùng một nhánh `feat/backend-auth`**, sau đó mở Pull Request vào `dev` theo [quy trình Git](git-flow.md)).
- **Phạm vi đợt triển khai này:** **Chỉ Backend** — gồm SQL migration, hạ tầng Spring Security, Auth API, Admin Account Management API, áp dụng RBAC cho toàn bộ API hiện có, bộ kiểm thử PostgreSQL/MockMvc và cập nhật OpenAPI/tài liệu API.
- **Ngoài phạm vi đợt này:** Nối màn hình Login, khôi phục phiên, liên kết email, đổi username, đổi mật khẩu và quản trị tài khoản trên giao diện React thuộc đợt tích hợp Frontend `FE-10` theo kế hoạch tại [FE09_API_INTEGRATION.md](../frontend/docs/FE09_API_INTEGRATION.md). **Xác minh OTP qua SMTP** khi liên kết email được để sang giai đoạn sau (đợt này liên kết trực tiếp mọi email hợp lệ chưa trùng). Không mở luồng tự đăng ký tài khoản.

## 2. Các quyết định kiến trúc đã chốt

| Hạng mục | Quyết định đã chốt | Ghi chú kỹ thuật & lý do |
| --- | --- | --- |
| Cơ chế migration DB | **Flyway** (`flyway-core`, `flyway-database-postgresql`), `baseline-on-migrate=true` ở `V1`, mặc định chạy `classpath:db/migration` | Thống nhất một luồng migration duy nhất (`V1`, `V2`, ...) cho cả DB mới và DB cũ; seed demo tách sang `classpath:db/seed/R__demo_seed.sql` chỉ bật ở dev/test. |
| Cơ chế phiên & CSRF | `HttpOnly` Session Cookie (`SameSite=Lax`, timeout 30 phút không hoạt động, `Secure` cấu hình qua env) + CSRF (`CookieCsrfTokenRepository.withHttpOnlyFalse()` + `SpaCsrfTokenRequestHandler`, cookie `XSRF-TOKEN` / header `X-XSRF-TOKEN`) | Tận dụng proxy `/api` cùng origin của Nginx/Vite và `credentials: 'same-origin'` sẵn có; quản lý phiên bằng `HttpSession` + `SessionRegistry` phù hợp mô hình 1 backend / 48 bảng PostgreSQL. |
| Định danh đăng nhập | Một trường `login` cho phép nhập `username` (`login_name`) hoặc `email` đã liên kết, chuẩn hóa chữ thường, so khớp `LOWER(login_name)` hoặc `LOWER(email)` | `login_name` bắt buộc chữ thường `^[a-z0-9._-]+$`; `email` khởi tạo là `NULL` khi Admin mới cấp, sau đó user tự liên kết mọi định dạng email hợp lệ chữ thường (`@gmail.com` hoặc email khác). |
| Quy tắc liên kết email & đổi username | Email được liên kết **1 lần duy nhất** (chưa bật OTP SMTP ở đợt này, để giai đoạn sau); `username` được user đổi **1 lần duy nhất** (không bắt buộc phải liên kết email trước) | Sau khi liên kết, `email` + `email_linked_at` **bất biến tuyệt đối**; sau khi đổi `username` 1 lần (`username_changed_at` khác `NULL`), `login_name` **bất biến tuyệt đối**. Cả hai được khóa chặt bằng trigger `BEFORE UPDATE` ở PostgreSQL. |
| Cấp phát & quản trị tài khoản | Không tự đăng ký; triển khai luôn API `ADMINISTRATOR` quản lý tài khoản (cấp mới chỉ gồm `login_name` + mật khẩu lần đầu, đổi vai trò/phạm vi, khóa/mở khóa, reset mật khẩu) + bootstrap tài khoản Admin đầu tiên qua biến môi trường | Admin không nhập `email` khi tạo mới để user tự liên kết; không hardcode mật khẩu trong repository; giữ các tài khoản demo trong `R__demo_seed.sql` ở trạng thái `DISABLED`. |
| Chính sách mật khẩu & thu hồi phiên | Hash bằng BCrypt (`PasswordEncoder`); trước khi liên kết email user vẫn dùng hệ thống bình thường, nhưng **bị chặn tự đổi mật khẩu** (`422 EMAIL_LINK_REQUIRED`); sau khi đã liên kết email được đổi mật khẩu **không giới hạn số lần** | Đổi mật khẩu thành công → giữ phiên hiện tại (rotate session ID) và hủy mọi phiên khác của cùng `user_id`; Admin khóa tài khoản hoặc reset mật khẩu (hoạt động kể cả khi user chưa liên kết email) → hủy ngay toàn bộ phiên đang hoạt động của tài khoản đó. |
| Ma trận phân quyền RBAC | Tách theo 3 vai trò khớp ma trận UI (`ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`), kiểm tra `school_id` và hỗ trợ tài khoản đa vai trò (`user_role` + `active_role`) | Bảo đảm `ADMINISTRATOR` quản trị tài khoản/danh mục/hồ sơ GV, `ACADEMIC_MANAGER` phụ trách chuẩn bị đợt/nhu cầu và toàn quyền Plan/Solver theo `manager_scope`, `TEACHER` chỉ đọc dữ liệu cá nhân. |

## 3. Lộ trình triển khai 5 chặng

### Chặng 1 — Migration Flyway & Hợp đồng chặt cho `user_account`

- **Cấu hình & tệp thay đổi:**
  - Thêm `flyway-core` và `flyway-database-postgresql` vào `backend/pom.xml`, cấu hình `spring.flyway.*` trong `application.properties` (`locations=${FLYWAY_LOCATIONS:classpath:db/migration}`, `baseline-on-migrate=true`, `baseline-version=1`).
  - Tạo `backend/src/main/resources/db/migration/V1__initial_tass_schema.sql` (chứa toàn bộ **48 bảng** gốc để làm nền Flyway duy nhất).
  - Tạo `backend/src/main/resources/db/migration/V2__auth_user_account_strict_contract.sql` áp dụng hợp đồng mức chặt nhất.
  - Tạo `backend/src/main/resources/db/seed/R__demo_seed.sql` (chỉ chạy khi bật `classpath:db/seed` cho dev/test); cập nhật Docker (`compose.yaml`, `db-healthcheck.sh`, `run-tests.sh`) và sửa các test cũ phù hợp hợp đồng mới.
- **Nội dung triển khai trong `V2`:**
  - Bổ sung trên `user_account`: `email VARCHAR(255)` (nullable khi Admin mới tạo), `email_linked_at TIMESTAMPTZ`, `username_changed_at TIMESTAMPTZ`, `display_name VARCHAR(150)`, `must_change_password BOOLEAN NOT NULL DEFAULT FALSE`, `password_updated_at TIMESTAMPTZ`.
  - Tạo unique index không phân biệt hoa/thường trên `LOWER(login_name)` và partial unique index trên `LOWER(email) WHERE email IS NOT NULL`.
  - Chuẩn hóa ràng buộc mức chặt nhất trên `user_account`: `status IN ('ACTIVE', 'LOCKED', 'DISABLED')`, `login_name` chữ thường khớp `^[a-z0-9._-]+$`, `email` khi khác `NULL` phải chữ thường đúng định dạng email, ràng buộc cặp `(email IS NULL AND email_linked_at IS NULL) OR (email IS NOT NULL AND email_linked_at IS NOT NULL)`, `display_name` không rỗng và không có khoảng trắng thừa hai đầu.
  - Tạo trigger `BEFORE UPDATE` trên `user_account` (`tass_guard_user_account_identity`): cho phép liên kết `email` đúng 1 lần khi `OLD.email IS NULL` rồi khóa bất biến (`USER_EMAIL_IMMUTABLE`); cho phép đổi `login_name` đúng 1 lần khi `OLD.username_changed_at IS NULL` (bắt buộc gán `username_changed_at`) rồi khóa bất biến (`USER_USERNAME_ALREADY_CHANGED`).
  - Bảo đảm bảng `role` có đủ 3 mã chuẩn: `ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`.
- **Điều kiện nghiệm thu:**
  - Flyway chạy sạch trên DB mới (`V1` → `V2` → `R__demo_seed.sql`) và nâng cấp DB cũ (`baseline V1` → `V2`) không lỗi.
  - PostgreSQL chặn `login_name`/`email` sai định dạng hoặc trùng hoa/thường, chặn sửa `email` sau khi đã liên kết (`USER_EMAIL_IMMUTABLE`), chặn đổi `login_name` lần 2 (`USER_USERNAME_ALREADY_CHANGED`).
  - Toàn bộ suite Maven/Docker verify hiện có đạt trên PostgreSQL 16 qua Flyway; tài khoản trong `R__demo_seed.sql` giữ nguyên trạng thái `DISABLED` và `email = NULL`.

### Chặng 2 — Spring Security, Session, CSRF, Auth API & Bootstrap

- **Dependency & cấu hình:**
  - Thêm `spring-boot-starter-security` và `spring-security-test` (scope `test`) vào `backend/pom.xml`.
  - Tạo `SecurityConfig`:
    - Cấu hình JSON error handler thống nhất chuẩn `ApiErrorResponse` (`401 AUTHENTICATION_REQUIRED`, `403 ACCESS_DENIED` / `CSRF_INVALID`), tắt `formLogin` và `httpBasic` mặc định.
    - Bật CSRF bằng `CookieCsrfTokenRepository.withHttpOnlyFalse()` và `SpaCsrfTokenRequestHandler` (`XSRF-TOKEN` / `X-XSRF-TOKEN`).
    - Chỉ mở public cho: `POST /api/auth/login`, `GET /api/auth/csrf`, `/internal/health`, và Swagger/OpenAPI theo cấu hình dev.
    - Cấu hình phiên: `HttpOnly=true`, `SameSite=Lax`, `Secure` theo biến môi trường, `server.servlet.session.timeout=30m`, `sessionFixation().changeSessionId()`, kết nối `SessionRegistry` để quản lý/thu hồi phiên theo `user_id`.
- **Principal & Actor Resolver:**
  - Tạo `TassUserPrincipal` chứa `userId`, `schoolId`, `teacherId`, `loginName`, `email`, `emailLinked`, `usernameChanged`, `displayName`, `roles`, `activeRole`, `status`.
  - Cập nhật `PrincipalPlanActorResolver` đọc trực tiếp từ `TassUserPrincipal` (chỉ giữ fallback tạm theo `Principal.getName()` cho test cũ trước Chặng 5, và **xóa sạch fallback này ở Chặng 5**).
- **Auth API (`AuthController` + `AuthService` + `UserAccountRepository` dùng `JdbcTemplate`):**
  - `GET /api/auth/csrf`: cấp/làm mới CSRF token cho SPA và Swagger UI.
  - `POST /api/auth/login`: nhận `{ "login", "password" }`, tra `LOWER(login_name)` hoặc `LOWER(email)`, đối chiếu BCrypt, kiểm tra trạng thái (`401 INVALID_CREDENTIALS`, `403 ACCOUNT_LOCKED` / `ACCOUNT_DISABLED`), tạo session và ghi `audit_log`; trả thông tin tài khoản (không có `credential_hash`), `email` (nullable), `email_linked`, `can_change_username`, `can_change_password`, danh sách `roles`, `manager_scopes` và `active_role`.
  - `GET /api/auth/session`: trả phiên hiện tại cùng `email`, `email_linked`, `can_change_username`, `can_change_password`, vai trò đang chọn, `manager_scopes`, `must_change_password`; trả `401` khi chưa đăng nhập hoặc tài khoản vừa chuyển khỏi `ACTIVE`.
  - `POST /api/auth/select-role`: cho phép tài khoản đa vai trò chọn/chuyển `active_role` nằm trong `user_role` của chính tài khoản đó (`403` nếu vai trò không được cấp).
  - `POST /api/auth/link-email`: nhận `{ "email" }`, validate mọi định dạng email hợp lệ, chuẩn hóa chữ thường, kiểm tra tài khoản chưa liên kết email (`409 EMAIL_ALREADY_LINKED` nếu đã liên kết), kiểm tra trùng (`409 DUPLICATE_RESOURCE`), cập nhật `email` + `email_linked_at = now()`, cập nhật `TassUserPrincipal` trong session và ghi `audit_log`. *(Chưa gửi OTP qua SMTP ở đợt này; để giai đoạn sau.)*
  - `POST /api/auth/change-username`: nhận `{ "new_username" }`, hoạt động **không phụ thuộc đã liên kết email hay chưa**; validate `^[a-z0-9._-]+$`, kiểm tra `username_changed_at IS NULL` (`409 USERNAME_ALREADY_CHANGED` nếu đã từng đổi), kiểm tra không trùng (`409 DUPLICATE_RESOURCE`), cập nhật `login_name` + `username_changed_at = now()`, cập nhật `TassUserPrincipal` trong session và ghi `audit_log`.
  - `POST /api/auth/logout`: hủy `HttpSession`, xóa cookie phiên, ghi `audit_log`.
  - `POST /api/auth/change-password`: **yêu cầu đã liên kết email** (`422 EMAIL_LINK_REQUIRED` nếu `email IS NULL`); nhận `{ "current_password", "new_password" }`, kiểm tra mật khẩu hiện tại và độ mạnh mật khẩu mới (khác mật khẩu cũ), cập nhật `credential_hash`, `password_updated_at`, `must_change_password=false`, rotate session ID hiện tại, hủy mọi session khác của cùng `user_id` qua `SessionRegistry` và ghi `audit_log` (đổi không giới hạn số lần sau khi đã liên kết email).
- **Bootstrap Admin (`AdminBootstrapRunner`):**
  - Đọc biến môi trường (`TASS_BOOTSTRAP_ADMIN_LOGIN`, `TASS_BOOTSTRAP_ADMIN_PASSWORD`, `TASS_BOOTSTRAP_SCHOOL_CODE`, tùy chọn `TASS_BOOTSTRAP_ADMIN_EMAIL` nếu muốn liên kết sẵn cho Admin gốc): chỉ tạo khi trường chưa có tài khoản `ADMINISTRATOR` hoặc chưa tồn tại bản ghi tương ứng; không ghi đè mật khẩu đang có.
- **Điều kiện nghiệm thu:**
  - User mới cấp có `email=NULL` vẫn đăng nhập và sử dụng hệ thống bình thường, đổi được `username` 1 lần (`change-username`), bị chặn `change-password` (`422 EMAIL_LINK_REQUIRED`).
  - Sau khi gọi `link-email` thành công: không thể gọi `link-email` lần 2 (`409`), đăng nhập được bằng cả `username` và `email` mới liên kết, và đổi mật khẩu được nhiều lần liên tiếp (giữ phiên hiện tại với session ID mới, phiên thứ 2 bị `401`). Sai mật khẩu trả `401`, tài khoản khóa trả `403`, thiếu CSRF trả `403`.

### Chặng 3 — API Quản trị Tài khoản

- **Controller mới (`AdminAccountController` tại `/api/admin/accounts`):**
  - Chỉ cho phép vai trò `ADMINISTRATOR` thao tác trong phạm vi `school_id` của chính mình (truy cập khác trường trả `403`/`404` theo policy thống nhất).
- **Danh sách endpoint:**
  - `GET /api/admin/accounts`: liệt kê tài khoản trong trường (lọc `q`, `role_code`, `status`, `limit`/`offset`), trả metadata tài khoản, `roles`, `manager_scopes` (tuyệt đối không trả `credential_hash`).
  - `GET /api/admin/accounts/{id}`: chi tiết 1 tài khoản trong trường.
  - `POST /api/admin/accounts`: tạo tài khoản mới với `{ login_name, display_name, initial_password, teacher_id?, roles, manager_scopes? }` (**không nhận `email`** để user tự liên kết 1 lần sau khi đăng nhập):
    - Validate định dạng `login_name`, chuẩn hóa chữ thường, từ chối trùng (`409 DUPLICATE_RESOURCE`).
    - Nếu gắn `teacher_id`, kiểm tra giáo viên thuộc cùng `school_id` và chưa liên kết tài khoản khác (`409` / `422`).
    - Hash `initial_password` bằng BCrypt, chèn `user_account` (`email=NULL`) + `user_role` + `manager_scope` trong cùng transaction, ghi `audit_log`.
  - `PUT /api/admin/accounts/{id}/roles` & `PUT /api/admin/accounts/{id}/scopes`: cập nhật tập vai trò và phạm vi khối/năm học (chặn Admin tự gỡ vai trò `ADMINISTRATOR` của chính mình).
  - `PATCH /api/admin/accounts/{id}/status`: chuyển trạng thái `ACTIVE` / `LOCKED` / `DISABLED` (chặn tự khóa chính mình); khi không còn `ACTIVE`, hủy ngay toàn bộ phiên đang hoạt động của tài khoản qua `SessionRegistry` và ghi `audit_log`.
  - `POST /api/admin/accounts/{id}/reset-password`: cấp mật khẩu mới (hash BCrypt, cập nhật `password_updated_at`; hoạt động bình thường kể cả khi user chưa liên kết email), hủy toàn bộ phiên đang hoạt động của tài khoản đó và ghi `audit_log`.
- **Bảo đảm bất biến:** Không cung cấp endpoint để Admin sửa `login_name` hoặc `email` của tài khoản đã tạo; mọi field lạ bị `spring.jackson.deserialization.fail-on-unknown-properties=true` từ chối `400`.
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
  - Bổ sung principal thật (`TassUserPrincipal`), role tương ứng và CSRF token cho `InputDataApiTest`, `TeacherProfileApiTest`, `PostgresCrudIntegrationTest`, `PerEntityCrudTest` và các suite Plan/Readiness/Solver/Mutation; xóa sạch fallback `Principal.getName()` tạm trong `PrincipalPlanActorResolver`.
- **Viết mới `AuthAndAdminAccountPostgresTest` trên PostgreSQL thật:**
  - Login bằng `username` khi chưa liên kết email (`email=NULL`), dùng API nghiệp vụ bình thường, bị chặn `change-password` (`422 EMAIL_LINK_REQUIRED`), đổi được `username` 1 lần (`change-username`) rồi bị chặn lần 2 (`409 USERNAME_ALREADY_CHANGED`).
  - Liên kết email hợp lệ 1 lần (`link-email`) rồi bị chặn liên kết lại (`409 EMAIL_ALREADY_LINKED`) và trigger chặn sửa/xóa email (`USER_EMAIL_IMMUTABLE`); sau khi liên kết mới đăng nhập được bằng cả `username` và `email`, đổi mật khẩu được nhiều lần liên tiếp (giữ phiên hiện tại với session ID mới, phiên thứ 2 bị `401`).
  - Sai mật khẩu (`401`), tài khoản `LOCKED`/`DISABLED` (`403`), thao tác ghi thiếu CSRF (`403`).
  - Admin tạo tài khoản không có email, gán đa vai trò + `manager_scope`, khóa tài khoản (thu hồi session tức thì), reset mật khẩu kể cả khi user chưa liên kết email (thu hồi session tức thì), chặn đọc/sửa tài khoản khác trường.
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
4. **Dữ liệu seed & tài khoản kiểm thử:** Không bật mật khẩu mẫu hoặc chuyển trạng thái `ACTIVE` trong `R__demo_seed.sql`; tạo tài khoản thật qua `AdminBootstrapRunner` hoặc bộ nạp dataset tích hợp riêng ở bước `FE09-D`.
5. **Xác minh OTP qua SMTP (giai đoạn sau):** Đợt hiện tại cho phép `POST /api/auth/link-email` gắn thẳng email hợp lệ chưa trùng; bổ sung bước gửi/xác nhận mã OTP qua SMTP vào Backlog giai đoạn sau.

## 5. Tài liệu liên quan

- [Backlog hiện hành](BACKLOG.md)
- [Quy trình Git](git-flow.md)
- [Tài liệu API backend](../backend/docs/API.md)
- [Hợp đồng Plan API](../backend/docs/PLAN_API.md)
- [Kế hoạch tích hợp Frontend FE-09](../frontend/docs/FE09_API_INTEGRATION.md)
