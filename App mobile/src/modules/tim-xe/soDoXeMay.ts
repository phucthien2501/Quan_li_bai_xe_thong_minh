// Chép từ nha_de_xe/frontend/src/modules/tim-xe/soDoXeMay.ts, sửa ở web thì nhớ sửa ở đây.
import type { KhuCho } from './models';

/**
 * Khu XE MÁY trên ảnh "Phương án bố trí bãi đỗ xe" (so-do-bai.png).
 * Hiện chỉ làm xe máy: các chữ A–Q trên ảnh là bãi ô tô, KHÔNG hiện chấm (dữ liệu khu ô tô trong DB vẫn giữ để làm sau).
 *
 * Toạ độ x, y tính theo % chiều rộng / chiều cao ảnh, nên ảnh co giãn vẫn đúng chỗ. Muốn dời chấm thì sửa ở đây.
 * B1, B2 là hai tầng hầm, mỗi tầng một khu riêng (V036): số chỗ, camera, tài khoản bảo vệ riêng; chung lối xuống.
 */
export type MaSoDo = 'R' | 'S' | 'B1' | 'B2';

export interface KhuTrenSoDo { ma: MaSoDo; nhan: string; ten: string; x: number; y: number }

export const KHU_XE_MAY_TREN_SO_DO: readonly KhuTrenSoDo[] = [
  { ma: 'R', nhan: 'R', ten: 'R – Xe máy', x: 47.6, y: 27.2 },
  { ma: 'S', nhan: 'S', ten: 'S – Xe máy', x: 85, y: 27.8 },
  { ma: 'B1', nhan: 'B1', ten: 'B1 – Hầm xe máy', x: 66.9, y: 54 },
  { ma: 'B2', nhan: 'B2', ten: 'B2 – Hầm xe máy', x: 66.9, y: 69 },
];

/** Kích thước gốc của so-do-bai.png: lớp SVG vẽ đường dùng cùng tỉ lệ nên khớp ảnh ở mọi cỡ màn hình. */
export const KICH_THUOC_ANH = { rong: 683, cao: 342 } as const;

/** Cổng vào X (mũi tên vào bãi bên trái ảnh), tỉ lệ 0..1. "Bạn đang ở đây" khi vừa qua cổng. */
export const CONG_VAO_X = { x: 0.035, y: 0.41 } as const;

const LOAI_O_TO = 1;

/**
 * Khu trong DB ứng với chấm nào trên ảnh. Ưu tiên cột ma_so_do (backend trả maSoDo); khi chưa có thì suy theo tên:
 * "Khu R" / "R" → R, "Khu S" / "S" → S, "Khu B1" → B1. Khu ô tô và khu khác (ví dụ Khu C, D mẫu) → null.
 */
export function maSoDoCua(k: KhuCho): MaSoDo | null {
  if (k.loaiXeId === LOAI_O_TO) return null;
  const ma = k.maSoDo?.trim().toUpperCase();
  if (ma === 'R' || ma === 'S' || ma === 'B1' || ma === 'B2') return ma;
  if (ma) return null;
  const ten = k.ten.trim();
  const chu = /^(?:khu\s+)?(r|s|b1|b2)(?:\s*[-–]\s*xe\s*máy)?$/i.exec(ten)?.[1].toUpperCase();
  return chu ? (chu as MaSoDo) : null;
}

/** Chỉ các khu xe máy có trên bản đồ, theo thứ tự R, S, B1, B2. Khu ô tô và khu mẫu C, D bị bỏ (dữ liệu DB vẫn giữ). */
export function khuXeMayTrenSoDo(ds: KhuCho[] | undefined): KhuCho[] {
  const m = ghepKhuXeMay(ds);
  return KHU_XE_MAY_TREN_SO_DO.map((c) => m.get(c.ma)).filter((k): k is KhuCho => !!k);
}

/** Ghép danh sách khu từ API với 4 chấm xe máy trên ảnh (mỗi chấm lấy khu đầu tiên khớp). */
export function ghepKhuXeMay(ds: KhuCho[] | undefined): Map<MaSoDo, KhuCho> {
  const m = new Map<MaSoDo, KhuCho>();
  ds?.forEach((k) => { const ma = maSoDoCua(k); if (ma && !m.has(ma)) m.set(ma, k); });
  return m;
}
