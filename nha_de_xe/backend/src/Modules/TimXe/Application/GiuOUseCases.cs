using Microsoft.Extensions.Logging;
using NhaXe.Modules.BaiXe.Contracts;
using NhaXe.Modules.CongRaVao.Contracts;
using NhaXe.Modules.GoiCho.Contracts;
using NhaXe.Modules.ThongBao.Contracts;
using NhaXe.Modules.TimXe.Domain;
using NhaXe.SharedKernel;

namespace NhaXe.Modules.TimXe.Application;

// Sơ đồ TỪNG Ô khu ô tô (V018). Ba trạng thái trên sơ đồ: TRONG, CO_XE (lưu ở trang_thai_o của BaiXe) và DANG_DO
// (TÍNH RA: ô đang được giữ trong giu_o của TimXe). Không trả biển số; "cuaToi" chỉ đúng với xe của người đang xem.

public static class TrangThaiOSoDo
{
    public const string Trong = "TRONG";
    public const string CoXe = "CO_XE";
    public const string DangDo = "DANG_DO";
}

/// <param name="CuaToi">Ô đang giữ cho xe của mình, hoặc ô xe của mình đang đỗ.</param>
/// <param name="GiuDenLuc">Ô DANG_DO: giờ hết giữ.</param>
public record OTrenSoDoDto(int Id, string MaO, int Hang, int Cot, string TrangThai, bool CuaToi, DateTime? GiuDenLuc);
public record SoDoOKhuDto(DateTime BayGio, int KhuId, string Ten, string? MaSoDo, IReadOnlyList<OTrenSoDoDto> O);
public record DaDoOLenh(int OId);

/// <summary>
/// Giữ một ô trống trong khu cho một ô tô. Gọi khi xe qua CỔNG VÀO (NgheCongTimXe) và khi người dùng đổi khu đích.
/// Khu chưa chia ô (không có ô nào) thì thôi. Xe đang được giữ ô ở khu khác thì huỷ ô cũ, giữ ô mới.
/// </summary>
public class GiuOChoXe(IBaiXeModule baiXe, IGiuORepository repo, ICauHinhTimXe cauHinh, IGoiChoModule goiCho,
                       IThongBaoModule thongBao, ILogger<GiuOChoXe>? log = null)
{
    public record KetQua(GiuO Giu, string MaO, bool MoiGiu);

    /// <summary>Giữ ô, không báo ai. hetHanLuc: theo thời hạn suất khu đang có (đổi khu); null: tính mới theo cấu hình.</summary>
    public async Task<KetQua?> GiuAsync(int luotGuiId, int khuId, DateTime bayGio, DateTime? hetHanLuc, CancellationToken ct)
    {
        var o = await baiXe.LayOCuaKhuAsync(khuId, ct);
        var cu = await repo.TimDangGiuCuaLuotAsync(luotGuiId, ct);
        if (cu is not null && cu.KhuId == khuId && cu.ConGiu(bayGio)) // gọi lại lần hai: giữ nguyên
            return new KetQua(cu, o.FirstOrDefault(x => x.Id == cu.OId)?.MaO ?? $"#{cu.OId}", false);
        if (cu is not null) { cu.Huy(bayGio); await repo.LuuAsync(ct); } // trả ô cũ trước: mỗi lượt chỉ được một dòng DANG_GIU

        if (o.Count == 0 || hetHanLuc < bayGio.AddSeconds(1)) return null;
        var dangGiu = (await repo.LayDangGiuCuaKhuAsync(khuId, ct)).Where(g => g.LuotGuiId != luotGuiId).Select(g => g.OId).ToHashSet();
        var chon = QuyTacO.ChonO(o.Select(x => new QuyTacO.UngVienO(x.Id, x.MaO, x.Hang, x.Cot, x.TrangThai == TrangThaiOCongKhai.Trong)), dangGiu);
        if (chon is null) return null; // khu hết ô trống theo camera: chỉ giữ mức khu

        var g = hetHanLuc is DateTime han ? GiuO.Tao(chon.Id, khuId, luotGuiId, bayGio, han)
            : GiuO.Tao(chon.Id, khuId, luotGuiId, bayGio, await cauHinh.LayAsync(KhoaCauHinh.PhutGiu, 5, ct));
        repo.Them(g);
        await repo.LuuAsync(ct); // hai xe cùng lúc chọn một ô: chỉ mục UX_giu_o_o_dang_giu chặn bản sau (xe sau vẫn được giữ mức khu)
        return new KetQua(g, chon.MaO, true);
    }

    /// <summary>Giữ ô và báo người dùng (camera khu đọc biển ghi ô tô vào khu, chỉ khi Admin bật lại camera đó).</summary>
    public async Task<GiuO?> ThucHienAsync(int luotGuiId, int xeId, string bienSo, int khuId, string tenKhu, DateTime bayGio, CancellationToken ct)
    {
        if (await GiuAsync(luotGuiId, khuId, bayGio, null, ct) is not { } kq) return null;
        if (!kq.MoiGiu) return kq.Giu;
        try
        {
            var phut = (int)Math.Round((kq.Giu.HetHanLuc - bayGio).TotalMinutes);
            await thongBao.GuiNhieuAsync(await goiCho.LayNguoiDungXeAsync(xeId, ct), LoaiThongBao.Khu,
                $"Xe {bienSo}: mời đỗ vào ô {kq.MaO} ({tenKhu}). Ô được giữ cho bạn {phut} phút, đỗ xong bấm \"Tôi đã đỗ ở {kq.MaO}\".",
                new DichThongBao(HanhDongThongBao.XemOKhu, khuId), ct);
        }
        catch (Exception e) when (e is not OperationCanceledException) { log?.LogWarning(e, "Báo ô được giữ lỗi"); }
        return kq.Giu;
    }

    /// <summary>Xe ra khỏi khu (camera hướng RA) hoặc ra cổng: huỷ ô đang giữ.</summary>
    public async Task HuyCuaLuotAsync(int luotGuiId, DateTime bayGio, CancellationToken ct)
    {
        var g = await repo.TimDangGiuCuaLuotAsync(luotGuiId, ct);
        if (g is null) return;
        g.Huy(bayGio);
        await repo.LuuAsync(ct);
    }
}

