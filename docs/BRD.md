# TÀI LIỆU YÊU CẦU NGHIỆP VỤ (BRD) - DỰ ÁN AI DATA AGENT

1. Mục tiêu kinh doanh (Business Objectives)
- Tự động hóa quá trình trích xuất và phân tích dữ liệu bằng ngôn ngữ tự nhiên, giảm tải các yêu cầu truy vấn lặp lại cho đội ngũ kỹ thuật/IT.
- Tối ưu hóa khả năng liên kết AI với nhu cầu nghiệp vụ, giúp các cấp quản lý ra quyết định nhanh hơn thông qua việc tiếp cận số liệu trực tiếp, theo thời gian thực.

2. Phạm vi dự án (Project Scope)

Trong phạm vi (In-scope):
- Triển khai lõi kiến trúc Text-to-SQL kết nối trực tiếp với hệ quản trị CSDL (ví dụ: hệ thống PostgreSQL hiện tại).
- Xây dựng Lớp Ngữ nghĩa (Semantic Layer) tập trung vào các domain dữ liệu lõi giai đoạn 1: Dữ liệu báo cáo tài chính (từ 2020 đến nay) và Dữ liệu kinh doanh/dịch vụ viễn thông.
- Xây dựng giao diện chat tích hợp hiển thị kết quả (bảng, biểu đồ).

Ngoài phạm vi (Out-of-scope): * Xử lý dữ liệu phi cấu trúc (text, video) hoặc can thiệp cập nhật trực tiếp vào cơ sở dữ liệu (các tính năng mở rộng này, cùng với việc tích hợp các nguồn CRM đa dạng khác, sẽ được xem xét ở các giai đoạn sau để hệ thống phát triển linh hoạt hơn).

3. Yêu cầu chức năng cấp cao (High-level Requirements)

- Chuyển đổi câu hỏi ngôn ngữ tự nhiên thành câu lệnh SQL chuẩn xác dựa trên schema đã định nghĩa.
- Hệ thống phải có khả năng hiểu các chỉ số nghiệp vụ phức tạp (Metrics) được cài đặt sẵn.
- Cung cấp cơ chế xem trước (preview) và chỉnh sửa SQL cho người dùng có chuyên môn trước khi thực thi.

4. Yêu cầu phi chức năng (Non-Functional Requirements)
Bảo mật: Hệ thống chỉ được cấp quyền Đọc (Read-only) trên cơ sở dữ liệu đích.
Hiệu suất: Thời gian phản hồi cho một truy vấn tiêu chuẩn không vượt quá 5 giây.

Ví dụ Use Case nghiệp vụ:
Use Case 1 (Phân tích dữ liệu tài chính): Người dùng nghiệp vụ nhập: "Trích xuất và so sánh doanh thu thuần, chi phí vận hành trong báo cáo tài chính từ năm 2020 đến 2023". Agent truy cập Semantic Layer để hiểu các định nghĩa tài chính, tự động tạo câu SQL truy vấn vào database, tính toán và hiển thị biểu đồ xu hướng trong vài giây.
Use Case 2 (Phân tích chỉ số dịch vụ): Quản lý đặt câu hỏi: "Thống kê top 5 khu vực có lượng đăng ký dịch vụ viễn thông mới cao nhất tháng vừa qua". Thay vì chờ đợi team Data chạy báo cáo, Agent tự động phân tích quan hệ giữa bảng Khách hàng và Vị trí, sau đó trả về trực tiếp kết quả bảng xếp hạng trên giao diện chat.