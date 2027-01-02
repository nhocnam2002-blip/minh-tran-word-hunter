# Reasy · Bàn giao cho Codex Cloud

Reasy là ứng dụng luyện đọc tiếng Anh cho học sinh, giáo viên và quản trị viên. Nhánh chính là `main`. Mốc đối chiếu cho tài liệu này là [PR #143](https://github.com/nhocnam2002-blip/minh-tran-word-hunter/pull/143). Khi bắt đầu việc mới, kiểm tra mã nguồn hiện tại và yêu cầu mới nhất của chủ dự án.

## Khởi động trong Reasy Cloud

Chọn repo `nhocnam2002-blip/minh-tran-word-hunter`, nhánh `main`. Dùng Node.js 22 như [GitHub Actions](.github/workflows/reasy-checks.yml). Thư mục ứng dụng nằm dưới gốc repo một cấp. Từ gốc repo, chạy các lệnh sau trong cùng một shell.

```sh
git status --short --branch
git log -1 --oneline
cd Minh_Tran_Word_Hunter_V4
node --version
npm run check
npm test
```

Hai lệnh npm dùng Node và dữ liệu kiểm thử trong repo. Bộ kiểm thử mặc định chạy độc lập với tài khoản và cơ sở dữ liệu thật. Các bài kiểm thử trình duyệt riêng như `tests/celebrations-browser.cjs` cần Playwright và Chromium. Đặt `CHROMIUM_PATH` theo máy chạy nếu cần.

Các đường dẫn dưới đây tính từ thư mục ứng dụng.

## Bản đồ mã nguồn

| Khu vực | Tệp cần xem |
| --- | --- |
| Giao diện và điều hướng | `public/index.html`, `public/app.js`, `public/core/`, `public/controllers/`, `public/style.css` |
| Máy chủ | `worker.js`, `wrangler.toml`, `netlify/functions/api.js` và `shared/api.cjs`. Các yêu cầu gửi POST tới API với trường `action`. |
| Đăng nhập, quyền, phiên | `shared/auth.cjs`, `shared/mfa.cjs`, `shared/security.cjs`, `public/core/session.js` |
| Word Hunter, Scanning Zone, Critical Strike, Decoding Lab | `public/word-hunter/`, `shared/api.cjs`, `shared/scanning-zone.cjs`, `shared/decision.cjs`, `shared/decoding-lab.cjs` |
| Reading Studio và Escape Room | `shared/reading.cjs`, `shared/reading-rules.cjs`, `shared/passage-store.cjs`, `public/reading-covers.js` |
| Classroom, ôn tập và thi đấu | `shared/classroom.cjs`, `shared/classroom-learning.cjs`, `shared/starred-review.cjs`, `shared/battlefield.cjs` |
| Home, cấp và Pet | `shared/student-progress.cjs`, `shared/student-pet.cjs`, `shared/pet-energy.cjs`, `public/student-settings.js`, `public/student-pet.js`, `public/pet-world.mjs` |
| Admin | `shared/online-time.cjs`, `public/controllers/staff-actions.js`, `public/app.js` |

## Các quy tắc cần đối chiếu khi sửa

- Học sinh được chọn Classic hoặc Adventure và lưu lựa chọn. Giáo viên dùng Classic. Admin có thể xem trước Adventure. Mã bản đồ nằm trong `reasy-adventure/` và `public/reasy-world/`. Khi sửa bản đồ, kiểm tra đường quay về Home và các đường vào bài học trực tiếp.
- Decoding Lab → Learning Room → Word mở Knowledge trước. Word Classification và Word Family chỉ thử nghiệm với Admin và tài khoản mẫu. Hiện danh sách bài trước, bấm vào mới mở chi tiết. Hai game chiếm vùng trang trong tab trình duyệt. Crack the Vault dùng 117 họ từ luân phiên từ kho 300 họ từ trong `public/word-family-lesson.js`, lưu các dấu ôn tập và tiến độ riêng theo tài khoản trong `shared/word-vault.cjs`. Đồng hồ 5 phút bắt đầu khi lật thẻ và dừng lúc xem hồ sơ đã ghép. Word Classification dùng 200 thẻ P1–P5 từ ba bài Orange 20 Passage 3 trong `shared/word-evidence.json`. Giữ khóa M01–M05 cho các ván cũ đang chơi. Giữ tiến độ từng tài khoản qua mỗi thẻ, mở nhiệm vụ kế khi hoàn thành và giữ thành tích tốt nhất khi chơi lại.
- Chỉ Admin được sửa hoặc khôi phục lý thuyết trong Knowledge Library và Decoding Lab. Bản sửa lưu riêng trong wh_workspace theo kho sách và mã bài, hoặc theo mục Word và Phrase. Dùng knowledgeEdits với phiên bản hiện tại, không ghi vào dữ liệu chấm điểm. Khi đổi thứ tự các mục Word, giữ mã ổn định để bản sửa cũ vẫn áp dụng đúng bài. Bộ định dạng public/knowledge-format.js dùng chung cho máy chủ và trình duyệt, không chấp nhận HTML tuỳ ý.
- Learning Room → Phrase mặc định mở Knowledge. Noun Phrase gồm 10 bài trong public/phrase-lesson.js. Game The Mastermind Files chỉ dành cho Admin và học sinh mẫu. Giữ bài khởi động Suspect Identification sau The Escape. Trong shared/phrase-game.cjs, mỗi game có 45 câu, sai lần thứ 6 mới phải chơi lại riêng game đó. Hoàn tất Spot mới mở Unmask. Lưu tiến độ theo tài khoản ở word-phrase-, không thêm EXP. Chỉ gửi lời giải sau khi làm đúng và mở một chữ sau mỗi 5 câu dịch. Giữ mã câu Starred Zone theo thứ tự trong shared/phrase-bank.json.
- Commonly Confused Words 1.1.2 dùng 50 hồ sơ trong `public/confused-lesson.js`. The Escape dùng `shared/word-escape.cjs` và ngân hàng riêng `shared/word-escape.json`. Mỗi câu đúng chỉ nhận 100 XP một lần. Đạt 05 hoặc 05B đều mở Phrase, chỉ tính một màn cuối. Tách thống kê ôn khỏi lần trả lời đầu tiên và giữ quyền thử nghiệm Admin cùng tài khoản mẫu.
- Reading Studio ghép Full Test từ ba passage đã xuất bản cùng bộ và số đề. Giữ số câu thực tế. Exam dùng 60 phút với ba mốc hướng dẫn, cho phép xem lại. Strategy kiểm tra tổng phút và khóa tùy chọn. Khi đã điền đủ passage hiện tại và sang passage kế tiếp, chốt khi có câu trả lời đầu tiên hoặc ở lại quá một phút. Time Rollover mặc định chuyển toàn bộ thời gian dư sang passage kế tiếp và giữ nguyên giờ kết thúc toàn bài. Máy chủ quyết định thời hạn, khóa và điểm.
- Kho Reading dùng chung cho Studio và Escape. Khi nhập đề, rà trùng theo VOL, Test, Passage và nội dung. Kiểm tra ảnh bìa, hình câu hỏi, đáp án và lời giải tiếng Việt dễ hiểu. Thử chấm bài ở cả hai chế độ. Dữ liệu đã xuất bản có thể nằm trong Supabase, nên cần kiểm tra riêng trạng thái xuất bản.
- Cấp tính từ lịch sử EXP. Cấp 1 bắt đầu ở 0, cấp 5 ở 180, cấp 130 ở 224.480. Bảng xếp hạng ưu tiên cấp rồi tổng EXP và loại tài khoản mẫu. Battlefield yêu cầu EXP dương với học sinh thường.
- Biểu cảm 3D theo năng lượng của từng bé gồm 76–100 tràn đầy sức sống, 51–75 thư thái, 26–50 mệt mỏi, 1–25 uể oải và 0 đói bụng. Các ngưỡng này chỉ điều khiển giao diện và chuyển động. Giữ riêng các ngưỡng thưởng EXP.
- Mèo được tặng ở cấp cao nhất từng đạt 5, 50 và 80. Mỗi bé có 0–100 năng lượng. Mỗi 6 giờ tính EXP trước khi giảm 25 năng lượng. Các mức trên 80, 60–80, 40–59 và dưới 40 lần lượt cho 5, 3, 1 và 0 EXP. Tính cả thời gian offline. Khi đổi logic, kiểm tra cho ăn đồng thời, tải lại và thứ tự cộng EXP với trận thua.
- Dashboard chỉ dành cho Admin. Xóa đăng nhập học sinh hoặc giáo viên cần xác nhận email và kiểm tra lại quyền phía máy chủ. Lịch sử học tập và thời gian online vẫn được lưu. Mỗi phút hiển thị Reasy được tính một lần trên mỗi tài khoản theo ngày Việt Nam.
- Quyền và việc chấm điểm phải được kiểm tra ở máy chủ. Dùng tài khoản giả lập cho thao tác xóa. Giữ khóa dịch vụ, email thật, mã xác thực và cookie ngoài Git. Chỉ cấu hình bí mật trong môi trường chạy khi tác vụ thực sự cần.

## Kiểm tra và chuyển giao

1. Xem diff, chạy `git diff --check` cùng hai lệnh npm ở trên. Khi thêm hành động giao diện, kiểm tra cả danh sách đăng ký trong `tests/router-controllers.cjs`. Khi đổi JS hoặc CSS, kiểm tra phiên bản URL trong `public/index.html` và bộ nạp liên quan.
2. Thử luồng người dùng bị ảnh hưởng trên máy tính và điện thoại. Ghi rõ phần dùng dữ liệu mô phỏng, phần đã kiểm tra trên Reasy và các bước còn vướng.
3. Với thay đổi mã nguồn, ưu tiên nhánh riêng và pull request. Kiểm tra GitHub Actions và bản xem trước. Khi có yêu cầu triển khai, xác nhận bản dựng Cloudflare Workers của commit trên `main` thành công rồi kiểm tra [Reasy](https://minh-tran-word-hunter.minh-ielts-live.workers.dev/).
4. Tác vụ cloud cần tệp đã có trong repo hoặc được đính kèm trực tiếp. Ghi lại quyết định mới vào tài liệu này khi quy tắc dự án thay đổi.

## Quy trình bắt buộc cho mỗi bản phát hành Reasy

Trong Learning Room → Word → Game, ảnh bìa dùng `public/undercover-agent.webp`. Cả ba game lưu câu đã làm qua `shared/decoder-stars.cjs`. Dùng chung kho Starred Zone với mã chế độ `decoder`. Học sinh ôn theo lịch ở Starred Zone, Admin xem các câu của mình qua nút trên bìa. Dấu ôn họ từ trong Crack the Vault vẫn độc lập. Giữ quyền thử nghiệm cho Admin và học sinh mẫu.

Từ Minh_Tran_Word_Hunter_V4, chạy npm ci và npm run verify. Linux dùng Chromium trong lockfile. Máy khác đặt CHROMIUM_PATH hoặc cài trình duyệt của Playwright. Dùng Node 22. Khi sửa lỗi, thêm kiểm thử tái hiện lỗi trước khi sửa. Giữ đủ các lớp ESLint no-undef, cú pháp, unit, integration, regression và E2E. Không bỏ qua bài lỗi hoặc dùng tài khoản thật cho E2E. Dữ liệu Decoding Lab riêng chỉ được kiểm tra khi có kho học liệu được cấp quyền.

Dùng PR vào main và đợi checks cùng Workers Builds thành công trên bản mới nhất. Sau khi công việc được phép phát hành hoàn tất, merge để Cloudflare tự triển khai. Với nội dung chủ dự án còn yêu cầu duyệt, chờ duyệt trước. Theo dõi production-smoke trên đúng commit main. Nếu lỗi, báo rõ bước lỗi và xử lý trước lần phát hành tiếp theo. Không tuyên bố đã xác minh website khi chỉ có bản dựng thành công.
