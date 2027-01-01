import { describe, expect, it } from 'vitest';
import type { LuotGui } from './models';
import { luotDangMoTheoXe, tinNghiMat } from './useTrangThaiLuot';

const luot = (id: number, xeId: number, trangThai: LuotGui['trangThai'], thoiGianRa: string | null = null): LuotGui =>
  ({ id, xeId, bienSo: '34B372416', thoiGianVao: '2027-01-01T16:49:00', thoiGianRa, trangThai });

describe('trạng thái lượt gửi trên thẻ xe', () => {
  it('chỉ lấy lượt đang mở, lượt cũ đã ra không đè lên', () => {
    const m = luotDangMoTheoXe([luot(3, 1, 'NGHI_MAT'), luot(2, 1, 'DA_RA', '2026-12-31T08:00:00'), luot(1, 2, 'DA_RA', '2026-12-30T08:00:00')]);
    expect([...m].map(([xe, l]) => [xe, l.id, l.trangThai])).toEqual([[1, 3, 'NGHI_MAT']]);
    expect(luotDangMoTheoXe(undefined).size).toBe(0);
  });
  it('bảo vệ đã giữ xe thì đổi câu, không bắt chủ xe ra gặp bảo vệ nữa', () => {
    expect(tinNghiMat({ giuXeLuc: null })).toContain('gặp bảo vệ');
    expect(tinNghiMat({ giuXeLuc: '2027-01-01T17:05:00' })).toContain('đã giữ xe an toàn');
  });
});
