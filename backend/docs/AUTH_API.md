# TASS Authentication, Admin Accounts & RBAC API

Tài liệu hợp đồng xác thực, phiên làm việc, quản trị tài khoản và phân quyền 3 vai trò cho backend TASS (bàn giao tích hợp frontend `FE-10`).

## 1. Phiên đăng nhập & CSRF

- **Cơ chế phiên:** Spring Security dùng cookie `TASS_SESSION` (`HttpOnly`, `SameSite=Lax`, `Path=/`, timeout mặc định `30m`). Toàn bộ endpoint `/api/**` không lưu token phía client; frontend chỉ cần gửi kèm cookie cùng origin (hoặc `credentials: "include"`).
- **Bảo vệ CSRF (Double-Submit Cookie cho SPA):**
  - Mọi thao tác thay đổi trạng thái (`POST`, `PUT`, `PATCH`, `DELETE`), kể cả `POST /api/auth/login`, bắt buộc có header `X-XSRF-TOKEN` khớp token hiện tại từ `GET /api/auth/csrf` (hoặc đọc từ cookie `XSRF-TOKEN`, `HttpOnly=false`, `SameSite=Lax`).
  - Lỗi thiếu hoặc sai CSRF trả `403 Forbidden` với `"code": "CSRF_INVALID"`.
  - Khi `POST /api/auth/login` thành công, server cấp lại `TASS_SESSION` mới (session fixation protection) và cấp mới `XSRF-TOKEN`; client cần dùng CSRF token mới cho các request ghi tiếp theo.
- **Thu hồi phiên tức thì:** Bộ lọc `TassSessionValidationFilter` kiểm tra `SessionRegistry` và trạng thái thực tế của `user_account.status` trong PostgreSQL. Nếu phiên đã bị thu hồi hoặc tài khoản chuyển khỏi `ACTIVE`, request kế tiếp trả `401 Unauthorized` (`SESSION_EXPIRED` hoặc `AUTHENTICATION_REQUIRED`).

### Endpoint public vs yêu cầu đăng nhập

| Phạm vi | Endpoint | Yêu cầu |
| --- | --- | --- |
| Public (đọc) | `GET /internal/health`, `GET /api/auth/csrf` | Không cần đăng nhập |
| Public (Swagger) | `/swagger-ui.html`, `/swagger-ui/**`, `/v3/api-docs*` | Bật khi `tass.security.swagger-public=true` |
| Public (ghi) | `POST /api/auth/login` | Cần header `X-XSRF-TOKEN` hợp lệ |
| Protected | Toàn bộ `/api/**` còn lại | Cần session `ACTIVE` hợp lệ (+ `X-XSRF-TOKEN` cho `POST`/`PUT`/`PATCH`/`DELETE`) |

## 2. Vòng đời tài khoản & Auth API (`/api/auth/*`)

### Quy tắc nghiệp vụ cốt lõi

1. Quản trị viên cấp tài khoản mới với `login_name` và `initial_password` (**không nhập `email`** khi tạo).
2. Tài khoản mới ở trạng thái `ACTIVE`, `email = NULL` vẫn đăng nhập bằng `login_name` và sử dụng các API nghiệp vụ theo vai trò bình thường.
3. **Đổi `username` (`POST /api/auth/change-username`):** Thực hiện **1 lần duy nhất**, **không cần đợi liên kết email**. Sau khi đổi (`username_changed_at` có giá trị), `can_change_username` trở thành `false` và mọi lần đổi tiếp theo trả `409 USERNAME_ALREADY_CHANGED`.
4. **Liên kết email cá nhân (`POST /api/auth/link-email`):** Chấp nhận mọi email đúng định dạng và chưa trùng tài khoản khác, **chỉ được liên kết 1 lần duy nhất**. Trigger PostgreSQL `USER_EMAIL_IMMUTABLE` cấm sửa hoặc xóa cột `email` sau khi đã liên kết. Khi gọi lại endpoint trả `409 EMAIL_ALREADY_LINKED`. Sau khi liên kết, user đăng nhập được bằng cả `login_name` lẫn `email`.
   - *Ghi chú phạm vi:* Gửi và xác nhận mã OTP qua SMTP khi liên kết email được giữ ở backlog giai đoạn sau.
