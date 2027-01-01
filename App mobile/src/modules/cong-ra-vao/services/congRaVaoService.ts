// Chép từ nha_de_xe/frontend/src/modules/cong-ra-vao/services/congRaVaoService.ts (chỉ phần Khách), sửa ở web thì nhớ sửa ở đây.
// App chỉ dành cho người dùng: không chép các hàm Admin (màn hình cổng, camera, mở barie tay).
import type { RaVaoCuaToi } from '../models';
import type { IHttpClient } from '@/shared/api/httpClient';

export interface ICongRaVaoService {
  layRaVaoCuaToi(): Promise<RaVaoCuaToi>;
  /** dongY = true: "Cho xe ra"; false: "Không phải tôi, giữ xe lại" (báo nghi mất xe). */
  nguoiDungXeTraLoi(yeuCauId: number, dongY: boolean): Promise<void>;
  /** "Tôi bấm nhầm": rút lại "Không phải tôi" trong 60 giây. Cổng không tự mở. */
  rutLaiKhongPhaiToi(yeuCauId: number): Promise<void>;
  /** "Xe đã an toàn, bỏ nghi mất": chỉ chủ xe, sau khi bảo vệ đã giữ xe. Cổng không mở. */
  boNghiMat(luotGuiId: number): Promise<void>;
  /** Ảnh camera cổng ra vừa chụp, dạng data URI để hiện bằng <Image>. */
  layAnhCongRa(luotGuiId: number): Promise<string>;
  baoMatXe(luotGuiId: number): Promise<void>;
}

export class ApiCongRaVaoService implements ICongRaVaoService {
  constructor(private readonly http: IHttpClient) {}
  layRaVaoCuaToi() { return this.http.get<RaVaoCuaToi>('/api/ra-vao'); }
  nguoiDungXeTraLoi(id: number, dongY: boolean) { return this.http.put<void>(`/api/ra-vao/yeu-cau/${id}`, { dongY }); }
  rutLaiKhongPhaiToi(id: number) { return this.http.put<void>(`/api/ra-vao/yeu-cau/${id}/rut-lai`); }
  boNghiMat(luotGuiId: number) { return this.http.put<void>(`/api/ra-vao/luot/${luotGuiId}/bo-nghi-mat`); }
  async layAnhCongRa(luotGuiId: number) {
    const blob = await this.http.getBlob(`/api/ra-vao/luot/${luotGuiId}/anh-ra`);
    return new Promise<string>((ok, loi) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => loi(new Error('Không đọc được ảnh ở cổng ra.'));
      r.readAsDataURL(blob);
    });
  }
  baoMatXe(id: number) { return this.http.post<void>(`/api/ra-vao/luot/${id}/bao-mat`, { lyDo: null }); }
}
