# V4 – AI Reading & Practice Links

## Security release (staging first)

The security release introduces server-enforced request budgets, signed guest credentials, one-time staff invitations, HttpOnly sessions, and version-checked workspace/result writes. Apply `security_migration.sql` to a separate staging Supabase project after the existing migrations. Use separate credentials and synthetic accounts. Run `npm run check` and `npm test`, then verify actual PostgreSQL RPCs and browser login, signup, logout, teacher/admin invitations, all live rooms, Study Mode, uploads and result/history views.

Before production: verify an existing Admin account can sign in with email/password, back up the database and Auth configuration, test restore on staging, review existing rooms and game ownership, and schedule the cutover outside live classes. The legacy shared teacher login is retired; new staff use a single-use 24-hour invite created from Admin Dashboard. Existing shared games remain shared; new authored games have owners. Word Hunter historical attempts without an attributable teacher remain available to Admin and the student's own history. Review these legacy attempts before assigning them to teachers. Existing guest rooms should close before cutover because the new guest credential is required. New personal links expire after seven days. Browser sessions use a secure cookie; earlier bearer sessions are migrated when possible, otherwise users sign in again.

The database migration is additive and leaves existing content/results intact. Keep the prior Worker deployment for rollback. Enable required GitHub checks, verify Cloudflare security headers, and confirm Supabase backup retention and alerting in the actual account. Multi-factor authentication, class/organization membership, subscription entitlements and complete privacy/retention workflows require separate implementation and configuration; no payment provider is currently connected.

**Hướng dẫn hiện tại: Cloudflare Workers.** Để thử ngay, mở `Word_Hunter_V4_Demo.html` (bản giáo viên, không gửi cho học sinh). V3 Blue Arcade, Lexend và 72 câu có sẵn vẫn được giữ nguyên.

## Triển khai bản online lên Cloudflare Workers

Repository này giữ Supabase làm database và OpenAI làm AI. Worker phục vụ giao diện tĩnh từ `public/` và chuyển API `/api` tới backend trong `shared/api.cjs`; dữ liệu trong Supabase không cần chuyển.

1. Trong Cloudflare, tạo ứng dụng từ GitHub và chọn repository `nhocnam2002-blip/minh-tran-word-hunter`.
2. Đặt **Path** là `Minh_Tran_Word_Hunter_V4`, để **Build command** trống và dùng **Deploy command** `npx wrangler deploy`. Wrangler đọc `wrangler.toml`, Worker `worker.js` và Static Assets trong `public/`.
3. Với project đang chạy, chạy thêm `auth_migration.sql` trong Supabase SQL Editor; để bật role admin trên bảng session, chạy thêm `admin_migration.sql`. `schema.sql` bao gồm role admin cho project mới. Sau khi deploy, vào **Worker → Settings → Variables and Secrets** và thêm các biến bí mật cho Production (thêm cho Preview nếu muốn thử trên bản preview):

| Biến | Giá trị |
|---|---|
| `SUPABASE_URL` | Project URL hiện có trong Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key của project Supabase, chỉ lưu dạng secret |
| `TEACHER_KEY` | Mã riêng để đăng ký tài khoản teacher; không gửi cho học sinh |
| `ADMIN_SETUP_CODE` | Mã riêng để đăng ký tài khoản admin; chỉ người quản trị biết |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên bí mật ít nhất 32 ký tự |
| `OPENAI_API_KEY` | Secret API key từ OpenAI Platform |
| `OPENAI_MODEL` | Tùy chọn; mặc định `gpt-6.2-sol` |

4. Lưu secrets rồi deploy lại. Mở địa chỉ `*.workers.dev`, chọn **Create account** để tạo tài khoản teacher bằng `TEACHER_KEY`. Học sinh tự tạo tài khoản Student bằng email và mật khẩu. Admin đăng ký bằng `ADMIN_SETUP_CODE`; dashboard hiển thị số tài khoản theo role, email đăng ký và biểu đồ tăng trưởng 12 tháng. Dữ liệu game, lượt chơi và kết quả tiếp tục dùng chung Supabase hiện tại.
   Nếu Supabase Auth yêu cầu xác minh email, người dùng cần mở email xác minh trước khi đăng nhập. Mật khẩu được Supabase Auth quản lý; ứng dụng không lưu mật khẩu.
5. Sau khi kiểm tra, gửi học sinh link mới trên `workers.dev`; học sinh đăng nhập tài khoản Student để mở thư viện hoạt động đã xuất bản và link bài. Link `netlify.app` cũ vẫn thuộc site Netlify cũ.