5. **Đổi mật khẩu (`POST /api/auth/change-password`):**
   - Trước khi liên kết email (`email_linked=false`): bị chặn với `422 Unprocessable Entity` (`EMAIL_LINK_REQUIRED`).
   - Sau khi liên kết email (`email_linked=true`): cho phép đổi **không giới hạn số lần**. Đổi mật khẩu thành công đặt `must_change_password=false`, xoay vòng `sessionId` hiện tại (giữ phiên đang dùng) và thu hồi toàn bộ phiên đăng nhập khác của tài khoản.

### Danh sách endpoint `/api/auth`

| Method & URL | Mục đích | Body request | Response thành công |
| --- | --- | --- | --- |
| `GET /api/auth/csrf` | Lấy/làm mới CSRF token và cookie `XSRF-TOKEN` | — | `200` `CsrfTokenResponse` |
| `POST /api/auth/login` | Đăng nhập bằng `login_name` hoặc `email` đã liên kết (không phân biệt hoa/thường) | `{"login": "...", "password": "..."}` | `200` `AuthSessionResponse` + `Set-Cookie: TASS_SESSION`, `XSRF-TOKEN` |
| `GET /api/auth/session` | Đọc lại trạng thái phiên, vai trò và phạm vi mới nhất từ DB | — | `200` `AuthSessionResponse` |
| `POST /api/auth/select-role` | Đổi `active_role` trong phiên cho tài khoản đa vai trò | `{"role_code": "ACADEMIC_MANAGER"}` | `200` `AuthSessionResponse` |
| `POST /api/auth/link-email` | Liên kết email cá nhân (1 lần duy nhất) | `{"email": "user@school.edu.vn"}` | `200` `AuthSessionResponse` |
| `POST /api/auth/change-username` | Đổi `login_name` (1 lần duy nhất; 3–100 ký tự `^[a-z0-9._-]+$`) | `{"new_username": "nguyen.van.a"}` | `200` `AuthSessionResponse` |
| `POST /api/auth/change-password` | Tự đổi mật khẩu (yêu cầu đã liên kết email; 8–128 ký tự) | `{"current_password": "...", "new_password": "..."}` | `200` `AuthSessionResponse` |
| `POST /api/auth/logout` | Đăng xuất, hủy session và xóa cookie `TASS_SESSION` (`Max-Age=0`) | — | `204 No Content` |

### Schema `AuthSessionResponse` (`snake_case`)

```json
{
  "user_id": 10,
  "school_id": 1,
  "teacher_id": 12,
  "login_name": "gv.nguyen.a",
  "email": null,
  "email_linked": false,
  "email_linked_at": null,
  "can_change_username": true,
  "username_changed_at": null,
  "can_change_password": false,
  "display_name": "Nguyễn Văn A",
  "status": "ACTIVE",
  "must_change_password": true,
  "password_updated_at": null,
  "roles": ["ACADEMIC_MANAGER", "TEACHER"],
  "active_role": "ACADEMIC_MANAGER",
  "manager_scopes": [
    {
      "id": 3,
      "grade_id": 1,
      "grade_code": "10",
      "grade_name": "Khối 10",
      "academic_year_id": 1,
      "year_code": "2026-2027",
      "valid_from": "2026-08-01",
      "valid_to": "2027-07-31"
    }
  ]
}
```

Ghi chú các trường nhạy cảm: `credential_hash` không bao giờ xuất hiện trong bất kỳ DTO hoặc `audit_log` nào.

## 3. Quản trị tài khoản (`/api/admin/accounts*`)

