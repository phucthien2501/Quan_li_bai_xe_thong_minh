using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace NhaXe.Modules.TaiKhoan.Domain;

/// <summary>Tên đăng nhập của tài khoản bảo vệ, viết liền không dấu, sinh từ tên khu: "Khu R" thành "KhuR", "Khu B1" thành "KhuB1".</summary>
public static partial class TenDangNhapBaoVe
{
    public const string ToanBai = "ToanBai";
    public const string CongVao = "CongVao";
    public const string CongRa = "CongRa";
    public const int DoDaiToiDa = 40;

    /// <summary>Người dùng gõ ở ô đăng nhập: có chữ cái là tên đăng nhập bảo vệ, chỉ có số và dấu là số điện thoại.</summary>
    public static bool LaTenDangNhap(string? nhap) => nhap is not null && nhap.Any(char.IsLetter);

    /// <summary>Khoá so sánh, bỏ dấu, khoảng trắng, gạch nối, hoa thường: "KhuR", "khur", "Khu R" và tên kiểu cũ "khu-r" đều thành "khur".</summary>
    public static string ChuanHoa(string? nhap) => KhongPhaiChuSo().Replace(BoDau(nhap), "").ToLowerInvariant();

    public static string TuTenKhu(string tenKhu)
    {
        var tu = KhongPhaiChuSo().Split(BoDau(tenKhu)).Where(t => t.Length > 0).ToList();
        if (tu.Count > 1 && tu[0].Equals("khu", StringComparison.OrdinalIgnoreCase)) tu.RemoveAt(0);
        var ten = "Khu" + string.Concat(tu.Select(t => char.ToUpperInvariant(t[0]) + t[1..]));
        return ten.Length <= DoDaiToiDa ? ten : ten[..DoDaiToiDa];
    }

    private static string BoDau(string? s)
    {
        var kq = new StringBuilder();
        foreach (var c in (s ?? "").Replace('đ', 'd').Replace('Đ', 'D').Normalize(NormalizationForm.FormD))
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) kq.Append(c);
        return kq.ToString();
    }

    [GeneratedRegex("[^A-Za-z0-9]+")] private static partial Regex KhongPhaiChuSo();
}
