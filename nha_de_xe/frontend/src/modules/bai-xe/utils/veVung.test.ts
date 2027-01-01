import { describe, expect, it } from 'vitest';
import { oChuaVe, oTaiDiem, trongDaGiac, vungTuKeo } from './veVung';

describe('vungTuKeo', () => {
  it('kéo ngược hướng vẫn ra cùng khung', () => {
    const v = { x: 0.1, y: 0.2, rong: 0.3, cao: 0.1 };
    expect(vungTuKeo({ x: 0.1, y: 0.2 }, { x: 0.4, y: 0.3 })).toEqual(v);
    expect(vungTuKeo({ x: 0.4, y: 0.3 }, { x: 0.1, y: 0.2 })).toEqual(v);
  });
  it('kéo ra ngoài ảnh thì cắt ở mép, không vượt quá 1', () => {
    const v = vungTuKeo({ x: 0.87654, y: 0.5 }, { x: 1.3, y: 1.2 })!;
    expect(v.x + v.rong).toBeLessThanOrEqual(1.0001);
    expect(v.y + v.cao).toBeLessThanOrEqual(1.0001);
    expect(v.rong).toBeCloseTo(0.1235, 3);
  });
  it('bấm nhầm (kéo quá ngắn) không tạo khung', () => {
    expect(vungTuKeo({ x: 0.5, y: 0.5 }, { x: 0.505, y: 0.9 })).toBeNull();
  });
});

describe('chọn ô', () => {
  const vung = new Map([[1, { x: 0, y: 0, rong: 0.5, cao: 0.5 }], [2, { x: 0.1, y: 0.1, rong: 0.1, cao: 0.1 }], [3, null]]);
  it('khung chồng nhau: lấy khung nhỏ hơn', () => {
    expect(oTaiDiem({ x: 0.15, y: 0.15 }, vung)).toBe(2);
    expect(oTaiDiem({ x: 0.4, y: 0.4 }, vung)).toBe(1);
    expect(oTaiDiem({ x: 0.9, y: 0.9 }, vung)).toBeNull();
  });
  it('ô chưa vẽ kế tiếp, vòng lại từ đầu', () => {
    const ds = [{ oId: 3 }, { oId: 1 }, { oId: 2 }];
    expect(oChuaVe(ds, vung, 2)).toBe(3);
    expect(oChuaVe(ds, new Map(vung).set(3, { x: 0, y: 0, rong: 1, cao: 1 }), 2)).toBeNull();
  });
});

describe('trongDaGiac', () => {
  it('ô nghiêng: góc khung đứng bao quanh không tính là trong ô', () => {
    const thoi = [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }];
    expect(trongDaGiac({ x: 0.5, y: 0.5 }, thoi)).toBe(true);
    expect(trongDaGiac({ x: 0.1, y: 0.1 }, thoi)).toBe(false);
  });
});
