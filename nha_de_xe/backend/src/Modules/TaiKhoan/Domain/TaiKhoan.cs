using NhaXe.SharedKernel;

namespace NhaXe.Modules.TaiKhoan.Domain;

public static class VaiTro
{
    public const string Admin = "ADMIN";
    public const string User = "USER";
    public const string BaoVe = "BAO_VE";
}

/// <summary>Thực thể tài khoản. Chỉ chứa dữ liệu và quy tắc của chính nó (SRP), không biết tới DB hay HTTP.</summary>
public class TaiKhoan
{
    public int Id { get; private set; }
    public string HoTen { get; private set; } = "";
    /// <summary>Số điện thoại, cũng là tên đăng nhập của khách và Admin. null: tài khoản bảo vệ theo khu (đăng nhập bằng <see cref="TenDangNhap"/>).</summary>
    public string? Sdt { get; private set; }
    /// <summary>Tên đăng nhập của tài khoản bảo vệ theo khu, ví dụ "KhuR" (V031, V033). Luôn có chữ cái nên không trùng được với số điện thoại.</summary>
    public string? TenDangNhap { get; private set; }
    /// <summary>Khu mà tài khoản bảo vệ này trực (V031): chỉ thấy và chỉ gửi ảnh cho đúng khu đó. null: không trực khu.</summary>
    public int? KhuTrucId { get; private set; }
    /// <summary>Cổng mà tài khoản bảo vệ này trực (V034): "VAO" / "RA". Không trực khu cũng không trực cổng là giám sát toàn bãi, chỉ xem.</summary>
    public string? CongTruc { get; private set; }
    public string? Email { get; private set; }
    public string MatKhauHash { get; private set; } = "";
    public string VaiTro { get; private set; } = Domain.VaiTro.User;
    public string TrangThai { get; private set; } = "HOAT_DONG";
    public string? PhienHienTai { get; private set; }
    public DateTime? DangNhapLuc { get; private set; }
    /// <summary>Mã đẩy thông báo (FCM) của máy đăng nhập gần nhất: đăng nhập máy mới thì ghi đè (v10, module 1).</summary>
    public string? MaDay { get; private set; }
    public DateTime TaoLuc { get; private set; }
    public string? MaKhoiPhucHash { get; private set; }
    public DateTime? MaKhoiPhucHetHanLuc { get; private set; }
    /// <summary>Lần gửi mã gần nhất; mã bị huỷ vì nhập sai quá nhiều thì là lúc huỷ (tính thời gian chờ gửi mã mới).</summary>
    public DateTime? GuiMaKhoiPhucLuc { get; private set; }
    /// <summary>Số lần nhập sai mã khôi phục hiện tại (cấp mã mới là về 0). Đủ SoLanSaiMaToiDa thì mã bị huỷ.</summary>
    public int SoLanSaiMaKhoiPhuc { get; private set; }
    /// <summary>Số lần sai mật khẩu liên tiếp (đúng 1 lần là về 0).</summary>
    public int SoLanSai { get; private set; }
    public DateTime? KhoaDangNhapDen { get; private set; }
    /// <summary>Đang dùng mật khẩu tạm do Admin cấp (V024): đăng nhập xong phải đổi mật khẩu mới mới dùng tiếp được.</summary>
    public bool PhaiDoiMatKhau { get; private set; }
    public byte[] PhienBan { get; private set; } = [];

    private TaiKhoan() { } // cho EF Core

    public TaiKhoan(int id, string hoTen, string sdt, string matKhauHash, string vaiTro, string trangThai = "HOAT_DONG")
    {
        Id = id; HoTen = hoTen; Sdt = sdt; MatKhauHash = matKhauHash; VaiTro = vaiTro; TrangThai = trangThai;
    }

    public bool BiKhoa => TrangThai is "KHOA" or DaXoa;

    /// <summary>
    /// Cứ mỗi 5 lần sai liên tiếp thì tạm khoá đăng nhập: 15 phút, rồi 30, tối đa 60 phút.
    /// Trần 60 phút (không phải 24 giờ) vì người lạ cũng nhập sai được: khoá dài = dễ bị phá để chặn chủ tài khoản.
    /// Chủ tài khoản luôn tự mở ngay bằng Quên mật khẩu (đổi mật khẩu thì xoá khoá).
    /// </summary>
    public const int SoLanSaiMoiDot = 5;

