import { expect, it } from 'vitest';
import { gopLanQuet, type TrangThaiQuet } from './onDinhKetQua';

it('đổi trạng thái khi thấy 3 lần liên tiếp, xe đi ngang 2 lần thì không đổi', () => {
  const trong = { coXe: false, doTinCay: 0.9 }, xe = { coXe: true, doTinCay: 0.95 };
  let t: TrangThaiQuet = { kq: trong, soLan: 0 };
  const quet = (...ds: (typeof xe)[]) => ds.map((k) => { const r = gopLanQuet(t, k); t = r; return r.doi; });
  expect(quet(xe, xe, trong)).toEqual([false, false, false]);
  expect(t).toMatchObject({ kq: trong, soLan: 0 });
  expect(quet(xe, xe, xe)).toEqual([false, false, true]);
  expect(t.kq).toEqual(xe);
});
it('lần đầu nhận ngay, khung quá nhỏ thì giữ nguyên', () => {
  expect(gopLanQuet({ kq: null, soLan: 0 }, { coXe: true, doTinCay: 0.8 }).kq?.coXe).toBe(true);
  expect(gopLanQuet({ kq: { coXe: true, doTinCay: 0.8 }, soLan: 1 }, { coXe: null, doTinCay: null }).kq?.coXe).toBe(true);
});
