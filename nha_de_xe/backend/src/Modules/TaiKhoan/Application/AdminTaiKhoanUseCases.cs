using NhaXe.SharedKernel;
using NhaXe.Modules.TaiKhoan.Domain;
using TaiKhoanEntity = NhaXe.Modules.TaiKhoan.Domain.TaiKhoan;

namespace NhaXe.Modules.TaiKhoan.Application;

public record TaiKhoanAdminDto(int Id, string HoTen, string Sdt, string? Email, string VaiTro, string TrangThai,
    DateTime? DangNhapLuc, bool DangTamKhoaDangNhap, DateTime TaoLuc, string? TenDangNhap = null, int? KhuTrucId = null, string? CongTruc = null)
{
    internal static TaiKhoanAdminDto Tu(TaiKhoanEntity t, DateTime bayGio) => new(t.Id, t.HoTen, t.Sdt ?? "", t.Email, t.VaiTro, t.TrangThai,
        t.DangNhapLuc, t.KhoaDangNhapDen > bayGio, t.TaoLuc, t.TenDangNhap, t.KhuTrucId, t.CongTruc);
}

/// <summary>UC-A: Admin xem danh sách tài khoản (v10, module 1).</summary>
public class DanhSachTaiKhoanUseCase(ITaiKhoanRepository repo, IClock clock)
{
    public async Task<IReadOnlyList<TaiKhoanAdminDto>> ThucHienAsync(string? tuKhoa, string? trangThai, CancellationToken ct = default)
    {
        if (trangThai is not null and not ("HOAT_DONG" or "KHOA"))
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "TRANG_THAI_SAI", "Trạng thái chỉ là HOAT_DONG hoặc KHOA.");
        var bayGio = clock.BayGio;
        return (await repo.TimKiemAsync(tuKhoa, trangThai, ct))
            .Select(t => TaiKhoanAdminDto.Tu(t, bayGio))
            .ToList();
    }
}

/// <summary>UC-A: Admin khoá / mở khoá tài khoản. Khoá thì máy đang đăng nhập bị đăng xuất ngay (phiên bị xoá).</summary>
public class KhoaTaiKhoanUseCase(ITaiKhoanRepository repo)
{
    public async Task ThucHienAsync(int adminId, int taiKhoanId, bool khoa, CancellationToken ct = default)
    {
        if (adminId == taiKhoanId)
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "KHONG_TU_KHOA", "Không tự khoá tài khoản của mình.");
        var tk = await repo.TimTheoIdAsync(taiKhoanId, ct)
            ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_CO_TAI_KHOAN", "Không tìm thấy tài khoản.");
        if (khoa) tk.KhoaBoiAdmin(); else tk.MoKhoaBoiAdmin();
        await repo.LuuAsync(ct);
    }
}


/// <param name="XoaHan">false: còn lịch sử gửi xe / thanh toán nên chỉ xoá thông tin cá nhân và cách đăng nhập.</param>
public record XoaTaiKhoanDto(bool XoaHan);

/// <summary>
/// Admin xoá tài khoản. Có lịch sử thì giữ một dòng đã ẩn thông tin, không thì xoá hẳn.
/// Nơi gọi (controller) gọi KiemTraAsync trước, rồi dọn xe (GoiCho) và nhóm (NhomGiaDinh), cuối cùng mới xoá tài khoản.
/// </summary>
public class XoaTaiKhoanUseCase(ITaiKhoanRepository repo, IPasswordHasher hasher)
{
    public Task KiemTraAsync(int adminId, int taiKhoanId, CancellationToken ct = default) => LayAsync(adminId, taiKhoanId, ct);

    public async Task<XoaTaiKhoanDto> ThucHienAsync(int adminId, int taiKhoanId, CancellationToken ct = default)
    {
        var tk = await LayAsync(adminId, taiKhoanId, ct);
        if (await repo.ThuXoaHanAsync(tk, ct)) return new(true);
        tk.XoaThongTin(hasher.Bam(Guid.NewGuid().ToString()));
        await repo.LuuAsync(ct);
        return new(false);
    }

