using System.Security.Claims;

namespace NhaXe.Api.Common;

public static class NguoiDungHienTai
{
    /// <summary>Id tài khoản lấy từ JWT. Không bao giờ lấy từ body/query, để không ai giả danh người khác.</summary>
    public static int TaiKhoanId(this ClaimsPrincipal u) => int.Parse(u.FindFirstValue("sub")!);

    /// <summary>Khu mà tài khoản bảo vệ trực. null: không giới hạn theo khu (Admin, khách, bảo vệ toàn bãi).</summary>
    public static int? KhuTrucId(this ClaimsPrincipal u) =>
        u.FindFirstValue(NhaXe.Modules.TaiKhoan.Infrastructure.JwtTokenService.ClaimKhuTruc) is { } k ? int.Parse(k) : null;

    /// <summary>Cổng mà tài khoản bảo vệ trực: "VAO" / "RA". null: không trực cổng.</summary>
    public static string? CongTruc(this ClaimsPrincipal u) => u.FindFirstValue(NhaXe.Modules.TaiKhoan.Infrastructure.JwtTokenService.ClaimCongTruc);
}
