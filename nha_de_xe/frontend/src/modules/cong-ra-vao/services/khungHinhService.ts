import type { IHttpClient } from '@/shared/api/httpClient';

/** Một nguồn hình: camera góc cao của một khu ô tô trên một máy trạm. khoa: khu-{id khu}. */
export interface KhungHinh {
  khoa: string; nguonId: number; tenNguon: string;
  /** Khung gần nhất đã có từ bao lâu, tính ở máy chủ lúc trả lời (không so giờ hai máy). */
  tuoiMs: number;
  tat: boolean;
  /** Thay đổi gần nhất camera thấy, VD "Ô C1: có xe". */
  ketQua: string | null;
  /** JPEG base64; null: không có khung mới so với lần hỏi trước. */
  anh: string | null;
}
export interface DanhSachKhungHinh { lucMs: number; ds: KhungHinh[] }

/** Đường truyền hình từ máy trạm ở khu ô tô tới màn hình giám sát tổng. */
export interface IKhungHinhService {
  gui(khoa: string, anh: Blob, ketQua: string | null): Promise<void>;
  /** Người trực bấm Tắt camera. */
  tat(khoa: string): Promise<void>;
  lay(sau: number): Promise<DanhSachKhungHinh>;
}

export class ApiKhungHinhService implements IKhungHinhService {
  constructor(private readonly http: IHttpClient) {}
  gui(khoa: string, anh: Blob, ketQua: string | null) {
    const f = new FormData();
    f.append('anh', anh, 'khung.jpg');
    if (ketQua) f.append('ketQua', ketQua);
    return this.http.putForm<void>(`/api/bao-ve/khung-hinh/${khoa}`, f);
  }
  tat(khoa: string) { return this.http.del<void>(`/api/bao-ve/khung-hinh/${khoa}`); }
  lay(sau: number) { return this.http.get<DanhSachKhungHinh>(`/api/bao-ve/khung-hinh?sau=${sau}`); }
}
