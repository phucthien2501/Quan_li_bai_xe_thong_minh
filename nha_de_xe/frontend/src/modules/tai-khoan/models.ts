// Module TaiKhoan: phiên đăng nhập.
import type { VaiTro } from '@/shared/models';

export interface PhienDangNhap {
  token: string;
  id: number;
  hoTen: string;
  vaiTro: VaiTro;
  /** Đăng nhập bằng mật khẩu tạm Admin cấp: phải đặt mật khẩu mới trước khi dùng tiếp (API cũng chặn). */
  phaiDoiMatKhau?: boolean;
  /** Tài khoản bảo vệ trực một khu: chỉ mở màn hình của khu này (API cũng chặn). Trống: không trực khu. */
  khuTrucId?: number | null;
  /** Tài khoản trực cổng. Bảo vệ không trực khu, không trực cổng là giám sát toàn bãi (chỉ xem). */
  congTruc?: 'VAO' | 'RA' | null;
}

/** Thông tin tài khoản đang đăng nhập (trang Tài khoản). */
export interface ThongTinCuaToi {
  id: number;
  hoTen: string;
  sdt: string;
  email: string | null;
  vaiTro: VaiTro;
  taoLuc: string;
  /** Tài khoản bảo vệ tạo theo khu: không có số điện thoại, đăng nhập bằng tên này. */
  tenDangNhap?: string | null;
}
