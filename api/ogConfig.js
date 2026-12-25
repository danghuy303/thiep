export const SITE_URL = 'https://thiep-azure.vercel.app'
export const SITE_NAME = 'Thiệp Cưới Online'

/**
 * Thông tin mặc định cho trang chủ (/) và fallback khi thiệp chưa có ảnh/mô tả riêng.
 * Bạn có thể chỉnh sửa trực tiếp tiêu đề, mô tả, ảnh bìa mặc định tại đây.
 */
export const DEFAULT_OG = {
  title: 'Thiệp Mời Cưới Tuấn Huy & Thanh Huyền (17/01/2027)',
  description:
    'Trân trọng kính mời bạn đến chung vui trong ngày trọng đại của Tuấn Huy & Thanh Huyền vào ngày 17/01/2027.',
  image: '/og-thiep.jpg',
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: 'Thiệp mời cưới Tuấn Huy & Thanh Huyền - 17/01/2027',
}

/**
 * Cấu hình tĩnh cho từng đường dẫn thiệp cưới (ưu tiên cao nhất nếu muốn ghi đè).
 * Hệ thống cũng tự động lấy dữ liệu động từ database (/api/wedding) cho các thiệp mới tạo.
 *
 * Ví dụ thêm thiệp mới:
 * 'van-thinh-phuong-mai': {
 *   title: 'Thiệp Mời Cưới Văn Thịnh & Phương Mai',
 *   description: 'Trân trọng kính mời bạn đến dự lễ thành hôn...',
 *   image: '/og-van-thinh-phuong-mai.jpg',
 *   weddingDate: '2027-02-14',
 * }
 */
export const OG_OVERRIDES_BY_SLUG = {
  'chu-re-co-dau': { ...DEFAULT_OG },
}
