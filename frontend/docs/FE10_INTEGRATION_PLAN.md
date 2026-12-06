# FE-10 — Kế hoạch tích hợp Frontend sạch theo hợp đồng Backend thật

Ngày lập: **04/12/2026** · Nhánh mục tiêu: `feat/fe10-api-integration` (tách từ `dev` sau PR `#22` — Backend Auth, Admin Accounts, RBAC & Flyway).

Tài liệu này chốt kiến trúc **không dùng adapter vá tạm** (chuyển đổi thẳng định danh, kiểu dữ liệu, endpoint và ngữ cảnh trên Frontend cho khớp 100% hợp đồng Backend thật để giữ mã nguồn sạch và phát triển lâu dài), đồng thời giữ chuẩn giao diện hiện tại cho mọi màn hình bổ sung mới.

Tham chiếu bắt buộc:

- [Hợp đồng Auth, Admin Accounts & RBAC](../../backend/docs/AUTH_API.md)
- [Hợp đồng API Backend chung](../../backend/docs/API.md)
- [Báo cáo đối chiếu FE-09](FE09_API_INTEGRATION.md)
- [Kiến trúc Frontend](ARCHITECTURE.md) · [Chuẩn UI](UI.md) · [Quy trình Frontend](../../docs/FRONTEND_DEVELOPMENT.md)

---

## 1. Mục tiêu & Phạm vi (Giai đoạn 1 vs Giai đoạn 2)

### 1.1. Phạm vi nối API thật trong FE-10 (đã có Backend `71 URL` trên `dev`)

- **Xác thực, phiên & tự phục vụ tài khoản (`/api/auth/*`):** CSRF (`GET /api/auth/csrf`), đăng nhập/đăng xuất (`POST /api/auth/login`, `/logout`), khôi phục phiên (`GET /api/auth/session`), chuyển vai trò (`POST /api/auth/select-role`), liên kết email 1 lần (`POST /api/auth/link-email`), đổi tên đăng nhập 1 lần (`POST /api/auth/change-username`), đổi mật khẩu không giới hạn sau khi liên kết email (`POST /api/auth/change-password`).
- **Quản trị tài khoản Admin (`/api/admin/accounts*`):** Danh sách/lọc/chi tiết, cấp tài khoản mới (**không nhận email**), gán đa vai trò + `manager_scopes`, khóa/mở khóa trạng thái (`ACTIVE`/`LOCKED`/`DISABLED`), đặt lại mật khẩu.
- **RBAC 3 vai trò & cô lập theo trường:** Toàn bộ danh mục (`15` tài nguyên), chuẩn bị đợt & nhu cầu (`5` tài nguyên), và hồ sơ tổng hợp giáo viên (`GET /api/teachers/{id}/profile?semester_id=...`).
- **Luồng lập & xử lý phương án:** Tiền kiểm readiness, tạo/đọc/refresh snapshot `DRAFT`, chạy/poll/hủy solver bất đồng bộ, xem phân công/tải/tối ưu hóa/validation, và sửa/khóa/mở khóa phân công theo dòng hoặc nguyên nhóm.

### 1.2. Ranh giới Giai đoạn 2 (chưa có Backend — chặn sạch ở API mode)

Các chức năng dưới đây hiện chỉ có ở chế độ mock và được tách rõ sang Giai đoạn 2 theo [Backlog dự án](../../docs/BACKLOG.md):

- Vòng đời phương án sau `DRAFT` (tạo bản nháp tiếp theo `v2`, mở/đóng nhận phản hồi, chuyển `READY_TO_EXPORT`, phát hành).
- Cổng giáo viên xem lịch phân công đã phát hành, gửi/duyệt phản hồi (`feedback`) và duyệt tăng nhu cầu theo lớp.
- Xuất báo cáo PDF (`export_record`), xác minh OTP qua SMTP khi liên kết email, bộ quy tắc thực tế & tải cả năm học.
- API tổng hợp Dashboard Overview (`/admin`, `/overview`, `/teacher`), lịch sử phiên bản/diff, xem nhật ký `audit_log`, quản lý bộ quy tắc/nguồn tải, import Excel/bí danh và đổi avatar cá nhân.

