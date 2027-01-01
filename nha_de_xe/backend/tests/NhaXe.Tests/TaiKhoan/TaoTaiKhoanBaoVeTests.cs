using NhaXe.Modules.TaiKhoan.Application;
using NhaXe.Modules.TaiKhoan.Domain;
using NhaXe.SharedKernel;

namespace NhaXe.Tests.TaiKhoan;

/// <summary>Tài khoản bảo vệ tạo theo khu trực: không số điện thoại, không email, tên đăng nhập sinh từ tên khu.</summary>
public class TaoTaiKhoanBaoVeTests
{
    private readonly FakeTaiKhoanRepository _repo = new();
    private Task<TaiKhoanBaoVeMoiDto> Tao(int? khuId, string? tenKhu) =>
        new TaoTaiKhoanBaoVeUseCase(_repo, new FakeHasher()).ThucHienAsync(new(khuId, tenKhu));
    private DangNhapUseCase DangNhap() => new(_repo, new FakeHasher(), new FakeToken(), new FakeClock());

    [Fact]
    public async Task TaoTheoKhu_KhongCanSdtVaEmail_BamMatKhauVaBatBuocDoiLanDau()
    {
        var kq = await Tao(7, "Khu R");
        var tk = Assert.Single(_repo.Ds);
        Assert.Equal(("BAO_VE", "KhuR", 7), (tk.VaiTro, tk.TenDangNhap, tk.KhuTrucId));
        Assert.Null(tk.Sdt); Assert.Null(tk.Email);
        Assert.True(tk.PhaiDoiMatKhau);
        Assert.Equal("hash:" + kq.MatKhauTam, tk.MatKhauHash);
        Assert.Equal(("KhuR", "Bảo vệ Khu R", 7), (kq.TenDangNhap, kq.HoTen, kq.KhuTrucId));
    }

    [Fact]
    public async Task KhuCoMaSoDo_TenDangNhapNganTheoMa()
    {
        var kq = await new TaoTaiKhoanBaoVeUseCase(_repo, new FakeHasher()).ThucHienAsync(new(7, "Bãi trước nhà R", "R"));
        Assert.Equal(("KhuR", "Bảo vệ Bãi trước nhà R"), (kq.TenDangNhap, kq.HoTen));
    }

    [Fact]
    public async Task HaiTangHam_LaHaiKhuRieng()
    {
        var uc = new TaoTaiKhoanBaoVeUseCase(_repo, new FakeHasher());
        var b1 = await uc.ThucHienAsync(new(7, "Khu B1", "B1"));
        var b2 = await uc.ThucHienAsync(new(8, "Khu B2", "B2"));
        Assert.Equal(("KhuB1", "Bảo vệ Khu B1", 7), (b1.TenDangNhap, b1.HoTen, b1.KhuTrucId));
        Assert.Equal(("KhuB2", "Bảo vệ Khu B2", 8), (b2.TenDangNhap, b2.HoTen, b2.KhuTrucId));
    }

    [Fact]
    public async Task TaiKhoanTenKieuCu_VanDangNhapDuoc_VaKhongBiTaoTrung()
    {
        _repo.Ds.Add(NhaXe.Modules.TaiKhoan.Domain.TaiKhoan.TaoBaoVe("Bảo vệ Khu R", "khu-r", 7, "hash:MatKhau123"));
        Assert.Equal(7, (await DangNhap().ThucHienAsync(new("KhuR", "MatKhau123"))).KhuTrucId);
        Assert.Equal("KhuRMay2", (await Tao(7, "Khu R")).TenDangNhap);
    }

