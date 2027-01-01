using NhaXe.Modules.BaiXe.Contracts;
using NhaXe.Modules.CongRaVao.Contracts;
using NhaXe.Modules.GoiCho.Contracts;
using NhaXe.Modules.ThongBao.Contracts;
using NhaXe.Modules.TimXe.Application;
using NhaXe.Modules.TimXe.Domain;
using NhaXe.SharedKernel;
using NhaXe.Tests.BaiXe;

namespace NhaXe.Tests.TimXe;

/// <summary>
/// Luồng ô tô KHÔNG có camera đọc biển ở khu: cổng vào giữ luôn một ô, camera góc cao báo ô trống / có xe.
/// Khu J (id 7, gần, J01..J03) và khu K (id 8, xa, K01..K02), đều có camera góc cao. Khu S xe máy (id 9).
/// Xe 1 "30A12345" (lượt 10, người 2), xe 5 "51G01440" (lượt 50, người 4).
/// </summary>
public class OToTheoOTests
{
    private readonly FakeClock _clock = new() { BayGio = new DateTime(2026, 12, 31, 9, 0, 0) };
    private readonly FakeBaiXeModuleCoO _bai = new();
    private readonly FakeCongRaVaoModule _cong = new();
    private readonly FakeGoiChoModule _goiCho = new();
    private readonly FakeTimXeRepository _repo = new();
    private readonly FakeGiuORepository _giuO = new();
    private readonly FakeThongBaoModule _tb = new();
    private readonly FakeCauHinhTimXe _ch = new();

    public OToTheoOTests()
    {
        _bai.Khu.AddRange([new(7, "Khu J", 1, 3, 20, "J"), new(8, "Khu K", 1, 2, 60, "K"), new(9, "Khu S", 2, 5, 10, "S")]);
        _bai.O.AddRange([new(1, 7, "J01", 1, 1, "TRONG", true), new(2, 7, "J02", 1, 2, "TRONG", true), new(3, 7, "J03", 1, 3, "TRONG", true),
                         new(4, 8, "K01", 1, 1, "TRONG", true), new(5, 8, "K02", 1, 2, "TRONG", true)]);
        var han = _clock.BayGio.AddDays(9);
        _goiCho.Xe[1] = new(1, "30A12345", 1, "O_TO", 2, han, 0, 0);
        _goiCho.Xe[5] = new(5, "51G01440", 1, "O_TO", 4, han, 0, 0);
        _goiCho.TaiCong["30A12345"] = new XeTaiCong(1, "30A12345", "O_TO", 2, true, true, han, 0);
        _goiCho.TaiCong["51G01440"] = new XeTaiCong(5, "51G01440", "O_TO", 4, true, true, han, 0);
        _goiCho.NguoiDung[1] = new() { 2 };
        _goiCho.NguoiDung[5] = new() { 4 };
        _goiCho.SucChua.AddRange([new(1, "O_TO", 10, 0, 0, 10), new(2, "XE_MAY", 10, 0, 0, 10)]);
    }

    private GiuOChoXe Giu() => new(_bai, _giuO, _ch, _goiCho, _tb);
    private TinhChoKhu Tinh() => new(_bai, _cong, _repo, _goiCho);
    private LayMucChoUseCase Muc() => new(Tinh(), _ch, _goiCho, _clock);
    private NgheCongTimXe Cong() => new(_goiCho, Tinh(), _repo, _ch, _tb, _clock, giuO: _giuO, giuOChoXe: Giu(), baiXe: _bai);
    private XacNhanDaDoOUseCase XacNhan() => new(_bai, _giuO, _goiCho, _cong, _clock, _repo);
    private LayDieuHuongCuaToiUseCase DieuHuong() => new(_goiCho, _cong, _bai, _repo, Muc(), _clock, _giuO);

