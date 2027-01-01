namespace NhaXe.Modules.TaiKhoan.Application;

using NhaXe.Modules.TaiKhoan.Domain;

// Các interface nhỏ, mỗi cái một việc (ISP). Tầng Infrastructure cài đặt chúng (DIP).

public interface ITaiKhoanRepository
{
    Task<TaiKhoan?> TimTheoSdtAsync(string sdt, CancellationToken ct);
    /// <param name="khoa">Tên đã qua TenDangNhapBaoVe.ChuanHoa, để không phân biệt hoa thường và tên kiểu cũ có gạch nối.</param>
    Task<TaiKhoan?> TimTheoTenDangNhapAsync(string khoa, CancellationToken ct);
    /// <summary>null khi không có hoặc đã xoá.</summary>
    Task<TaiKhoan?> TimTheoIdAsync(int id, CancellationToken ct);
    Task<IReadOnlyList<TaiKhoan>> LayNhieuAsync(IEnumerable<int> ids, CancellationToken ct);
    Task<IReadOnlyList<TaiKhoan>> LayTheoVaiTroAsync(string vaiTro, CancellationToken ct);
    Task<bool> TonTaiEmailAsync(string email, CancellationToken ct);
    Task<bool> TonTaiSdtKhacAsync(string sdt, int taiKhoanId, CancellationToken ct);
    Task<bool> TonTaiEmailKhacAsync(string email, int taiKhoanId, CancellationToken ct);
    /// <summary>Danh sách tài khoản cho Admin, lọc theo từ khoá (họ tên / SĐT / email) và trạng thái.</summary>
    Task<IReadOnlyList<TaiKhoan>> TimKiemAsync(string? tuKhoa, string? trangThai, CancellationToken ct);
    void Them(TaiKhoan taiKhoan);
    /// <summary>Thử xoá hẳn, chạy NGAY. false: bảng khác (xe, lượt gửi, thanh toán...) còn tham chiếu, dòng được giữ nguyên.</summary>
    Task<bool> ThuXoaHanAsync(TaiKhoan taiKhoan, CancellationToken ct);
    Task LuuAsync(CancellationToken ct);
}

public interface IPasswordHasher
{
    string Bam(string matKhau);
    bool KiemTra(string matKhau, string hash);
}

public interface IGuiMaKhoiPhuc
{
    Task GuiAsync(string email, string ma, CancellationToken ct);
}

public interface ITokenService
{
    string TaoToken(TaiKhoan tk, string phien);
}