    /// <summary>Gọi TRƯỚC khi kiểm mật khẩu: đang tạm khoá thì không cho thử tiếp (thử sai lúc này cũng không tính).</summary>
    public void KiemTraChoThuDangNhap(DateTime luc)
    {
        if (KhoaDangNhapDen is { } den && luc < den)
            throw LoiDangNhap(); // CÙNG thông báo với sai mật khẩu: không lộ "số này có tài khoản và đang bị khoá"
    }

    /// <summary>
    /// Một thông báo chung cho: sai số điện thoại, sai mật khẩu, đang tạm khoá. Người dò không phân biệt được ba trường hợp;
    /// người dùng thật vẫn được nhắc có khoá tạm và cách mở.
    /// </summary>
    public static LoiNghiepVu LoiDangNhap() => new(LoaiLoi.ChuaDangNhap, "SAI_DANG_NHAP",
        "Tài khoản hoặc mật khẩu không đúng. Sai 5 lần liên tiếp sẽ bị tạm khoá 15 phút; dùng Quên mật khẩu để mở ngay.");

    public void GhiSaiMatKhau(DateTime luc)
    {
        SoLanSai++;
        if (SoLanSai % SoLanSaiMoiDot != 0) return;
        var dot = SoLanSai / SoLanSaiMoiDot;                     // đợt thứ mấy bị khoá
        var phut = Math.Min(15 * (1 << Math.Min(dot - 1, 2)), 60);
        KhoaDangNhapDen = luc.AddMinutes(phut);
    }

    public static TaiKhoan DangKy(string hoTen, string sdt, string email, string hash) =>
        new(0, hoTen, sdt, hash, Domain.VaiTro.User) { Email = email };

    /// <summary>Admin đầu tiên của hệ thống, tạo từ cấu hình lúc khởi động (đăng ký công khai chỉ tạo được USER).</summary>
    public static TaiKhoan TaoAdmin(string hoTen, string sdt, string email, string hash) =>
        new(0, hoTen, sdt, hash, Domain.VaiTro.Admin) { Email = email };

    /// <summary>Tài khoản bảo vệ chỉ do Admin tạo; mật khẩu khởi tạo là mật khẩu tạm và bắt buộc đổi ở lần đăng nhập đầu.</summary>
    public static TaiKhoan TaoBaoVe(string hoTen, string tenDangNhap, int? khuTrucId, string hash, string? congTruc = null) =>
        new() { HoTen = hoTen, TenDangNhap = tenDangNhap, KhuTrucId = khuTrucId, CongTruc = congTruc, MatKhauHash = hash, VaiTro = Domain.VaiTro.BaoVe, PhaiDoiMatKhau = true };

