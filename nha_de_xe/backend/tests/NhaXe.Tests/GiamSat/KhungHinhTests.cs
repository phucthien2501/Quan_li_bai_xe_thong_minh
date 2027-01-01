using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Api.Modules.GiamSat;
using NhaXe.SharedKernel;

namespace NhaXe.Tests.GiamSat;

/// <summary>Máy trạm gửi khung hình lên, màn hình giám sát lấy về. Mỗi tài khoản chỉ gửi được hình của chỗ mình trực.</summary>
public sealed class KhungHinhTests : IDisposable
{
    private readonly string _thuMuc = Path.Combine(Path.GetTempPath(), "khung-hinh-" + Guid.NewGuid().ToString("N"));
    public void Dispose() { if (Directory.Exists(_thuMuc)) Directory.Delete(_thuMuc, true); }

    private KhungHinhController La(int id, string ten, string? claim = null, string? giaTri = null)
    {
        var c = new List<Claim> { new("sub", id.ToString()), new("name", ten), new("role", "BAO_VE") };
        if (claim is not null) c.Add(new(claim, giaTri!));
        return new(new KhoKhungHinh(_thuMuc)) // kho mới mỗi lần: như hai bản API dùng chung volume
        { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new(new ClaimsIdentity(c, "test")) } } };
    }

    private static KhungHinhController.GuiYeuCau Anh(byte so = 1, string? ketQua = null)
    {
        byte[] b = [0xFF, 0xD8, 0xFF, so];
        return new() { Anh = new FormFile(new MemoryStream(b), 0, b.Length, "anh", "a.jpg"), KetQua = ketQua };
    }

    [Fact]
    public async Task GuiRoiXem_ChiTraHinhMoi_TatThiXoaHinh()
    {
        var tram = La(5, "Bảo vệ Khu C", "khu", "7"); var giamSat = La(9, "Bảo vệ toàn bãi");
        await tram.Gui("khu-7", Anh(1, "Ô C1: có xe"), default);
        var lan1 = await giamSat.Lay(0, default);
        var k = Assert.Single(lan1.Ds);
        Assert.Equal(("khu-7", "Khu C", false, "Ô C1: có xe"), (k.Khoa, k.TenNguon, k.Tat, k.KetQua));
        Assert.Equal([0xFF, 0xD8, 0xFF, 1], Convert.FromBase64String(k.Anh!));
        Assert.Null(Assert.Single((await giamSat.Lay(lan1.LucMs + 5000, default)).Ds).Anh);

        await tram.Tat("khu-7", default);
        k = Assert.Single((await giamSat.Lay(0, default)).Ds);
        Assert.True(k.Tat); Assert.Null(k.Anh);
        Assert.Empty(Directory.GetFiles(_thuMuc, "*.jpg", SearchOption.AllDirectories));
    }

    [Fact]
    public async Task HaiMayCungMotKhu_LaHaiNguon()
    {
        await La(5, "Bảo vệ Khu C", "khu", "7").Gui("khu-7", Anh(), default);
        await La(6, "Bảo vệ Khu C (2)", "khu", "7").Gui("khu-7", Anh(), default);
        Assert.Equal(["Khu C", "Khu C (2)"], (await La(9, "x").Lay(0, default)).Ds.Select(x => x.TenNguon));
    }

    [Theory]
    [InlineData("khu", "7", "khu-7", true)]
    [InlineData("khu", "7", "khu-8", false)]
    [InlineData("khu", "7", "cong-vao", false)]
    [InlineData("khu", "7", "../../x", false)]
    [InlineData("cong", "VAO", "khu-7", false)]
    [InlineData(null, null, "khu-7", false)]
    public async Task ChiGuiDuocHinhCuaChoMinhTruc(string? claim, string? giaTri, string khoa, bool duoc)
    {
        var c = La(5, "Bảo vệ", claim, giaTri);
        if (duoc) Assert.IsType<NoContentResult>(await c.Gui(khoa, Anh(), default));
        else Assert.Equal("NGOAI_KHU_TRUC", (await Assert.ThrowsAsync<LoiNghiepVu>(() => c.Gui(khoa, Anh(), default))).Ma);
    }

    [Fact]
    public async Task KhongPhaiJpeg_BiTuChoi()
    {
        byte[] b = [1, 2, 3, 4];
        var yc = new KhungHinhController.GuiYeuCau { Anh = new FormFile(new MemoryStream(b), 0, 4, "anh", "a.jpg") };
        Assert.Equal("KHUNG_HINH_SAI", (await Assert.ThrowsAsync<LoiNghiepVu>(() => La(5, "x", "khu", "7").Gui("khu-7", yc, default))).Ma);
    }
}