    private async Task<TaiKhoanEntity> LayAsync(int adminId, int taiKhoanId, CancellationToken ct)
    {
        if (adminId == taiKhoanId)
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "KHONG_TU_XOA", "Không tự xoá tài khoản của mình.");
        var tk = await repo.TimTheoIdAsync(taiKhoanId, ct)
            ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_CO_TAI_KHOAN", "Không tìm thấy tài khoản.");
        tk.KiemTraXoaDuoc();
        return tk;
    }
}

public record SuaTaiKhoanAdminLenh(string HoTen, string Sdt, string Email);

/// <summary>Admin chỉnh họ tên, số điện thoại, email; kiểm tra trùng và chuẩn hoá giống đăng ký.</summary>
public class SuaTaiKhoanAdminUseCase(ITaiKhoanRepository repo, IClock clock)
{
    public async Task<TaiKhoanAdminDto> ThucHienAsync(int taiKhoanId, SuaTaiKhoanAdminLenh lenh, CancellationToken ct = default)
    {
        var tk = await repo.TimTheoIdAsync(taiKhoanId, ct)
            ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_CO_TAI_KHOAN", "Không tìm thấy tài khoản.");
        tk.KiemTraSuaDuocThongTin();
        var thongTin = ThongTinDangKy.ChuanHoaThongTin(lenh.HoTen, lenh.Sdt, lenh.Email);
        if (await repo.TonTaiSdtKhacAsync(thongTin.Sdt, taiKhoanId, ct) ||
            await repo.TonTaiEmailKhacAsync(thongTin.Email, taiKhoanId, ct))
            throw new LoiNghiepVu(LoaiLoi.XungDot, "TAI_KHOAN_TRUNG", "Số điện thoại hoặc email đã được tài khoản khác sử dụng.");
        tk.CapNhatThongTin(thongTin.HoTen, thongTin.Sdt, thongTin.Email);
        await repo.LuuAsync(ct);
        return TaiKhoanAdminDto.Tu(tk, clock.BayGio);
    }
}


/// <summary>Vị trí trực: một khu (KhuId + TenKhu), một cổng (Cong), hoặc bỏ trống hết là giám sát toàn bãi (chỉ xem).</summary>
/// <param name="MaKhu">Mã chấm trên sơ đồ (R, S, B1) để tên đăng nhập ngắn; khu không có mã thì dùng tên khu.</param>
public record TaoTaiKhoanBaoVeLenh(int? KhuId, string? TenKhu, string? MaKhu = null, string? Cong = null);
public record TaiKhoanBaoVeMoiDto(int Id, string HoTen, string TenDangNhap, int? KhuTrucId, string VaiTro, string MatKhauTam, bool PhaiDoiMatKhau);

