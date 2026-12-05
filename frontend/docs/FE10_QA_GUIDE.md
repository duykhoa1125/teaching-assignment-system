# FE-10 — Hướng dẫn chuyển chế độ & QA tích hợp Full Stack

Tài liệu này hướng dẫn nạp dataset sạch `FE09_UNIFORM_V1`, cấu hình tài khoản khởi tạo qua `.env` cục bộ, chuyển đổi qua lại giữa chế độ `mock` và `api`, và kiểm chứng giao diện trên mọi viewport đã chốt.

---

## 1. Chuyển đổi chế độ `mock` ↔ `api`

- **Chế độ Mock (MSW + sessionStorage, không cần backend):**
    - Chạy dev: `Set-Location frontend; npm run dev` (mặc định bật `mock`, chạy ở `http://127.0.0.1:5173`).
    - Build thử độc lập: `npm run build:mock` (xuất ra `dist-mock/`) rồi xem bằng `npm run preview -- --outDir dist-mock` (`http://127.0.0.1:4173`).
- **Chế độ API thật (nối Spring Boot qua Vite proxy `/api` hoặc Nginx Docker):**
    - Đảm bảo `frontend/.env` có `DEV_API_PROXY_TARGET=http://127.0.0.1:8080` (khớp `BACKEND_PORT` ở `.env` gốc) và **không** gán `VITE_DATA_SOURCE=mock`.
    - Chạy dev nối backend thật: `Set-Location frontend; npm run dev:api` (`http://127.0.0.1:5173`).
    - Build triển khai API thật: `npm run build` (xuất ra `dist/`, tự động xóa `mockServiceWorker.js`).

> Ranh giới Giai đoạn 2: khi chạy chế độ `api`, `frontend/src/shared/config/capabilities.ts` tắt các phân hệ chưa có backend (`overview`, `admin`, `admin/rules`, `sources`, `admin/audit`, `feedback`, `history`, `documents`, và bundle `/mock/*` của workspace) để hiển thị `Stage2Placeholder` gọn, không gọi `/api/mock/*`.

---

## 2. Nạp dataset sạch `FE09_UNIFORM_V1` & Tài khoản thật (Full Stack Docker)

> Tuyệt đối không dùng các tài khoản `DISABLED` trong `R__demo_seed.sql` để đăng nhập và không commit mật khẩu thật vào Git.

1. Sao chép `.env.example` thành `.env` ở thư mục gốc nếu chưa có và rà thông số `POSTGRES_PASSWORD`, cổng `POSTGRES_PORT` (`5433`), `BACKEND_PORT` (`8080`), `FRONTEND_PORT` (`3000`).
2. Khởi động hạ tầng Docker (yêu cầu Docker Desktop Linux engine đang chạy):
    ```powershell
    .\scripts\docker-dev.ps1 up
    ```
3. Nạp dataset sạch riêng trường `FE09_UNIFORM_V1` (không `TRUNCATE`, giữ nguyên dữ liệu khác và xuất manifest ID thực ra `.runtime/fe10-dataset-manifest.json` không chứa credential):
    ```powershell
    .\scripts\load-fe10-dataset.ps1
    ```
4. Cấu hình tài khoản Quản trị viên khởi tạo trong `.env` cục bộ (giá trị ví dụ, đổi mật khẩu mạnh khi dùng thật):
    ```env
    TASS_BOOTSTRAP_ADMIN_LOGIN=admin.fe09
    TASS_BOOTSTRAP_ADMIN_PASSWORD=<mat_khau_cuc_bo_8_128_ky_tu>
    TASS_BOOTSTRAP_ADMIN_DISPLAY_NAME=Quản trị viên FE09
    TASS_BOOTSTRAP_ADMIN_SCHOOL_CODE=FE09_UNIFORM_V1
    ```
5. Khởi động lại container backend để `AdminBootstrapRunner` tạo tài khoản Admin nếu trường chưa có Admin:
    ```powershell
    .\scripts\docker-dev.ps1 up
    .\scripts\docker-dev.ps1 smoke
    ```
6. Đăng nhập trên UI bằng tài khoản Admin vừa tạo, mở `/admin/accounts` để cấp thêm:
    - Tài khoản `ACADEMIC_MANAGER` (gắn `manager_scopes` gồm `grade_id` Khối 10 + `academic_year_id` của `FE09_UNIFORM_V1` từ `.runtime/fe10-dataset-manifest.json`).
    - Tài khoản `TEACHER` (gắn với `teacher_id` trong manifest nếu cần kiểm thử luồng tự phục vụ và cổng giáo viên).

