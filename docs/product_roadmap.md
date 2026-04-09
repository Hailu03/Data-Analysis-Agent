# Product Roadmap & Backlog: DataAgent AI cho Cá nhân (B2C SaaS)

Tài liệu này tổng hợp các hạng mục (Backlog) cần phát triển để đưa dự án **DataAgentV1** trở thành một sản phẩm SaaS hướng tới thị trường đại chúng (B2C). Người dùng cá nhân có thể đăng ký tài khoản, tự tải dữ liệu lên và chat trực tiếp mà không cần cấu hình kỹ thuật phức tạp.

---

## Giai đoạn 1: Cá nhân hóa & Trải nghiệm Nhập Dữ Liệu (Self-Serve Data Ingestion)
*Mục tiêu: Giúp một người không biết rành về IT cũng có thể đưa dữ liệu vào hệ thống chỉ trong 3 click.*

### Đa dạng Nguồn Dữ liệu (Dễ tiếp cận)
- [ ] **Upload File (CSV/Excel)**: Hỗ trợ người dùng kéo thả file dữ liệu. Tự động chuyển đổi file thành bảng SQLite ảo hoặc nạp vào PostgreSQL riêng của người dùng dưới background.
- [ ] **Tích hợp Cloud Apps**: Kết nối 1-click để đọc dữ liệu từ Google Sheets, Airtable, và Notion Databases.
- [ ] **Sample Data (Dữ liệu mẫu)**: Cung cấp sẵn các bộ dữ liệu mẫu (Tài chính cá nhân, Doanh thu cửa hàng) để người mới có thể "Chat" thử ngay lập tức mà không cần import dữ liệu.

### Giao diện & Trải nghiệm
- [ ] **Onboarding Tour**: Hướng dẫn người dùng mới cách kết nối nguồn dữ liệu đầu tiên và đặt câu hỏi hợp lý.
- [ ] **Giao diện thân thiện Mobile**: Tối ưu UI chat và chart trên điện thoại để người dùng có thể "check data" lúc đang đi đường.

---

## Giai đoạn 2: Trải nghiệm AI "Magic" & Tính năng Cốt lõi
*Mục tiêu: Khiến AI tự động hiểu ý người dùng thay vì bắt họ phải tổ chức dữ liệu chuẩn.*

### Xử lý dữ liệu thô tự động
- [ ] **Data Cleansing AI**: Tự động phát hiện và cảnh báo người dùng về các cột dữ liệu rỗng (Null), sai định dạng ngày tháng hay outlier trước khi phân tích.
- [ ] **Tự động suy luận Ngữ nghĩa (Auto-Semantic)**: Khi user upload file, file tự động được nạp vào VectorDB để mô tả ý nghĩa từng cột, không bắt user nhập tay phần Description.

### Thông minh hóa AI Agent
- [ ] **Follow-up Questions**: Sau khi trả lời, AI gợi ý 3 câu hỏi tiếp theo dựa trên kết quả biểu đồ vừa vẽ.
- [ ] **Giải thích biểu đồ (Data Storytelling)**: Không chỉ vẽ biểu đồ, AI sẽ sinh ra một đoạn văn bản (Insight) để giải thích ý nghĩa biểu đồ bằng lời nói cho người dùng phổ thông.
- [ ] **Lưu biểu đồ**: Tính năng ghim/xuất biểu đồ (PNG/PDF) để người dùng chia sẻ lên mạng xã hội hoặc bỏ vào slide thuyết trình.

---

## Giai đoạn 3: Tính năng Kéo trưởng & Thu phí (Product-Led Growth & Monetization)
*Mục tiêu: Thu hút hàng ngàn người dùng và kiếm tiền từ tệp khách hàng cá nhân/freelancer.*

### Quản lý Workspace & Tài khoản
- [ ] **Personal Workspace Isolation**: Đảm bảo mỗi user ID chỉ nhìn thấy và chạy SQL trên Data Source của riêng họ (Data Isolation).
- [ ] **Xóa/Quản lý Dung lượng**: Giới hạn số lượng file upload hoặc số DB connection tuỳ theo gói tài khoản.

### Đóng gói Gói Cước (Freemium Model)
- [ ] **Hệ thống Credits/Tokens (Stripe)**:
  - Tặng người mới `10,000 credits` (Tương đương 20 câu hỏi).
  - Tự động trừ credit mỗi lần AI parse SQL hoặc quét Vector DB.
- [ ] **Gói Subscription**:
  - Gói *Free*: Giới hạn file 5MB, 1 DB kết nối, dùng Gemini Flash Lite.
  - Gói *Pro ($9.99/tháng)*: Lên đến 100MB cho file upload, được dùng Model nâng cao (Gemini Pro/GPT-4), kết nối Google Sheets/Notion realtime.

---

## Danh sách Task Khởi động ngay (To-Do List ưu tiên)
Thay vì làm RBAC như B2B, hãy tập trung nguồn lực vào việc khiến sản phẩm dễ dùng nhất có thể:
1. `[FE/BE]` Xây dựng tính năng "Kéo/Thả Upload File CSV" và tự động parse thành bảng trong Database nội bộ.
2. `[BE]` Nâng cấp cơ chế Authentication hiện tại: Phân tách dữ liệu triệt để để User A không thấy `datasource_id` của User B.
3. `[AI]` Bổ sung Node xử lý "Insight Narrative" sau khi vẽ biểu đồ xong, giúp Agent giải nghĩa số liệu ngắn gọn.
4. `[FE]` Tạo sẵn 2 bộ Dataset Demo (VD: Quản lý chi tiêu, CRM đơn giản) để cho user khách bấm vào test agent được luôn.
5. `[Trang đích]` Dựng một Landing Page đẹp khoe tính năng upload và có luồng Đăng nhập/Đăng ký mượt mà.
