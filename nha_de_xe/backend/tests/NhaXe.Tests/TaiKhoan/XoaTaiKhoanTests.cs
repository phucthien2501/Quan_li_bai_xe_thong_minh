using NhaXe.Modules.GoiCho.Application;
using NhaXe.Modules.GoiCho.Domain;
using NhaXe.Modules.NhomGiaDinh.Application;
using NhaXe.Modules.NhomGiaDinh.Domain;
using NhaXe.Modules.TaiKhoan.Application;
using NhaXe.SharedKernel;
using NhaXe.Tests.NhomGiaDinh;
using TK = NhaXe.Modules.TaiKhoan.Domain.TaiKhoan;

namespace NhaXe.Tests.TaiKhoan;

/// <summary>Admin xoá tài khoản: không có lịch sử thì xoá hẳn, có thì ẩn thông tin cá nhân; xe trong bãi / còn gói thì chặn.</summary>
public class XoaTaiKhoanTests
{
    private readonly FakeTaiKhoanRepository _repo = new();
    private readonly XoaTaiKhoanUseCase _uc;
    private readonly FakeXeRepository _xe = new();
    private readonly FakeCongRaVaoModule _cong = new();
    private readonly FakeNhomRepository _nhom = new();

    public XoaTaiKhoanTests()
    {
        _uc = new(_repo, new FakeHasher());
        _repo.Ds.Add(new TK(1, "Admin", "0900000001", "hash:123456", "ADMIN"));
        _repo.Ds.Add(new TK(2, "An", "0900000002", "hash:123456", "USER"));
        _repo.Ds.Add(new TK(3, "Admin 2", "0900000003", "hash:1", "ADMIN"));
    }

    private DangNhapUseCase DangNhap => new(_repo, new FakeHasher(), new FakeToken(), new FakeClock());
    private XoaMoiXeCuaTaiKhoanUseCase XoaXe => new(_xe, TaoModule.TraCuu(_cong), new FakeLuuTruTep(), new FakeClock());

    [Fact]
    public async Task Khong_co_lich_su_thi_xoa_han()
    {
        Assert.True((await _uc.ThucHienAsync(1, 2)).XoaHan);
        Assert.DoesNotContain(_repo.Ds, t => t.Id == 2);
    }

    [Fact]
    public async Task Co_lich_su_thi_an_thong_tin_va_dang_xuat()
    {
        _repo.ConLichSu = true;
        await DangNhap.ThucHienAsync(new DangNhapLenh("0900000002", "123456", "ma"));
        var tk = _repo.Ds[1];
        var phien = tk.PhienHienTai!;
        Assert.False((await _uc.ThucHienAsync(1, 2)).XoaHan);
        Assert.Equal((TK.DaXoa, null, null, "Tài khoản đã xoá #2"), (tk.TrangThai, tk.Sdt, tk.Email, tk.HoTen));
        Assert.False(await new TaiKhoanModule(_repo).PhienConHieuLucAsync(2, phien));
        await Assert.ThrowsAsync<LoiNghiepVu>(() => DangNhap.ThucHienAsync(new DangNhapLenh("0900000002", "123456")));
        // Đã xoá thì không mở khoá hay xoá lại được
        Assert.Equal("KHONG_CO_TAI_KHOAN", (await Assert.ThrowsAsync<LoiNghiepVu>(() => new KhoaTaiKhoanUseCase(_repo).ThucHienAsync(1, 2, false))).Ma);
        Assert.Equal("KHONG_CO_TAI_KHOAN", (await Assert.ThrowsAsync<LoiNghiepVu>(() => _uc.ThucHienAsync(1, 2))).Ma);
    }

    [Theory]
    [InlineData(1, "KHONG_TU_XOA")]
    [InlineData(3, "KHONG_XOA_ADMIN")]
    [InlineData(99, "KHONG_CO_TAI_KHOAN")]
    public async Task Khong_xoa_duoc(int id, string ma)
    {
        Assert.Equal(ma, (await Assert.ThrowsAsync<LoiNghiepVu>(() => _uc.KiemTraAsync(1, id))).Ma);
        Assert.Equal(ma, (await Assert.ThrowsAsync<LoiNghiepVu>(() => _uc.ThucHienAsync(1, id))).Ma);
        Assert.Equal(3, _repo.Ds.Count);
    }

    [Fact]
    public async Task Con_xe_trong_bai_hoac_con_goi_thi_khong_xoa_xe_nao()
    {
        _xe.Ds.Add(Xe.DungLai(10, 2, 2, "29A111111", TrangThaiDuyet.DaDuyet));
        _xe.Ds.Add(Xe.DungLai(11, 2, 1, "30A22222", TrangThaiDuyet.DaDuyet));
        _xe.Ds.Add(Xe.DungLai(12, 2, 1, "30A33333", TrangThaiDuyet.BiGo));
        _cong.CoXeTrongBai(10, 100);
        _xe.XeCoGoiConHan.Add(11);
        var loi = await Assert.ThrowsAsync<LoiNghiepVu>(() => XoaXe.ThucHienAsync(2));
        Assert.Equal("TAI_KHOAN_CON_XE", loi.Ma);
        Assert.Contains("29A111111", loi.Message);
        Assert.Contains("30A22222", loi.Message);
        Assert.DoesNotContain("30A33333", loi.Message);
        Assert.All(_xe.Ds, x => Assert.False(x.DaXoa));
    }

    [Fact]
    public async Task Xoa_xe_cua_dung_tai_khoan_va_tra_lai_bien_so()
    {
        _xe.Ds.Add(Xe.DungLai(10, 2, 2, "29A111111", TrangThaiDuyet.BiGo));
        _xe.Ds.Add(Xe.DungLai(11, 5, 1, "30A22222", TrangThaiDuyet.DaDuyet));
        await XoaXe.ThucHienAsync(2);
        Assert.True(_xe.Ds[0].DaXoa);
        Assert.False(_xe.Ds[1].DaXoa);
        Assert.False(await _xe.TonTaiBienSoAsync("29A111111", default));
    }

    [Fact]
    public async Task Chu_nhom_bi_xoa_thi_giai_tan_va_bao_thanh_vien_con_thanh_vien_thi_roi_nhom()
    {
        var luc = new FakeClock().BayGio;
        Nhom Tao()
        {
            var n = Nhom.Tao(2, "Nhà An", "ABC1234567", luc);
            n.XinThamGia(7, luc);
            n.XuLyYeuCau(2, n.YeuCau.Single().Id, true, luc);
            _nhom.Ds.Clear(); _nhom.Ds.Add(n);
            return n;
        }
        var tb = new FakeThongBaoModule();
        var uc = new BoTaiKhoanKhoiNhomUseCase(_nhom, tb);
        var nhom = Tao();
        await uc.ThucHienAsync(7);
        Assert.Equal([2], nhom.ThanhVien.Select(v => v.TaiKhoanId));
        Assert.Empty(tb.DaGui);

        Tao();
        await uc.ThucHienAsync(2);
        Assert.Empty(_nhom.Ds);
        Assert.Single(tb.DaGui);
        Assert.Equal([7, 2], _nhom.DaXoaMoiYeuCau);
    }
}