Không đưa secrets vào `public/`, frontend, Git hoặc file `.dev.vars.example`. Khi chạy local bằng Wrangler, copy file mẫu thành `.dev.vars` và chỉ lưu thật trên máy cá nhân. Nếu đổi `TEACHER_KEY` hoặc `SESSION_SECRET`, tài khoản/phiên đăng nhập cũ cần đăng nhập lại.

**Lưu ý:** Cloudflare Workers Free có hạn mức Functions riêng; các lời gọi API của game như tiến độ và phòng chơi cũng dùng lượt đó. Lượt gọi OpenAI vẫn bị tính phí riêng theo token.

> Hướng dẫn Netlify bên dưới chỉ dành cho site Netlify cũ hoặc quay lui; bản chuyển đổi mới dùng Cloudflare Workers.

## Dùng ngay trên máy (không có API)
1. Teacher Studio → Customized → paste bài đọc và đặt Reading title.
2. Question type → Synonyms only / Antonyms only / Paraphrased sentences only / All available questions; thiết lập số lượng, độ khó.
3. Generate with AI → nếu chưa có API, cửa sổ Copy AI prompt / import JSON xuất hiện. Copy prompt sang ChatGPT, nhận JSON, paste vào ô import rồi bấm Import into review.
4. Kiểm tra nội dung; Preview hoặc Save draft. Bản offline không có link công khai.

## Link thật và AI trực tiếp (sau khi cấu hình)
- Dùng repository chứa `public/`, `worker.js`, `shared/`, `wrangler.toml` và `package.json`, không deploy chỉ file HTML. Sau khi có Supabase và Cloudflare Workers, đăng nhập bằng tài khoản email; teacher sign-up yêu cầu mã riêng `TEACHER_KEY`.
- Đặt `OPENAI_API_KEY` dưới dạng secret trong Cloudflare Workers → Settings → Variables and Secrets; model mặc định là GPT-6.2 Sol. Có thể đặt `OPENAI_MODEL` để đổi model. Không đưa API key vào frontend. ChatGPT Plus không bao gồm phí API.
- Customized → Generate with AI → câu hỏi được tạo từ bài đọc; kiểm tra đáp án, nguồn, bẫy và sửa trước khi xuất bản. AI không bảo đảm đúng ngữ nghĩa tuyệt đối.
- Create student link → lưu, publish, kiểm tra game tồn tại trên backend, chọn chế độ mở sảnh, Copy student link. Link có thể mở từ thiết bị khác sau khi deploy đúng.
- Game chứa nhiều dạng: bật Let students choose practice type để học sinh chọn từng loại ở lobby; chỉ hiện các dạng có câu hỏi. Link chọn sẵn dạng nhưng học sinh có thể đổi. Muốn giao bắt buộc chỉ synonyms hoặc paraphrase, chọn Question type tương ứng trước khi publish; câu hỏi ngoài loại đã chọn không được xuất bản. Tắt Let students choose practice type để buộc chơi đủ các dạng trong game mixed.
- Mỗi lượt chơi lọc câu hỏi ở server trước khi gửi cho học sinh, không gửi đáp án trước khi cần. Kết quả lưu trong Supabase.
- Giữ nguyên site, các environment variables, schema và storage keys khi nâng cấp V3 lên V4. Không chạy lại demo seed để ghi đè dữ liệu online. Backup JSON trước khi nâng cấp.

## Kiểm thử V4
`npm run check` kiểm tra cú pháp; `node tests/backend-smoke.js` kiểm thử auth, publish, redaction, mode filtering, locked assignment, AI JSON validation với Supabase và AI giả lập. Giao diện đã được thử trong Chromium bằng HTML nội dung trực tiếp vì môi trường chặn navigation file/URL. Chưa kiểm thử dịch vụ thực tế.

---
## V3 – Blue Arcade refresh

Visual update only: multicolor answer tiles, HUD, reward buttons, and teacher action buttons. Color is independent of answer correctness. Existing V2 storage keys, handbook, and backend are unchanged.

# MINH TRAN — WORD HUNTER · V2

Ứng dụng giáo dục tương tác: Synonym Hunter, Antonym Hunter, Paraphrase Hunter và Mixed Hunt.

## 1. Chơi thử ngay (không cần tài khoản)

