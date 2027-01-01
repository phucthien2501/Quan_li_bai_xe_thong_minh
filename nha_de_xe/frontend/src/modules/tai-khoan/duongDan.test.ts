import { describe, expect, it } from 'vitest';
import { duongMacDinh, duongTaiKhoan } from './duongDan';

describe('điều hướng theo vai trò', () => {
  it('đưa Admin đến khu quản trị', () => {
    expect(duongMacDinh({ vaiTro: 'ADMIN' })).toBe('/admin/bai-xe');
    expect(duongTaiKhoan('ADMIN')).toEqual({ taiKhoan: '/admin/tai-khoan-cua-toi', doiMatKhau: '/admin/doi-mat-khau' });
  });

  it('đưa nhân viên bảo vệ đến màn hình giám sát riêng', () => {
    expect(duongMacDinh({ vaiTro: 'BAO_VE', khuTrucId: null })).toBe('/bao-ve');
    expect(duongTaiKhoan('BAO_VE')).toEqual({ taiKhoan: '/bao-ve/tai-khoan', doiMatKhau: '/bao-ve/doi-mat-khau' });
  });

  it('đưa bảo vệ trực một khu thẳng tới màn hình của khu', () => {
    expect(duongMacDinh({ vaiTro: 'BAO_VE', khuTrucId: 7 })).toBe('/tram-khu');
  });

  it('đưa tài khoản trực cổng thẳng tới màn hình của cổng', () => {
    expect(duongMacDinh({ vaiTro: 'BAO_VE', congTruc: 'RA' })).toBe('/tram-cong');
  });

  it('giữ người dùng thường ở khu chức năng khách', () => {
    expect(duongMacDinh({ vaiTro: 'USER' })).toBe('/tim-xe');
    expect(duongTaiKhoan('USER')).toEqual({ taiKhoan: '/tai-khoan', doiMatKhau: '/doi-mat-khau' });
  });
});
