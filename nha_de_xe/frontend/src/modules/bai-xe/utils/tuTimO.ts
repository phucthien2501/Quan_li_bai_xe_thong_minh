import type { OTrenAnh, VungO } from '../models';
import { dienTich, giao } from './veVung';

/** Giống máy chủ (TheoDoiODo): AI khoanh cùng một chỗ 5 lần quét liên tiếp (khoảng 10 giây) thì chỗ đó thành một ô. */
export const SO_LAN_THANH_O = 5;
export interface OTheoDoi { vung: VungO; coXe: boolean; lan: number }

const iou = (a: VungO, b: VungO) => { const g = giao(a, b); return g / (dienTich(a) + dienTich(b) - g + 1e-12); };

/** Hai khung cùng là một chỗ đỗ: trùng nhiều, hoặc khung này gần như nằm trong khung kia. */
export const cungCho = (a: VungO, b: VungO) => iou(a, b) >= 0.35 || giao(a, b) / Math.min(dienTich(a), dienTich(b)) >= 0.6;

/** Bỏ các khung đã thuộc ô biết rồi và các khung trùng nhau (khung chắc hơn đứng trước thì được giữ). */
export function locOMoi<T extends { vung: VungO }>(ds: T[], daBiet: VungO[]): T[] {
  const giu: T[] = [];
  for (const o of ds) if (![...daBiet, ...giu.map((g) => g.vung)].some((b) => cungCho(b, o.vung))) giu.push(o);
  return giu;
}
/** Xếp hàng xa camera trước, trái sang phải, để đánh số theo thứ tự nhìn thấy trên hình. */
export function xepTheoHang<T extends { vung: VungO }>(ds: T[]): T[] {
  const hang = (v: VungO) => Math.floor((v.y + v.cao) * 8);
  return [...ds].sort((a, b) => hang(a.vung) - hang(b.vung) || a.vung.x - b.vung.x);
}

/** Một lần quét video: chỗ nào thấy lại thì thêm một lần, đủ số lần thì thành ô mới. Khung khoanh nhầm thoáng qua không bao giờ đủ. */
export function gopOThay(cu: OTheoDoi[], thay: Pick<OTrenAnh, 'vung' | 'coXe'>[]): { dangXem: OTheoDoi[]; oMoi: OTheoDoi[] } {
  const ds = thay.map(({ vung, coXe }): OTheoDoi => {
    const c = cu.find((x) => iou(x.vung, vung) > 0.7);
    return c ? { vung: c.vung, coXe, lan: c.lan + 1 } : { vung, coXe, lan: 1 };
  });
  return { dangXem: ds.filter((x) => x.lan < SO_LAN_THANH_O), oMoi: xepTheoHang(ds.filter((x) => x.lan >= SO_LAN_THANH_O)) };
}
