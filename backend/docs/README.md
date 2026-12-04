# Tài liệu backend TASS

**Trạng thái API hiện hành:** Java 17, Spring Boot 3.5.14, PostgreSQL + Flyway (`V1`..`V3` và `R__demo_seed.sql`); **71 URL OpenAPI** gồm xác thực phiên cookie + CSRF (`/api/auth/*`), quản trị tài khoản (`/api/admin/accounts*`), phân quyền RBAC 3 vai trò + cô lập `school_id`, 20 nhóm CRUD đầu vào, hồ sơ tổng hợp giáo viên và API nghiệp vụ plan/readiness/solver/kết quả/sửa–khóa phân công. Kiểm thử đầy đủ chạy qua Docker JDK 17 + PostgreSQL 16 (`verify` profile).

## Hợp đồng và luồng nghiệp vụ

| Tài liệu | Nội dung |
| --- | --- |
| [AUTH_API.md](AUTH_API.md) | Session cookie, CSRF, `/api/auth/*`, `/api/admin/accounts*`, RBAC 3 vai trò và mã lỗi |
| [API.md](API.md) | Điểm vào: quy ước, Swagger, 20 nhóm CRUD đầu vào và hồ sơ giáo viên |
| [PLAN_API.md](PLAN_API.md) | Một plan/đợt, current DRAFT, revision và refresh snapshot |
| [READINESS_API.md](READINESS_API.md) | Tiền kiểm dữ liệu, coverage và điều kiện chạy |
| [WORKLOAD_PREPARATION.md](WORKLOAD_PREPARATION.md) | Chuẩn hóa B/F/C/R, kinh nghiệm và hard checks |
| [SOLVER_SNAPSHOT.md](SOLVER_SNAPSHOT.md) | Mapper DB → tass-solver/2, canonical input/hash/replay |
| [SOLVER_RUN_API.md](SOLVER_RUN_API.md) | Chạy bất đồng bộ, xem trạng thái và hủy |
| [SOLVER_APPLY.md](SOLVER_APPLY.md) | Hậu kiểm, transaction apply và chặn nghiệm cũ |
| [PLAN_RESULTS_API.md](PLAN_RESULTS_API.md) | Đọc phân công/tải/metadata và validation report |
| [ASSIGNMENT_MUTATION_API.md](ASSIGNMENT_MUTATION_API.md) | Sửa, khóa/mở khóa theo dòng hoặc atomic batch/toàn nhóm |

Các tài liệu SOL giữ phần ghi nhận theo mốc triển khai. Những đoạn ghi “chưa có async/apply” trong tài liệu mốc sớm không phải trạng thái hiện hành; dùng bảng trên và API.md để tra hợp đồng đang có.

## Build, kiểm thử và bàn giao

- [Java 17 và môi trường dự án](../../docs/DEVELOPMENT.md).
- [Build/tích hợp thư viện](SOLVER_INTEGRATION.md).
- [Hồ sơ kiểm chứng API](SOLVER_API_VERIFICATION.md), [summary175 test](verification/20261114/summary.json).
- [Schema và Flyway migrations](../src/main/resources/db/migration/V1__initial_tass_schema.sql): Flyway tự quản lý khởi tạo (`V1`), nâng cấp (`V2`, ...) và seed mẫu dev/test ([R__demo_seed.sql](../src/main/resources/db/seed/R__demo_seed.sql)); không xóa volume để thay migration.
- [Backlog hiện hành](../../docs/BACKLOG.md); [kế hoạch/review lịch sử](../../docs/history/README.md).

## Phạm vi đã chốt

Phân công cố định theo học kỳ + lớp + môn + thành phần. Chính khóa/chuyên đề/tăng cường có thể cùng hoặc khác giáo viên; mỗi thành phần nhận trọn số tiết bởi một người. Khóa từng dòng hoặc toàn nhóm không ép các dòng cùng giáo viên. Giữ mục tiêu Z → L1 → M → experience → change và T=A+F+C+R. Một khoảng hiệu lực đồng nhất; SOL-10 nhiều giai đoạn không nằm trong MVP hiện tại.

Xác thực phiên `TASS_SESSION` + CSRF, quản trị tài khoản, phân quyền RBAC 3 vai trò theo `school_id`/`manager_scope`, hồ sơ giáo viên và server-sourced actor (`DTO-01`) đã triển khai trên backend. Tích hợp frontend (`FE-10`), xác minh OTP qua SMTP khi liên kết email, lifecycle phản hồi/tăng nhu cầu và bộ quy tắc sản xuất còn trong backlog. Dữ liệu demo trong `R__demo_seed.sql` chỉ để tham khảo, tài khoản seed ở trạng thái `DISABLED`.
