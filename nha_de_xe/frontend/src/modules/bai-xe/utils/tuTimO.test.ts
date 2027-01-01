import { expect, it } from 'vitest';
import { cungCho, gopOThay, locOMoi, SO_LAN_THANH_O, xepTheoHang, type OTheoDoi } from './tuTimO';

const o = (x: number, y = 0.5, coXe = true) => ({ vung: { x, y, rong: 0.1, cao: 0.1 }, coXe });

it('thấy cùng một chỗ đủ số lần thì thành ô, kể cả ô trống; chỗ thoáng qua thì không', () => {
  let ds: OTheoDoi[] = [], moi: OTheoDoi[] = [];
  for (let i = 0; i < SO_LAN_THANH_O; i++) {
    expect(moi).toEqual([]);
    const r = gopOThay(ds, [o(0.3 + i * 0.001), o(0.7, 0.5, false), o(0.1 * i, 0.1)]);
    ds = r.dangXem; moi = r.oMoi;
  }
  expect(moi.map((x) => [x.vung.x, x.coXe])).toEqual([[0.3, true], [0.7, false]]);
  expect(ds).toHaveLength(1);
});
it('bỏ khung đã thuộc ô biết rồi và khung trùng, xếp trái sang phải theo hàng', () => {
  expect(xepTheoHang(locOMoi([o(0.7), o(0.5), o(0.51), o(0.1), o(0.8, 0.1)], [o(0.12).vung]))).toEqual([o(0.8, 0.1), o(0.5), o(0.7)]);
});
it('hai ô đỗ chéo cạnh nhau là hai chỗ, dù khung đứng bao quanh chồng nhau nhiều', () => {
  const cheo = (d: number) => ({ x: 0.1 + d, y: 0.1, rong: 0.3, cao: 0.3, goc: [{ x: 0.1 + d, y: 0.3 }, { x: 0.3 + d, y: 0.1 }, { x: 0.4 + d, y: 0.2 }, { x: 0.2 + d, y: 0.4 }] });
  const { goc: _a, ...dungA } = cheo(0), { goc: _b, ...dungB } = cheo(0.1);
  expect(cungCho(dungA, dungB)).toBe(true);
  expect(cungCho(cheo(0), cheo(0.1))).toBe(false);
  expect(cungCho(cheo(0), cheo(0.01))).toBe(true);
});