    /// <summary>Tài khoản tạo theo khu: họ tên, số điện thoại, email không sửa được (không có số và email, tên theo khu).</summary>
    public void KiemTraSuaDuocThongTin()
    {
        if (TenDangNhap is not null)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "TAI_KHOAN_THEO_KHU",
                "Tài khoản bảo vệ tạo theo khu nên không có thông tin cá nhân để sửa. Đổi khu trực thì xoá tài khoản này và tạo tài khoản cho khu mới.");
    }

    /// <summary>Admin sửa thông tin định danh; không thay đổi vai trò, mật khẩu hoặc trạng thái.</summary>
    public void CapNhatThongTin(string hoTen, string sdt, string email)
    {
        KiemTraSuaDuocThongTin();
        HoTen = hoTen;
        Sdt = sdt;
        Email = email;
    }

    /// <summary>Người dùng tự sửa họ tên và email (đã chuẩn hoá). Số điện thoại là tên đăng nhập nên giữ nguyên.</summary>
    public void CapNhatThongTinCaNhan(string hoTen, string email)
    {
        KiemTraSuaDuocThongTin();
        HoTen = hoTen;
        Email = email;
    }

    /// <summary>Đóng phiên: máy đó không còn đăng nhập nên cũng không nhận thông báo đẩy nữa.</summary>
    public void DongPhien() { PhienHienTai = null; MaDay = null; }

    /// <summary>
    /// Mã đẩy hợp lệ của Expo: "ExponentPushToken[...]" hoặc "ExpoPushToken[...]", tối đa 500 ký tự (cột fcm_token).
    /// Mã sai dạng thì coi như không có: đăng nhập không bao giờ hỏng chỉ vì thông báo đẩy.
    /// </summary>
    public static string? ChuanHoaMaDay(string? maDay)
    {
        var m = maDay?.Trim();
        return m is { Length: > 0 and <= 500 } && System.Text.RegularExpressions.Regex.IsMatch(m, @"^Expo(nent)?PushToken\[[^\]\s]+\]$") ? m : null;
    }

    /// <summary>
    /// App gửi mã đẩy mới (mở app khi đã đăng nhập sẵn, hệ điều hành đổi mã). Chỉ máy đang giữ phiên mới được đặt mã,
    /// để máy cũ (đã bị đăng nhập đè) không giành lại thông báo. Trả về false nếu phiên không còn hiệu lực.
    /// </summary>
    public bool CapNhatMaDay(string phien, string? maDay)
    {
        if (BiKhoa || PhienHienTai is null || PhienHienTai != phien) return false;
        MaDay = ChuanHoaMaDay(maDay);
        return true;
    }

    /// <summary>Dịch vụ đẩy báo mã đã chết (gỡ app, thu hồi quyền): xoá, nhưng chỉ khi vẫn là đúng mã đó.</summary>
    public void XoaMaDayNeuLa(string maDay) { if (MaDay == maDay) MaDay = null; }

    // Mã khôi phục là 6 chữ số (dễ gõ từ email) nên phải chặn dò: mỗi mã chỉ được nhập sai SoLanSaiMaToiDa lần,
    // sai đủ thì huỷ mã và phải đợi PhutChoSauKhiHuyMa phút mới xin mã mới. Cộng giới hạn 1 phút giữa hai lần gửi,
    // người dò thử được tối đa ~5 mã mỗi 15 phút trên 1.000.000 khả năng.
    public const int SoLanSaiMaToiDa = 5;
    public const int PhutChoSauKhiHuyMa = 15;
    public const int PhutHieuLucMa = 15;

    public bool CoTheGuiMa(DateTime luc) => !BiKhoa && Email is not null &&
        (GuiMaKhoiPhucLuc is null ||
         luc >= GuiMaKhoiPhucLuc.Value.AddMinutes(SoLanSaiMaKhoiPhuc >= SoLanSaiMaToiDa ? PhutChoSauKhiHuyMa : 1));

    public void CapMaKhoiPhuc(string hash, DateTime luc)
    {
        if (!CoTheGuiMa(luc))
            throw new LoiNghiepVu(LoaiLoi.XungDot, "CHUA_THE_GUI_MA", "Chưa thể gửi mã khôi phục.");
        MaKhoiPhucHash = hash;
        GuiMaKhoiPhucLuc = luc;
        MaKhoiPhucHetHanLuc = luc.AddMinutes(PhutHieuLucMa);
        SoLanSaiMaKhoiPhuc = 0;
    }

    /// <summary>
    /// Gửi email thất bại: bỏ mã vừa cấp và mốc thời gian gửi, để người dùng bấm lại được ngay
    /// (không bị chặn 1 phút cho một email chưa hề đi). Chỉ huỷ nếu mã hiện tại vẫn là mã đó.
    /// </summary>
    public void HuyMaKhoiPhucChuaGui(string hash, DateTime? guiLucTruoc)
    {
        if (MaKhoiPhucHash != hash) return;
        MaKhoiPhucHash = null;
        MaKhoiPhucHetHanLuc = null;
        GuiMaKhoiPhucLuc = guiLucTruoc;
    }

    /// <summary>
    /// Kiểm tra mã khôi phục. Sai khi mã còn hiệu lực thì đếm 1 lần sai (nơi gọi PHẢI lưu dù ném lỗi);
    /// đủ SoLanSaiMaToiDa thì huỷ mã và tính thời gian chờ từ lúc huỷ.
    /// </summary>
    public void KiemTraMaKhoiPhuc(string hash, DateTime luc)
    {
        var conHieuLuc = !BiKhoa && MaKhoiPhucHash is not null && MaKhoiPhucHetHanLuc is not null && luc < MaKhoiPhucHetHanLuc;
        if (conHieuLuc && MaKhoiPhucHash == hash) return;
        if (conHieuLuc && ++SoLanSaiMaKhoiPhuc >= SoLanSaiMaToiDa)
        {
            MaKhoiPhucHash = null;
            MaKhoiPhucHetHanLuc = null;
            GuiMaKhoiPhucLuc = luc;
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "MA_KHOI_PHUC_BI_HUY",
                $"Nhập sai mã {SoLanSaiMaToiDa} lần nên mã đã bị huỷ. Đợi {PhutChoSauKhiHuyMa} phút rồi bấm gửi mã mới.");
        }
        throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "MA_KHOI_PHUC_SAI", "Mã không đúng hoặc đã hết hạn.");
    }

    public void DoiMatKhau(string hash)
    {
        if (BiKhoa)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "TAI_KHOAN_KHOA", "Tài khoản đã bị khoá.");
        MatKhauHash = hash;
        MaKhoiPhucHash = null;
        MaKhoiPhucHetHanLuc = null;
        SoLanSaiMaKhoiPhuc = 0;
        SoLanSai = 0; KhoaDangNhapDen = null; // đặt lại mật khẩu thành công thì mở khoá đăng nhập
        PhaiDoiMatKhau = false;
        DongPhien();
    }

    /// <summary>
    /// Admin cấp mật khẩu tạm cho khách quên mật khẩu mà không nhận được email (khách ra quầy, nhân viên kiểm giấy tờ).
    /// Máy đang đăng nhập bị đăng xuất; lần đăng nhập tới khách bắt buộc đổi mật khẩu mới. Không áp dụng cho tài khoản quản trị.
    /// </summary>
    public void DatMatKhauTamBoiAdmin(string hash)
    {
        if (VaiTro == Domain.VaiTro.Admin)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "KHONG_DAT_LAI_ADMIN",
                "Không cấp mật khẩu tạm cho tài khoản quản trị. Admin tự đổi mật khẩu ở trang Tài khoản của tôi.");
        if (BiKhoa)
            throw new LoiNghiepVu(LoaiLoi.XungDot, "TAI_KHOAN_KHOA", "Tài khoản đang bị khoá. Mở khoá trước rồi mới cấp mật khẩu tạm.");
        MatKhauHash = hash;
        PhaiDoiMatKhau = true;
        MaKhoiPhucHash = null;
        MaKhoiPhucHetHanLuc = null;
        SoLanSaiMaKhoiPhuc = 0;
        SoLanSai = 0; KhoaDangNhapDen = null;
        DongPhien();
    }

    /// <summary>Mở phiên mới. Phiên cũ (máy khác) mất hiệu lực vì bị ghi đè.</summary>
    public void MoPhienMoi(string phien, DateTime luc, string? maDay = null)
    {
        if (BiKhoa)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "TAI_KHOAN_KHOA", "Tài khoản đã bị khoá.");
        PhienHienTai = phien;
        DangNhapLuc = luc;
        MaDay = ChuanHoaMaDay(maDay); // máy mới không gửi mã (hoặc mã sai dạng) thì máy cũ cũng không nhận đẩy nữa
        SoLanSai = 0; KhoaDangNhapDen = null;
    }

    /// <summary>Admin khoá tài khoản người dùng: máy đang đăng nhập mất phiên ngay. Không khoá được Admin.</summary>
    public void KhoaBoiAdmin()
    {
        if (VaiTro == Domain.VaiTro.Admin)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "KHONG_KHOA_ADMIN", "Không khoá được tài khoản quản trị.");
        TrangThai = "KHOA";
        DongPhien();
        MaDay = null;
    }

    public const string DaXoa = "DA_XOA";

    /// <summary>Admin không xoá được tài khoản quản trị.</summary>
    public void KiemTraXoaDuoc()
    {
        if (VaiTro == Domain.VaiTro.Admin)
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "KHONG_XOA_ADMIN", "Không xoá được tài khoản quản trị.");
    }

    /// <summary>
    /// Tài khoản còn trong lịch sử gửi xe / thanh toán nên không xoá hẳn được dòng: bỏ hết thông tin cá nhân và cách đăng nhập,
    /// giữ lại một dòng "đã xoá" để lịch sử và doanh thu không mất. Số điện thoại, email, tên đăng nhập dùng lại được ngay.
    /// </summary>
    public void XoaThongTin(string hashNgauNhien)
    {
        KiemTraXoaDuoc();
        HoTen = TenDangNhap is null ? $"Tài khoản đã xoá #{Id}" : $"{(HoTen.Length > 90 ? HoTen[..90] : HoTen)} (đã xoá)";
        Sdt = null; Email = null;
        TenDangNhap = $"da-xoa-{Id}";
        MatKhauHash = hashNgauNhien;
        MaKhoiPhucHash = null; MaKhoiPhucHetHanLuc = null;
        TrangThai = DaXoa;
        DongPhien();
    }

    public void MoKhoaBoiAdmin()
    {
        TrangThai = "HOAT_DONG";
        SoLanSai = 0; KhoaDangNhapDen = null;
    }
}
