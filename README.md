# Ứng dụng Thực hành React Native

Dự án tổng hợp các bài thực hành lập trình di động. Khi mở ứng dụng, chọn bài cần xem ngay tại màn hình danh sách chính.

## Danh sách các bài thực hành

- **Lab 1:** Trang chủ Quản lý Sinh viên (`src/labs/Lab1_StudentHome`)
- **Lab 2:** Dự báo Thời tiết (`src/labs/Lab2_Weather`)
- **Lab 3:** Giao diện Chat 3 màn hình (`src/labs/Lab3_Chat`)
- **Đề 3:** Quản lý Kế hoạch Cá nhân (`src/labs/De3_QuanLyKeHoachCaNhan`)
- **Lab 5:** Chat 1-1 Realtime với Firebase (`src/labs/Lab5_ChatRealtime`)
- **Lab 6:** Chat nhóm, gửi ảnh, trạng thái đã xem và thông báo (`src/labs/Lab6_ChatGroup`)

---

## 1. Cài đặt và chạy ứng dụng

Yêu cầu: Node.js >= 22, Android Studio (Android) hoặc Xcode (iOS).

```bash
# Cài đặt thư viện
npm install

# Khởi chạy Metro
npm start
```

Mở thêm một cửa sổ terminal khác để chạy ứng dụng:

```bash
# Chạy trên Android
npx react-native run-android --active-arch-only

# Chạy trên iOS (chạy pod install ở thư mục ios trước lần đầu)
npx react-native run-ios
```

---

## 2. Cấu hình Firebase (cho Lab 5 và Lab 6)

1. Mở [Firebase Console](https://console.firebase.google.com/) và tạo (hoặc chọn) dự án của bạn.
2. Vào **Authentication → Sign-in method**, bật **Email/Password**.
3. Vào **Realtime Database**, tạo cơ sở dữ liệu và sao chép thông tin cấu hình dự án vào file `src/services/firebaseConfig.ts`.
4. Vào tab **Rules** của Realtime Database, sao chép toàn bộ nội dung file `database.rules.json` (ở thư mục gốc dự án) dán vào và bấm **Publish**.

---

## 3. Cấu hình Cloudinary để gửi ảnh (cho Lab 6)

Ứng dụng tải ảnh bằng chế độ **Unsigned** nên **không cần và không lưu API Secret**.

1. Đăng nhập [Cloudinary](https://cloudinary.com/console) và lấy **Cloud Name** trên trang chủ.
2. Vào **Settings → Upload → Upload presets → Add upload preset**:
   - Đặt **Signing Mode** là **Unsigned**.
   - Đặt tên cho preset (ví dụ: `chat_unsigned`) rồi bấm **Save**.
3. Mở ứng dụng → vào **Lab 6** → chọn tab **Cá nhân** → nhập **Cloud Name** và **Unsigned Upload Preset** vừa tạo rồi bấm **Lưu cấu hình Cloudinary** *(hoặc điền sẵn trong `src/services/uploadService.ts`)*.
