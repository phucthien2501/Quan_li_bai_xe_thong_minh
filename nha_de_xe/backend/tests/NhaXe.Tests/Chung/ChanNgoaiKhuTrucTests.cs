using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Routing;
using NhaXe.Api.Common;
using NhaXe.Modules.BaiXe.Contracts;
using NhaXe.SharedKernel;

namespace NhaXe.Tests.Chung;

/// <summary>Tài khoản bảo vệ trực một khu chỉ gọi được API của khu mình.</summary>
public class ChanNgoaiKhuTrucTests
{
    private sealed class Bai : IBaiXeModule
    {
        public Task CapNhatTrangThaiOAsync(int oId, string trangThai, CancellationToken ct = default) => Task.CompletedTask;
        public Task<IReadOnlyList<KhuThongTin>> LayKhuAsync(CancellationToken ct = default) => Task.FromResult<IReadOnlyList<KhuThongTin>>([]);
        public Task<CameraThongTin?> LayCameraAsync(int cameraId, CancellationToken ct = default) =>
            Task.FromResult<CameraThongTin?>(cameraId == 71 ? new(71, 7, "R vào", "KHU_VAO", true) : cameraId == 81 ? new(81, 8, "S vào", "KHU_VAO", true) : null);
        public Task<DuongDiDto?> TimDuongAsync(int khuId, CancellationToken ct = default) => Task.FromResult<DuongDiDto?>(null);
    }

    private static async Task<bool> GoiDuoc(string? khu, ChoBaoVeKhuAttribute? danhDau, string? ten = null, int giaTri = 0)
    {
        var claims = khu is null ? [] : new[] { new Claim("khu", khu) };
        var http = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test")) };
        var route = new RouteData();
        if (ten is not null) route.Values[ten] = giaTri.ToString();
        var ctx = new AuthorizationFilterContext(new ActionContext(http, route,
            new ActionDescriptor { EndpointMetadata = danhDau is null ? [] : [danhDau] }), []);
        try { await new ChanNgoaiKhuTruc(new Bai()).OnAuthorizationAsync(ctx); return true; }
        catch (LoiNghiepVu e) when (e.Ma == "NGOAI_KHU_TRUC") { return false; }
    }

    [Fact]
    public async Task KhongGanKhu_KhongBiAnhHuong() => Assert.True(await GoiDuoc(null, null));

    [Fact]
    public async Task ApiKhongDanhDau_BiChan() => Assert.False(await GoiDuoc("7", null));

    [Fact]
    public async Task KhuId_ChiDungKhuMinh()
    {
        Assert.True(await GoiDuoc("7", new(PhamViKhuTruc.TheoKhuId), "khuId", 7));
        Assert.False(await GoiDuoc("7", new(PhamViKhuTruc.TheoKhuId), "khuId", 8));
        Assert.False(await GoiDuoc("7", new(PhamViKhuTruc.TheoKhuId)));
    }

    [Theory]
    [InlineData(71, true)]
    [InlineData(81, false)]
    [InlineData(99, false)]
    public async Task CameraId_ChiCameraCuaKhuMinh(int camera, bool duoc) =>
        Assert.Equal(duoc, await GoiDuoc("7", new(PhamViKhuTruc.TheoCameraId), "cameraId", camera));

    private static async Task<string?> LoiCua(string? cong, string method, object? danhDau)
    {
        var claims = new List<Claim> { new("role", "BAO_VE") };
        if (cong is not null) claims.Add(new("cong", cong));
        var http = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test")) };
        http.Request.Method = method;
        var ctx = new AuthorizationFilterContext(new ActionContext(http, new RouteData(),
            new ActionDescriptor { EndpointMetadata = danhDau is null ? [] : [danhDau] }), []);
        try { await new ChanNgoaiKhuTruc(new Bai()).OnAuthorizationAsync(ctx); return null; }
        catch (LoiNghiepVu e) { return e.Ma; }
    }

