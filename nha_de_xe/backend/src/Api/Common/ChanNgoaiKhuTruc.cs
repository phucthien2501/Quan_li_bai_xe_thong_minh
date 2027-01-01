using Microsoft.AspNetCore.Mvc.Filters;
using NhaXe.Modules.BaiXe.Contracts;
using NhaXe.SharedKernel;

namespace NhaXe.Api.Common;

public enum PhamViKhuTruc
{
    /// <summary>Route có {khuId}: phải là khu của tài khoản.</summary>
    TheoKhuId,
    /// <summary>Route có {cameraId}: camera phải thuộc khu của tài khoản.</summary>
    TheoCameraId,
    /// <summary>Hàm tự lọc dữ liệu theo khu (User.KhuTrucId()), hoặc chỉ đụng tới chính tài khoản đang đăng nhập.</summary>
    TuLoc
}

/// <summary>Đánh dấu API mà tài khoản bảo vệ trực một khu gọi được, và cách kiểm tra khu.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class ChoBaoVeKhuAttribute(PhamViKhuTruc phamVi) : Attribute
{
    public PhamViKhuTruc PhamVi { get; } = phamVi;
}

/// <summary>Đánh dấu API mà tài khoản trực cổng gọi được. cong: "VAO" / "RA"; bỏ trống là cả hai cổng.</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class ChoBaoVeCongAttribute(string? cong = null) : Attribute
{
    public string? Cong { get; } = cong;
}

/// <summary>
/// Tài khoản bảo vệ trực một khu (claim "khu") chỉ gọi được API có [ChoBaoVeKhu], và chỉ cho đúng khu của mình.
/// Mặc định là CHẶN: API mới viết mà quên đánh dấu thì tài khoản khu không vào được, thay vì lọt ra ngoài.
/// Tài khoản trực cổng (claim "cong") tương tự, với [ChoBaoVeCong]. Bảo vệ không có hai claim này là giám sát toàn bãi: chỉ xem (GET),
/// chỉ được ghi ở API của chính tài khoản mình (đăng xuất, đổi mật khẩu). Admin và khách không bị ảnh hưởng.
/// </summary>
public sealed class ChanNgoaiKhuTruc(IBaiXeModule baiXe) : IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext ctx)
    {
        var nguoi = ctx.HttpContext.User;
        if (ctx.ActionDescriptor.EndpointMetadata.OfType<Microsoft.AspNetCore.Authorization.IAllowAnonymous>().Any()) return;
        var phamVi = ctx.ActionDescriptor.EndpointMetadata.OfType<ChoBaoVeKhuAttribute>().LastOrDefault()?.PhamVi;
        if (nguoi.KhuTrucId() is not int khu)
        {
            KiemTraCongVaToanBai(ctx, phamVi == PhamViKhuTruc.TuLoc);
            return;
        }
        var duoc = phamVi switch
        {
            PhamViKhuTruc.TuLoc => true,
            PhamViKhuTruc.TheoKhuId => LayId(ctx, "khuId") == khu,
            PhamViKhuTruc.TheoCameraId => LayId(ctx, "cameraId") is int cam
                && (await baiXe.LayCameraAsync(cam, ctx.HttpContext.RequestAborted))?.KhuId == khu,
            _ => false
        };
        if (!duoc) throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "NGOAI_KHU_TRUC", "Tài khoản này chỉ dùng cho khu đang trực.");
    }

    private static void KiemTraCongVaToanBai(AuthorizationFilterContext ctx, bool tuLoc)
    {
        var nguoi = ctx.HttpContext.User;
        if (nguoi.CongTruc() is { } cong)
        {
            var mo = ctx.ActionDescriptor.EndpointMetadata.OfType<ChoBaoVeCongAttribute>().LastOrDefault();
            if (!tuLoc && (mo is null || (mo.Cong ?? cong) != cong))
                throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "NGOAI_CONG_TRUC", "Tài khoản này chỉ dùng cho cổng đang trực.");
        }
        else if (nguoi.HasClaim("role", "BAO_VE") && !tuLoc && !HttpMethods.IsGet(ctx.HttpContext.Request.Method))
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "CHI_XEM", "Tài khoản giám sát toàn bãi chỉ xem. Việc ở cổng dùng tài khoản cổng, việc ở khu dùng tài khoản khu.");
    }

    private static int? LayId(AuthorizationFilterContext ctx, string ten) =>
        int.TryParse(ctx.RouteData.Values[ten]?.ToString(), out var id) ? id : null;
}
