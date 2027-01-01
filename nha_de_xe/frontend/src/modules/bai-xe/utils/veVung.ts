import type { VungO } from '../models';

/** Một điểm trên ảnh, tỉ lệ 0..1. */
export interface Diem { x: number; y: number }

const kep = (v: number) => Math.min(1, Math.max(0, v));
/** Máy chủ lưu 4 chữ số thập phân; làm tròn xuống để x + rong không vượt quá 1. */
const tron = (v: number) => Math.floor(v * 1e4 + 1e-6) / 1e4;

/** Cạnh nhỏ nhất của khung (1 % ảnh): kéo ngắn hơn thì coi là bấm nhầm. */
export const CANH_TOI_THIEU = 0.01;

/** Hình chữ nhật giữa điểm nhấn và điểm thả (kéo theo hướng nào cũng được, ra ngoài ảnh thì cắt ở mép). null: quá nhỏ. */
export function vungTuKeo(a: Diem, b: Diem): VungO | null {
  const x = tron(kep(Math.min(a.x, b.x))), y = tron(kep(Math.min(a.y, b.y)));
  const rong = tron(kep(Math.max(a.x, b.x)) - x), cao = tron(kep(Math.max(a.y, b.y)) - y);
  return rong >= CANH_TOI_THIEU && cao >= CANH_TOI_THIEU ? { x, y, rong, cao } : null;
}

/** Ô có khung chứa điểm bấm; nhiều khung chồng nhau thì lấy khung nhỏ nhất. */
export function oTaiDiem(d: Diem, vung: Map<number, VungO | null>): number | null {
  let kq: number | null = null, nhoNhat = Infinity;
  vung.forEach((v, id) => {
    if (!v || d.x < v.x || d.y < v.y || d.x > v.x + v.rong || d.y > v.y + v.cao || (v.goc && !trongDaGiac(d, v.goc))) return;
    if (v.rong * v.cao < nhoNhat) { nhoNhat = v.rong * v.cao; kq = id; }
  });
  return kq;
}

/** Ô kế tiếp chưa có khung, tính từ sau ô vừa vẽ rồi vòng lại từ đầu. null: ô nào cũng có khung. */
export function oChuaVe(dsO: { oId: number }[], vung: Map<number, VungO | null>, sauO: number | null): number | null {
  const i = dsO.findIndex((o) => o.oId === sauO) + 1;
  return [...dsO.slice(i), ...dsO.slice(0, i)].find((o) => !vung.get(o.oId))?.oId ?? null;
}

/** Điểm có nằm trong đa giác không (khung nghiêng của ô). */
export function trongDaGiac(d: Diem, goc: Diem[]): boolean {
  let trong = false;
  for (let i = 0, j = goc.length - 1; i < goc.length; j = i++) {
    const a = goc[i], b = goc[j];
    if (a.y > d.y !== b.y > d.y && d.x < ((b.x - a.x) * (d.y - a.y)) / (b.y - a.y) + a.x) trong = !trong;
  }
  return trong;
}

export const gocCua = (v: VungO): Diem[] => v.goc ?? [{ x: v.x, y: v.y }, { x: v.x + v.rong, y: v.y }, { x: v.x + v.rong, y: v.y + v.cao }, { x: v.x, y: v.y + v.cao }];
/** Diện tích có dấu: dương khi 4 góc đi theo chiều kim đồng hồ trên ảnh. */
const dienTichDau = (d: Diem[]) => d.reduce((s, p, i) => { const q = d[(i + 1) % d.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
export const dienTich = (v: VungO) => Math.abs(dienTichDau(gocCua(v)));

/** Diện tích phần chung của hai ô, kể cả ô nghiêng (cắt a theo từng cạnh của b). */
export function giao(a: VungO, b: VungO): number {
  if (a.x >= b.x + b.rong || b.x >= a.x + a.rong || a.y >= b.y + b.cao || b.y >= a.y + a.cao) return 0;
  const q = gocCua(b), chieu = Math.sign(dienTichDau(q));
  let chung = gocCua(a);
  q.forEach((p, i) => {
    const k = q[(i + 1) % q.length], phia = (d: Diem) => chieu * ((k.x - p.x) * (d.y - p.y) - (k.y - p.y) * (d.x - p.x));
    chung = chung.flatMap((d, j) => {
      const r = chung[(j + 1) % chung.length], dd = phia(d), dr = phia(r), ra = dd >= 0 ? [d] : [];
      if (dd >= 0 !== dr >= 0) { const t = dd / (dd - dr); ra.push({ x: d.x + (r.x - d.x) * t, y: d.y + (r.y - d.y) * t }); }
      return ra;
    });
  });
  return Math.abs(dienTichDau(chung));
}
