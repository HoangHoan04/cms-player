<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/ledio-dark.svg">
    <img alt="Ledio" src=".github/assets/ledio.svg" height="64">
  </picture>
</p>

<h1 align="center">cms-player</h1>

<p align="center">Trình phát của Ledio: nhận lịch từ máy chủ, lưu tệp trên máy và phát toàn màn hình.</p>

<p align="center">
  <a href="https://github.com/HoangHoan04/cms-player/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/HoangHoan04/cms-player/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Giấy phép AGPL-3.0" src="https://img.shields.io/badge/gi%E1%BA%A5y_ph%C3%A9p-AGPL--3.0-2447D6"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white">
  <img alt="Chrome 70+" src="https://img.shields.io/badge/Chrome-70+-4285F4?logo=googlechrome&logoColor=white">
  <img alt="Node.js 22" src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white">
</p>

| Ghép nối bằng mã 6 số | Đang phát |
| --- | --- |
| ![Màn hình ghép nối](.github/assets/pair.png) | ![Màn hình đang phát](.github/assets/play.png) |

Ledio là phần mềm quản lý nội dung cho TV, máy chiếu và màn hình ở nhiều chi nhánh. Repo này là giao diện phát, chạy được trong trình duyệt và được đóng gói vào ứng dụng Windows, Linux, Android ở repo [cms](https://github.com/HoangHoan04/cms). Muốn dựng cả hệ thống để dùng thật, xem [hướng dẫn tự triển khai](https://github.com/HoangHoan04/cms#tự-triển-khai).

| Repo | Vai trò | Công nghệ |
| --- | --- | --- |
| [cms-api](https://github.com/HoangHoan04/cms-api) | Máy chủ REST và Socket.IO | NestJS 11, PostgreSQL, Redis |
| [cms-admin](https://github.com/HoangHoan04/cms-admin) | Trang quản trị trên trình duyệt | React 19, Vite, Tailwind CSS 4 |
| [cms-player](https://github.com/HoangHoan04/cms-player) | Trình phát, chạy trong trình duyệt hoặc trong vỏ ứng dụng | React 19, Vite |
| [cms](https://github.com/HoangHoan04/cms) | Vỏ ứng dụng cho Windows, Linux, Android và hướng dẫn chung | Electron, Kotlin |

## Khả năng

- Phát video, ảnh, âm thanh, HTML5 và luồng HLS trên bố cục nhiều vùng.
- Lưu tệp trên máy, mất mạng vẫn phát nội dung đang có.
- Giữ lượt phát trong hàng chờ và gửi lại khi có mạng.
- Nhận lệnh từ xa: chụp màn hình, chỉnh âm lượng, đồng bộ, xóa bộ nhớ đệm, cập nhật ứng dụng.
- Chạy trên WebView cũ từ Chrome 70, hợp với Android box đời cũ.

## Chạy trên máy

Cần Node.js 22.13 trở lên trong nhánh 22 và [cms-api](https://github.com/HoangHoan04/cms-api#chạy-trên-máy) đang chạy.

```bash
git clone https://github.com/HoangHoan04/cms-player.git
cd cms-player
npm ci
npm run dev
```

Trình phát mở ở http://localhost:3010, nối tới `http://localhost:4300/api` và hiện mã ghép nối. Nhập mã trên trang quản trị ở **Màn hình**, **Kết nối thiết bị**, sau đó bấm **Duyệt** ở **Chờ duyệt**.

## Cấu hình

Đặt lúc build, trong tệp `.env` không đưa vào git:

| Biến | Ý nghĩa |
| --- | --- |
| `VITE_API_BASE_URL` | Địa chỉ cms-api. Bỏ trống thì trình phát yêu cầu nhập ở lần mở đầu tiên |
| `VITE_SETTINGS_PIN` | Mã PIN mở trang cài đặt. Bỏ trống thì người đầu tiên mở cài đặt sẽ đặt mã |

> [!NOTE]
> Bộ cài chứa cả hai giá trị này. Nếu phát bộ cài cho người ngoài, hãy bỏ trống mã PIN.

[`public/runtime-config.json`](public/runtime-config.json) được đọc lúc khởi động, sửa xong không cần build lại nếu bạn phục vụ `dist` từ máy chủ web.

| Khóa | Ý nghĩa |
| --- | --- |
| `apiBaseUrl` | Địa chỉ cms-api, có giá trị thì thay cho `VITE_API_BASE_URL` |
| `settingsPin` | Mã PIN, có giá trị thì thay cho `VITE_SETTINGS_PIN` |
| `deviceName` | Tên hiện trên trình phát, có thể bỏ trống |
| `heartbeatIntervalSec` | Bao lâu gửi nhịp hoạt động một lần |
| `contentPollIntervalSec` | Bao lâu hỏi lịch mới một lần |
| `commandPollIntervalSec` | Bao lâu hỏi lệnh mới một lần |
| `updateCheckIntervalHours` | Bao lâu kiểm tra bản cập nhật một lần |

Giá trị lưu trong trang cài đặt trên từng máy được ưu tiên hơn tệp này. Mở trang cài đặt bằng `Ctrl + Alt + Shift + S` hoặc chạm 5 lần góc trên bên trái.

## Đóng gói

- **Ứng dụng Windows, Linux, Android:** làm theo [Cài trình phát lên màn hình](https://github.com/HoangHoan04/cms#cài-trình-phát-lên-màn-hình).
- **Chạy trong trình duyệt:** `npm run build`, rồi phục vụ thư mục `dist` bằng máy chủ web bất kỳ. Kho tệp phải cho phép CORS. Bản trình duyệt không khởi động lại máy hay bật tắt nguồn được.

## Lệnh hay dùng

| Lệnh | Việc làm |
| --- | --- |
| `npm run dev` | Chạy và tự nạp lại khi sửa mã |
| `npm run build` | Kiểm tra kiểu rồi build vào `dist` |
| `npm run lint`, `npm run typecheck` | Kiểm tra trước khi đẩy |

## Cấu trúc

```text
src/
├── core/         Ghép nối, chọn nội dung, đồng bộ tệp, hàng chờ, lệnh từ xa
├── platform/     Khác biệt giữa trình duyệt, Electron và Android
├── components/   Màn hình phát, ghép nối, khẩn cấp, cài đặt
└── services/     Gọi API
```

## Đóng góp

1. Tạo nhánh từ `main`, sửa và mở pull request.
2. Viết commit và tiêu đề pull request theo [Conventional Commits](https://www.conventionalcommits.org/): loại bằng tiếng Anh, mô tả bằng tiếng Việt, tối đa 72 ký tự. Ví dụ: `fix(player): giữ âm lượng sau khi khởi động lại`.
3. Chạy các lệnh kiểm tra ở trên trước khi đẩy lên. CI chạy lại đúng các lệnh đó.

## Giấy phép

Bản quyền © 2026 HoangHoan. Ledio phát hành theo [GNU Affero General Public License phiên bản 3](LICENSE) (AGPL-3.0).

- Bạn được xem, tự triển khai, sửa và phân phối lại mã nguồn.
- Khi phân phối Ledio, hoặc cho người khác dùng bản bạn đã sửa qua mạng, bạn phải cung cấp mã nguồn của bản đó cho họ theo cùng giấy phép.
- Phần mềm được cung cấp nguyên trạng, không kèm bảo hành.

Đây chỉ là tóm tắt, nội dung có hiệu lực là tệp [LICENSE](LICENSE).