Giải nén ZIP. Mở `Word_Hunter_V4_Demo.html` bằng Chrome hoặc Edge (bản độc lập có đầy đủ handbook). `public/index.html` khi mở offline chỉ có 12 câu demo vì handbook được giữ server-side ở bản online. Bấm **Play demo** hoặc Teacher Studio → chọn Basic generation → Generate game. Bản HTML có 12 câu demo + 60 câu mới từ handbook (24 synonym, 24 antonym, 12 paraphrase), 72 câu tổng cộng. Chọn số lượng tối đa tương ứng số câu có sẵn; có thể thêm câu thủ công.

Bản demo lưu dữ liệu vào trình duyệt nếu trình duyệt cho phép localStorage. Không dùng bản demo để bảo mật đáp án, thu kết quả từ các máy khác hoặc gửi link online. Bản HTML độc lập đi kèm ZIP cũng là chế độ demo; chỉ dùng để thử giao diện.

## 2. Triển khai online thực tế

Kiến trúc: JavaScript/CSS thuần (không cần build frontend), Netlify Functions (Node.js), Supabase PostgreSQL, tùy chọn OpenAI API. Đây là một workspace dành cho một giáo viên/chủ sở hữu. Không phải hệ thống multi-tenant.

### Bước 1 — Tạo Supabase

1. Đăng nhập https://supabase.com/dashboard và tạo project.
2. Vào SQL Editor, tạo query mới. Mở `schema.sql` bằng trình soạn thảo, copy toàn bộ và chạy.
3. Trong phần cấu hình API của project, copy Project URL và service-role key (khóa server-only có quyền truy cập dữ liệu). Không gửi khóa cho học sinh, không dán vào JavaScript frontend hoặc commit lên GitHub.
4. Bảng `wh_workspace` lưu Knowledge Bank và game; `wh_sessions` lưu lượt chơi; `wh_results` lưu kết quả; `wh_invites` lưu mã link cá nhân hóa. RLS được bật, không cấp quyền truy cập công khai. Backend dùng service-role key.

### Bước 2 — Đưa source code lên GitHub

Tạo repository mới (nên đặt private), upload các file/thư mục bên trong `word-hunter` sao cho `netlify.toml`, `package.json`, `schema.sql`, `public/` và `netlify/` ở thư mục gốc của repository. Không upload .env thật. File `.env.example` chỉ là mẫu.

### Bước 3 — Kết nối Netlify

1. Đăng nhập https://app.netlify.com/.
2. Chọn tạo project/site từ Git repository, kết nối GitHub và chọn repository ở bước 2.
3. Netlify đọc `netlify.toml`: publish directory là `public`, functions directory là `netlify/functions`. Không cần build command. Nếu giao diện hỏi build command thì để trống.
4. Trong Site/Project configuration → Environment variables, đặt các biến dưới đây với scope cho Functions (hoặc All scopes nếu giao diện yêu cầu):

| Biến | Giá trị |
|---|---|
| SUPABASE_URL | URL project Supabase |
| SUPABASE_SERVICE_ROLE_KEY | Server-only service-role key |
| TEACHER_KEY | Mã riêng để đăng ký tài khoản teacher; không gửi cho học sinh |
| SESSION_SECRET | Chuỗi ngẫu nhiên bí mật khác với teacher key, ít nhất 32 ký tự |
| OPENAI_API_KEY | API key OpenAI, tùy chọn |
| OPENAI_MODEL | ID model muốn dùng; mặc định `gpt-6.2-sol` |

