import { describe, expect, it } from 'vitest';
import type { KetQuaCameraKhu } from '../models';
import { boDaRo, themChoChon } from './choChonBien';

const kq = (...ungVien: string[]) => ({ ungVien, bienSo: null }) as unknown as KetQuaCameraKhu;

describe('hàng chờ chọn biển ở màn hình khu', () => {
  it('cùng một xe đọc lại thì chỉ giữ lần sau, tối đa 3 xe', () => {
    const a = kq('29B112345', '29B112346'), a2 = kq('29B112346', '29B112348');
    expect(themChoChon([a], a2)).toEqual([a2]);
    const ds = [kq('A'), kq('B'), kq('C'), kq('D')].reduce(themChoChon, [] as KetQuaCameraKhu[]);
    expect(ds.map((x) => x.ungVien![0])).toEqual(['D', 'C', 'B']);
  });
  it('biển đã rõ thì bỏ khỏi hàng chờ, chưa biết biển thì giữ nguyên', () => {
    const ds = [kq('A', 'B'), kq('C')];
    expect(boDaRo(ds, 'B')).toEqual([ds[1]]);
    expect(boDaRo(ds, null)).toEqual(ds);
  });
});
