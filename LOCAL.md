# Chạy VietChef với backend local

Backend nằm trong `vietchefs/vietchefs` ở workspace dùng chung. Điền địa chỉ gốc của backend vào biến môi trường của frontend.

| Client | Biến môi trường | Giá trị local |
| --- | --- | --- |
| Web admin | `REACT_APP_API_ORIGIN` | `http://localhost:8080` |
| Android Emulator | `EXPO_PUBLIC_API_ORIGIN` | `http://10.0.2.2:8080` |
| Điện thoại Android | `EXPO_PUBLIC_API_ORIGIN` | `http://<IP-LAN-của-máy-chạy-backend>:8080` |

Expo CLI đọc các file env của app và nhúng `EXPO_PUBLIC_*` vào bundle. Đặt các giá trị như API origin ở đây. Giữ API secret và khóa ký tại backend. Sau khi cập nhật cấu hình Babel, có thể dùng `npx expo start --clear` để tải lại Metro.

1. Tạo `.env` từ `.env.example` trong backend và tạo cặp khóa JWT. Chạy `docker compose -f docker-compose.local.yml up -d --wait` để khởi động MySQL, MongoDB, Redis, Kafka và RustFS. Dùng bucket mặc định `vietchefs-media` cho luồng ảnh local. Cấu hình SMTP test để nhận OTP xác thực và reset. [Hướng dẫn backend](../vietchefs/vietchefs/README.md)
2. Chạy `./mvnw.cmd spring-boot:run` trong thư mục backend với Java phù hợp `pom.xml`. Kiểm tra OpenAPI qua `http://localhost:8080/v3/api-docs`. Chuẩn bị dữ liệu customer, chef đã duyệt, admin, lịch chef, món/menu, gói dài hạn và ví test có số dư. Khi kiểm thử điện thoại, thiết bị cùng mạng LAN và truy cập được cổng `8080` của máy chạy backend.
3. Trong `viet-chef-web-main`, chép `.env.example` thành `.env.local`, chạy `npm ci --ignore-scripts`, rồi chạy `npm start`. Đăng nhập qua `/auth/sign-in`. Chạy `npm run build` để tạo bản production.
4. Trong `viet-chefs-main`, chép `.env.example` thành `.env.local`, chạy `npm ci`, rồi chạy `npx expo run:android` bằng Android SDK với máy ảo hoặc thiết bị đã kết nối. Nếu kiểm tra push notifications, cấu hình `GOOGLE_SERVICES_FILE` với file Firebase của môi trường test. Có thể kiểm tra bundle bằng `npx expo export --platform android` mà chưa cần SDK. Android cho phép HTTP khi chọn backend local. Chọn HTTPS khi build cho môi trường triển khai.
5. Từ thư mục chứa cả hai frontend, chạy `node --test viet-chefs-main/tests/backend-contract.test.mjs`. Hai frontend phải được cài dependencies. Test dùng dữ liệu giả ở tầng contract.

App lấy gợi ý địa chỉ qua `/api/v1/locations/autocomplete`. Điền `GEOAPIFY_API_KEY` trong `.env` của backend, sau đó chạy lại backend. Nếu chưa có key hoặc địa chỉ nhập tay chưa khớp đủ chính xác, app vẫn cho lưu địa chỉ dạng văn bản. Web admin có thể dùng `REACT_APP_MAPS_API_KEY` cho màn bản đồ.

Booking dùng Geoapify Routing để tính km và thời gian di chuyển từ tọa độ đã lưu cho hồ sơ chef và địa chỉ của khách. Chế độ mặc định là `geoapify.routing-mode=drive`. Bản ghi cũ hoặc thiếu tọa độ vẫn dùng Geoapify Geocoding. Chọn lại gợi ý địa chỉ có tọa độ hoặc lưu bằng nút Vị trí hiện tại để nâng cấp địa chỉ cũ của khách. Hibernate thêm cột nullable `coordinates_resolved` vào hai bảng khi backend chạy với cấu hình `ddl-auto=update`.

Nếu đã cài bản debug VietChef trên điện thoại, chạy `npm run android:usb` trong thư mục app. Lệnh dùng lại Metro nếu đã chạy, nối cổng `8081` qua ADB rồi mở lại VietChef để tải bundle. Điện thoại cần bật gỡ lỗi USB và xuất hiện ở trạng thái `device` trong `adb devices`.

## Đăng nhập Google trên Android

1. Trong Google Cloud Console, mở OAuth client loại **Web application** và thêm URI HTTPS của backend có đuôi `/no-auth/google/callback` vào **Authorized redirect URIs**. Điền cùng URI vào `GOOGLE_WEB_CALLBACK_URI`.
2. Điền `GOOGLE_WEB_CLIENT_ID` và `GOOGLE_WEB_CLIENT_SECRET` trong `.env` backend. Backend dùng Redis để lưu trạng thái đăng nhập có thời hạn.
3. Đặt `EXPO_PUBLIC_API_ORIGIN` bằng địa chỉ HTTPS của backend và nạp lại Metro. Trong bản dev, bấm **Đăng nhập với Google** rồi chọn tài khoản. Callback mở VietChef qua `vietchef:///screen/google-callback` để app tải phiên đăng nhập.