**Nguyên tắc xử lý:** Trong chế độ `VITE_DATA_SOURCE=api`, mọi route/nút thuộc Giai đoạn 2 tuyệt đối **không** gọi vào `/mock/*`; sử dụng capability config thống nhất để hiển thị trạng thái chờ Giai đoạn 2 bằng `EmptyState` / `StateIllustration` đúng thiết kế hiện hành. Chế độ `VITE_DATA_SOURCE=mock` vẫn tiếp tục chạy độc lập với MSW và không bị phá vỡ các bộ test hiện có.

---

## 2. Nguyên tắc Clean Architecture — Chuẩn hóa thẳng theo Backend

### 2.1. Chuyển đổi dứt điểm hợp đồng (Canonical Refactor — không adapter vá tạm)

Thay vì viết lớp dịch qua lại giữa tên cũ của mock và tên thật của Backend, tiến hành đổi dứt điểm kiểu dữ liệu, enum và đường dẫn ở cả Frontend lẫn MSW mock handlers (`src/mocks/`) về **một nguồn chuẩn duy nhất khớp Backend**:

| Thành phần                                  | Hiện trạng cũ (Mock)                                                               | Chuẩn mới duy nhất (Khớp Backend)                                                                                                                                                                                                                                                                                       | Phạm vi cập nhật                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `AuthRole`                                  | `'admin' \| 'manager' \| 'teacher'`                                                | `'ADMINISTRATOR' \| 'ACADEMIC_MANAGER' \| 'TEACHER'`                                                                                                                                                                                                                                                                    | `features/session/*`, `app/router.tsx`, `app/layouts/*`, pages, `mocks/*`, tests |
| `AccountStatus`                             | `'active' \| 'locked'`                                                             | `'ACTIVE' \| 'LOCKED' \| 'DISABLED'`                                                                                                                                                                                                                                                                                    | `features/session/types.ts`, `roles.ts`, `mocks/*`                               |
| Schema phiên (`AuthSession`)                | `MockSessionRecord` + `AuthAccount` rời rạc                                        | Khớp 1–1 `AuthSessionResponse` (`user_id`, `school_id`, `teacher_id`, `login_name`, `email`, `email_linked`, `email_linked_at`, `can_change_username`, `username_changed_at`, `can_change_password`, `display_name`, `status`, `must_change_password`, `password_updated_at`, `roles`, `active_role`, `manager_scopes`) | `features/session/*`, `mocks/store.ts`                                           |
| Endpoint Auth                               | `/mock/auth/login`, `/mock/auth/select-role`, `/mock/auth/logout`, `/mock/session` | `/auth/csrf`, `/auth/login`, `/auth/session`, `/auth/select-role`, `/auth/link-email`, `/auth/change-username`, `/auth/change-password`, `/auth/logout`                                                                                                                                                                 | `features/session/api.ts` và MSW handlers phục vụ cùng URL `/api/auth/*`         |
| Endpoint Quản trị TK                        | `/mock/admin/overview` (chỉ đọc)                                                   | `/admin/accounts*` (7 endpoint CRUD/roles/scopes/status/reset-password)                                                                                                                                                                                                                                                 | Feature mới `features/admin-accounts/` + MSW handlers tương ứng                  |
| `AssignmentRoundStatus` (`DTO-03`)          | `'DRAFT' \| 'ACTIVE' \| 'CLOSED' \| 'ARCHIVED'`                                    | Bổ sung `'PREPARING'` + kiểu hiển thị an toàn cho chuỗi trạng thái từ DB                                                                                                                                                                                                                                                | `features/catalogs/types.ts`, nhãn badge trạng thái                              |
| `RequiredDemandComponentRequest` (`DTO-02`) | Không có `demand_id`                                                               | Bổ sung `demand_id: number \| null`                                                                                                                                                                                                                                                                                     | `features/preparation/types.ts`, form & editor thành phần                        |
| Actor đầu vào (`DTO-01`)                    | Mặc định giả `updated_by: 1` / `recorded_by: 1`                                    | Bỏ mọi giá trị giả `1`; để tùy chọn/null trên FE (Backend tự lấy từ `user_id` của phiên)                                                                                                                                                                                                                                | `features/preparation/*`, `features/teachers/*`, forms/requests                  |
| Ngữ cảnh làm việc (`DTO-05`)                | Nhãn cứng `hk1`/`hk2`/`thcs-demo` → `PC-01` và fallback dòng đầu                   | Chọn theo ID thực: `school_id → academic_year_id → semester_id → round_id` (đồng bộ qua URL query + `manager_scopes`)                                                                                                                                                                                                   | `features/workspace/*`, `features/preparation/round-context.ts`, `app/layouts/*` |