    private async Task Vao(int xeId, int luot)
    {
        _cong.CoXeTrongBai(xeId, luot);
        await Cong().XuLyAsync(new XeDaVao(luot, xeId, _clock.BayGio), default);
    }
    /// <summary>Camera góc cao đổi trạng thái ô (BaiXe lưu rồi phát sự kiện).</summary>
    private Task O(int oId, string tt, string nguon = "AI")
    {
        _bai.Dat(oId, tt);
        return new NgheTrangThaiO(_giuO, _cong, _goiCho, _bai, _tb, _clock, _repo)
            .XuLyAsync(new TrangThaiODaDoi(oId, _bai.O.Single(o => o.Id == oId).KhuId, tt, nguon, _clock.BayGio), default);
    }
    private async Task<KhuChoDto> Khu(int id) => (await Muc().ThucHienAsync()).Single(k => k.Id == id);
    private int? KhuCua(int xeId) => _cong.TheoXe[xeId].ViTriKhuId;
    private int? OCua(int luot) => _giuO.Ds.Last(g => g.LuotGuiId == luot).ODangDo;

    [Fact]
    public async Task QuaCongVao_GiuLuonMotO_MotThongBaoCoMaO_ManHinhCongVaAppThayMaO()
    {
        await Vao(1, 10);
        var g = Assert.Single(_giuO.Ds);
        Assert.Equal((1, 7, _repo.Giu.Single().HetHanLuc), (g.OId, g.KhuId, g.HetHanLuc));
        Assert.Contains("mời vào Khu J, đỗ ở ô J01", Assert.Single(_tb.DaGui).NoiDung);
        Assert.Equal("J01", (await new LayChiDanUseCase(_repo, _bai, _giuO).ThucHienAsync(10))!.MaO);
        Assert.Equal("J01", (await DieuHuong().ThucHienAsync(2)).Phien!.MaO);
        await Vao(5, 50);
        Assert.Equal(2, _giuO.Ds.Last().OId); // xe sau: ô khác
    }

    [Fact]
    public async Task DemCho_TheoOTrong_TruODangGiu_KhuDayThiMoiSangKhuKhac()
    {
        Assert.Equal((3, 0, 3), Dem(await Khu(7)));
        _bai.Dat(2, "CO_XE"); _bai.Dat(3, "CO_XE"); // camera thấy hai xe, không cần biết của ai
        Assert.Equal((3, 2, 1), Dem(await Khu(7)));
        await Vao(1, 10);
        Assert.Equal((3, 2, 0), Dem(await Khu(7)));
        await Vao(5, 50);
        Assert.Equal((8, 4), (_giuO.Ds.Last().KhuId, _giuO.Ds.Last().OId));

        _bai.Khu[1] = _bai.Khu[1] with { SucChua = 1 }; // Admin giảm số chỗ dưới số ô: tính theo số nhỏ hơn
        Assert.Equal((1, 0, 0), Dem(await Khu(8)));
        Assert.Equal((5, 0, 5), Dem(await Khu(9))); // khu xe máy giữ cách đếm cũ
        static (int, int, int) Dem(KhuChoDto k) => (k.SucChua, k.SoXe, k.ConLai);
    }

    [Fact]
    public async Task OGiuCoXe_GhiXeVaoKhu_DongSuatGiu_KhongDemHaiLan()
    {
        await Vao(1, 10);
        await O(1, "CO_XE");
        Assert.Equal((TrangThaiGiu.DaVao, (int?)7, (int?)1), (_repo.Giu.Single().TrangThai, KhuCua(1), OCua(10)));
        Assert.Equal(NguonGhi.CameraO, _cong.DaGhiViTri.Single().Nguon);
        var k = await Khu(7);
        Assert.Equal((1, 0, 2), (k.SoXe, k.SoGiu, k.ConLai));
        var xe = (await new TimXeCuaToiUseCase(_goiCho, _cong, _bai, _repo, Muc(), _clock, _giuO).ThucHienAsync(2)).Xe.Single();
        Assert.Equal(("Khu J", "J01"), (xe.Khu, xe.MaO));
    }

