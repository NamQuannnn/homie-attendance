# Nâng cấp nhân sự và nghỉ phép

## Local

Chạy `npm run dev -- -p 3300`, mở http://localhost:3300. Nếu port bận, dùng 3301; không dừng project khác. Không thay đổi Vercel/domain và không tự deploy.

## Migration cần chạy thủ công

1. Sao lưu database Supabase trước khi cập nhật schema.
2. Trong SQL Editor của đúng project, chạy **chỉ** `supabase/migrations/202612150001_personnel_leave.sql` (migration ban đầu đã có).
3. Reload app, kiểm tra sửa nhân viên và thêm/sửa nghỉ. Nếu báo thiếu trường, kiểm tra migration đã commit đủ.

Migration mới đã được thực thi trên PostgreSQL thử bằng PGlite: giữ nguyên nhân viên/nghỉ cũ, ngày vào làm và số dư vẫn NULL, duration cũ mặc định `full`; kiểm tra unique, FK RESTRICT, ngày nghỉ trước ngày vào làm, đổi ngày vào làm vượt lịch sử, số dư và mốc theo dõi không hợp lệ. Chưa chạy trên Supabase thật.

Không có DELETE/TRUNCATE, không backfill ngày vào làm hoặc số dư. Không thay đổi policy truy cập hiện có.

## Nhân viên cũ

- Chưa có ngày vào làm: giữ công cũ, có chỉ báo bổ sung. Không tự gán ngày.
- Chưa có mốc theo dõi phép: số dư là “Chưa thiết lập”, giữ hạn mức phép legacy theo cài đặt tháng; không suy ra số dư từ lịch sử thiếu.
- Bổ sung ngày vào làm cho nhân viên cũ **không tự bật** tái dựng số dư. Muốn bật cộng dồn, nhập tháng bắt đầu theo dõi và số dư đầu kỳ đã xác minh (kể cả 0).
- Số dư đầu kỳ là phép còn lại **trước lần cấp 1 ngày của tháng bắt đầu theo dõi**. Ví dụ còn 2 ngày trước tháng 12: mốc `2026-12`, số dư đầu kỳ 2; khi tháng 12 bắt đầu được cấp thêm 1, tổng 3 trước khi dùng. Nếu con số xác minh đã bao gồm phần cấp tháng 12, phải đối chiếu về số dư trước lần cấp để không cộng trùng.
- Record trước mốc được giữ và tính theo hạn mức legacy, không bị trừ lại vào số dư đầu kỳ. Không tự sửa `paid_leave` / `unpaid_leave` cũ.
- Nhân viên mới bắt buộc có ngày vào làm; mặc định mốc tháng vào làm, số dư ban đầu 0. Có thể khai báo mốc/số dư riêng nếu cần nhập dữ liệu chuyển hệ thống.
- Nếu ngày vào làm mới sau ngày nghỉ đã tồn tại, app/database chặn thay đổi. Cần đối chiếu dữ liệu; không tự xóa hoặc dời lịch sử.

## Cách tính chung

- Mỗi tháng từ mốc theo dõi được cấp 1 ngày, không cấp trước tháng tương lai, không cấp trước ngày vào làm. Số dư cộng dồn trong năm; cuối tháng 12 chuyển toàn bộ phần còn lại thành công thanh toán, không chuyển tiếp sang năm sau. Tối đa sử dụng 1 ngày/tháng dù số dư lớn hơn.
- Phép dùng cùng đơn vị công theo lịch: ngày thường 1, thứ Bảy 0,5, Chủ Nhật 0. Ngày thường có thể nghỉ nửa ngày 0,5; thứ Bảy chỉ nghỉ cả ca 0,5. Record nửa ca thứ Bảy cũ cũng được tính 0,5 và lưu thành cả ca khi sửa. Chủ Nhật không tiêu hao phép. Tính bằng số nguyên đơn vị 1/4 công.
- `paid_leave` là yêu cầu ưu tiên dùng phép, `unpaid_leave` là chủ động không dùng phép. Bộ tính phân bổ theo ngày, không theo thứ tự nhập: phần còn số dư/hạn mức có phép, phần vượt không phép. Một record có thể chứa cả hai phần tính toán, không cần hai record/ngày.
- Phân bổ không lưu thành số dư/cache dễ lỗi: luôn tái dựng từ lịch sử, ngày vào làm và mốc đầu kỳ. Sửa/xóa record sẽ tự tính lại toàn bộ phân bổ sau đó. Record tương lai được dự kiến bằng số dư đã cấp; không được cấp trước phép tương lai. Số dư hiển thị báo cáo chỉ tính đến ngày chốt (quá khứ: hết tháng; hiện tại: hôm nay).
- Badge và cột số record nghỉ vẫn phân loại theo loại đăng ký, không phải số công trừ. Lịch sử, dòng phân bổ báo cáo và Excel có phần công có phép/không phép thực tế để thể hiện record hỗn hợp.
- Công hiện tại: tháng hiện tại chỉ đến hôm nay giờ Việt Nam, tháng quá khứ cả tháng, tháng tương lai 0. Công chuẩn cá nhân của tháng vào giữa tháng là tổng lịch từ ngày vào làm; tháng sau giữ công chuẩn cài đặt. Không tính trước ngày vào làm.