### 2.2. Cấu trúc module gọn & dài hạn

Tuân thủ kiến trúc tại [ARCHITECTURE.md](ARCHITECTURE.md):
**`component → query/mutation hook → feature API → shared HTTP client → MSW hoặc Spring Boot`** (không thêm Zustand; dùng TanStack Query cho dữ liệu server, Context cho `Session` + ngữ cảnh chọn kỳ/đợt, React state cho form cục bộ, URL cho điều hướng).

- `src/shared/api/csrf.ts` _(mới)_ & `src/shared/api/http.ts`: quản lý vòng đời CSRF token (`GET /api/auth/csrf`, đọc cookie `XSRF-TOKEN`, cache in-memory đồng bộ sau login, tự gắn `X-XSRF-TOKEN` cho `POST`/`PUT`/`PATCH`/`DELETE`), xử lý lỗi chuẩn `401`/`403` phát sự kiện để `SessionProvider` đồng bộ trạng thái phiên.
- `src/shared/config/capabilities.ts` _(mới)_: khai báo minh bạch các capability khả dụng ở `api` mode vs `mock` mode (tách bạch Giai đoạn 1 vs Giai đoạn 2), thay thế các kiểm tra `if (!isMockMode)` rải rác trong component trang.
- `src/features/session/`: chuẩn hóa toàn bộ Auth thật (`api.ts`, `queries.ts`, `types.ts`, `roles.ts`, `session-context.tsx`, `use-session.ts`), bổ sung hooks cho `linkEmail`, `changeUsername`, `changePassword`.
- `src/features/admin-accounts/` _(mới, tách khỏi file trang lớn `admin-pages.tsx`)_: gồm `api.ts`, `queries.ts`, `types.ts`, `accounts-screen.tsx`, `account-form-dialog.tsx`, `account-roles-scopes-dialog.tsx`, `account-password-dialog.tsx`. File `pages/admin/admin-pages.tsx` chỉ còn giữ vai trò route entry gọn sạch.
- `src/features/account-security/` hoặc mở rộng gọn trong `features/settings/`: thành phần giao diện cho liên kết email, đổi tên đăng nhập, đổi mật khẩu tại `/settings`.

---

## 3. Quy chuẩn Thiết kế & Giao diện cho phần bổ sung mới

Mọi thành phần giao diện mới (tự phục vụ tài khoản trên `/settings`, CRUD tài khoản Admin trên `/admin/accounts`, màn hình thông báo Giai đoạn 2) **bắt buộc dùng chung hệ thống thiết kế hiện tại** theo [UI.md](UI.md) và [Quy trình Frontend](../../docs/FRONTEND_DEVELOPMENT.md), tuyệt đối không thiết kế lệch tông:

1. **Bảo toàn nguyên mẫu & thành phần sẵn có:** Giữ nguyên byte `frontend/prototype/index.html`; không chỉnh trực tiếp file CSS sinh tự động `prototype-shell.css`; không đổi màu sắc, layout, spacing hay responsive của các màn hình đã duyệt.
2. **Typography & Màu sắc:** Dùng đúng font **Be Vietnam Pro** (`--font-body`) cho nội dung, **Manrope** cho tiêu đề; toàn bộ màu nền, viền, trạng thái (`--success`, `--danger`, `--focus-ring`, `--line-strong`), bo góc (`--radius-sm`/`md`/`lg`) và bóng đổ lấy từ `src/styles/tokens.css`, `global.css`, `status-badges.css`. Không thêm thư viện CSS/UI bên ngoài.
3. **Icon & Xử lý SVG:** Mọi icon nghiệp vụ dùng `<Icon name="..." />` từ `src/shared/ui/prototype-glyphs.ts`, tuân thủ `src/styles/icon-treatment.css` (**không đặt ô nền, viền hay bóng màu bao quanh icon nghiệp vụ**; chỉ giữ nền của dòng đang chọn, avatar, nút có nhãn và vòng focus bàn phím; dùng wrapper `.icon-surface` khi dùng CSS module).
4. **Tái sử dụng 100% UI Primitives dùng chung:**
    - Nút bấm: `Button` (`primary` / `secondary` / `ghost` / `danger`, hỗ trợ `loading`).
    - Trường nhập: `InputField`, `SelectField`, `TextareaField`, `Select`, `DatePicker`.
    - Bảng & phân trang: `DataTable` (`variant="prototype"` cho bảng nghiệp vụ), `Pagination`, lớp spacing chuẩn `styles/table-spacing.css` & `styles/dropdowns.css`.
    - Hộp thoại: `Dialog` / `ConfirmDialog` (native dialog, trap focus, Escape trả focus về nút mở, khóa đóng khi `busy`).
    - Trạng thái: `LoadingState`, `EmptyState`, `ErrorState`, `StateIllustration`, `PillBadge`, `.panel`, `.role-module`, `.setting-row`.
    - Cảnh báo nghiệp vụ quan trọng (như _"Tên đăng nhập chỉ được đổi 1 lần"_, _"Email chỉ được liên kết 1 lần và không thể sửa sau khi gắn"_, _"Cần liên kết email cá nhân trước khi đổi mật khẩu"_, hoặc cờ `must_change_password`) phải đặt trực tiếp ngay trong card/dialog bên cạnh trường nhập — không chỉ dựa vào Toast.