    [Fact]
    public async Task OVuaTrong_XeRoiKhu_CoDuongRa_BaoNhamThiGhiLai()
    {
        await Vao(1, 10); await O(1, "CO_XE");
        await O(1, "TRONG");
        Assert.Equal(((int?)null, (int?)null), (KhuCua(1), OCua(10)));
        Assert.Contains("vừa rời ô J01", _tb.DaGui.Last().NoiDung);
        Assert.NotNull((await new LayDuongRaCuaToiUseCase(_goiCho, _cong, _bai, _repo, _clock).ThucHienAsync(2)).XeRaKhu);

        await O(1, "CO_XE"); // mô hình báo trống nhầm, hoặc xe đỗ lại
        Assert.Equal(((int?)7, (int?)1), (KhuCua(1), OCua(10)));

        await O(1, "TRONG");
        _clock.BayGio = _clock.BayGio.AddMinutes(11); // quá lâu: xe vào ô không còn được coi là xe cũ
        await O(1, "CO_XE");
        Assert.Null(KhuCua(1));
    }

    [Fact]
    public async Task HetGioGiuRoiMoiToiDungO_VanNhanRa_XeLaVaoOKhongAiGiu_KhongDoanBua()
    {
        await Vao(1, 10);
        _clock.BayGio = _clock.BayGio.AddMinutes(6);
        await new HetHanGiuChoUseCase(_repo, _clock, _cong, _goiCho, _tb, _bai, _giuO).ThucHienAsync();
        Assert.Contains("bấm vào đúng ô bạn đỗ", _tb.DaGui.Last().NoiDung);
        await O(3, "CO_XE");
        Assert.Null(KhuCua(1));
        await O(1, "CO_XE");
        Assert.Equal((int?)7, KhuCua(1));
    }

    [Fact]
    public async Task HaiXeDoDoiOChoNhau_MotNguoiSua_XeKiaDuocDoiTheo()
    {
        await Vao(1, 10); await Vao(5, 50);        // J01 cho xe 1, J02 cho xe 5
        await O(2, "CO_XE"); await O(1, "CO_XE");  // thật ra xe 1 đỗ J02, xe 5 đỗ J01: hệ thống ghi ngược
        await XacNhan().ThucHienAsync(2, 2);
        Assert.Equal(((int?)2, (int?)1), (OCua(10), OCua(50)));
        Assert.Equal(("CO_XE", "CO_XE"), (_bai.O[0].TrangThai, _bai.O[1].TrangThai));
    }

    [Fact]
    public async Task DoSangKhuKhac_NguoiDungBamO_ChuyenKhu_TraOGiuCu()
    {
        await Vao(1, 10);
        await XacNhan().ThucHienAsync(2, 5);
        Assert.Equal(((int?)8, (int?)5), (KhuCua(1), OCua(10)));
        Assert.Equal((TrangThaiGiuO.Huy, TrangThaiGiu.KhuKhac), (_giuO.Ds[0].TrangThai, _repo.Giu.Single().TrangThai));
        Assert.Equal((0, 3), ((await Khu(7)).SoGiu, (await Khu(7)).ConLai));
    }

    [Fact]
    public async Task DoiKhuDich_DoiCaODangGiu_GiuNguyenHan()
    {
        await Vao(1, 10);
        var han = _giuO.Ds.Single().HetHanLuc;
        _clock.BayGio = _clock.BayGio.AddMinutes(2);
        var p = await new DoiKhuDichUseCase(_goiCho, _cong, _repo, Muc(), DieuHuong(), _clock, Giu()).ThucHienAsync(2, 8);
        Assert.Equal("K01", p.MaO);
        Assert.Equal((TrangThaiGiuO.Huy, 4, han), (_giuO.Ds[0].TrangThai, _giuO.Ds[1].OId, _giuO.Ds[1].HetHanLuc));
    }

    [Theory]
    [InlineData(true, "CO_XE")]   // có camera: để camera báo, khỏi xoá nhầm ô xe khác khi hệ thống đoán sai
    [InlineData(false, "TRONG")]  // không camera: không ai báo trống nên trả luôn
    public async Task RaCongMaOChuaBaoTrong(bool coCamera, string mongDoi)
    {
        _bai.O[0] = _bai.O[0] with { CoCamera = coCamera };
        await Vao(1, 10);
        await XacNhan().ThucHienAsync(2, 1);
        _cong.TheoXe.Clear();
        await Cong().XuLyAsync(new XeDaRa(10, 1, _clock.BayGio), default);
        Assert.Equal((mongDoi, (int?)null), (_bai.O[0].TrangThai, OCua(10)));
    }
}
