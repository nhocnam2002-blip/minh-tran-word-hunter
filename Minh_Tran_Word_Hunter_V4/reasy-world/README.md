# Reasy World · Adventure

## Xem trên máy

Mở Reasy-World.html bằng Chrome hoặc Edge hiện đại có WebGL. File chứa bản đồ, mã chạy và mô hình nên có thể mở ngoại tuyến. Chọn công trình để xem cận cảnh và đọc mô tả. Bản xem thử không đăng nhập, không gửi dữ liệu và không mở bài học thật.

- Kéo chuột trái để di chuyển, cuộn để thu phóng. Kéo chuột phải hoặc giữ Shift khi kéo để xoay và nghiêng.
- Dùng hai ngón để xoay và thu phóng trên màn hình cảm ứng. Chạm một lần để xem gợi ý và chạm lại để chọn.
- Danh sách dưới bản đồ đưa camera đến công trình. Nút hình nhà đưa camera về toàn cảnh. Dùng Aa để bật hoặc tắt tên và dấu hỏi để xem cách điều khiển.
- Mức Thấp giảm cây cỏ nhỏ và bỏ bóng đổ trực tiếp. Mức Vừa bật bóng tĩnh. Hai mức này tự điều chỉnh độ phân giải. Mức Cao tăng độ phân giải và cập nhật bóng định kỳ.
- Khi không có WebGL, trình duyệt không hỗ trợ giải nén hoặc tải mô hình lỗi, Adventure tiếp tục dùng bản đồ minh họa.

## Tích hợp trong Reasy

Dùng thư mục ứng dụng Minh_Tran_Word_Hunter_V4 làm thư mục gốc. Chép các thư mục cùng tên vào bản Reasy ở commit cf726db hoặc áp dụng commit tích hợp. Giữ nguyên public/vendor/three/three.module.min.js phiên bản r160 đi kèm. Hai file map.js.txt và map.css.txt vẫn được Worker nạp trong vùng Adventure có kiểm tra quyền. Cần triển khai cả Worker và public cùng phiên bản. Không có thay đổi lược đồ dữ liệu hoặc API học tập.

Ứng dụng gọi mountAdventureMap sau khi xác thực. Bản đồ tự tải public/reasy-world/world.js, bản bố cục và island.bin. Tài nguyên tĩnh không chứa dữ liệu người học. Quyền vào các khu học vẫn do máy chủ và ứng dụng chính kiểm tra. Lớp 3D chuyển mã địa điểm về cùng hàm navigate của Adventure. Archive vẫn cho chọn History hoặc Starred Zone. Không gắn lớp 3D vào Classic, màn hình bài tập hoặc giao diện giáo viên.

Mã camera nằm trong public/reasy-world/camera. Địa hình, đường, cây và chuyển động nằm trong environment. Các hiệu ứng gió và nước dùng shaders. Đèn, bóng, lựa chọn chất lượng, tải và giải phóng WebGL nằm trong world.js. Bố cục nằm ở public/reasy-world/maps/island.json.

## Chỉnh sửa

Mỗi file GLB trong reasy-world/assets dùng hệ tọa độ Y hướng lên, mặt tiền +Z. Mỗi đơn vị tương ứng một mét. Đổi x, z, yaw theo radian và scale trong buildings để đặt công trình. entry là điểm cửa theo hai trục X, Z cục bộ. Đường nối đến lối đi gần nhất được tính lại khi tải. Các điểm đường, cầu và vị trí vật trang trí lớn khai báo trong paths và props. Thảm cỏ, hoa, đất và đá viền được tạo từ seed và hình dạng đảo. Khi thay đổi địa hình, kiểm tra lại bờ, cầu và lối vào từ cả bốn hướng.

Hai file scanning-zone.glb và decoding-lab.glb là nguyên bản v3 của chủ dự án. Bảng màu xanh ngọc / lam / tím / san hô được áp dụng khi nạp mô hình trong public/reasy-world/building-palette.js; không thay đổi hình học, UV, kết cấu gốc hay island.bin. Chỉnh bảng màu tại đây để giữ nguyên tài nguyên gốc. Những mô hình bổ sung dùng scripts/reasy-world/model.mjs, buildings.mjs và garden.mjs. Vật liệu được liệt kê ở assets/materials/catalog.json. Ảnh bề mặt nằm trong assets/textures và cũng được nhúng trong GLB. Chạy các lệnh sau với Node 22.12 trở lên từ thư mục ứng dụng. Hai lệnh đầu dựng lại mô hình tạo bằng mã, bỏ qua chúng nếu đã chỉnh GLB bằng tay.

```sh
node scripts/reasy-world/buildings.mjs
node scripts/reasy-world/garden.mjs
node scripts/reasy-world/textures.mjs
node scripts/reasy-world/pack.mjs
node scripts/reasy-world/preview.mjs Reasy-World.html
```

Chạy lại pack.mjs sau mỗi thay đổi GLB. island.bin chứa chỉ mục JSON và dữ liệu GLB ghép theo thứ tự tên rồi nén gzip. Phục vụ file này dưới dạng nhị phân. Tệp HTML xem thử đã nhúng mã và dữ liệu, không đưa file này vào public.

## Kiểm tra

Dùng npm run check và npm test cho ứng dụng đầy đủ. Chạy node tests/world-browser.cjs, node tests/adventure-browser.cjs và node tests/celebrations-browser.cjs với Playwright và biến CHROMIUM_PATH trỏ tới Chrome. Các bài kiểm thử dùng phiên mô phỏng. Đo lại hiệu năng trên điện thoại thật trước khi kết luận tốc độ di động. Bản đầu tập trung vào đảo đang dùng. Những loại đường, thực vật và công trình phụ chưa xuất hiện trên đảo chưa có thư viện đầy đủ cho mọi biến thể trong bản định hướng.

Mã Three.js và các mô đun GLTFLoader, BufferGeometryUtils, RoundedBoxGeometry thuộc bản r160 theo giấy phép trong public/vendor/three/LICENSE. Các đường import đã được sửa thành tương đối để tải cùng nguồn.