## Giới hạn kiểm chứng

Kiểm thử tự động dùng dữ liệu fixture và database thử, không ghi dữ liệu thử lên Supabase thật. Cần người quản lý chạy migration rồi đối chiếu một nhân viên thực, ngày vào làm/số dư đầu kỳ đã xác minh và kiểm tra lưu/reload trên iPhone thật. Chưa kiểm chứng được quy trình production hoặc Safari trên iPhone vật lý; không có deploy tự động.

## File thay đổi

- `types/index.ts`, `types/database.ts`: ngày vào làm, mốc/số dư đầu kỳ và thời lượng nghỉ.
- `lib/attendance/leave.ts`, `lib/attendance/calculations.ts`: phân bổ phép theo lịch sử và công cá nhân dùng chung.
- `lib/repositories/mappers.ts`, `employees.ts`, `absences.ts`, `shared.ts`: ánh xạ/lưu các trường và thông báo lỗi migration/validation.
- `components/employees/employee-form.tsx`, `employee-row.tsx`: form và thông tin phép nhân viên.
- `components/attendance/absence-form.tsx`: thời lượng, kiểm tra ngày, xem trước phân bổ.
- `components/homie-app.tsx`, `components/reports/report-card.tsx`: tích hợp các màn hình.
- `lib/reports/excel.ts`: công chuẩn cá nhân, công thực tế, phân bổ và thời lượng trong Excel.
- `lib/attendance/personnel.test.ts`, `lib/repositories/repositories.test.ts`, `lib/reports/excel.test.ts`: kiểm thử mới/legacy.
- `supabase/migrations/202612150001_personnel_leave.sql`, `README.md` và tài liệu này.

Không thêm dependency vào project. Công cụ kiểm thử SQL/định dạng chạy trong thư mục tạm, không sửa package.json hay lockfile.


## Quyết toán cuối năm

Riêng tháng 12, Báo cáo và Excel giữ công thực tế và bổ sung phép quy đổi cuối năm, tổng công thanh toán (1 ngày phép = 1 công). Đến hết ngày 31/12 theo giờ Việt Nam vẫn ghi “Dự kiến”; từ ngày 01/01 mới tính là kỳ đã kết thúc. Dự kiến dùng số phép đã cấp đến hôm nay, trừ các ngày nghỉ đã ghi nhận trong năm, kể cả lịch nghỉ đã đặt cho phần còn lại của tháng 12; không cấp trước phép tương lai.

Quyết toán được tính lại từ dữ liệu, không sửa/xóa record và không cộng vào công thực tế. Số dư đầu kỳ chỉ được đưa vào năm chứa mốc theo dõi. Từ tháng 1 của các năm tiếp theo, phép bắt đầu từ các khoản được cấp của năm mới; không dùng lại số dư đã quy đổi của năm trước. Xem lại/thay đổi lịch sử tháng 12 cũ vẫn tính lại quyết toán riêng của năm đó, không cộng thêm lần nữa vào năm mới.

Mốc theo dõi cùng số dư đầu kỳ là cơ sở đã xác minh được khai báo qua quy trình thiết lập phép hiện có; lịch sử trước mốc được phản ánh trong số dư đầu kỳ. Nếu chưa xác minh đầy đủ lịch sử, không khai báo mốc/số dư như dữ liệu đã xác minh. Khi thiếu cơ sở này hoặc phát hiện ngày nghỉ trùng/ngày nghỉ trước ngày vào làm, quyết toán hiện “Cần kiểm tra”, không xuất số công thanh toán phỏng đoán. Nếu có bất kỳ nhân viên active cần kiểm tra, tổng quyết toán của báo cáo cũng không hiển thị một tổng không đầy đủ.

Không tạo hoặc tự chạy migration cho chính sách này. Không ghi nhận thanh toán tiền thực tế; đây là số công dùng để đối chiếu bảng lương.
