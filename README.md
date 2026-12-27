# DEADZONE 3D — Sinh Tồn Hậu Tận Thế (iOS + Web)

Game hành động bắn súng sinh tồn 3D (Three.js / WebGL) được đóng gói chuẩn iOS bằng **Capacitor**, tối ưu riêng cho **iPhone màn hình ngang (Landscape Twin-Stick 2 tay)**.

## Tính năng nổi bật
- **Đồ họa 3D hậu tận thế**: Ngã tư thành phố đổ nát với xe cháy, thùng dầu bốc lửa, đèn đường, hiệu ứng tro bụi, đèn pin chiến thuật và đổ bóng thời gian thực.
- **3 Lớp chiến binh**: Biệt Kích (Súng trường M4), Phá Vây (Shotgun 12G), Trinh Sát (Tiểu liên MPX).
- **5 Loại Zombie + Trùm Đột Biến**: Xác sống thường, Kẻ săn mồi tốc độ cao, Khổng lồ đột biến, Kẻ phun axit để lại vũng độc, và **Trùm Đột Biến** (xuất hiện mỗi 3 đợt với đòn húc & mưa axit vòng tròn).
- **Điều khiển Twin-Stick chuẩn iPhone**: Cần trái di chuyển, cần phải ngắm & tự bắn, nút **Lướt (Dash)** miễn sát thương và **Lựu Đạn** nổ diện rộng.
- **11 Kỹ năng Roguelike**: Đạn Chùm, Xuyên Giáp, Đầu Đạn Nổ, Drone Hộ Vệ 3D, Lưỡi Cưa Quỹ Đạo, Đạn Hồ Quang Sét...
- **Âm thanh Web Audio 100% offline**: Không cần tải tài nguyên ngoài.

## Chạy thử trên máy tính
```bash
npm install
npm run dev
```

## Build file `.ipa` cho iPhone
Dự án đã có sẵn GitHub Actions workflow tại `.github/workflows/build-ipa.yml` tự động biên dịch bằng **Xcode trên macOS** và xuất ra file `Deadzone3D-unsigned.ipa` (ở mục **Releases** và **Actions Artifacts**).

Bạn có thể cài file `.ipa` lên iPhone/iPad bằng:
- **TrollStore** (không cần ký lại, cài trực tiếp)
- **Sideloadly / AltStore / SideStore / ESign** (tự ký bằng Apple ID cá nhân)