---

## 3. Danh mục kiểm chứng luồng nghiệp vụ

### Giai đoạn 1 (hoạt động cả `mock` và `api`)

- **Xác thực & CSRF:** Mở `/login` — chế độ `api` không hiện quick-login mock; đăng nhập sai báo `INVALID_CREDENTIALS`, tài khoản `LOCKED`/`DISABLED` báo đúng mã; reload trang giữ nguyên phiên (`GET /api/auth/session`); nút đăng xuất gọi `POST /api/auth/logout`.
- **Tự phục vụ tài khoản (`/settings`):** Đổi tên đăng nhập 1 lần (`can_change_username`), liên kết email 1 lần kèm cảnh báo không thể sửa lại, sau khi liên kết email mở khóa đổi mật khẩu (`POST /api/auth/change-password`) và xử lý `must_change_password`.
- **Quản trị tài khoản (`/admin/accounts`):** Lọc/tìm tài khoản; mở dialog cấp tài khoản mới (**không có trường email**); sửa vai trò, sửa phạm vi khối/năm học, khóa/mở khóa, đặt lại mật khẩu.
- **Ngữ cảnh thực & RBAC:** URL giữ `school_id`, `year_id`, `semester_id`, `round_id` qua reload; `ADMINISTRATOR` thao tác CRUD danh mục/giáo viên trong trường, `ACADEMIC_MANAGER` chỉ đọc danh mục và thao tác chuẩn bị/phương án trong phạm vi khối được giao, `TEACHER` chỉ xem hồ sơ cá nhân qua `GET /api/teachers/{id}/profile`.
- **Chuẩn bị → Readiness → Phương án → Solver → Kiểm tra & Tải:**
    - Cấu hình tối ưu (`GET /api/optimization-configs`) và bộ quy tắc (`GET /api/rule-set-versions`) tải động cho dropdown ở `/preparation`, `/checks`, `/solver-runs` và dialog tạo/refresh phương án.
    - Ở `FE09_UNIFORM_V1` round `FE09_RD01`, `readiness.can_run_solver = true`; tạo phương án `DRAFT`, chạy solver (202 + poll `Location` -> `APPLIED`), xem `/workload` & `/statistics`, sửa/khóa dòng hoặc nhóm `10A1-U` (`STANDARD` + `ENRICHMENT`).

### Giai đoạn 2 (hiển thị placeholder sạch ở `api` mode)

- Các route `/` (Tổng quan điều hành), `/admin`, `/admin/rules`, `/sources`, `/admin/audit`, `/feedback`, `/history`, `/documents` hiển thị `Stage2Placeholder` khi chạy `api` mode và không phát sinh request `/api/mock/*` lỗi 404.

---

## 4. Ma trận kiểm chứng giao diện & responsive

Thực hiện kiểm chứng trực quan trên Chrome cho cả 3 kích thước viewport, cả sidebar mở rộng (`248px`) lẫn thu gọn rail (`80px`), kiểm tra `document.documentElement.scrollWidth <= window.innerWidth` và không có lỗi Console/Page error:

| Viewport                       | Phạm vi kiểm tra bắt buộc                                                                                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`1920×1080`** (Desktop lớn)  | Mật độ bảng danh sách/kết quả, header workspace không vỡ, sidebar mở rộng 248px & thu gọn rail 80px, dialog căn giữa, khoảng cách lọc/pagination đúng chuẩn [UI.md](UI.md).  |
| **`1280×900`** (Desktop chuẩn) | Đầy đủ tiêu đề trang, toolbar, form dialog 2 cột/1 cột, không che mất nút hành động hay thanh phân trang.                                                                    |
| **`390×844`** (Mobile)         | Nút mở drawer sidebar mobile hoạt động, lưới form & bộ lọc xếp chồng gọn không tràn ngang, dialog vừa khung màn hình.                                                        |
| **Bàn phím & Motion**          | `Tab` / `Shift+Tab` di chuyển focus rõ theo vòng focus; `Escape` đóng dialog trả focus về nút mở; bật `prefers-reduced-motion: reduce` tắt transition sidebar/toast mượt mà. |