    [Fact]
    public async Task TaiKhoanCong_ChiGoiApiCuaCongMinh()
    {
        Assert.Null(await LoiCua("VAO", "POST", new ChoBaoVeCongAttribute("VAO")));
        Assert.Null(await LoiCua("RA", "GET", new ChoBaoVeCongAttribute()));
        Assert.Null(await LoiCua("RA", "POST", new ChoBaoVeKhuAttribute(PhamViKhuTruc.TuLoc)));
        Assert.Equal("NGOAI_CONG_TRUC", await LoiCua("RA", "POST", new ChoBaoVeCongAttribute("VAO")));
        Assert.Equal("NGOAI_CONG_TRUC", await LoiCua("VAO", "GET", null));
        Assert.Equal("NGOAI_CONG_TRUC", await LoiCua("VAO", "POST", new ChoBaoVeKhuAttribute(PhamViKhuTruc.TheoCameraId)));
    }

    [Fact]
    public async Task GiamSatToanBai_ChiXem()
    {
        Assert.Null(await LoiCua(null, "GET", null));
        Assert.Null(await LoiCua(null, "POST", new ChoBaoVeKhuAttribute(PhamViKhuTruc.TuLoc))); // đăng xuất, đổi mật khẩu
        Assert.Equal("CHI_XEM", await LoiCua(null, "POST", new ChoBaoVeCongAttribute("VAO")));
        Assert.Equal("CHI_XEM", await LoiCua(null, "PUT", null));
    }

    /// <summary>Danh sách ĐẦY ĐỦ API riêng của tài khoản cổng.</summary>
    [Fact]
    public void DanhSachApiMoChoTaiKhoanCong()
    {
        string[] mongDoi =
        [
            "AdminCongController.AnhDoiChung:", "AdminCongController.GiuXe:RA", "AdminCongController.Luot:", "AdminCongController.ManHinh:", "AdminCongController.MoTay:RA",
            "AdminCongController.Ra:RA", "AdminCongController.RaBangAnh:RA", "AdminCongController.Vao:VAO", "AdminCongController.VaoBangAnh:VAO",
            "AdminTimXeController.ChiDan:VAO", "AiBienSoController.LuuMau:",
        ];
        var thucTe = typeof(ChanNgoaiKhuTruc).Assembly.GetTypes().Where(t => typeof(ControllerBase).IsAssignableFrom(t)).SelectMany(t => t.GetMethods())
            .Select(m => (m, A: m.GetCustomAttribute<ChoBaoVeCongAttribute>())).Where(x => x.A is not null)
            .Select(x => $"{x.m.DeclaringType!.Name}.{x.m.Name}:{x.A!.Cong}").Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(mongDoi, thucTe);
    }

    /// <summary>Danh sách ĐẦY ĐỦ API tài khoản khu gọi được. Cổng, giám sát toàn bãi, mở barie tay không có ở đây.</summary>
    [Fact]
    public void DanhSachApiMoChoTaiKhoanKhu()
    {
        string[] mongDoi =
        [
            "AdminCameraOController.NhanDien:TheoKhuId", "AdminCameraOController.Xem:TheoKhuId",
            "AdminTimXeController.CameraAnh:TheoCameraId", "AdminTimXeController.CameraBienSo:TheoCameraId",
            "AuthController:TuLoc", "BaoVeBaiXeController.CauHinh:TuLoc", "KhungHinhController.Gui:TuLoc", "KhungHinhController.Tat:TuLoc", "SoXeKhuController.Lay:TuLoc", "TaiKhoanCuaToiController:TuLoc",
        ];
        var lop = typeof(ChanNgoaiKhuTruc).Assembly.GetTypes().Where(t => typeof(ControllerBase).IsAssignableFrom(t)).ToList();
        var thucTe = lop.Select(t => (Ten: t.Name, A: t.GetCustomAttribute<ChoBaoVeKhuAttribute>()))
            .Concat(lop.SelectMany(t => t.GetMethods().Where(m => m.GetCustomAttributes<HttpMethodAttribute>().Any()))
                .Select(m => (Ten: $"{m.DeclaringType!.Name}.{m.Name}", A: m.GetCustomAttribute<ChoBaoVeKhuAttribute>())))
            .Where(x => x.A is not null).Select(x => $"{x.Ten}:{x.A!.PhamVi}").Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(mongDoi, thucTe);
    }
}
