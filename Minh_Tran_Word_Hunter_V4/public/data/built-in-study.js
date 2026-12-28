'use strict';

// Word Hunter learning content. Keep existing text and keys; no application logic here.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhBuiltInStudy = factory();
})(typeof window === 'object' ? window : null, () => {
const builtInStudy = {
  "The chart shows a sharp decline in sales.": {
    "translation": "Biểu đồ cho thấy doanh số giảm mạnh."
  },
  "The difference was negligible.": {
    "translation": "Sự khác biệt không đáng kể.",
    "synonyms": [
      "negligible ↔ insignificant"
    ]
  },
  "The measures aim to mitigate flood damage.": {
    "translation": "Các biện pháp nhằm giảm thiệt hại do lũ lụt.",
    "synonyms": [
      "mitigate ↔ lessen"
    ]
  },
  "The delays stem from technical problems.": {
    "translation": "Sự chậm trễ bắt nguồn từ các vấn đề kỹ thuật."
  },
  "Researchers infer a pattern from the results.": {
    "translation": "Các nhà nghiên cứu suy ra một quy luật từ kết quả."
  },
  "Important details may be overlooked.": {
    "translation": "Những chi tiết quan trọng có thể bị bỏ sót."
  },
  "The programme aims to improve basic literacy.": {
    "translation": "Chương trình nhằm cải thiện kỹ năng đọc viết cơ bản."
  },
  "The college provides vocational training.": {
    "translation": "Trường cung cấp chương trình đào tạo nghề."
  },
  "Deforestation threatens local habitats.": {
    "translation": "Nạn phá rừng đe dọa môi trường sống tại địa phương."
  },
  "Excessive consumption may deplete resources.": {
    "translation": "Tiêu thụ quá mức có thể làm cạn kiệt tài nguyên."
  },
  "The earlier settlement appears to precede the fort.": {
    "translation": "Khu định cư trước đó dường như có từ trước khi pháo đài được xây dựng."
  },
  "The story survived through oral tradition.": {
    "translation": "Câu chuyện được lưu truyền qua truyền thống truyền miệng.",
    "synonyms": [
      "oral tradition ↔ tradition passed down by word of mouth"
    ]
  },
  "The production process is labour-intensive.": {
    "translation": "Quy trình sản xuất cần nhiều lao động."
  },
  "Some models may be obsolete.": {
    "translation": "Một số mẫu có thể đã lỗi thời."
  },
  "The museum is adjacent to the station.": {
    "translation": "Bảo tàng nằm cạnh nhà ga."
  },
  "The factory is on the outskirts.": {
    "translation": "Nhà máy nằm ở vùng ngoại ô."
  },
  "Experts advocate stricter standards.": {
    "translation": "Các chuyên gia ủng hộ việc áp dụng các tiêu chuẩn nghiêm ngặt hơn."
  },
  "Some residents may be reluctant to move.": {
    "translation": "Một số cư dân có thể không muốn chuyển đi."
  },
  "Initially, the method was expensive.": {
    "translation": "Ban đầu, phương pháp này khá tốn kém."
  },
  "The event may be postponed.": {
    "translation": "Sự kiện có thể bị hoãn."
  },
  "Damaged parts should be discarded.": {
    "translation": "Các bộ phận bị hỏng nên được loại bỏ."
  },
  "The instruments must be calibrated.": {
    "translation": "Các thiết bị đo phải được hiệu chuẩn."
  },
  "A sedentary lifestyle may affect health.": {
    "translation": "Lối sống ít vận động có thể ảnh hưởng đến sức khỏe."
  },
  "The patient has a chronic condition.": {
    "translation": "Bệnh nhân mắc một bệnh mạn tính."
  },
  "The firm plans to expand its operations.": {
    "translation": "Công ty dự định mở rộng hoạt động.",
    "synonyms": [
      "expand ↔ enlarge"
    ]
  },
  "The vehicle began to accelerate.": {
    "translation": "Chiếc xe bắt đầu tăng tốc."
  },
  "Food was abundant in the area.": {
    "translation": "Thực phẩm rất dồi dào trong khu vực.",
    "synonyms": [
      "abundant ↔ plentiful"
    ]
  },
  "The maximum capacity is 100 people.": {
    "translation": "Sức chứa tối đa là 100 người."
  },
  "The region had a surplus of grain.": {
    "translation": "Khu vực này có lượng ngũ cốc dư thừa."
  },
  "A substantial amount of money was spent.": {
    "translation": "Một khoản tiền đáng kể đã được chi ra."
  },
  "The course is compulsory.": {
    "translation": "Khóa học này là bắt buộc.",
    "synonyms": [
      "compulsory ↔ mandatory"
    ]
  },
  "The rules prohibit smoking.": {
    "translation": "Nội quy cấm hút thuốc."
  },
  "The company will retain the records.": {
    "translation": "Công ty sẽ lưu giữ hồ sơ."
  },
  "The list will include local species.": {
    "translation": "Danh sách sẽ bao gồm các loài địa phương."
  },
  "Many residents support the proposal.": {
    "translation": "Nhiều cư dân ủng hộ đề xuất."
  },
  "The change was beneficial to residents.": {
    "translation": "Sự thay đổi có lợi cho cư dân."
  },
  "The instructions were explicit.": {
    "translation": "Các hướng dẫn rất rõ ràng và cụ thể."
  },
  "The report aims to be objective.": {
    "translation": "Báo cáo hướng đến sự khách quan."
  },
  "The source is reliable.": {
    "translation": "Nguồn thông tin này đáng tin cậy."
  },
  "The evidence was conclusive.": {
    "translation": "Bằng chứng đủ để đưa ra kết luận dứt khoát."
  },
  "The team was optimistic about the outcome.": {
    "translation": "Nhóm lạc quan về kết quả."
  },
  "The selection process was transparent.": {
    "translation": "Quy trình tuyển chọn minh bạch."
  },
  "The bridge is temporary.": {
    "translation": "Cây cầu này chỉ được sử dụng tạm thời.",
    "synonyms": [
      "temporary ↔ short-term"
    ]
  },
  "The prior investigation found no evidence.": {
    "translation": "Cuộc điều tra trước đó không tìm thấy bằng chứng nào."
  },
  "The museum displays ancient objects.": {
    "translation": "Bảo tàng trưng bày các hiện vật cổ."
  },
  "The village is upstream of the dam.": {
    "translation": "Ngôi làng nằm ở phía thượng lưu của con đập."
  },
  "The species is nocturnal.": {
    "translation": "Loài này hoạt động về đêm."
  },
  "The species is extinct.": {
    "translation": "Loài này đã tuyệt chủng."
  },
  "The city expanded rapidly.": {
    "translation": "Thành phố mở rộng nhanh chóng.",
    "synonyms": [
      "expanded rapidly ↔ underwent rapid expansion"
    ],
    "antonyms": [
      "expanded ↔ shrank",
      "rapidly ↔ gradually"
    ]
  },
  "Scientists discovered the remains.": {
    "translation": "Các nhà khoa học đã phát hiện những di tích còn sót lại.",
    "synonyms": [
      "discovered ↔ found"
    ]
  },
  "Poor drainage caused flooding.": {
    "translation": "Hệ thống thoát nước kém đã gây ngập lụt.",
    "synonyms": [
      "caused ↔ led to",
      "poor drainage ↔ inadequate drainage"
    ]
  },
  "The northern route is shorter than the southern one.": {
    "translation": "Tuyến phía bắc ngắn hơn tuyến phía nam.",
    "antonyms": [
      "northern ↔ southern",
      "shorter ↔ longer"
    ]
  },
  "Without regular maintenance, the system fails.": {
    "translation": "Nếu không được bảo trì thường xuyên, hệ thống sẽ gặp sự cố.",
    "synonyms": [
      "regular maintenance ↔ routine upkeep",
      "fails ↔ breaks down"
    ]
  },
  "The scheme was introduced to reduce waste.": {
    "translation": "Chương trình được triển khai nhằm giảm lượng chất thải.",
    "synonyms": [
      "was introduced ↔ was launched",
      "aim ↔ purpose"
    ],
    "antonyms": [
      "reduce ↔ increase"
    ]
  },
  "People who live in the area opposed the change.": {
    "translation": "Những người sống trong khu vực phản đối sự thay đổi.",
    "synonyms": [
      "people who live in the area ↔ local residents",
      "opposed ↔ were against"
    ],
    "antonyms": [
      "opposed ↔ supported"
    ]
  },
  "The town has several historic bridges.": {
    "translation": "Thị trấn có một số cây cầu mang giá trị lịch sử.",
    "synonyms": [
      "several ↔ a number of"
    ]
  },
  "The bridge was built after the railway.": {
    "translation": "Cây cầu được xây dựng sau tuyến đường sắt.",
    "synonyms": [
      "was built ↔ was constructed"
    ],
    "antonyms": [
      "after ↔ before"
    ]
  },
  "The group had twice as many members as before.": {
    "translation": "Nhóm có số thành viên gấp đôi trước đây.",
    "synonyms": [
      "twice as many ↔ double the number",
      "previously ↔ before"
    ]
  },
  "Population growth slowed.": {
    "translation": "Tốc độ tăng dân số đã chậm lại.",
    "synonyms": [
      "slowed ↔ grew at a slower rate"
    ],
    "antonyms": [
      "slowed ↔ accelerated"
    ]
  },
  "All sites except Site B were surveyed.": {
    "translation": "Tất cả các địa điểm đều được khảo sát, ngoại trừ địa điểm B.",
    "synonyms": [
      "except ↔ apart from",
      "surveyed ↔ examined in a survey"
    ]
  },
  "The project requires a substantial investment.": {
    "translation": "Dự án đòi hỏi một khoản đầu tư đáng kể.",
    "synonyms": [
      "substantial ↔ significant"
    ],
    "antonyms": []
  },
  "Fresh water is scarce in the region.": {
    "translation": "Nước ngọt khan hiếm trong khu vực.",
    "synonyms": [
      "scarce ↔ limited",
      "scarce ↔ in short supply"
    ],
    "antonyms": []
  },
  "Regular exercise may reduce the risk of developing cardiovascular diseases.": {
    "translation": "Tập thể dục thường xuyên có thể làm giảm nguy cơ mắc bệnh tim mạch.",
    "synonyms": [
      "reduce the risk ↔ lower the likelihood",
      "cardiovascular diseases ↔ heart-related illnesses"
    ],
    "antonyms": []
  },
  "Air quality began to deteriorate.": {
    "translation": "Chất lượng không khí bắt đầu xấu đi.",
    "synonyms": [
      "deteriorate ↔ decline"
    ],
    "antonyms": []
  },
  "Attendance at the workshop is mandatory.": {
    "translation": "Việc tham dự buổi hội thảo là bắt buộc.",
    "synonyms": [
      "mandatory ↔ compulsory",
      "mandatory ↔ required"
    ],
    "antonyms": []
  },
  "The new regulations apply only to factories built after 2010.": {
    "translation": "Các quy định mới chỉ áp dụng cho những nhà máy được xây dựng sau năm 2010.",
    "synonyms": [
      "apply to ↔ govern",
      "built ↔ constructed"
    ],
    "antonyms": [
      "after ↔ before"
    ]
  },
  "The measures aim to mitigate the effects of flooding.": {
    "translation": "Các biện pháp nhằm giảm nhẹ tác động của lũ lụt.",
    "synonyms": [
      "mitigate ↔ lessen"
    ],
    "antonyms": []
  },
  "The bridge is a temporary solution.": {
    "translation": "Cây cầu là một giải pháp tạm thời.",
    "synonyms": [
      "temporary ↔ short-term",
      "temporary ↔ provisional"
    ],
    "antonyms": []
  },
  "A decline in demand resulted in lower production levels.": {
    "translation": "Nhu cầu giảm dẫn đến sản lượng thấp hơn.",
    "synonyms": [
      "decline ↔ decrease",
      "resulted in ↔ led to"
    ],
    "antonyms": []
  },
  "The condition is prevalent among older adults.": {
    "translation": "Tình trạng này phổ biến ở người lớn tuổi.",
    "synonyms": [
      "prevalent ↔ common"
    ],
    "antonyms": []
  },
  "The survey suggests that most respondents prefer working from home.": {
    "translation": "Khảo sát cho thấy phần lớn người trả lời thích làm việc tại nhà hơn.",
    "synonyms": [
      "most respondents ↔ a majority of participants",
      "prefer ↔ favour"
    ],
    "antonyms": []
  },
  "The company plans to expand its operations.": {
    "translation": "Công ty dự định mở rộng hoạt động.",
    "synonyms": [
      "expand ↔ enlarge",
      "expand ↔ extend"
    ],
    "antonyms": []
  }
};
  return builtInStudy;
});