## Bảng nghiệm thu API

| API | Màn và cách kiểm tra | Trạng thái nghiệm thu |
| --- | --- | --- |
| `/no-auth/login`, `/signin`, `/refresh-token`, `/logout`, `/api/v1/users/profile` | Đăng nhập mỗi vai trò, thử vai trò sai, hết hạn token, nhiều GET cùng lúc và logout trong lúc refresh | Đã kiểm tra contract token và phiên customer trên backend local, gồm từ chối token cũ sau refresh/logout |
| `/no-auth/register`, `/verify-code`, `/resend-code`, `/forgot-password`, `/reset-password` | Đăng ký, nhận OTP, nhập sai rồi đúng, gửi lại mã reset và đăng nhập với mật khẩu mới | Đã kiểm tra đăng ký, xác thực và reset trên backend local bằng OTP từ Redis. Chưa kiểm tra gửi mail qua SMTP hoặc thao tác trên thiết bị |
| `/api/v1/availability`, `/bookings`, `/bookings/long-term`, `/booking-details`, `/payment-cycles` | Tính giá, tạo đơn đơn/dài hạn, kiểm tra phút nấu và phí, xác nhận/từ chối/hủy, cập nhật và hoàn thành buổi nấu | Đã kiểm tra tính giá, tạo và hủy booking đơn/dài hạn qua API local. Ca dài hạn dùng fixture có một booking đơn đã hoàn thành với cùng chef. Các chuyển trạng thái và hoàn thành buổi nấu còn cần nghiệm thu |
| `/api/v1/bookings/{id}/deposit`, `/{id}/payment`, `/users/profile/my-wallet`, `/wallet-requests` | Kiểm tra PIN, đủ/thiếu số dư, cọc `success: false`, timeout, bấm lặp và đối chiếu trạng thái ví | Đã kiểm tra thiếu số dư qua API thật và dùng test contract cho HTTP 200 thất bại và timeout không gửi lại. Chưa chạy thanh toán thành công hoặc thu tiền theo kỳ |
| `/api/v1/dishes`, `/menus`, `/users/profile`, `/bookings/booking-details/{id}/complete-chef`, `/media/upload`, `/media/download/...` | Tạo/sửa món, menu, avatar, gửi ảnh hoàn thành và tải lại ảnh trên Android | Đã kiểm tra upload/tải ảnh món và ảnh hoàn thành, URL ký và quyền đọc qua backend local với RustFS. Còn cần nghiệm thu trên thiết bị Android |
| `/ws`, `/api/v1/messages`, `/conversations`, `/media` | Chat customer–chef, app–admin, gửi ảnh, ngắt và kết nối lại, kiểm tra tin tải lại không bị lặp | Đã kiểm tra gửi/nhận tin customer–admin và gửi ảnh giữa hai tài khoản local qua STOMP, Kafka, MongoDB và RustFS. Còn cần nghiệm thu giao diện và kết nối lại |
| `/api/v1/admin`, `/chefs/pending`, `/reports`, `/wallet-requests`, `/food-types`, `/packages`, `/review-criteria`, `/content-filter` | Mở trang bằng admin, đổi trang báo cáo, duyệt chef và thử cập nhật các bảng bằng dữ liệu test | Đã kiểm tra đăng nhập admin, danh sách user, phân trang report, dữ liệu tổng quan và duyệt chef qua API. Còn nghiệm thu thao tác trên giao diện |

App đã mở lịch sử thông báo cho customer và chef. Backend lấy người nhận từ JWT khi tải danh sách, đếm và đánh dấu đã đọc. Có thể thử thông báo trong app qua `/api/v1/notifications/send` bằng tài khoản admin, kể cả khi người nhận chưa có token Firebase.

Mỗi lần admin gửi cho tất cả qua `/api/v1/notifications/send-all`, backend lưu một dòng trong `notifications` với `user_id = NULL`. Khách hàng và đầu bếp đang hoạt động có tài khoản được tạo trước lúc thông báo được lưu có thể xem thông báo chung. Khi họ đọc, backend chỉ lưu cặp `user_id` và `notification_id` trong `notification_reads`. Với cấu hình Hibernate mặc định của dự án, bảng này được tạo khi khởi động bản backend mới.

Trung tâm hỗ trợ lấy username từ `GET /api/v1/support/contact`. Mặc định backend chọn admin đã xác thực và đang hoạt động có ID nhỏ nhất. Có thể đặt `SUPPORT_USERNAME` cho tiến trình Spring để chọn một admin cụ thể.

Các API sửa thông tin chef, mở khóa chef và thống kê chef còn phụ thuộc cách backend xử lý JWT principal. Tạo report dùng tài khoản từ JWT và đã được bật lại. Danh sách và chi tiết report quản trị dành cho admin.