Tạo secret bằng password manager, hoặc nếu đã cài Node.js chạy `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Không dùng chung mật khẩu cho teacher key và session secret.

5. Deploy lại site sau khi lưu biến môi trường. Chạy `auth_migration.sql` trong Supabase SQL Editor cho project hiện có. Mở domain và chọn **Create account** để lập tài khoản teacher bằng `TEACHER_KEY`; học sinh tạo tài khoản Student. Session hết hạn sau 30 ngày; **Remember this device** lưu token, không lưu mật khẩu. Đăng xuất ở thanh bên.
6. Chọn Teacher Studio → Create student link hoặc Game Library → Student link / Publish & create link. Sau khi xuất bản thành công, hộp thoại hiển thị URL và nút Copy student link. Mở link trong cửa sổ ẩn danh hoặc máy khác để kiểm tra. Giáo viên có thể chọn Personal link, nhập tên hiển thị, gửi link có mã riêng thay cho tên trong URL. Link cá nhân là bearer link; chỉ chia sẻ cho người nhận.

**Lưu ý:** Không chỉ kéo thả thư mục `public` lên Netlify Drop nếu muốn chạy backend. Cần triển khai cả Functions bằng Git hoặc Netlify CLI. Nếu chỉ deploy frontend, app chạy local demo, không đồng bộ online.

### Bước 4 — Cấu hình AI

1. Tạo API key tại https://platform.openai.com/api-keys; tài khoản API có thể cần thiết lập thanh toán, độc lập với thuê bao ChatGPT.
2. Điền OPENAI_API_KEY vào biến môi trường Netlify; model mặc định là `gpt-6.2-sol`. Chỉ cần đặt OPENAI_MODEL nếu muốn ghi đè model mặc định. Deploy lại.
3. Khi thanh bên hiển thị AI connected, vào Teacher Studio → Customized → dán bài đọc → Analyze text. AI tạo câu hỏi từ văn bản; giáo viên kiểm tra lại tất cả trước khi publish. Có thể dùng AI extract trong Knowledge Bank để đưa câu hỏi mới vào kho. Mỗi lượt gọi ghi model và số token vào function logs của hosting; OpenAI Platform → Analytics → Spend hiển thị chi phí API.
4. Nếu AI trả về ít hơn số câu yêu cầu, đó có thể là do nội dung thiếu hoặc bộ lọc phát hiện câu không có trong nguồn. Thử ít câu, đoạn ngắn hơn, hoặc tạo thủ công. Giới hạn tổng văn bản mỗi request là 90.000 ký tự; nên chia tài liệu dài thành đoạn nhỏ để giảm chi phí và thời gian chạy Functions.

## 3. Hướng dẫn giáo viên

- Knowledge Bank: nhập tên, chủ đề, level; dán text hoặc upload nhiều file. PDF (có lớp text), DOCX, XLS/XLSX, CSV, TXT được trích xuất trong trình duyệt. PDF/DOCX/XLS cần tải thư viện parser từ CDN; PDF scan cần OCR trước, Word .doc cũ cần chuyển thành .docx. App lưu văn bản đã trích xuất, không lưu binary gốc.
- Basic: chọn nguồn và số lượng, Generate game. Nếu đủ câu trong kho, dùng lại các câu này. Nếu thiếu và có AI, sinh câu từ nguồn đã chọn. Không có AI: dùng câu đã biên soạn và Add manually.
- Customized: nhập tiêu đề, dán bài đọc, chọn đoạn trong textarea và bấm Highlight selected text; Analyze text. Các đoạn chọn được giữ trong danh sách highlight để AI ưu tiên. Không có AI thì có thể dùng Add manually.
- Review questions: đánh dấu các câu cần giữ; Edit để sửa target, options, correct, trap, giải thích, hint, ví dụ và tiếng Việt. Multiple correct answers chỉ bật nếu giáo viên chủ động muốn nhiều đáp án đúng. Preview không ghi kết quả học sinh.
- Save draft / Save & publish: lưu game. Library cho phép đổi tên, folder, duplicate, pin, unpublish, xóa, copy link, QR. QR dùng CDN. Game đã lưu và kho câu hỏi được tự lưu khi chỉnh sửa các mục đã lưu; bản đang soạn ở Studio cần Save draft trước khi đóng trang.
- Analytics: xem lượt chơi, điểm, accuracy, first-attempt accuracy, số lần chọn, thời gian, trap types, câu sai nhiều; Review từng lượt, Create retry để tạo game từ lỗi của học sinh; Export CSV mở được bằng Excel.
- Backup JSON: tải dữ liệu workspace về để lưu dự phòng (không bao gồm kết quả học sinh, hãy export CSV riêng). Không có chức năng restore tự động ở phiên bản này.

## 4. Hướng dẫn học sinh

Mở link game → nhập tên → Floating hoặc Static → chọn tốc độ, âm thanh, mascot → Start hunting. Với Floating, đáp án di chuyển và dừng khi hover/focus/chạm. Có thể chuyển Static trong lúc chơi. Sai không lộ đáp án trước khi hết lượt. Sau lần sai thứ hai có gợi ý, lần thứ ba có thể loại bẫy nếu giáo viên bật. Vật phẩm mở theo mốc 3, 6, 9 câu giải đúng. Cuối game xem lại đúng/sai, giải thích, star, replay mistake và tải CSV. Personal best và star được lưu trên trình duyệt hiện tại.

## 5. Cập nhật website

Sửa source code trong GitHub hoặc tải repo về, thay file cần sửa và commit/push. Cloudflare Pages tự deploy lại nếu đã bật continuous deployment. Không cần tạo project Supabase mới mỗi lần update. Trước khi thay đổi schema, sao lưu dữ liệu. Không xóa bảng nếu muốn giữ game và kết quả.

## 6. Kiểm thử và giới hạn

- `npm run check`: kiểm tra cú pháp JS frontend/backend.
- `node tests/backend-smoke.js`: kiểm thử chức năng API với Supabase giả lập (không dùng khóa thật), gồm teacher auth, publish, ẩn đáp án, invite, chấm bài và lưu kết quả.
- Đã kiểm thử tương tác trình duyệt bằng Chromium với DOM và lưu trữ giả lập do môi trường chặn điều hướng URL: tạo game, lưu/publish, chơi, trả lời sai/đúng, review, replay, lưu nguồn. Không có lỗi JavaScript trong luồng kiểm thử.
- Chưa chạy trên Netlify/Supabase thật và chưa gọi AI API thật. Chưa kiểm thử trực tiếp các CDN parser hoặc QR trong môi trường mạng thật. Cần kiểm tra end-to-end sau khi cấu hình.
- Chưa có tài khoản riêng cho nhiều giáo viên, phục hồi mật khẩu, rate limiting chuyên biệt, xóa kết quả hàng loạt hoặc đồng bộ star giữa thiết bị. Trước khi dùng quy mô lớn, bổ sung rate limiting, chính sách lưu/xóa dữ liệu học sinh, backup và phân quyền phù hợp. Hạn chế chia sẻ link và không sử dụng dữ liệu nhạy cảm. Không gửi tài liệu mật lên AI nếu chưa có quyền.
- Độ khó và level là tham số cho AI, không phải bộ phân loại CEFR đã được thẩm định. Câu mẫu chỉ để thử; cần giáo viên kiểm duyệt nội dung.
- Website có thể phát sinh chi phí Netlify, Supabase và API tùy lưu lượng/gói. Không có dịch vụ nào được đăng ký hay thanh toán tự động bởi bản code.

## 7. Cập nhật V2

- Màu chủ đạo xanh dương; Lexend được dùng cho toàn bộ giao diện và tải từ Google Fonts khi có mạng (nếu không sẽ dùng font hệ thống). Màu xanh lá và đỏ chỉ dùng để phân biệt đúng/sai.
- Handbook mặc định: trích toàn bộ văn bản và 44 bảng của tài liệu người dùng cung cấp; lưu dưới dạng text 40.403 ký tự. Bao gồm 280 cặp tương đương theo ngữ cảnh, 75 bẫy, 60 cặp tương phản, 20 structural rewrites cùng phần Listening và bài tập. Handbook là tài liệu tổng hợp tự biên soạn, không phải bản trích toàn bộ Cambridge 10–21.
- 60 câu chơi ngay sử dụng đáp án lấy từ handbook, ngữ cảnh và distractors mới soạn. Cần giáo viên kiểm duyệt trước khi publish. Các mục còn lại có trong nguồn để AI khai thác sau khi cấu hình. Không phải tất cả 415 mục đã được chuyển thành câu hỏi.
- Bản online chỉ cấp handbook cho giáo viên đã đăng nhập qua API; nguồn mặc định nằm trong `shared/handbook.json`, không đặt trong thư mục `public`. Tự nạp một lần khi đăng nhập vào workspace mới hoặc cũ chưa có phiên bản handbook-v1, không ghi đè game hay nguồn cũ. Bản HTML demo chứa kho và đáp án để chạy offline nên chỉ gửi cho giáo viên.
- Create student link tự lưu và publish game trước khi hiển thị hộp thoại chia sẻ. Chế độ local chỉ cho preview, không tạo link giả. Học sinh đăng nhập bằng tài khoản Student để dùng Exam Library; Live Room có thể tham gia bằng link phòng mà không cần tài khoản. API chặn truy cập teacher/admin theo role. Role được ghi vào Supabase Auth `app_metadata` ở server; không tin role do client tự gửi. Project hiện có cần chạy `auth_migration.sql` và `admin_migration.sql` trước khi tạo tài khoản admin.
- V2 đã kiểm thử cú pháp, API với DB giả lập, nạp nguồn một lần, tạo game từ handbook, publish local, preview và chơi/review. Không kiểm thử được truy cập domain thực tế do môi trường chặn điều hướng URL. Font tải từ mạng và luồng online thực tế cần kiểm tra sau deploy.