/// <summary>Ô của một lượt gửi: tra mã ô để hiện, bỏ ô khi xe được ghi sang khu khác.</summary>
internal static class OCuaLuot
{
    /// <summary>Mã ô đang đỗ, hoặc ô đang giữ. null: không có.</summary>
    public static async Task<string?> MaAsync(IGiuORepository? giuO, IBaiXeModule baiXe, int luotGuiId, CancellationToken ct)
    {
        if (giuO is null) return null;
        var g = (await giuO.LayGanNhatAsync(new[] { luotGuiId }, ct)).GetValueOrDefault(luotGuiId);
        var oId = g?.ODangDo ?? (g?.TrangThai == TrangThaiGiuO.DangGiu ? g.OId : null);
        return oId is int id ? (await baiXe.LayOAsync(id, ct))?.MaO : null;
    }

    /// <summary>Xe được ghi (bằng tay) ở khuId, hoặc bị gỡ khỏi khu (null): ô giữ / ô đỗ ở khu khác không còn đúng. Người gọi tự LuuAsync.</summary>
    public static async Task BoOKhuKhacAsync(IGiuORepository? giuO, int luotGuiId, int? khuId, DateTime bayGio, CancellationToken ct)
    {
        if (giuO is null) return;
        var g = (await giuO.LayGanNhatAsync(new[] { luotGuiId }, ct)).GetValueOrDefault(luotGuiId);
        if (g is null || g.KhuId == khuId) return;
        g.Huy(bayGio);
        g.RoiO(bayGio);
    }
}

/// <summary>Ghi khu cho ô tô theo ô (không có camera đọc biển): lịch sử vi_tri_xe, đóng suất giữ khu, khu mới nhất ở lượt gửi.</summary>
internal static class GhiKhuTheoO
{
    public static async Task VaoAsync(ITimXeRepository repo, ICongRaVaoModule cong, LuotGuiDangMo luot, int khuId, string nguon, DateTime bayGio, CancellationToken ct)
    {
        (await repo.TimGiuDangGiuAsync(luot.LuotGuiId, ct))?.DaVao(khuId, bayGio);
        if (luot.ViTriKhuId != khuId) repo.Them(ViTriXe.ThuCong(luot.LuotGuiId, khuId, nguon, HuongDi.Vao, bayGio));
        await repo.LuuAsync(ct);
        if (luot.ViTriKhuId != khuId) await cong.GhiViTriAsync(luot.LuotGuiId, khuId, nguon, bayGio, ct);
    }