    [Theory]
    [InlineData("VAO", "CongVao", "Bảo vệ Cổng vào")]
    [InlineData("RA", "CongRa", "Bảo vệ Cổng ra")]
    public async Task TaiKhoanCong_MoiCongMotTaiKhoan(string cong, string ten, string hoTen)
    {
        var uc = new TaoTaiKhoanBaoVeUseCase(_repo, new FakeHasher());
        var kq = await uc.ThucHienAsync(new(null, null, Cong: cong));
        Assert.Equal((ten, hoTen, (int?)null), (kq.TenDangNhap, kq.HoTen, kq.KhuTrucId));
        Assert.Equal(cong, (await DangNhap().ThucHienAsync(new(ten.ToLowerInvariant(), kq.MatKhauTam))).CongTruc);
        Assert.Equal(ten + "May2", (await uc.ThucHienAsync(new(null, null, Cong: cong))).TenDangNhap);
        Assert.Equal("CONG_SAI", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync(new(7, "Khu R", Cong: cong)))).Ma);
    }

    [Fact]
    public async Task ToanBai_KhongGanKhu()
    {
        var kq = await Tao(null, null);
        Assert.Equal(("ToanBai", (int?)null), (kq.TenDangNhap, kq.KhuTrucId));
    }

    [Fact]
    public async Task KhuDaCoTaiKhoan_ThemSoPhiaSau()
    {
        await Tao(7, "Khu R"); await Tao(7, "Khu R");
        Assert.Equal("KhuRMay3", (await Tao(7, "Khu R")).TenDangNhap);
    }

    [Theory]
    [InlineData("Khu R", "KhuR")]
    [InlineData("S", "KhuS")]
    [InlineData("Hầm xe máy", "KhuHamXeMay")]
    [InlineData("Khu Đông 2", "KhuDong2")]
    [InlineData("12", "Khu12")]
    public void TenDangNhap_BoDau_LuonCoChuCai(string tenKhu, string mongDoi)
    {
        Assert.Equal(mongDoi, TenDangNhapBaoVe.TuTenKhu(tenKhu));
        Assert.True(TenDangNhapBaoVe.LaTenDangNhap(TenDangNhapBaoVe.TuTenKhu(tenKhu)));
    }

    [Theory]
    [InlineData("KhuR")]
    [InlineData("khur")]
    [InlineData("khu-r")]
    [InlineData(" Khu R ")]
    public async Task DangNhapBangTenKhu_BatBuocDoiMatKhauRoiMoiDuocDungTiep(string go)
    {
        var moi = await Tao(7, "Khu R");
        var tam = await DangNhap().ThucHienAsync(new(go, moi.MatKhauTam));
        Assert.Equal(("BAO_VE", 7, true), (tam.VaiTro, tam.KhuTrucId, tam.PhaiDoiMatKhau));

        await new DoiMatKhauUseCase(_repo, new FakeHasher()).ThucHienAsync(0, new(moi.MatKhauTam, "MatKhauMoi123"));
        var sau = await DangNhap().ThucHienAsync(new(go, "MatKhauMoi123"));
        Assert.Equal((7, false), (sau.KhuTrucId, sau.PhaiDoiMatKhau));
    }

    [Fact]
    public async Task TaiKhoanBaoVeCuBangSdt_VanDangNhapDuoc_TrucToanBai()
    {
        _repo.Ds.Add(new(3, "Bảo vệ cũ", "0900000222", "hash:MatKhau123", "BAO_VE"));
        Assert.Null((await DangNhap().ThucHienAsync(new("0900 000 222", "MatKhau123"))).KhuTrucId);
    }

    [Fact]
    public async Task KhongSuaDuocThongTinCaNhan_QuenMatKhauThiAdminCapMatKhauTam()
    {
        await Tao(7, "Khu R");
        var sua = await Assert.ThrowsAsync<LoiNghiepVu>(() => new SuaTaiKhoanAdminUseCase(_repo, new FakeClock())
            .ThucHienAsync(0, new("Tên khác", "0900000333", "x@example.com")));
        var tuSua = await Assert.ThrowsAsync<LoiNghiepVu>(() => new CapNhatThongTinCuaToiUseCase(_repo, new FakeHasher())
            .ThucHienAsync(0, new("Tên khác", "x@example.com")));
        Assert.Equal(("TAI_KHOAN_THEO_KHU", "TAI_KHOAN_THEO_KHU"), (sua.Ma, tuSua.Ma));
        Assert.Null(_repo.Ds[0].Email);

        var tam = await new CapMatKhauTamUseCase(_repo, new FakeHasher()).ThucHienAsync(99, 0);
        Assert.True((await DangNhap().ThucHienAsync(new("KhuR", tam.MatKhauTam))).PhaiDoiMatKhau);
    }
}