Yêu cầu đăng nhập vai trò `ADMINISTRATOR`. Quản trị viên chỉ được xem và thao tác với các tài khoản thuộc cùng `school_id` của phiên; truy cập tài khoản trường khác trả `403 ACCESS_DENIED`.

| Method & URL | Chức năng | Request body / Query | Thành công |
| --- | --- | --- | --- |
| `GET /api/admin/accounts` | Liệt kê tài khoản trong trường | Query: `q`, `role_code`, `status`, `limit` (1–100, mặc định 20), `offset` (>=0) | `200` mảng `AdminAccountDto` |
| `GET /api/admin/accounts/{id}` | Xem chi tiết một tài khoản cùng trường | — | `200` `AdminAccountDto` |
| `POST /api/admin/accounts` | Cấp tài khoản mới (**không nhận `email`**) | `CreateAdminAccountRequest` | `201` `AdminAccountDto` + `Location` |
| `PUT /api/admin/accounts/{id}/roles` | Thay toàn bộ danh sách vai trò (`ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`) | `{"roles": ["ADMINISTRATOR", "ACADEMIC_MANAGER"]}` | `200` `AdminAccountDto` |
| `PUT /api/admin/accounts/{id}/scopes` | Thay toàn bộ `manager_scope` trong năm học của trường | `{"manager_scopes": [{...}]}` | `200` `AdminAccountDto` |
| `PATCH /api/admin/accounts/{id}/status` | Đổi trạng thái `ACTIVE`, `LOCKED`, `DISABLED`; thu hồi mọi phiên nếu khác `ACTIVE` | `{"status": "LOCKED"}` | `200` `AdminAccountDto` |
| `POST /api/admin/accounts/{id}/reset-password` | Đặt lại mật khẩu (hoạt động cả khi chưa liên kết email) và thu hồi mọi phiên | `{"new_password": "...", "must_change_password": true}` | `200` `AdminAccountDto` |

### Schema `CreateAdminAccountRequest` & ràng buộc bất biến

```json
{
  "login_name": "gv.nguyen.a",
  "display_name": "Nguyễn Văn A",
  "initial_password": "MatKhauKhoiTao!2026",
  "teacher_id": 12,
  "roles": ["ACADEMIC_MANAGER", "TEACHER"],
  "manager_scopes": [
    {
      "grade_id": 1,
      "academic_year_id": 1,
      "valid_from": "2026-08-01",
      "valid_to": "2027-07-31"
    }
  ],
  "must_change_password": true
}
```

- Toàn bộ DTO nhận `spring.jackson.deserialization.fail-on-unknown-properties=true`: gửi trường `email` vào `POST /api/admin/accounts` hoặc trường lạ bất kỳ đều bị từ chối `400 INVALID_REQUEST`.
- Không có endpoint cho Admin sửa `login_name` hoặc `email` của tài khoản đã tạo.
- Chặn tự hạ quyền hoặc tự khóa: Admin tự gỡ vai trò `ADMINISTRATOR` trả `409 SELF_ADMIN_ROLE_REQUIRED`; Admin tự đổi trạng thái sang `LOCKED`/`DISABLED` trả `409 SELF_STATUS_CHANGE_FORBIDDEN`.
- `AdminAccountDto` gồm: `id`, `school_id`, `teacher_id`, `teacher_code`, `teacher_full_name`, `login_name`, `email`, `email_linked`, `email_linked_at`, `username_changed`, `username_changed_at`, `display_name`, `status`, `must_change_password`, `password_updated_at`, `roles`, `manager_scopes`.

## 4. Ma trận phân quyền RBAC & Phạm vi dữ liệu

Mọi endpoint nghiệp vụ kiểm tra: **(1) vai trò được gán**, **(2) cô lập theo `school_id` của phiên**, và **(3) `manager_scope` cho chuẩn bị đợt / phân công**.