    public static async Task RaAsync(ITimXeRepository repo, ICongRaVaoModule cong, LuotGuiDangMo luot, int khuId, string nguon, DateTime bayGio, CancellationToken ct)
    {
        if (luot.ViTriKhuId != khuId) return;
        repo.Them(ViTriXe.ThuCong(luot.LuotGuiId, khuId, nguon, HuongDi.Ra, bayGio));
        await repo.LuuAsync(ct);
        await cong.GhiViTriAsync(luot.LuotGuiId, null, null, bayGio, ct);
    }
}

/// <summary>
/// Nghe TrangThaiODaDoi của BaiXe (camera góc cao / Admin báo ô đổi trạng thái). Camera không đọc biển nên "xe nào ở ô nào" là suy ra:
/// Ô vừa CÓ XE:
///   1. Ô đó đang giữ cho xe nào → xe đó đã đỗ đúng ô (DA_DO).
///   2. Không ai giữ, nhưng có xe vừa rời đúng ô đó, hoặc từng được giữ ô đó mà tới muộn (trong 10 phút) → xe đó.
///   3. Khu đang giữ ô khác cho xe nào đó → ĐOÁN xe được giữ sớm nhất đã đỗ nhầm vào ô này (DO_O_KHAC), báo người dùng để họ sửa.
///   Xác định được xe thì ghi luôn xe ở khu này.
/// Ô vừa TRỐNG: xe đang ghi đỗ ở ô đó đã rời ô → gỡ khỏi khu, mời xem đường ra cổng.
/// Người dùng tự báo (nguồn USER) thì bỏ qua: use case xác nhận đã xử lý rồi.
/// </summary>
public class NgheTrangThaiO(IGiuORepository repo, ICongRaVaoModule cong, IGoiChoModule goiCho, IBaiXeModule baiXe,
                            IThongBaoModule thongBao, IClock clock, ITimXeRepository timXe, ILogger<NgheTrangThaiO>? log = null)
    : INghe<TrangThaiODaDoi>
{
    public async Task XuLyAsync(TrangThaiODaDoi e, CancellationToken ct)
    {
        if (e.Nguon == NguonTrangThaiCongKhai.NguoiDung) return;
        var nguon = e.Nguon == NguonTrangThaiCongKhai.Admin ? NguonGhi.Admin : NguonGhi.CameraO;
        var luot = (await cong.LayLuotGuiDangMoAsync(ct)).ToDictionary(l => l.LuotGuiId);
        if (e.TrangThai == TrangThaiOCongKhai.CoXe) await CoXeAsync(e, luot, nguon, ct);
        else if (e.TrangThai == TrangThaiOCongKhai.Trong) await TrongAsync(e, luot, nguon, ct);
    }

    private async Task CoXeAsync(TrangThaiODaDoi e, Dictionary<int, LuotGuiDangMo> luot, string nguon, CancellationToken ct)
    {
        var bayGio = clock.BayGio;
        var dangGiu = (await repo.LayDangGiuCuaKhuAsync(e.KhuId, ct)).Where(g => g.ConGiu(bayGio) && luot.ContainsKey(g.LuotGuiId)).ToList();
        var g = dangGiu.FirstOrDefault(x => x.OId == e.OId);
        if (g is null)
        {
            var cu = (await repo.LayGanNhatAsync(luot.Values.Where(l => l.ViTriKhuId is null).Select(l => l.LuotGuiId).ToList(), ct)).Values
                .Where(x => x.KhuId == e.KhuId && x.TungOO(e.OId, bayGio)).MaxBy(x => x.KetThucLuc);
            if (cu is not null)
            {
                cu.DoLai(e.OId, bayGio);
                await GhiKhuTheoO.VaoAsync(timXe, cong, luot[cu.LuotGuiId], e.KhuId, nguon, bayGio, ct);
                await BaoAsync(luot[cu.LuotGuiId], e.KhuId, (bien, ma) => $"Xe {bien}: đã đỗ vào ô {ma(e.OId)}.", ct);
                return;
            }
            g = dangGiu.OrderBy(x => x.BatDauLuc).ThenBy(x => x.Id).FirstOrDefault();
        }
        if (g is null) return;
        var oGiu = g.OId;
        var khac = g.DaDo(e.OId, bayGio);
        await repo.LuuAsync(ct);
        var l = luot[g.LuotGuiId];
        await GhiKhuTheoO.VaoAsync(timXe, cong, l, e.KhuId, nguon, bayGio, ct);
        await BaoAsync(l, e.KhuId, (bien, ma) => khac
            ? $"Xe {bien}: camera thấy ô {ma(e.OId)} vừa có xe trong khi ô {ma(oGiu)} vẫn trống, hệ thống đoán bạn đã đỗ ở {ma(e.OId)}. "
              + "Nếu sai, mở sơ đồ khu và chọn đúng ô bạn đỗ."
            : $"Xe {bien}: đã đỗ vào ô {ma(e.OId)}.", ct);
    }

    private async Task TrongAsync(TrangThaiODaDoi e, Dictionary<int, LuotGuiDangMo> luot, string nguon, CancellationToken ct)
    {
        var g = (await repo.LayGanNhatAsync(luot.Keys, ct)).Values.Where(x => x.ODangDo == e.OId).MaxBy(x => x.BatDauLuc);
        if (g is null) return;
        var bayGio = clock.BayGio;
        g.RoiO(bayGio);
        await repo.LuuAsync(ct);
        var l = luot[g.LuotGuiId];
        await GhiKhuTheoO.RaAsync(timXe, cong, l, e.KhuId, nguon, bayGio, ct);
        var coDuongRa = await baiXe.TimDuongRaAsync(e.KhuId, ct) is not null;
        await BaoAsync(l, e.KhuId, (bien, ma) => $"Xe {bien} vừa rời ô {ma(e.OId)}." + (coDuongRa ? " Xem đường tới Cổng ra Y." : ""), ct,
            coDuongRa ? new DichThongBao(HanhDongThongBao.DuongRa, l.LuotGuiId) : null);
    }

    private async Task BaoAsync(LuotGuiDangMo luot, int khuId, Func<string, Func<int, string>, string> noiDung, CancellationToken ct, DichThongBao? dich = null)
    {
        try
        {
            var bien = (await goiCho.LayTinhTrangXeAsync(new[] { luot.XeId }, ct)).GetValueOrDefault(luot.XeId)?.BienSo ?? "";
            var o = await baiXe.LayOCuaKhuAsync(khuId, ct);
            await thongBao.GuiNhieuAsync(await goiCho.LayNguoiDungXeAsync(luot.XeId, ct), LoaiThongBao.Khu,
                noiDung(bien, id => o.FirstOrDefault(x => x.Id == id)?.MaO ?? $"#{id}"), dich ?? new DichThongBao(HanhDongThongBao.XemOKhu, khuId), ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException) { log?.LogWarning(ex, "Báo ô đỗ lỗi"); }
    }
}

/// <summary>Các lượt gửi đang mở của những xe tài khoản được dùng.</summary>
internal static class LuotCuaToi
{
    public static async Task<IReadOnlyList<LuotGuiDangMo>> LayAsync(IGoiChoModule goiCho, ICongRaVaoModule cong, int taiKhoanId, CancellationToken ct)
    {
        var xe = await goiCho.LayXeDuocDungAsync(taiKhoanId, ct);
        if (xe.Count == 0) return Array.Empty<LuotGuiDangMo>();
        return (await cong.LayLuotGuiDangMoCuaXeAsync(xe.Select(x => x.XeId).ToList(), ct)).Values.ToList();
    }
}

/// <summary>
/// GET /api/khu/{khuId}/o: sơ đồ từng ô của một khu. taiKhoanId null (Admin): không đánh dấu ô của ai.
/// Người dùng chỉ xem được khu đang dùng.
/// </summary>
public class LaySoDoOKhuUseCase(IBaiXeModule baiXe, IGiuORepository repo, IGoiChoModule goiCho, ICongRaVaoModule cong, IClock clock)
{
    public async Task<SoDoOKhuDto> ThucHienAsync(int khuId, int? taiKhoanId, CancellationToken ct = default)
    {
        var khu = (await baiXe.LayKhuAsync(ct)).FirstOrDefault(k => k.Id == khuId);
        if (khu is null || (taiKhoanId is not null && !khu.DangDung))
            throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        var bayGio = clock.BayGio;
        var o = await baiXe.LayOCuaKhuAsync(khuId, ct);
        var giu = (await repo.LayDangGiuCuaKhuAsync(khuId, ct)).Where(g => g.ConGiu(bayGio)).GroupBy(g => g.OId).ToDictionary(g => g.Key, g => g.First());

        var luotCuaToi = new HashSet<int>();
        var oDoCuaToi = new HashSet<int>();
        if (taiKhoanId is int tk)
        {
            luotCuaToi = (await LuotCuaToi.LayAsync(goiCho, cong, tk, ct)).Select(l => l.LuotGuiId).ToHashSet();
            foreach (var g in (await repo.LayGanNhatAsync(luotCuaToi, ct)).Values)
                if (g.KhuId == khuId && g.ODangDo is int od) oDoCuaToi.Add(od);
        }

        var viTri = QuyTacO.ViTriVe(o.Select(x => new QuyTacO.UngVienO(x.Id, x.MaO, x.Hang, x.Cot, x.TrangThai == TrangThaiOCongKhai.Trong)));
        var ds = o.Select(x =>
        {
            var (h, c) = viTri[x.Id];
            var g = giu.GetValueOrDefault(x.Id);
            // Ô có xe thắng ô đang giữ (camera đã thấy xe đỗ; tác vụ nghe sự kiện sẽ kết thúc giữ ngay sau đó)
            if (x.TrangThai == TrangThaiOCongKhai.CoXe)
                return new OTrenSoDoDto(x.Id, x.MaO, h, c, TrangThaiOSoDo.CoXe, oDoCuaToi.Contains(x.Id), null);
            if (g is not null)
                return new OTrenSoDoDto(x.Id, x.MaO, h, c, TrangThaiOSoDo.DangDo, luotCuaToi.Contains(g.LuotGuiId), g.HetHanLuc);
            return new OTrenSoDoDto(x.Id, x.MaO, h, c, TrangThaiOSoDo.Trong, false, null);
        }).OrderBy(x => x.Hang).ThenBy(x => x.Cot).ToList();
        return new SoDoOKhuDto(bayGio, khu.Id, khu.Ten, khu.MaSoDo, ds);
    }
}

/// <summary>
/// "Tôi đã đỗ ở ô X" (POST /api/tim-xe/da-do-o), người dùng luôn thắng suy đoán của hệ thống:
/// đang giữ ô trong khu → kết thúc giữ (đúng ô: DA_DO, ô khác: DO_O_KHAC); hệ thống đã đoán ô → sửa lại;
/// đỗ sang khu khác khu được chỉ, hoặc hết giờ giữ mới đỗ → ghi thẳng ô đó. Ô thành CO_XE (nguồn USER), xe được ghi ở khu của ô.
/// Ô đang giữ cho xe khác thì không nhận. Hệ thống đang ghi xe khác ở ô đó (hai xe đỗ đổi ô cho nhau) → đổi ô cho xe kia.
/// Nhiều xe trong bãi: ưu tiên xe đang giữ ô ở khu này, xe đã ghi ở khu này, xe đang giữ ở khu khác, xe chưa rõ khu.
/// </summary>
public class XacNhanDaDoOUseCase(IBaiXeModule baiXe, IGiuORepository repo, IGoiChoModule goiCho, ICongRaVaoModule cong, IClock clock,
                                 ITimXeRepository timXe)
{
    public async Task<string> ThucHienAsync(int taiKhoanId, int oId, CancellationToken ct = default)
    {
        var o = await baiXe.LayOAsync(oId, ct) ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_TIM_THAY_O", "Không tìm thấy ô.");
        var khu = (await baiXe.LayKhuAsync(ct)).FirstOrDefault(k => k.Id == o.KhuId)
                  ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        var bayGio = clock.BayGio;
        var cuaToi = await LuotCuaToi.LayAsync(goiCho, cong, taiKhoanId, ct);
        if (cuaToi.Count == 0) throw new LoiNghiepVu(LoaiLoi.XungDot, "XE_KHONG_TRONG_BAI", "Xe của bạn không ở trong bãi.");
        var xe = await goiCho.LayTinhTrangXeAsync(cuaToi.Select(l => l.XeId).ToList(), ct);
        cuaToi = cuaToi.Where(l => xe.GetValueOrDefault(l.XeId)?.LoaiXeId == khu.LoaiXeId).ToList();
        if (cuaToi.Count == 0) throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "SAI_LOAI_KHU", $"{khu.Ten} không dành cho loại xe của bạn.");
        var ids = cuaToi.Select(l => l.LuotGuiId).ToHashSet();
        if ((await repo.LayDangGiuCuaKhuAsync(o.KhuId, ct)).Any(g => g.OId == oId && g.ConGiu(bayGio) && !ids.Contains(g.LuotGuiId)))
            throw new LoiNghiepVu(LoaiLoi.XungDot, "O_DANG_GIU_CHO_XE_KHAC", $"Ô {o.MaO} đang giữ cho xe khác. Kiểm tra lại mã ô bạn đỗ.");

        var ganNhat = await repo.LayGanNhatAsync((await cong.LayLuotGuiDangMoAsync(ct)).Select(l => l.LuotGuiId).Union(ids).ToList(), ct);
        int UuTien(LuotGuiDangMo l)
        {
            var g = ganNhat.GetValueOrDefault(l.LuotGuiId);
            if (g is not null && g.ConGiu(bayGio)) return g.KhuId == o.KhuId ? 0 : 2;
            return l.ViTriKhuId == o.KhuId ? 1 : l.ViTriKhuId is null ? 3 : 4;
        }
        var luot = cuaToi.OrderBy(UuTien).ThenByDescending(l => l.ThoiGianVao).First();

        var cu = ganNhat.GetValueOrDefault(luot.LuotGuiId);
        var oCu = cu?.ODangDo;
        if (cu is not null && cu.KhuId == o.KhuId && cu.ConGiu(bayGio)) cu.DaDo(oId, bayGio);
        else if (cu is not null && cu.KhuId == o.KhuId && oCu is not null) cu.SuaODaDo(oId);
        else
        {
            if (cu is not null) { cu.Huy(bayGio); cu.RoiO(bayGio); await repo.LuuAsync(ct); }
            repo.Them(GiuO.TaoDaDo(oId, o.KhuId, luot.LuotGuiId, bayGio));
        }
        // Hệ thống đang ghi xe khác ở ô này: hai xe đỗ đổi ô cho nhau thì đổi lại, không rõ xe kia ở đâu thì chỉ còn biết khu
        var xeKia = ganNhat.Values.FirstOrDefault(g => g.LuotGuiId != luot.LuotGuiId && g.ODangDo == oId);
        var doiCho = xeKia is not null && oCu is not null && oCu != oId && cu!.KhuId == o.KhuId;
        if (doiCho) xeKia!.SuaODaDo(oCu!.Value); else xeKia?.RoiO(bayGio);
        await repo.LuuAsync(ct);
        await GhiKhuTheoO.VaoAsync(timXe, cong, luot, o.KhuId, NguonGhi.NguoiDung, bayGio, ct);
        await baiXe.NguoiDungBaoDaDoAsync(oId, ct);
        // Bấm nhầm ô rồi sửa: ô cũ không có camera nhìn thì không ai báo trống, trả luôn
        if (!doiCho && oCu is int c && c != oId && await baiXe.LayOAsync(c, ct) is { CoCamera: false })
            await baiXe.CapNhatTrangThaiOAsync(c, TrangThaiOCongKhai.Trong, ct);
        return $"Đã ghi xe {(cuaToi.Count > 1 ? xe[luot.XeId].BienSo : "của bạn")} đỗ ở ô {o.MaO}.";
    }
}
