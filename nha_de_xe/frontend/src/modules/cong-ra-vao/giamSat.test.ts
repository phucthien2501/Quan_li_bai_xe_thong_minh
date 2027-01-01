import { describe, expect, it } from 'vitest';
import type { KhuCho } from '@/modules/tim-xe/models';
import { cacViTri, ghepHinh, lyDoCanhBao, tenTrangOTo, tinhLuoi, tinHieu, type NguonHinhNhan } from './giamSat';

const khu = (id: number, ten: string, loaiXeId: number, them: Partial<KhuCho> = {}): KhuCho =>
  ({ id, ten, loaiXeId, sucChua: 10, soXe: 0, soGiu: 0, conLai: 10, muc: 'CON_NHIEU', khoangCachTuCong: null, ...them });
const nguon = (khoa: string, nguonId: number, them: Partial<NguonHinhNhan> = {}): NguonHinhNhan =>
  ({ khoa, nguonId, tenNguon: `Khu ${nguonId}`, tuoiMs: 500, tat: false, ketQua: null, anh: 'x', ...them });

const bai = [khu(1, 'Khu R', 2), khu(2, 'Khu S', 2), khu(3, 'Khu B1', 2), khu(4, 'Khu B2', 2), ...[...'QABCDEFGHIJKLMNOP'].map((c, i) => khu(10 + i, `Khu ${c}`, 1))];

describe('giám sát tổng', () => {
  it('bãi hiện tại có 21 khung: R, S, B1, B2 và 17 khu ô tô, chia ba trang', () => {
    const v = cacViTri(bai);
    expect(v).toHaveLength(21);
    expect(v.slice(0, 5).map((x) => x.ten)).toEqual(['Khu R', 'Khu S', 'Khu B1', 'Khu B2', 'Khu A']);
    expect(new Set(v.map((x) => x.id)).size).toBe(21);
    expect(['xe-may', 'o-to-1', 'o-to-2'].map((t) => v.filter((x) => x.trang === t).length)).toEqual([4, 9, 8]);
    expect([tenTrangOTo(v, bai, 'o-to-1'), tenTrangOTo(v, bai, 'o-to-2')]).toEqual(['Ô tô A–I', 'Ô tô J–Q']);
  });

  it('khu tạm tắt không chiếm khung', () => {
    expect(cacViTri([khu(1, 'Khu R', 2), khu(9, 'Khu A', 1, { dangDung: false })])).toHaveLength(1);
  });

  it('lưới vừa khít màn hình; màn nhỏ thì cuộn', () => {
    expect(tinhLuoi(25, 1900, 960)).toEqual({ cot: 5, hang: 5, cuon: false });
    expect(tinhLuoi(25, 1346, 600)).toEqual({ cot: 5, hang: 5, cuon: false });
    expect(tinhLuoi(21, 1900, 960)).toEqual({ cot: 5, hang: 5, cuon: false });
    expect(tinhLuoi(8, 1900, 960)).toEqual({ cot: 3, hang: 3, cuon: false });
    expect(tinhLuoi(25, 380, 700)).toMatchObject({ cot: 2, cuon: true });
  });

  it('khu xe máy lấy camera cắm ở máy giám sát, không lấy hình gửi về', () => {
    const v = cacViTri(bai).filter((x) => x.trang === 'xe-may');
    expect(v.map((x) => x.id)).toEqual(['khu-1', 'khu-2', 'khu-3', 'khu-4']);
    const o = ghepHinh(v, [nguon('khu-1', 5)], {
      'khu-2': { tt: 'song', video: null, loi: null }, 'khu-3': { tt: 'tat', video: null, loi: null }, 'khu-4': { tt: 'mat', video: null, loi: 'x' },
    });
    expect(o.map((x) => tinHieu(x))).toEqual(['chua', 'song', 'tat', 'mat']);
    expect(o.map((x) => lyDoCanhBao(x, undefined))).toEqual([null, null, null, 'Mất tín hiệu']);
  });

  it('một khu hai máy cùng gửi thì tách hai ô; một máy đã nghỉ thì còn một ô', () => {
    const v = cacViTri(bai).filter((x) => x.khoa === 'khu-11');
    expect(ghepHinh(v, [nguon('khu-11', 5), nguon('khu-11', 6)]).map((o) => [o.id, o.ten])).toEqual([['khu-11.5', 'Khu 5'], ['khu-11.6', 'Khu 6']]);
    expect(ghepHinh(v, [nguon('khu-11', 5, { tat: true, tuoiMs: 10 }), nguon('khu-11', 6)]).map((o) => o.nguon?.nguonId)).toEqual([6]);
    expect(ghepHinh(v, [])[0].nguon).toBeNull();
  });

  it('viền đỏ khi mất tín hiệu, khu đầy', () => {
    const [v] = cacViTri(bai).filter((x) => x.khoa === 'khu-11');
    const o = (n: Partial<NguonHinhNhan>) => ghepHinh([v], [nguon('khu-11', 5, n)])[0];
    expect(lyDoCanhBao(o({}), bai[0])).toBeNull();
    expect(lyDoCanhBao(o({}), bai[0], 11_000)).toBe('Mất tín hiệu');
    expect(lyDoCanhBao(o({ tuoiMs: 700_000 }), bai[0])).toBeNull();
    expect(tinHieu(o({ tuoiMs: 700_000 }))).toBe('mat');
    expect(lyDoCanhBao(o({ tat: true }), khu(1, 'Khu R', 2, { muc: 'DAY' }))).toBe('Khu đầy');
    expect(lyDoCanhBao(o({ tat: true, tuoiMs: 60_000 }), bai[0])).toBeNull();
  });
});