| Nhóm API | `ADMINISTRATOR` | `ACADEMIC_MANAGER` | `TEACHER` | Cô lập & ghi chú |
| --- | --- | --- | --- | --- |
| `/api/auth/*` (đã login) | Cho phép thao tác trên chính tài khoản mình | Cho phép | Cho phép | Mọi thao tác theo `user_id` của session |
| `/api/admin/accounts*` | Đọc & Ghi | `403` | `403` | Chỉ tài khoản cùng `school_id` |
| 15 tài nguyên Danh mục & Hồ sơ giáo viên (`schools`, `academic-years`, `semesters`, `education-levels`, `grades`, `classes`, `subjects`, `departments`, `teachers`, `teacher-employments`, `teaching-qualifications`, `teaching-experiences`, `teaching-histories`, `teacher-workload-bases`, `teacher-duties`) | Đọc & Ghi | Chỉ Đọc (`403` khi `POST`/`PUT`/`DELETE`) | `403` | Đọc danh sách lọc theo `school_id`; ghi kiểm tra thực thể và tham chiếu thuộc cùng `school_id` |
| 5 tài nguyên Chuẩn bị đợt & Nhu cầu (`assignment-rounds`, `round-subject-scopes`, `class-subject-applicabilities`, `required-demand-components`, `teaching-demands`) | Chỉ Đọc (`403` khi `POST`/`PUT`/`DELETE`) | Đọc & Ghi | `403` | Đọc lọc theo `school_id`; ghi kiểm tra cùng `school_id` + `manager_scope` khớp khối/năm học |
| `GET /api/teachers/{id}/profile` | Đọc giáo viên cùng trường | Đọc giáo viên cùng trường | Chỉ đọc khi `id == currentUser.teacherId` | Xem giáo viên trường khác hoặc GV khác -> `403` |
| Plan / Readiness / Solver Runs / Plan Results / Manual Assignments | `403` (trừ khi đồng thời có `ACADEMIC_MANAGER`) | Đọc & Ghi | `403` | Tài khoản `ACTIVE`, `ACADEMIC_MANAGER` + `manager_scope` phủ toàn bộ khối của đợt |

### Xử lý trường actor phía server (`DTO-01`)

- Với tất cả endpoint Plan/Readiness/Solver/Mutation: `PrincipalPlanActorResolver` chỉ chấp nhận `TassUserPrincipal` từ phiên đã xác thực; client không được gửi actor trong body/header.
- Với các CRUD đầu vào có cột người thao tác (`teaching_demands.updated_by`, `class_subject_applicabilities.updated_by`, `teaching_experiences.recorded_by`, `teaching_histories.recorded_by` cùng các trường `verified_by`, `confirmed_by`, `scope_confirmed_by`, `components_confirmed_by`): client **không bắt buộc gửi** `updated_by`/`recorded_by`; mọi trường actor được server tự động gán từ `currentUser.userId` đã xác thực (bỏ qua giá trị giả mạo từ client).

## 5. Bảng mã lỗi Auth, Admin & RBAC

Tất cả lỗi trả dạng `{"error": "...", "code": "...", "message": "..."}`:

