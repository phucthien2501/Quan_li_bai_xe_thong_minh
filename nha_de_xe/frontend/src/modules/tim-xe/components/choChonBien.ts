import type { KetQuaCameraKhu } from '../models';

const TOI_DA = 3;

/** Thêm biển AI chưa chắc vào hàng chờ người chọn: mới nhất lên đầu, cùng một xe (chung biển gợi ý) chỉ giữ lần đọc sau, tối đa 3. */
export function themChoChon(ds: KetQuaCameraKhu[], kq: KetQuaCameraKhu): KetQuaCameraKhu[] {
  const moi = new Set(kq.ungVien ?? []);
  return [kq, ...ds.filter((x) => !(x.ungVien ?? []).some((b) => moi.has(b)))].slice(0, TOI_DA);
}

/** Đã đọc rõ (hoặc người đã chọn) một biển: bỏ dòng chờ có biển đó trong gợi ý. */
export function boDaRo(ds: KetQuaCameraKhu[], bienSo: string | null): KetQuaCameraKhu[] {
  return bienSo ? ds.filter((x) => !(x.ungVien ?? []).includes(bienSo)) : ds;
}
