import type { VaiTro } from '@/shared/models';

/** Đường dẫn theo vai trò; bảo vệ chỉ có không gian chức năng riêng, không dùng khu quản trị. */
export function duongMacDinh({ vaiTro, khuTrucId, congTruc }: { vaiTro: VaiTro; khuTrucId?: number | null; congTruc?: string | null }) {
  if (vaiTro === 'ADMIN') return '/admin/bai-xe';
  if (vaiTro === 'BAO_VE') return khuTrucId ? '/tram-khu' : congTruc ? '/tram-cong' : '/bao-ve'; // trực một chỗ: chỉ có màn hình của chỗ đó
  return '/tim-xe';
}

export function duongTaiKhoan(vaiTro: VaiTro) {
  if (vaiTro === 'ADMIN') return { taiKhoan: '/admin/tai-khoan-cua-toi', doiMatKhau: '/admin/doi-mat-khau' };
  if (vaiTro === 'BAO_VE') return { taiKhoan: '/bao-ve/tai-khoan', doiMatKhau: '/bao-ve/doi-mat-khau' };
  return { taiKhoan: '/tai-khoan', doiMatKhau: '/doi-mat-khau' };
}
