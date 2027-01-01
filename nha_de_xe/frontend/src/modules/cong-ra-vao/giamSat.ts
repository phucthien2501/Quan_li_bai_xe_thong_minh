import type { KhuCho } from '@/modules/tim-xe/models';
import { LOAI_O_TO, maSoDoCua } from '@/modules/tim-xe/soDoBai';
import type { CameraMo } from './camera/useCameraToanKhu';
import type { KhungHinh } from './services/khungHinhService';

/** Tính toán của màn hình giám sát tổng, tách khỏi giao diện để kiểm thử. */

export type Trang = 'tat-ca' | 'xe-may' | 'o-to-1' | 'o-to-2';
/** Một chỗ có camera, kể cả khi chưa máy trạm nào gửi hình. */
export interface ViTri { id: string; khoa: string; ten: string; khuId: number; trang: Exclude<Trang, 'tat-ca'> }
/** Hình đã nhận: thông tin lần hỏi gần nhất + ảnh mới nhất đang giữ. */
export interface NguonHinhNhan extends Omit<KhungHinh, 'anh'> { anh: string | null }
/** cam: camera toàn khu xe máy cắm vào máy giám sát. nguon: hình máy khu ô tô gửi về. */
export interface O extends ViTri { nguon: NguonHinhNhan | null; cam?: CameraMo }

/** Máy trạm gửi 2 giây một khung: quá 10 giây là mất tín hiệu. Mất quá 10 phút thì thôi báo động (máy đã nghỉ). */
export const MAT_TIN_HIEU_MS = 10_000;
export const THOI_BAO_MS = 10 * 60_000;

/** Mỗi khu để xe một camera toàn khu. Không gồm camera đọc biển ở cổng bãi và ở lối vào / ra của khu. */
export function cacViTri(khu: KhuCho[]): ViTri[] {
  const dung = khu.filter((k) => k.dangDung !== false);
  const oTo = dung.filter((k) => k.loaiXeId === LOAI_O_TO)
    .sort((a, b) => (maSoDoCua(a) ?? a.ten).localeCompare(maSoDoCua(b) ?? b.ten, 'vi'));
  const nua = Math.ceil(oTo.length / 2);
  return [
    ...dung.filter((k) => k.loaiXeId !== LOAI_O_TO).map((k): ViTri => ({ id: `khu-${k.id}`, khoa: `khu-${k.id}`, ten: k.ten, khuId: k.id, trang: 'xe-may' })),
    ...oTo.map((k, i): ViTri => ({ id: `khu-${k.id}`, khoa: `khu-${k.id}`, ten: k.ten, khuId: k.id, trang: i < nua ? 'o-to-1' : 'o-to-2' })),
  ];
}

/** Ghép vị trí với hình. Khu xe máy: camera của máy này. Khu ô tô: hình máy khu gửi về; một khu có hai máy cùng đang gửi thì mỗi máy một ô, ghi tên máy. */
export function ghepHinh(viTri: ViTri[], nguon: NguonHinhNhan[], cam: Record<string, CameraMo> = {}): O[] {
  return viTri.flatMap((v): O[] => {
    if (v.trang === 'xe-may') return [{ ...v, nguon: null, cam: cam[v.id] }];
    const cua = nguon.filter((n) => n.khoa === v.khoa).sort((a, b) => a.tuoiMs - b.tuoiMs);
    const song = cua.filter((n) => !n.tat && n.tuoiMs < THOI_BAO_MS);
    if (song.length > 1) return song.sort((a, b) => a.nguonId - b.nguonId).map((n) => ({ ...v, ten: n.tenNguon || v.ten, id: `${v.id}.${n.nguonId}`, nguon: n }));
    return [{ ...v, nguon: song[0] ?? cua[0] ?? null }];
  });
}

export type TinHieu = 'song' | 'mat' | 'tat' | 'chua';
/** choThemMs: thời gian đã trôi từ lần hỏi máy chủ gần nhất. */
export function tinHieu(o: O, choThemMs = 0): TinHieu {
  if (o.cam) return o.cam.tt === 'dang-mo' ? 'chua' : o.cam.tt;
  if (!o.nguon) return 'chua';
  if (o.nguon.tat) return 'tat';
  return o.nguon.tuoiMs + choThemMs > MAT_TIN_HIEU_MS ? 'mat' : 'song';
}

/** Lý do ô phải viền đỏ; null: bình thường. */
export function lyDoCanhBao(o: O, khu: KhuCho | undefined, choThemMs = 0): string | null {
  const th = tinHieu(o, choThemMs);
  if (th === 'mat' && (o.cam || o.nguon!.tuoiMs + choThemMs < THOI_BAO_MS)) return 'Mất tín hiệu';
  if (khu?.muc === 'DAY') return 'Khu đầy';
  return null;
}

const KHE = 6;
const NHO_NHAT = 170;
/** Số cột để n khung 16:9 to nhất mà vẫn vừa khít. Màn hình quá nhỏ (điện thoại): khung giữ cỡ tối thiểu và lưới cuộn. */
export function tinhLuoi(n: number, rong: number, cao: number): { cot: number; hang: number; cuon: boolean } {
  let tot = { cot: 1, hang: Math.max(1, n), canh: 0 };
  for (let cot = 1; cot <= n; cot++) {
    const hang = Math.ceil(n / cot);
    const canh = Math.min((rong - KHE * (cot - 1)) / cot, ((cao - KHE * (hang - 1)) / hang) * 16 / 9);
    if (canh > tot.canh) tot = { cot, hang, canh };
  }
  if (tot.canh >= NHO_NHAT) return { cot: tot.cot, hang: tot.hang, cuon: false };
  const cot = Math.max(1, Math.floor((rong + KHE) / (NHO_NHAT + KHE)));
  return { cot, hang: Math.ceil(n / cot), cuon: true };
}

/** "Ô tô A–I" theo các khu thật sự có trên trang. */
export function tenTrangOTo(viTri: ViTri[], khu: KhuCho[], trang: Trang): string {
  const ma = viTri.filter((v) => v.trang === trang).map((v) => { const k = khu.find((x) => x.id === v.khuId); return (k && maSoDoCua(k)) ?? v.ten; });
  return ma.length === 0 ? 'Ô tô' : `Ô tô ${ma.length > 1 ? `${ma[0]}–${ma[ma.length - 1]}` : ma[0]}`;
}
