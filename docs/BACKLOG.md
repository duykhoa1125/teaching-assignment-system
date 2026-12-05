# Backlog hiện hành — 05/12/2026

Danh sách này giữ các việc còn lại thuộc phạm vi Giai đoạn 2. Người phụ trách cần được nhóm phân công; các dòng dưới không phải tính năng đã triển khai.

| Ưu tiên | Phần còn lại | Hợp đồng/phụ thuộc |
| --- | --- | --- |
| P0 — Giai đoạn 2 | API CRUD/xác nhận nguồn tải & cấu hình bổ sung | Bổ sung endpoint ghi/xác nhận cho `calculation_period`, `teacher_period_workload`, `teacher_reduction`, `converted_activity`, `optimization_config` và `rule_set_version` (hiện mới có API đọc danh sách config/rule và adapter đọc DB) |
| P0 — Giai đoạn 2 | Chuẩn hóa ngày dữ liệu theo học kỳ | Code hiện buộc các demand cùng khoảng, chưa buộc khoảng đó bằng toàn học kỳ; bổ sung guard/test theo phạm vi đã chốt |
| P0 — Giai đoạn 2 | Lifecycle `plan_version` sau `DRAFT` | Bản `DRAFT` kế tiếp, chuyển trạng thái, mở/đóng nhận phản hồi, `READY_TO_EXPORT`, phát hành; giữ cùng CAS/token/validation/audit |
| P0 — Giai đoạn 2 | Feedback giáo viên & duyệt tăng nhu cầu theo lớp | Tách nguyện vọng tổng tiết môn với tăng nhu cầu một lớp/thành phần; xác định lớp/môn/nguồn/số tiết và quyết định quản lý; không tự gán phần tăng cho người gửi |
| P1 — Giai đoạn 2 | Quy tắc nghiệp vụ pháp lý thực tế & tải năm | Evaluator hiện `ILLUSTRATIVE_MVP_V1`; annual thiếu giữ `INSUFFICIENT_DATA`. Chốt nguồn/quy tắc và thêm handler có kiểm thử, không chỉ bỏ nhãn demo |
| P1 — Giai đoạn 2 | Xuất PDF chính thức (`export_record`) và phản hồi/khôi phục mở rộng | Chỉ xuất từ kết quả còn phù hợp với lifecycle/revision/token; thống nhất quyền truy cập |
| P1 — Giai đoạn 2 | Xác minh OTP qua SMTP khi liên kết email | Đợt Auth hiện tại liên kết thẳng mọi email hợp lệ 1 lần duy nhất; bổ sung cấu hình SMTP và bước gửi/nhập mã OTP khi hoàn thiện triển khai thực tế |
| P1 — Giai đoạn 2 | Hoàn thiện API & gỡ capability guard các màn hình Giai đoạn 2 | Tổng quan điều hành theo học kỳ, Nguồn dữ liệu, Quy tắc & cấu hình quản trị, Nhật ký kiểm toán, Lịch sử phiên bản, Tài liệu/xuất biểu và đổi ảnh đại diện cá nhân |
| Theo FE | CRUD pagination total và lỗi chuẩn hóa | Không phá mảng response cũ nếu chưa chốt phiên bản hợp đồng |

## Phần đã có, không giao lại như việc chưa làm

- **Auth, tài khoản, RBAC & bảo mật CSRF:** đã có đăng nhập/đăng xuất/phiên (`/api/auth/*`), self-service đổi tên đăng nhập, liên kết email, đổi mật khẩu (`must_change_password`), quản trị tài khoản `/api/admin/accounts*` và RBAC/CSRF thống nhất giữa backend và frontend (`FE10-1`, `FE10-2`).
- **API hồ sơ giáo viên tổng hợp theo học kỳ & CRUD 5 bảng con:** đã có `GET /api/teachers/{id}/profile?semester_id=...` ở backend nối vào `TeacherDetailDrawer` cùng cổng giáo viên (`FE10-3`), và đã bổ sung CRUD UI trực tiếp (`+ Thêm`, `Sửa`, `Xóa`) cho 5 bảng con hồ sơ giáo viên (`teacher_employment`, `teaching_qualification`, `teaching_experience`, `teacher_workload_basis`, `teacher_duty`) ngay trong `TeacherDetailDrawer` (phân quyền chỉ `ADMINISTRATOR` ghi, `ACADEMIC_MANAGER` chỉ đọc; giữ `Lịch sử giảng dạy` chỉ đọc).
- **API đọc cấu hình tối ưu & bộ quy tắc:** đã có `GET /api/optimization-configs`, `GET /api/rule-set-versions` và `GET /api/rule-definitions` (dùng để chọn quy tắc định mức/nhiệm vụ kiêm nhiệm) ở backend, nối vào `Preparation`, `Workspace`, `Checks`, `Solver` (`FE10-4`) và form cấu hình hồ sơ giáo viên.
- **Frontend UI/mock (`FE-03–08`) & tích hợp API sạch Giai đoạn 1 (`FE-09`, `FE-10`):** đã có đầy đủ luồng UI mock (`FE-03–08`) và bản tích hợp API dual-mode `mock`/`api` trên nhánh `feat/fe10-api-integration`: ngữ cảnh làm việc theo ID thật, RBAC danh mục/giáo viên/đợt phân công, căn chỉnh DTO, capability guard ẩn luồng Giai đoạn 2 ở chế độ `api`, dataset sạch `FE09_UNIFORM_V1` và hướng dẫn QA [FE10_QA_GUIDE.md](../frontend/docs/FE10_QA_GUIDE.md). Chi tiết hợp đồng xem thêm tại [FE09_API_INTEGRATION.md](../frontend/docs/FE09_API_INTEGRATION.md) và [quy trình frontend](FRONTEND_DEVELOPMENT.md).
- **Nghiệm thu full-stack Docker/PostgreSQL (`FE-11`):** đã chạy thông suốt `docker-dev.ps1 test` trên PostgreSQL 16 (`-Dplan.integration=true`, checkpoint restart `SolverRunPostgresTest` / `PlanResultRestartPostgresTest`, `PostgresCrudIntegrationTest` 22/22 ca), dựng full stack `postgres`/`backend`/`frontend` qua `docker-dev.ps1 up` + `smoke`, nạp dataset `FE09_UNIFORM_V1` (`load-fe10-dataset.ps1`), và nghiệm thu E2E trình duyệt với dữ liệu thật cho 3 vai trò (`ADMINISTRATOR`, `ACADEMIC_MANAGER`, `TEACHER`), bao gồm chạy solver OR-Tools CP-SAT thật (`OPTIMAL` / `APPLIED`), validation, bảng tải, khóa/mở khóa qua reload, cổng giáo viên và kiểm tra responsive.
- **Backend core Giai đoạn 1:** Plan/current `DRAFT`/refresh, readiness, chuẩn bị tải/kinh nghiệm, snapshot `tass-solver/2`, async run/poll/cancel, hậu kiểm/apply nguyên tử, đọc kết quả/tải/tối ưu/validation và API sửa/khóa/mở khóa theo dòng/nhóm đã có. Xem [backend docs](../backend/docs/README.md).

`SOL-10` nhiều giai đoạn không cần cho MVP hiện tại. Không xây thời khóa biểu, lịch đổi giáo viên giữa kỳ, môn cha/con hoặc lớp ghép chỉ vì chúng xuất hiện trong một bản thiết kế Alternate cũ. Mọi mở rộng cần được nhóm chốt lại.
