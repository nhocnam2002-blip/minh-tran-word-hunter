# Giao thừa trên Reasy Adventure

## Vận hành

- Đăng nhập Admin, mở bản đồ 3D Adventure và bấm 🎆 trên thanh công cụ.
- Gõ vào **Lời chúc trực tiếp** để hiện ngay trên bản đồ 3D của mọi người, tối đa 80 ký tự. Xóa hết để ẩn. Lời chúc này giữ nguyên khi tải lại, cho tới khi Admin xóa, bấm Stop hoặc Reset, hoặc sự kiện hết giờ.
- Khi đếm ngược, lời chúc trực tiếp hiện dưới đồng hồ. Khi đếm xong, lời chúc trực tiếp được ưu tiên. Nếu để trống, **Lời chúc lúc 0** và năm vẫn hiện trong 30 giây như trước. Sửa lời chúc trực tiếp không thay đổi lịch hoặc bắn pháo hoa.
- Chờ đèn Live. Chọn Peaceful Night cho cảnh đêm hoặc Festival Night để tự bắn. Bấm Battlefields, Left, Right, All hay Grand Finale để bắn trực tiếp. Auto chạy tiếp khi Admin đóng tab.
- Schedule dùng giờ Việt Nam (UTC+7). Nhập giờ giao thừa, có thể đặt thời điểm kết thúc và lời chúc. Start 60s khởi động đếm ngược trực tiếp cho mọi người đang xem.
- Trước giao thừa 10 phút đảo chuyển sang cảnh đêm, trước 1 phút hiển thị số giây. Khi đặt lịch, các loạt đang chờ bị hủy và lệnh bắn tay tạm khóa. Đúng lúc đếm ngược kết thúc, pháo hoa mới phóng từ cả ba vị trí. Sau 30 giây cao trào, chương trình tiếp tục tự bắn tới khi kết thúc.
- Pause tạm dừng chương trình, Resume dịch mốc giao thừa theo thời gian đã dừng. Giờ kết thúc vẫn là giờ tuyệt đối. Stop hủy lịch và dừng bắn. End / Reset trở về ban ngày. Emergency Stop đặt lại ngay.
- Nút loa mở thanh âm lượng cá nhân. Chọn 0 để tắt tiếng. Trình duyệt cần thao tác người dùng để phát âm thanh. Test sound chỉ phát tại máy Admin. Pause effects trên thanh đầu trang là tùy chọn riêng của từng máy.
- Chỉ người dùng đang mở World Map 3D và có quyền Adventure nhận sự kiện. Classic, trang bài học và bản dự phòng 2D không phát hiệu ứng.
- Khi Admin đặt lịch, pháo hoa tự hiện khi đếm về 0. Máy đang giảm chuyển động hoặc tạm dừng hiệu ứng sẽ thấy pháo hoa tĩnh, không âm thanh. Học sinh không cần bấm thêm. Lệnh Pause, Stop và Reset của Admin vẫn áp dụng cho mọi máy.
- Trên bản đồ 3D, người xem có thể chọn **Resume effects / Bật hiệu ứng** ngay cả khi thiết bị đang giảm chuyển động. Lựa chọn này chỉ bật chuyển động cho lần mở bản đồ hiện tại trên thiết bị đó. Khi mở lại bản đồ, Reasy tiếp tục tôn trọng cài đặt giảm chuyển động của máy.

## Triển khai Cloudflare

Dùng Wrangler với wrangler.toml đi kèm. Migration festival-v1 tạo lớp SQLite Durable Object Festival với binding FESTIVAL. Bảng history tự tạo khi kết nối đầu tiên. Không cần thêm biến bí mật hay migration Supabase. Cần giữ cấu hình Adventure, xác thực và Supabase hiện có. Worker kiểm tra phiên cùng nguồn trước khi mở WebSocket /api/festival. Kênh chỉ đọc. Gửi lệnh qua POST /api với action festivalControl và quyền Admin. Bản Netlify độc lập không có binding này.

Mỗi bản ghi lưu phiên bản, người thực hiện, thời điểm, lệnh và trạng thái. Nếu hai Admin cập nhật cùng phiên bản, lệnh đến sau bị từ chối. Lịch chạy dựa vào thời gian máy chủ, không phụ thuộc bộ đếm của tab Admin. Client tải lại trạng thái khi kết nối lại, bỏ qua các đợt đã hết hạn.

Chạy npm run check và npm test từ thư mục ứng dụng. Để thử trực tiếp, dùng môi trường thử riêng với hai phiên Admin và học sinh, tránh kích hoạt cho lớp thật.