5. **Responsive, Bàn phím & Reduced Motion:** Kiểm tra trên cả desktop `1280×900` (cả sidebar mở rộng 248px lẫn rail thu gọn 80px) và mobile `390×844` không tràn ngang, giữ focus ring bàn phím rõ ràng và tôn trọng `prefers-reduced-motion`.

---

## 4. Lộ trình 5 Chặng triển khai chi tiết

### Chặng 1 (`FE10-1`): Canonical Auth Types, HTTP CSRF & Session thật

- **Công việc chính:**
    - Tạo `src/shared/api/csrf.ts` và nâng cấp `src/shared/api/http.ts`: tự khởi tạo/đính kèm `X-XSRF-TOKEN` từ cookie `XSRF-TOKEN` hoặc `GET /api/auth/csrf` cho mọi method ghi (`POST`/`PUT`/`PATCH`/`DELETE`), hỗ trợ thử làm mới CSRF 1 lần nếu vừa khởi tạo hoặc bắt `401` để kích hoạt đăng xuất phiên trên client.
    - Chuẩn hóa thẳng `AuthRole` (`ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`), `AccountStatus` (`ACTIVE`, `LOCKED`, `DISABLED`) và `AuthSession` theo `AuthSessionResponse` trên toàn bộ `features/session/`, `app/router.tsx`, `app/layouts/`, pages và `mocks/`.
    - Cập nhật `features/session/api.ts`, `queries.ts`, `session-context.tsx` nối trực tiếp `/auth/csrf`, `/auth/login`, `/auth/session`, `/auth/select-role`, `/auth/logout`; xóa bỏ giả lập `isAuthenticated = true` trong API mode (`DTO-06`).
    - Cập nhật `pages/auth/login-page.tsx` dùng chung form đăng nhập thật (ẩn bộ quick-login mock trong API mode; hiển thị lỗi chi tiết cho `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `ACCOUNT_DISABLED`), xử lý chọn vai trò khi tài khoản có nhiều vai trò.
    - Cập nhật MSW mock handlers (`src/mocks/`) dùng cùng đường dẫn `/api/auth/*` và payload chuẩn `AuthSessionResponse` để chế độ mock + test chạy cùng hợp đồng sạch.
- **Điều kiện xong:** Build cả `api` và `mock` pass; login/logout/khôi phục phiên/chọn vai trò qua reload hoạt động thật qua Vite proxy tới Spring Boot; `401`/`403` xử lý đúng chuẩn.

### Chặng 2 (`FE10-2`): UI Tự phục vụ tài khoản (`/settings`) & Quản trị tài khoản Admin (`/admin/accounts`)

- **Công việc chính:**
    - Nâng cấp `pages/settings/settings-page.tsx` hoạt động thật cho cả 3 vai trò:
        - Hiển thị thông tin tài khoản thật (`display_name`, `login_name`, `email`, `school_id`, `active_role`, `manager_scopes`), nút chuyển vai trò nếu đa vai trò, đăng xuất; giữ nút đổi avatar ở trạng thái chưa hỗ trợ Giai đoạn 2.
        - Thêm 3 form/dialog theo đúng quy chuẩn UI (`RolePageHeader`, `.panel.role-module`, `.setting-row`, `InputField`, `Dialog`, `Button`):
            1. **Đổi tên đăng nhập (1 lần duy nhất):** mở khi `can_change_username = true` (độc lập, không cần đợi liên kết email); sau khi đổi khóa lại và hiện mốc `username_changed_at`.
            2. **Liên kết email cá nhân (1 lần duy nhất):** mở khi `email_linked = false`; cảnh báo rõ trước khi xác nhận là email không thể đổi/xóa sau khi gắn; hiện `email` + `email_linked_at` khi đã gắn.
            3. **Đổi mật khẩu (vô hạn lần sau khi liên kết email):** khi `can_change_password = false` thì khóa gửi và hiển thị hướng dẫn liên kết email trước; khi đã mở, xử lý `must_change_password`, validate 8–128 ký tự và giữ phiên hiện tại sau khi server xoay `TASS_SESSION`.
    - Tạo feature mới `src/features/admin-accounts/` và nối trang `/admin/accounts`:
        - Bảng danh sách tài khoản (`DataTable variant="prototype"`, `Pagination`), tìm kiếm `q`, lọc theo `role_code` và `status`.
        - Dialog **Cấp tài khoản mới** (`POST /api/admin/accounts`): nhập `login_name`, `display_name`, `initial_password`, chọn `teacher_id` (lấy danh sách GV cùng trường chưa có tài khoản nếu muốn), chọn nhiều `roles`, cấu hình `manager_scopes` (khối + năm học + khoảng ngày), checkbox `must_change_password` — **tuyệt đối không có ô email**.
        - Các dialog thao tác từng tài khoản: **Sửa vai trò** (`PUT /roles`, chặn tự gỡ `ADMINISTRATOR` ở UI & xử lý `409`), **Sửa phạm vi khối/năm học** (`PUT /scopes`), **Đổi trạng thái** (`PATCH /status`: `ACTIVE`/`LOCKED`/`DISABLED`, chặn tự khóa chính mình), **Đặt lại mật khẩu** (`POST /reset-password`, hoạt động cả khi user chưa có email).
- **Điều kiện xong:** Luồng Admin tạo TK → User login đổi username 1 lần → liên kết email 1 lần → đổi mật khẩu → Admin khóa/reset mật khẩu thu hồi phiên hoạt động end-to-end trên UI thật; QA desktop `1280×900` & mobile `390×844` sạch.

### Chặng 3 (`FE10-3`): Ngữ cảnh thật theo ID, 15 Danh mục CRUD & Hồ sơ giáo viên

- **Công việc chính:**
    - Loại bỏ ánh xạ cứng `hk1`/`PC-01` và fallback dòng đầu (`DTO-05`) trong `workspace` và `preparation/round-context.ts`: tải danh sách trường, năm học, học kỳ, đợt phân công thật từ API theo `school_id` và `manager_scopes` của phiên, lưu lựa chọn qua URL query (`school_id`, `year_id`, `semester_id`, `round_id`).
    - Nối và kiểm chứng quyền đọc/ghi thực tế (theo ma trận RBAC Chặng 4 Backend) cho **15 tài nguyên Danh mục & Hồ sơ GV gốc**:
        - `ADMINISTRATOR`: toàn quyền CRUD trong trường; `ACADEMIC_MANAGER`: chỉ xem (ẩn/khóa nút thêm/sửa/xóa để khớp `403` từ backend).
        - Nối các trang `/admin/catalogs`, `/admin/periods`, `/teachers` (bao gồm chọn `school_id` từ phiên).
    - Nối **Hồ sơ tổng hợp giáo viên** (`GET /api/teachers/{id}/profile?semester_id=...`) trên drawer chi tiết giáo viên và trang hồ sơ cho `TEACHER` (chỉ đọc đúng `teacher_id` của phiên mình).
- **Điều kiện xong:** Reload giữ đúng ngữ cảnh năm/kỳ/đợt; RBAC Admin vs Manager vs Teacher đúng trên cả UI lẫn response backend.

### Chặng 4 (`FE10-4`): Chuẩn bị đợt, Readiness, Solver, Kết quả & Capability Guard Giai đoạn 2

- **Công việc chính:**
    - Xử lý triệt để các điểm lệch DTO còn lại (`FE09_API_INTEGRATION.md`):
        - `DTO-01`: bỏ giá trị giả `updated_by = 1` ở form nhu cầu/áp dụng; giữ `null` hoặc không gửi để server tự gán.
        - `DTO-02`: cập nhật `RequiredDemandComponentRequest` hỗ trợ `demand_id`.
        - `DTO-03`: nhận trạng thái `PREPARING` trên đợt phân công và mọi badge trạng thái.
        - `DTO-04`: loại bỏ hardcode `optimization_config_id = 1` / `rule_set_version_id = 1` _(xem Mục 5 để chốt phương án cung cấp danh sách cấu hình/quy tắc cho FE)_.
        - `DTO-07` & `DTO-08`: rà nullable ở `workloads`/`validation` (`exactOptimalityProven`, `details`), giữ phân biệt CRUD list mảng với plan envelope có `total`.
    - Nối đầy đủ 5 bước nghiệp vụ lõi: `/preparation` (4 bước + `readiness`), `/demands`, `/checks` (Tiền kiểm Readiness + Validation), `/assignment` (tạo/đọc/refresh `DRAFT`, sửa, khóa/mở khóa từng dòng & theo nhóm, cập nhật `revision_no`), `/solver-runs` (submit `202`, polling theo `Location`, cancel, xử lý `409 SOLVER_RUN_ACTIVE` & `503`), `/workload`, `/statistics`.
    - Bật `src/shared/config/capabilities.ts` trên router/menu/màn hình để các mục Giai đoạn 2 (`/admin/overview`, `/admin/rules`, `/admin/sources`, `/admin/audit`, `/feedback`, `/history`, `/documents`, `/teacher` lịch phân công/phản hồi, danh sách version/diff nâng cao trong workspace) hiển thị thông báo rõ _"Tính năng thuộc Giai đoạn 2"_, không gọi `/mock/*`.
- **Điều kiện xong:** Chạy trọn luồng Quản lý từ Chuẩn bị → Readiness → Tạo DRAFT → Chạy Solver → Xem tải/validation → Sửa/Khóa trên backend thật; các màn hình Giai đoạn 2 không phát sinh lỗi 404.

### Chặng 5 (`FE10-5`): Dataset tích hợp sạch, Regression Suite & QA trực quan Full Stack

- **Công việc chính:**
    - Chuẩn bị script/hướng dẫn nạp dataset sạch tích hợp (`FE09_UNIFORM_V1` — đồng nhất khoảng hiệu lực, đủ inventory & qualification xác nhận để `readiness.can_run_solver = true`) cùng hướng dẫn cấu hình `TASS_BOOTSTRAP_ADMIN_*` qua `.env` local (tuyệt đối không bật mật khẩu mẫu trong `R__demo_seed.sql` và không commit secret).
    - Cập nhật và mở rộng test tự động frontend (`vitest` / regression tests) phủ CSRF, `AuthRole` chuẩn mới, guard quyền, URL ngữ cảnh, `DTO-01`/`02`/`03`.
    - Chạy trọn bộ kiểm chứng kỹ thuật: `npm test`, `npm run lint`, `npm run build` (mode `api`), `npm run build:mock` (mode `mock`), xác minh SHA-256 `frontend/prototype/index.html` không đổi.
    - Chạy full stack Docker (`docker compose up` với FE Nginx/Vite + Backend Spring Boot + PostgreSQL 16) và QA trực quan trên Chrome ở `1280×900` & `390×844` (kiểm tra cả sidebar mở/thu gọn, bàn phím, `prefers-reduced-motion`, không console/network error bất thường).

---

## 5. Quyết định đã chốt trước khi triển khai

1. **Cách xử lý `DTO-04` (chọn `optimization_config_id` & `rule_set_version_id`) ở Chặng 4 — Đã chốt Phương án A:**
    - Ở Chặng 4 sẽ bổ sung đúng **2 endpoint `GET` chỉ đọc** trên Backend (`GET /api/optimization-configs` và `GET /api/rule-set-versions` trả về các cấu hình/quy tắc đã xác nhận từ DB) để dropdown FE chọn ID thật thay vì hardcode.
2. **Thứ tự thực hiện:** Triển khai tuần tự từ Chặng 1 (`FE10-1`) đến Chặng 5 (`FE10-5`), kiểm chứng và commit sau mỗi chặng; vẫn duy trì chuyển đổi linh hoạt giữa chế độ chạy `mock` (`npm run dev` / `build:mock`) và `api` (`npm run dev:api` / `build`).
