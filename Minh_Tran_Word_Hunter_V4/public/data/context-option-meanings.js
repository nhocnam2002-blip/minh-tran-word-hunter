'use strict';

// Word Hunter learning content. Keep existing text and keys; no application logic here.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhContextOptionMeanings = factory();
})(typeof window === 'object' ? window : null, () => {
const builtInOptionMeanings = {
  "The chart shows a sharp decline in sales.": {
    "a dramatic fall": "một đợt giảm mạnh",
    "a marginal reduction": "mức giảm nhẹ",
    "a dramatic rise": "một đợt tăng mạnh",
    "a stable trend": "xu hướng ổn định"
  },
  "The difference was negligible.": {
    "too small to be significant": "quá nhỏ để đáng kể",
    "substantial": "đáng kể",
    "temporary": "tạm thời",
    "unexpected": "bất ngờ"
  },
  "The measures aim to mitigate flood damage.": {
    "lessen": "làm giảm nhẹ",
    "make worse": "làm trầm trọng hơn",
    "eliminate entirely": "loại bỏ hoàn toàn",
    "predict in advance": "dự đoán trước"
  },
  "The delays stem from technical problems.": {
    "originate in": "bắt nguồn từ",
    "lead to": "dẫn đến",
    "occur alongside": "xảy ra đồng thời với",
    "prevent": "ngăn chặn"
  },
  "Researchers infer a pattern from the results.": {
    "draw a conclusion from": "rút ra kết luận từ",
    "record directly": "ghi nhận trực tiếp",
    "prove conclusively": "chứng minh dứt khoát",
    "ignore": "phớt lờ"
  },
  "Important details may be overlooked.": {
    "receive little attention": "ít được chú ý",
    "be emphasised": "được nhấn mạnh",
    "be corroborated": "được xác nhận bằng bằng chứng khác",
    "be measured precisely": "được đo chính xác"
  },
  "The programme aims to improve basic literacy.": {
    "ability to read and write": "khả năng đọc và viết",
    "ability to work with numbers": "khả năng làm việc với các con số",
    "ability to travel independently": "khả năng tự đi lại",
    "ability to perform manual tasks": "khả năng làm công việc thủ công"
  },
  "The college provides vocational training.": {
    "job-related skills training": "đào tạo kỹ năng nghề nghiệp",
    "compulsory schooling": "giáo dục bắt buộc",
    "academic research": "nghiên cứu học thuật",
    "recreational activities": "hoạt động giải trí"
  },
  "Deforestation threatens local habitats.": {
    "large-scale clearing of forests": "việc chặt phá rừng trên diện rộng",
    "planting new forests": "việc trồng rừng mới",
    "loss of topsoil": "sự mất lớp đất mặt",
    "protection of wildlife": "việc bảo vệ động vật hoang dã"
  },
  "Excessive consumption may deplete resources.": {
    "use up supplies": "dùng cạn nguồn dự trữ",
    "renew supplies": "bổ sung nguồn dự trữ",
    "monitor supplies": "theo dõi nguồn dự trữ",
    "redistribute supplies": "phân phối lại nguồn dự trữ"
  },
  "The earlier settlement appears to precede the fort.": {
    "come before": "xảy ra trước",
    "come after": "xảy ra sau",
    "occur simultaneously": "xảy ra cùng lúc",
    "replace entirely": "thay thế hoàn toàn"
  },
  "The story survived through oral tradition.": {
    "knowledge passed by word of mouth": "tri thức được truyền bằng lời nói",
    "written archives": "tài liệu lưu trữ bằng văn bản",
    "archaeological excavation": "hoạt động khai quật khảo cổ",
    "ceremonial objects": "đồ vật dùng trong nghi lễ"
  },
  "The production process is labour-intensive.": {
    "requiring much human work": "đòi hỏi nhiều lao động của con người",
    "requiring little human work": "cần ít lao động của con người",
    "generating financial gain": "tạo ra lợi nhuận",
    "using the latest advances": "sử dụng các tiến bộ mới nhất"
  },
  "Some models may be obsolete.": {
    "no longer used or useful": "không còn được sử dụng hoặc hữu ích",
    "be cutting-edge": "tiên tiến hàng đầu",
    "be profitable": "có lãi",
    "be portable": "dễ mang theo"
  },
  "The museum is adjacent to the station.": {
    "next to": "ngay cạnh",
    "far away from": "cách xa",
    "inside": "ở bên trong",
    "on the opposite side of town": "ở phía đối diện của thị trấn"
  },
  "The factory is on the outskirts.": {
    "on the outer edge of a town": "ở rìa thị trấn",
    "in the heart of town": "ở trung tâm thị trấn",
    "under the town": "bên dưới thị trấn",
    "throughout the town": "khắp thị trấn"
  },
  "Experts advocate stricter standards.": {
    "support": "ủng hộ",
    "oppose": "phản đối",
    "enforce": "thực thi",
    "ignore": "phớt lờ"
  },
  "Some residents may be reluctant to move.": {
    "be hesitant": "do dự",
    "be enthusiastic": "hào hứng",
    "be legally prohibited": "bị pháp luật cấm",
    "be unaware": "không hay biết"
  },
  "Initially, the method was expensive.": {
    "at the outset": "lúc ban đầu",
    "eventually": "cuối cùng",
    "simultaneously": "đồng thời",
    "repeatedly": "lặp đi lặp lại"
  },
  "The event may be postponed.": {
    "be put off": "bị hoãn lại",
    "be brought forward": "được dời lên sớm hơn",
    "be cancelled permanently": "bị hủy hẳn",
    "be held as planned": "được tổ chức theo kế hoạch"
  },
  "Damaged parts should be discarded.": {
    "be thrown away": "bị vứt bỏ",
    "be retained": "được giữ lại",
    "be calibrated": "được hiệu chuẩn",
    "be assembled": "được lắp ráp"
  },
  "The instruments must be calibrated.": {
    "be adjusted for accuracy": "được điều chỉnh để đo chính xác",
    "be thrown away": "bị vứt bỏ",
    "be transported": "được vận chuyển",
    "be refilled": "được đổ đầy lại"
  },
  "A sedentary lifestyle may affect health.": {
    "involving little physical activity": "ít hoạt động thể chất",
    "involving vigorous exercise": "có tập luyện cường độ cao",
    "involving insufficient sleep": "ngủ không đủ",
    "involving a restricted diet": "có chế độ ăn hạn chế"
  },
  "The patient has a chronic condition.": {
    "long-lasting": "kéo dài",
    "short-lived": "ngắn ngủi",
    "hereditary": "di truyền",
    "contagious": "lây nhiễm"
  },
  "The firm plans to expand its operations.": {
    "contract": "thu hẹp",
    "extend": "mở rộng",
    "enlarge": "làm lớn hơn",
    "maintain": "duy trì"
  },
  "The vehicle began to accelerate.": {
    "decelerate": "giảm tốc",
    "speed up": "tăng tốc",
    "maintain speed": "giữ nguyên tốc độ",
    "change direction": "đổi hướng"
  },
  "Food was abundant in the area.": {
    "scarce": "khan hiếm",
    "plentiful": "dồi dào",
    "affordable": "có giá phải chăng",
    "nutritious": "bổ dưỡng"
  },
  "The maximum capacity is 100 people.": {
    "minimum": "mức tối thiểu",
    "highest": "mức cao nhất",
    "average": "mức trung bình",
    "estimated": "ước tính"
  },
  "The region had a surplus of grain.": {
    "shortage": "sự thiếu hụt",
    "excess": "phần dư thừa",
    "reserve": "nguồn dự trữ",
    "distribution": "sự phân phối"
  },
  "A substantial amount of money was spent.": {
    "negligible": "không đáng kể",
    "considerable": "đáng kể",
    "sufficient": "đủ",
    "annual": "hằng năm"
  },
  "The course is compulsory.": {
    "optional": "tùy chọn",
    "mandatory": "bắt buộc",
    "necessary": "cần thiết",
    "regular": "định kỳ"
  },
  "The rules prohibit smoking.": {
    "permit": "cho phép",
    "ban": "cấm",
    "restrict": "hạn chế",
    "monitor": "giám sát"
  },
  "The company will retain the records.": {
    "discard": "loại bỏ",
    "preserve": "bảo tồn",
    "store": "lưu trữ",
    "review": "xem xét lại"
  },
  "The list will include local species.": {
    "exclude": "loại trừ",
    "contain": "chứa",
    "comprise": "bao gồm",
    "classify": "phân loại"
  },
  "Many residents support the proposal.": {
    "oppose": "phản đối",
    "endorse": "tán thành",
    "approve": "chấp thuận",
    "discuss": "thảo luận"
  },
  "The change was beneficial to residents.": {
    "detrimental": "có hại",
    "helpful": "hữu ích",
    "profitable": "có lãi",
    "temporary": "tạm thời"
  },
  "The instructions were explicit.": {
    "implicit": "ngầm hiểu",
    "clear": "rõ ràng",
    "direct": "trực tiếp",
    "lengthy": "dài dòng"
  },
  "The report aims to be objective.": {
    "subjective": "chủ quan",
    "impartial": "công bằng, không thiên vị",
    "accurate": "chính xác",
    "detailed": "chi tiết"
  },
  "The source is reliable.": {
    "unreliable": "không đáng tin",
    "trustworthy": "đáng tin cậy",
    "available": "có sẵn",
    "recent": "gần đây"
  },
  "The evidence was conclusive.": {
    "inconclusive": "chưa đủ để kết luận",
    "decisive": "có tính quyết định",
    "relevant": "có liên quan",
    "extensive": "trên diện rộng"
  },
  "The team was optimistic about the outcome.": {
    "pessimistic": "bi quan",
    "hopeful": "đầy hy vọng",
    "confident": "tự tin",
    "curious": "tò mò"
  },
  "The selection process was transparent.": {
    "opaque": "thiếu minh bạch",
    "open": "công khai",
    "clear": "rõ ràng",
    "lengthy": "dài dòng"
  },
  "The bridge is temporary.": {
    "permanent": "lâu dài",
    "brief": "ngắn ngủi",
    "provisional": "tạm thời, chưa chính thức",
    "portable": "dễ mang theo"
  },
  "The prior investigation found no evidence.": {
    "subsequent": "tiếp theo",
    "previous": "trước đó",
    "earlier": "sớm hơn",
    "ongoing": "đang diễn ra"
  },
  "The museum displays ancient objects.": {
    "modern": "hiện đại",
    "historic": "có giá trị lịch sử",
    "old": "cũ",
    "valuable": "có giá trị"
  },
  "The village is upstream of the dam.": {
    "downstream": "ở hạ lưu",
    "nearby": "ở gần",
    "onshore": "ở trên bờ",
    "inland": "ở sâu trong đất liền"
  },
  "The species is nocturnal.": {
    "diurnal": "hoạt động ban ngày",
    "active at night": "hoạt động ban đêm",
    "migratory": "di cư",
    "aquatic": "sống dưới nước"
  },
  "The species is extinct.": {
    "extant": "còn tồn tại",
    "endangered": "có nguy cơ tuyệt chủng",
    "rare": "hiếm",
    "invasive": "xâm lấn"
  },
  "The city expanded rapidly.": {
    "there was rapid expansion in the city.": "Thành phố đã mở rộng nhanh chóng.",
    "the city expanded gradually.": "Thành phố mở rộng dần dần.",
    "the city shrank rapidly.": "Thành phố thu hẹp nhanh chóng.",
    "the city is expected to expand rapidly.": "Thành phố được dự đoán sẽ mở rộng nhanh chóng."
  },
  "Scientists discovered the remains.": {
    "the remains were discovered by scientists.": "Những di tích còn sót lại được các nhà khoa học phát hiện.",
    "the remains were discovered before the scientists arrived.": "Các di tích được phát hiện trước khi các nhà khoa học đến.",
    "scientists examined remains discovered by others.": "Các nhà khoa học xem xét những di tích do người khác phát hiện.",
    "scientists failed to discover the remains.": "Các nhà khoa học không tìm thấy các di tích."
  },
  "Poor drainage caused flooding.": {
    "flooding resulted from inadequate drainage.": "Ngập lụt là do thoát nước kém.",
    "flooding caused poor drainage.": "Ngập lụt khiến hệ thống thoát nước hoạt động kém.",
    "poor drainage followed flooding.": "Việc thoát nước kém xảy ra sau trận ngập.",
    "poor drainage prevented flooding.": "Thoát nước kém đã ngăn được ngập lụt."
  },
  "The northern route is shorter than the southern one.": {
    "the southern route is longer than the northern one.": "Tuyến phía nam dài hơn tuyến phía bắc.",
    "the northern route is longer than the southern one.": "Tuyến phía bắc dài hơn tuyến phía nam.",
    "the routes are the same length.": "Hai tuyến dài bằng nhau.",
    "the northern route is the shortest of all routes.": "Tuyến phía bắc ngắn nhất trong tất cả các tuyến."
  },
  "Without regular maintenance, the system fails.": {
    "unless it is maintained regularly, the system fails.": "Nếu không được bảo trì thường xuyên, hệ thống sẽ gặp sự cố.",
    "the system fails even with regular maintenance.": "Hệ thống vẫn gặp sự cố ngay cả khi được bảo trì thường xuyên.",
    "the system never needs maintenance.": "Hệ thống không bao giờ cần bảo trì.",
    "regular maintenance is always sufficient to prevent every failure.": "Bảo trì thường xuyên luôn đủ để ngăn mọi sự cố."
  },
  "The scheme was introduced to reduce waste.": {
    "waste reduction was the aim of the scheme.": "Mục tiêu của chương trình là giảm chất thải.",
    "the scheme eliminated all waste.": "Chương trình đã loại bỏ toàn bộ chất thải.",
    "waste reduction led to the introduction of the scheme.": "Việc giảm chất thải dẫn đến sự ra đời của chương trình.",
    "the scheme was introduced to increase waste.": "Chương trình được đưa ra để tăng chất thải."
  },
  "People who live in the area opposed the change.": {
    "local residents opposed the change.": "Cư dân địa phương phản đối sự thay đổi.",
    "visitors opposed the change.": "Khách đến thăm phản đối sự thay đổi.",
    "local residents supported the change.": "Cư dân địa phương ủng hộ sự thay đổi.",
    "all local residents were legally required to oppose the change.": "Mọi cư dân địa phương đều bị pháp luật buộc phải phản đối sự thay đổi."
  },
  "The town has several historic bridges.": {
    "there are several historic bridges in the town.": "Trong thị trấn có một số cây cầu mang giá trị lịch sử.",
    "the town has only one historic bridge.": "Thị trấn chỉ có một cây cầu mang giá trị lịch sử.",
    "several modern bridges are located in the town.": "Một số cây cầu hiện đại nằm trong thị trấn.",
    "the town had historic bridges but has none now.": "Thị trấn từng có các cây cầu lịch sử nhưng hiện không còn cây nào."
  },
  "The bridge was built after the railway.": {
    "the railway predates the bridge.": "Tuyến đường sắt có trước cây cầu.",
    "the bridge predates the railway.": "Cây cầu có trước tuyến đường sắt.",
    "the railway and bridge were built at the same time.": "Tuyến đường sắt và cây cầu được xây cùng lúc.",
    "the bridge was constructed to replace the railway.": "Cây cầu được xây để thay thế tuyến đường sắt."
  },
  "The group had twice as many members as before.": {
    "membership doubled.": "Số thành viên tăng gấp đôi.",
    "the group gained two members.": "Nhóm có thêm hai thành viên.",
    "membership fell by half.": "Số thành viên giảm một nửa.",
    "the group had the same number of members as before.": "Số thành viên của nhóm vẫn bằng trước đây."
  },
  "Population growth slowed.": {
    "the population continued to grow at a lower rate.": "Dân số tiếp tục tăng nhưng với tốc độ chậm hơn.",
    "the population declined.": "Dân số giảm.",
    "population growth accelerated.": "Tốc độ tăng dân số nhanh lên.",
    "the population stopped growing completely.": "Dân số hoàn toàn ngừng tăng."
  },
  "All sites except Site B were surveyed.": {
    "site b was the only site not surveyed.": "Địa điểm B là nơi duy nhất không được khảo sát.",
    "site b was the only site surveyed.": "Địa điểm B là nơi duy nhất được khảo sát.",
    "no sites were surveyed.": "Không có địa điểm nào được khảo sát.",
    "site b and several other sites were not surveyed.": "Địa điểm B và một số địa điểm khác không được khảo sát."
  },
  "The project requires a substantial investment.": {
    "considerable": "đáng kể",
    "negligible": "không đáng kể",
    "sustainable": "bền vững",
    "moderate": "vừa phải",
    "superficial": "hời hợt",
    "sufficient": "đủ",
    "temporary": "tạm thời",
    "uncertain": "không chắc chắn"
  },
  "Fresh water is scarce in the region.": {
    "abundant": "dồi dào",
    "rare": "hiếm",
    "limited": "hạn chế",
    "valuable": "có giá trị",
    "restricted": "bị giới hạn",
    "expensive": "đắt đỏ",
    "contaminated": "bị ô nhiễm",
    "essential": "thiết yếu"
  },
  "Regular exercise may reduce the risk of developing cardiovascular diseases.": {
    "engaging in physical activity regularly could lower the likelihood of heart-related illnesses.": "Hoạt động thể chất đều đặn có thể làm giảm khả năng mắc các bệnh về tim.",
    "regular exercise completely prevents cardiovascular diseases.": "Tập thể dục thường xuyên ngăn ngừa hoàn toàn bệnh tim mạch.",
    "cardiovascular diseases reduce people’s ability to exercise regularly.": "Bệnh tim mạch làm giảm khả năng tập thể dục thường xuyên của mọi người.",
    "only intensive exercise can prevent heart-related illnesses.": "Chỉ tập thể dục cường độ cao mới có thể ngăn bệnh tim.",
    "regular exercise increases the likelihood of heart disease.": "Tập thể dục thường xuyên làm tăng khả năng mắc bệnh tim.",
    "exercise cures existing heart disease.": "Tập thể dục chữa khỏi bệnh tim hiện có."
  },
  "Air quality began to deteriorate.": {
    "worsen": "xấu đi",
    "improve": "cải thiện",
    "maintain": "duy trì",
    "determine": "xác định",
    "stabilize": "ổn định",
    "develop": "phát triển",
    "measure": "đo lường",
    "disappear": "biến mất"
  },
  "Attendance at the workshop is mandatory.": {
    "optional": "tùy chọn",
    "compulsory": "bắt buộc",
    "necessary": "cần thiết",
    "regular": "định kỳ",
    "official": "chính thức",
    "essential": "thiết yếu",
    "permanent": "lâu dài",
    "strict": "nghiêm ngặt"
  },
  "The new regulations apply only to factories built after 2010.": {
    "only factories constructed after 2010 are subject to the new rules.": "Chỉ các nhà máy được xây sau năm 2010 mới phải tuân theo quy định mới.",
    "all factories must follow the new regulations.": "Tất cả nhà máy phải tuân theo quy định mới.",
    "factories built before 2010 must follow the new rules.": "Các nhà máy xây trước năm 2010 phải tuân theo quy định mới.",
    "the regulations were introduced in 2010.": "Quy định được ban hành vào năm 2010.",
    "factories built after 2010 are exempt from the rules.": "Các nhà máy xây sau năm 2010 được miễn áp dụng quy định.",
    "the regulations apply to homes built after 2010.": "Quy định áp dụng cho nhà ở xây sau năm 2010."
  },
  "The measures aim to mitigate the effects of flooding.": {
    "alleviate": "làm dịu, giảm nhẹ",
    "intensify": "làm trầm trọng hơn",
    "eliminate": "loại bỏ",
    "predict": "dự đoán",
    "initiate": "khởi xướng",
    "monitor": "giám sát",
    "distribute": "phân phối",
    "ignore": "phớt lờ"
  },
  "The bridge is a temporary solution.": {
    "permanent": "lâu dài",
    "brief": "ngắn ngủi",
    "provisional": "tạm thời, chưa chính thức",
    "immediate": "ngay lập tức",
    "flexible": "linh hoạt",
    "portable": "dễ mang theo",
    "occasional": "thỉnh thoảng",
    "complex": "phức tạp"
  },
  "A decline in demand resulted in lower production levels.": {
    "production decreased because demand had fallen.": "Sản lượng giảm vì nhu cầu đã giảm.",
    "demand declined because production decreased.": "Nhu cầu giảm vì sản lượng giảm.",
    "production increased despite falling demand.": "Sản lượng tăng dù nhu cầu giảm.",
    "demand remained unchanged while production fell.": "Nhu cầu không đổi trong khi sản lượng giảm.",
    "a decline in production caused prices to rise.": "Sản lượng giảm khiến giá tăng.",
    "demand fell after production increased.": "Nhu cầu giảm sau khi sản lượng tăng."
  },
  "The condition is prevalent among older adults.": {
    "widespread": "phổ biến rộng rãi",
    "rare": "hiếm",
    "severe": "nghiêm trọng",
    "preventable": "có thể phòng tránh",
    "contagious": "dễ lây",
    "permanent": "lâu dài",
    "obvious": "rõ ràng",
    "harmful": "có hại"
  },
  "The survey suggests that most respondents prefer working from home.": {
    "the findings indicate that a majority of participants favour remote work.": "Kết quả cho thấy đa số người tham gia thích làm việc từ xa hơn.",
    "the survey proves all respondents prefer remote work.": "Khảo sát chứng minh mọi người trả lời đều thích làm việc từ xa hơn.",
    "a minority of respondents favour remote work.": "Một thiểu số người trả lời thích làm việc từ xa.",
    "the survey recommends working from home.": "Khảo sát khuyến nghị làm việc tại nhà.",
    "respondents prefer working in the office.": "Người trả lời thích làm việc tại văn phòng hơn.",
    "the survey excludes people who work from home.": "Khảo sát loại những người làm việc tại nhà khỏi đối tượng khảo sát."
  },
  "The company plans to expand its operations.": {
    "contract": "thu hẹp",
    "extend": "mở rộng",
    "increase": "tăng lên",
    "diversify": "đa dạng hóa",
    "maintain": "duy trì",
    "modernize": "hiện đại hóa",
    "recruit": "tuyển dụng",
    "invest": "đầu tư"
  }
};
  return builtInOptionMeanings;
});