/// <summary>
/// Admin tạo tài khoản bảo vệ theo vị trí trực, không cần số điện thoại và email của nhân viên. Tên đăng nhập sinh từ mã hoặc tên khu ("KhuR");
/// khu đã có tài khoản thì thêm số ("KhuRMay2") vì mỗi tài khoản chỉ đăng nhập trên một máy.
/// Mật khẩu ngẫu nhiên chỉ trả về một lần và bắt buộc đổi ngay lần đăng nhập đầu. Quên mật khẩu: Admin cấp mật khẩu tạm.
/// </summary>
public class TaoTaiKhoanBaoVeUseCase(ITaiKhoanRepository repo, IPasswordHasher hasher)
{
    public async Task<TaiKhoanBaoVeMoiDto> ThucHienAsync(TaoTaiKhoanBaoVeLenh lenh, CancellationToken ct = default)
    {
        if (lenh.KhuId is not null && string.IsNullOrWhiteSpace(lenh.TenKhu))
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "THIEU_KHU", "Chọn khu cho tài khoản bảo vệ.");
        if (lenh.Cong is not (null or "VAO" or "RA") || (lenh.Cong is not null && lenh.KhuId is not null))
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "CONG_SAI", "Cổng trực phải là cổng vào hoặc cổng ra.");
        var goc = lenh.Cong is { } cong ? (cong == "VAO" ? TenDangNhapBaoVe.CongVao : TenDangNhapBaoVe.CongRa)
            : lenh.KhuId is null ? TenDangNhapBaoVe.ToanBai
            : TenDangNhapBaoVe.TuTenKhu(string.IsNullOrWhiteSpace(lenh.MaKhu) ? lenh.TenKhu! : lenh.MaKhu);
        var (ten, so) = (goc, 1);
        while (await repo.TimTheoTenDangNhapAsync(TenDangNhapBaoVe.ChuanHoa(ten), ct) is not null) ten = $"{goc}May{++so}";
        var hoTen = (lenh.Cong is not null ? $"Bảo vệ Cổng {(lenh.Cong == "VAO" ? "vào" : "ra")}" : lenh.KhuId is null ? "Bảo vệ toàn bãi" : $"Bảo vệ {lenh.TenKhu!.Trim()}") + (so > 1 ? $" ({so})" : "");
        if (hoTen.Length > 100) hoTen = hoTen[..100];

        var matKhauTam = CapMatKhauTamUseCase.TaoMatKhauTam();
        var tk = TaiKhoanEntity.TaoBaoVe(hoTen, ten, lenh.KhuId, hasher.Bam(matKhauTam), lenh.Cong);
        repo.Them(tk);
        await repo.LuuAsync(ct);
        return new TaiKhoanBaoVeMoiDto(tk.Id, tk.HoTen, ten, tk.KhuTrucId, tk.VaiTro, matKhauTam, tk.PhaiDoiMatKhau);
    }
}

public record MatKhauTamDto(string MatKhauTam);

/// <summary>
/// POST /api/admin/tai-khoan/{id}/mat-khau-tam: khách quên mật khẩu mà không nhận được email (không có email, mất email).
/// Nhân viên kiểm tra giấy tờ tại bãi rồi bấm nút: hệ thống tạo mật khẩu tạm, chỉ trả về MỘT lần cho Admin đọc cho khách.
/// Khách đăng nhập bằng mật khẩu tạm thì bị bắt đổi mật khẩu mới trước khi dùng tiếp (claim pdmk trong token).
/// </summary>
public class CapMatKhauTamUseCase(ITaiKhoanRepository repo, IPasswordHasher hasher)
{
    public async Task<MatKhauTamDto> ThucHienAsync(int adminId, int taiKhoanId, CancellationToken ct = default)
    {
        if (adminId == taiKhoanId)
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "KHONG_TU_CAP", "Đổi mật khẩu của chính bạn ở trang Tài khoản của tôi.");
        var tk = await repo.TimTheoIdAsync(taiKhoanId, ct)
            ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_CO_TAI_KHOAN", "Không tìm thấy tài khoản.");
        var matKhau = TaoMatKhauTam();
        tk.DatMatKhauTamBoiAdmin(hasher.Bam(matKhau));
        await repo.LuuAsync(ct);
        return new MatKhauTamDto(matKhau);
    }

    // Bỏ các ký tự dễ đọc nhầm (0/o, 1/l/i): nhân viên đọc cho khách hoặc khách gõ lại không sai
    private const string BangChu = "abcdefghjkmnpqrstuvwxyz23456789";
    public const int DoDai = 10;

    public static string TaoMatKhauTam() => string.Create(DoDai, 0, (s, _) =>
    {
        for (var i = 0; i < s.Length; i++) s[i] = BangChu[System.Security.Cryptography.RandomNumberGenerator.GetInt32(BangChu.Length)];
    });
}