| HTTP | `code` | Khi nào xảy ra |
| --- | --- | --- |
| `400` | `INVALID_REQUEST` | JSON sai/thiếu trường bắt buộc/chứa trường lạ, định dạng email/username/password/status/role/pagination sai |
| `400` | `INVALID_CURRENT_PASSWORD` | `current_password` khi đổi mật khẩu không khớp |
| `401` | `AUTHENTICATION_REQUIRED` | Chưa đăng nhập hoặc tài khoản bị đổi trạng thái khỏi `ACTIVE` |
| `401` | `SESSION_EXPIRED` | Phiên đã bị thu hồi (sau khi admin khóa/reset mật khẩu hoặc đổi mật khẩu ở phiên khác) |
| `401` | `INVALID_CREDENTIALS` | Sai tên đăng nhập/email hoặc mật khẩu |
| `403` | `CSRF_INVALID` | Thiếu hoặc sai header `X-XSRF-TOKEN` cho request ghi |
| `403` | `ACCOUNT_LOCKED` | Tài khoản ở trạng thái `LOCKED` khi đăng nhập |
| `403` | `ACCOUNT_DISABLED` | Tài khoản ở trạng thái `DISABLED` khi đăng nhập |
| `403` | `ROLE_NOT_ASSIGNED` | Gọi `/api/auth/select-role` với vai trò không được cấp |
| `403` | `ACCESS_DENIED` | Không đủ vai trò RBAC hoặc truy cập dữ liệu trường/giáo viên khác |
| `403` | `PLAN_ACCESS_DENIED` | Không đủ vai trò `ACADEMIC_MANAGER` hoặc `manager_scope` không phủ đợt |
| `404` | `RESOURCE_NOT_FOUND` | Không tìm thấy tài khoản hoặc tài nguyên đích |
| `409` | `DUPLICATE_RESOURCE` | Trùng `login_name`, `email` hoặc `teacher_id` đã gắn tài khoản khác |
| `409` | `EMAIL_ALREADY_LINKED` | Gọi `link-email` lần thứ 2 trở lên |
| `409` | `USERNAME_ALREADY_CHANGED` | Gọi `change-username` lần thứ 2 trở lên |
| `409` | `SELF_ADMIN_ROLE_REQUIRED` | Admin tự gỡ vai trò `ADMINISTRATOR` của chính mình |
| `409` | `SELF_STATUS_CHANGE_FORBIDDEN` | Admin tự khóa hoặc vô hiệu hóa chính mình |
| `422` | `EMAIL_LINK_REQUIRED` | Gọi `change-password` trước khi liên kết email |
| `422` | `INVALID_TEACHER` | `teacher_id` không tồn tại hoặc không thuộc `school_id` của Admin |
| `422` | `INVALID_SCOPE` | `grade_id` / `academic_year_id` không tồn tại, khác trường hoặc khoảng hiệu lực nằm ngoài năm học |

## 6. Khởi tạo Admin đầu tiên & thử nghiệm qua Swagger UI

- **Bootstrap Admin (`AdminBootstrapRunner`):** Cấu hình qua biến môi trường:
  - `TASS_BOOTSTRAP_ADMIN_LOGIN` (chữ thường/số/`. _ -`, 3–100 ký tự)
  - `TASS_BOOTSTRAP_ADMIN_PASSWORD` (8–128 ký tự; không lưu mật khẩu mặc định trong Git)
  - Tùy chọn: `TASS_BOOTSTRAP_ADMIN_DISPLAY_NAME`, `TASS_BOOTSTRAP_ADMIN_SCHOOL_CODE`, `TASS_BOOTSTRAP_ADMIN_EMAIL`.
  - Chỉ tạo tài khoản `ADMINISTRATOR` mới nếu trường đích chưa có Admin nào và chưa trùng `login_name`/`email`; an toàn khi khởi động lại nhiều lần.
- **Tài khoản demo trong `R__demo_seed.sql`:** Các bản ghi demo (`demo.admin`, `demo.manager`, `demo.teacher`) dùng hash vô hiệu `!DEMO_DISABLED_LOGIN!` và trạng thái `DISABLED`, không dùng để đăng nhập thật.
- **Thử API trên Swagger UI (`/swagger-ui.html`, cùng origin):**
  1. Gọi `GET /api/auth/csrf` để lấy `token` và cookie `XSRF-TOKEN`.
  2. Gọi `POST /api/auth/login` kèm header `X-XSRF-TOKEN` để nhận cookie `TASS_SESSION` và CSRF token mới.
  3. Từ trình duyệt cùng origin, trình duyệt tự gửi cookie `TASS_SESSION` cho mọi `GET`; với `POST`/`PUT`/`PATCH`/`DELETE`, điền giá trị `XSRF-TOKEN` mới nhất vào header `X-XSRF-TOKEN`.
