import type { KetQuaThuO } from '../models';

/** Giống máy chủ (OnDinhTrangThaiO): thấy trạng thái mới 3 lần quét liên tiếp mới đổi, để người / xe đi ngang không làm ô nhấp nháy. */
export const SO_LAN_DOI = 3;

export interface TrangThaiQuet { kq: KetQuaThuO | null; /** Đã thấy trạng thái ngược lại mấy lần liên tiếp. */ soLan: number }

/** Gộp một lần quét vào trạng thái đang hiện. doi = true: vừa đổi hẳn trống ↔ có xe. */
export function gopLanQuet(cu: TrangThaiQuet, moi: KetQuaThuO): TrangThaiQuet & { doi: boolean } {
  if (moi.coXe == null) return { ...cu, soLan: 0, doi: false };
  if (cu.kq?.coXe == null || cu.kq.coXe === moi.coXe) return { kq: moi, soLan: 0, doi: false };
  return cu.soLan + 1 >= SO_LAN_DOI ? { kq: moi, soLan: 0, doi: true } : { kq: cu.kq, soLan: cu.soLan + 1, doi: false };
}
