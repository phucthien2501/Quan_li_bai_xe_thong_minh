import type { IHttpClient } from '@/shared/api/httpClient';

export interface TaiKhoanAdmin {
  id: number; hoTen: string; sdt: string; email: string | null; vaiTro: 'ADMIN' | 'USER' | 'BAO_VE';
  trangThai: 'HOAT_DONG' | 'KHOA' | string; dangNhapLuc: string | null; dangTamKhoaDangNhap: boolean; taoLuc: string;
  /** Tài khoản bảo vệ tạo theo khu: tên đăng nhập và khu trực / cổng trực (cả hai null: giám sát toàn bãi). */
  tenDangNhap: string | null; khuTrucId: number | null; congTruc: Cong | null;
}
type Cong = 'VAO' | 'RA';
/** Chỗ trực của tài khoản bảo vệ mới. toanBai: giám sát, chỉ xem. */
export type ChoTruc = { khuId: number } | { cong: Cong } | { toanBai: true };
export interface TaiKhoanBaoVeMoi { id: number; hoTen: string; tenDangNhap: string; khuTrucId: number | null; matKhauTam: string; phaiDoiMatKhau: boolean }

/** Admin xem / khoá / mở khoá tài khoản (module TaiKhoan). */
export interface IAdminTaiKhoanService {
  layDanhSach(tuKhoa?: string, trangThai?: string): Promise<TaiKhoanAdmin[]>;
  khoa(id: number): Promise<void>;
  moKhoa(id: number): Promise<void>;
  /** xoaHan = false: còn lịch sử gửi xe / thanh toán nên máy chủ chỉ xoá thông tin cá nhân và cách đăng nhập. */
  xoa(id: number): Promise<{ xoaHan: boolean }>;
  sua(id: number, duLieu: { hoTen: string; sdt: string; email: string }): Promise<void>;
  /** Cấp mật khẩu tạm (khách không nhận được email khôi phục). Mật khẩu chỉ trả về một lần. */
  capMatKhauTam(id: number): Promise<{ matKhauTam: string }>;
  taoBaoVe(cho: ChoTruc): Promise<TaiKhoanBaoVeMoi>;
}

export class ApiAdminTaiKhoanService implements IAdminTaiKhoanService {
  constructor(private readonly http: IHttpClient) {}
  layDanhSach(tuKhoa?: string, trangThai?: string) {
    const q = new URLSearchParams();
    if (tuKhoa?.trim()) q.set('tuKhoa', tuKhoa.trim());
    if (trangThai) q.set('trangThai', trangThai);
    const s = q.toString();
    return this.http.get<TaiKhoanAdmin[]>(`/api/admin/tai-khoan${s ? `?${s}` : ''}`);
  }
  khoa(id: number) { return this.http.put<void>(`/api/admin/tai-khoan/${id}/khoa`); }
  moKhoa(id: number) { return this.http.put<void>(`/api/admin/tai-khoan/${id}/mo-khoa`); }
  xoa(id: number) { return this.http.del<{ xoaHan: boolean }>(`/api/admin/tai-khoan/${id}`); }
  sua(id: number, duLieu: { hoTen: string; sdt: string; email: string }) { return this.http.put<void>(`/api/admin/tai-khoan/${id}`, duLieu); }
  capMatKhauTam(id: number) { return this.http.post<{ matKhauTam: string }>(`/api/admin/tai-khoan/${id}/mat-khau-tam`); }
  taoBaoVe(cho: ChoTruc) { return this.http.post<TaiKhoanBaoVeMoi>('/api/admin/tai-khoan/bao-ve', cho); }
}
