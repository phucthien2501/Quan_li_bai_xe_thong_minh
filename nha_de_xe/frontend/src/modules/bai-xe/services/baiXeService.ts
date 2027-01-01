import type { CameraLenh, CameraBai, CauHinhBai, ChoTrong, KetQuaNhanDienO, KetQuaThuO, KhuLenh, KhuQuanLy, OCamera, OLenh, SoDoBai, TrangThaiO, VungO, VungOLenh, OTrenAnh } from '../models';
import type { IHttpClient } from '@/shared/api/httpClient';
import type { LoaiXeMa } from '@/shared/models';


export interface DuLieuCameraBaoVe { khu: Pick<KhuQuanLy, 'id' | 'ten' | 'sucChua' | 'dangDung'>[]; camera: CameraBai[] }
export interface XeBaoVe { luotGuiId: number; bienSo: string; loaiXe: LoaiXeMa; khuId: number | null; maO: string | null; tenChuXe: string }
export interface SoDoBaoVe { capNhatLuc: string; khu: { id: number; ten: string; soXe: number }[]; xeChuaDinhVi: XeBaoVe[]; xeTrongBai: XeBaoVe[] }

/** Mọi lời gọi API của module BaiXe. Trang chỉ biết interface này (DIP), không biết đường dẫn API. */
export interface IBaiXeService {
  laySoDoBai(): Promise<SoDoBai>;
  layCauHinh(): Promise<CauHinhBai>;
  layCauHinhBaoVe(): Promise<DuLieuCameraBaoVe>;
  laySoDoBaoVe(): Promise<SoDoBaoVe>;
  themKhu(l: KhuLenh): Promise<number>;
  suaKhu(id: number, l: KhuLenh): Promise<void>;
  xoaKhu(id: number): Promise<void>;
  themO(l: OLenh): Promise<number>;
  suaO(id: number, l: OLenh): Promise<void>;
  xoaO(id: number): Promise<void>;
  datTrangThaiO(id: number, trangThai: TrangThaiO): Promise<void>;
  themCamera(l: CameraLenh): Promise<number>;
  suaCamera(id: number, l: CameraLenh): Promise<void>;
  xoaCamera(id: number): Promise<void>;
  layChoTrong(): Promise<ChoTrong>;
  /** Camera ô đỗ: các ô của khu kèm vùng đã gán trên ảnh camera. */
  layVungO(khuId: number): Promise<OCamera[]>;
  /** apDung = false: chỉ xem AI thấy gì. true: cập nhật trạng thái các ô đã gán vùng. */
  /** tuDong: ảnh của camera tự quét, thấy trạng thái mới 3 lần liên tiếp mới đổi. */
  nhanDienO(khuId: number, anh: Blob, apDung: boolean, tuDong?: boolean): Promise<KetQuaNhanDienO>;
  ganVungO(khuId: number, ds: VungOLenh[]): Promise<number>;
  /** Trang thử, video: trạng thái các ô đã nhớ trên một khung hình, không đổi trạng thái ô nào. Kết quả cùng thứ tự khung. */
  thuNhanDienO(anh: File, khung: VungO[]): Promise<KetQuaThuO[]>;
  /** Tự khoanh ô trống và ô có xe trên ảnh bất kỳ, không đổi dữ liệu. */
  timO(anh: File): Promise<OTrenAnh[]>;
}

export class ApiBaiXeService implements IBaiXeService {
  constructor(private readonly http: IHttpClient) {}
  laySoDoBai() { return this.http.get<SoDoBai>('/api/admin/bai'); }
  layCauHinh() { return this.http.get<CauHinhBai>('/api/admin/bai/cau-hinh'); }
  layCauHinhBaoVe() { return this.http.get<DuLieuCameraBaoVe>('/api/bao-ve/bai/cau-hinh'); }
  laySoDoBaoVe() { return this.http.get<SoDoBaoVe>('/api/bao-ve/bai/so-do'); }
  async themKhu(l: KhuLenh) { return (await this.http.post<{ id: number }>('/api/admin/bai/khu', l)).id; }
  suaKhu(id: number, l: KhuLenh) { return this.http.put<void>(`/api/admin/bai/khu/${id}`, l); }
  xoaKhu(id: number) { return this.http.del<void>(`/api/admin/bai/khu/${id}`); }
  async themO(l: OLenh) { return (await this.http.post<{ id: number }>('/api/admin/bai/o', l)).id; }
  suaO(id: number, l: OLenh) { return this.http.put<void>(`/api/admin/bai/o/${id}`, l); }
  xoaO(id: number) { return this.http.del<void>(`/api/admin/bai/o/${id}`); }
  datTrangThaiO(id: number, trangThai: TrangThaiO) { return this.http.put<void>(`/api/admin/bai/o/${id}/trang-thai`, { trangThai }); }
  async themCamera(l: CameraLenh) { return (await this.http.post<{ id: number }>('/api/admin/bai/camera', l)).id; }
  suaCamera(id: number, l: CameraLenh) { return this.http.put<void>(`/api/admin/bai/camera/${id}`, l); }
  xoaCamera(id: number) { return this.http.del<void>(`/api/admin/bai/camera/${id}`); }
  layChoTrong() { return this.http.get<ChoTrong>('/api/bai/cho-trong'); }
  layVungO(khuId: number) { return this.http.get<OCamera[]>(`/api/admin/camera-o/khu/${khuId}`); }
  nhanDienO(khuId: number, anh: Blob, apDung: boolean, tuDong = false) {
    const f = new FormData();
    f.append('anh', anh, anh instanceof File ? anh.name : 'camera.jpg');
    return this.http.postForm<KetQuaNhanDienO>(`/api/admin/camera-o/khu/${khuId}/nhan-dien?apDung=${apDung}&tuDong=${tuDong}`, f);
  }
  thuNhanDienO(anh: File, khung: VungO[]) {
    const f = new FormData();
    f.append('anh', anh); f.append('khung', JSON.stringify(khung));
    return this.http.postForm<KetQuaThuO[]>('/api/admin/camera-o/thu', f);
  }
  timO(anh: File) {
    const f = new FormData();
    f.append('anh', anh);
    return this.http.postForm<OTrenAnh[]>('/api/admin/camera-o/tim', f);
  }
  async ganVungO(khuId: number, danhSach: VungOLenh[]) {
    return (await this.http.put<{ soO: number }>(`/api/admin/camera-o/khu/${khuId}/vung`, { danhSach })).soO;
  }
}
