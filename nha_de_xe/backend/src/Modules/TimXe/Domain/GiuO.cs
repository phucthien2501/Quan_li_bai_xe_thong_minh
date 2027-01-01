using NhaXe.SharedKernel;

namespace NhaXe.Modules.TimXe.Domain;

// Giữ Ô cho ô tô (V018, bảng giu_o). Bổ sung cho giữ suất KHU (giu_cho_khu): khi ô tô qua CỔNG VÀO, hệ thống chọn khu rồi chọn luôn
// một ô trống gần lối vào nhất của khu và giữ ô đó vài phút (cùng thời hạn với suất khu). Ô đang giữ hiện "Đang đỗ" (nhấp nháy) trên sơ đồ từng ô.
// AI ô đỗ chỉ biết ô trống / có xe, KHÔNG đọc biển, nên "xe nào đỗ ô nào" là suy luận: đúng ô giữ có xe → đã đỗ;
// ô khác cùng khu có xe trong lúc đang giữ → đoán xe đó đỗ nhầm ô; người dùng bấm "Tôi đã đỗ ở ô X" để xác nhận / sửa.

public static class TrangThaiGiuO
{
    public const string DangGiu = "DANG_GIU";
    /// <summary>Đỗ đúng ô được giữ (camera / Admin báo ô có xe, hoặc người dùng xác nhận).</summary>
    public const string DaDo = "DA_DO";
    /// <summary>Đỗ ô khác cùng khu (đoán từ camera, hoặc người dùng báo). OThucTeId là ô thật.</summary>
    public const string DoOKhac = "DO_O_KHAC";
    public const string HetHan = "HET_HAN";
    /// <summary>Xe ra cổng / đổi khu trước khi đỗ, hoặc đã đỗ rồi rời ô (khi đó OThucTeId còn giữ ô vừa rời).</summary>
    public const string Huy = "HUY";
}

public class GiuO
{
    public int Id { get; private set; }
    public int OId { get; private set; }
    public int KhuId { get; private set; }
    public int LuotGuiId { get; private set; }
    public DateTime BatDauLuc { get; private set; }
    public DateTime HetHanLuc { get; private set; }
    public string TrangThai { get; private set; } = TrangThaiGiuO.DangGiu;
    /// <summary>Ô xe thật sự đỗ (DA_DO: bằng OId; DO_O_KHAC: ô khác).</summary>
    public int? OThucTeId { get; private set; }
    public DateTime? KetThucLuc { get; private set; }

    private GiuO() { }

    public static GiuO Tao(int oId, int khuId, int luotGuiId, DateTime bayGio, int soPhut)
    {
        if (soPhut is < 1 or > 60)
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "PHUT_GIU_SAI", "Thời gian giữ ô phải từ 1 đến 60 phút.");
        return Tao(oId, khuId, luotGuiId, bayGio, bayGio.AddMinutes(soPhut));
    }

    /// <summary>Giữ tới đúng giờ hetHanLuc (đổi khu đích: theo thời hạn còn lại của suất khu).</summary>
    public static GiuO Tao(int oId, int khuId, int luotGuiId, DateTime bayGio, DateTime hetHanLuc) =>
        new() { OId = oId, KhuId = khuId, LuotGuiId = luotGuiId, BatDauLuc = bayGio, HetHanLuc = hetHanLuc };

    /// <summary>Người dùng báo đã đỗ ở ô không được giữ trước (hết giờ giữ, hoặc sang khu khác): ghi thẳng là đã đỗ.</summary>
    public static GiuO TaoDaDo(int oId, int khuId, int luotGuiId, DateTime bayGio)
    {
        var g = Tao(oId, khuId, luotGuiId, bayGio, 1);
        g.DaDo(oId, bayGio);
        return g;
    }

    public bool ConGiu(DateTime bayGio) => TrangThai == TrangThaiGiuO.DangGiu && bayGio < HetHanLuc;

    /// <summary>Xe đã đỗ ở ô oThucTe: đúng ô giữ → DA_DO, ô khác → DO_O_KHAC. Trả về true nếu là ô khác.</summary>
    public bool DaDo(int oThucTe, DateTime bayGio)
    {
        if (TrangThai != TrangThaiGiuO.DangGiu) return false;
        OThucTeId = oThucTe;
        var khac = oThucTe != OId;
        KetThuc(khac ? TrangThaiGiuO.DoOKhac : TrangThaiGiuO.DaDo, bayGio);
        return khac;
    }

    /// <summary>Giữ đã kết thúc vì đã đỗ, người dùng báo lại là đỗ ô khác (sửa lần đoán sai của hệ thống).</summary>
    public void SuaODaDo(int oThucTe)
    {
        if (TrangThai is not (TrangThaiGiuO.DaDo or TrangThaiGiuO.DoOKhac)) return;
        OThucTeId = oThucTe;
        TrangThai = oThucTe == OId ? TrangThaiGiuO.DaDo : TrangThaiGiuO.DoOKhac;
    }

    /// <summary>Ô xe đang đỗ vừa trống: xe đã rời ô.</summary>
    public void RoiO(DateTime bayGio)
    {
        if (ODangDo is null) return;
        TrangThai = TrangThaiGiuO.Huy;
        KetThucLuc = bayGio < BatDauLuc ? BatDauLuc : bayGio;
    }

    /// <summary>Quá khoảng này thì ô sáng lại không còn được coi là của xe cũ.</summary>
    public static readonly TimeSpan NhoOCu = TimeSpan.FromMinutes(10);

    /// <summary>
    /// Ô oId vừa có xe mà không ai đang giữ: lượt này vừa rời đúng ô đó (mô hình báo trống nhầm, hoặc xe lùi ra đỗ lại),
    /// hoặc từng được giữ đúng ô đó nhưng tới muộn quá giờ giữ.
    /// </summary>
    public bool TungOO(int oId, DateTime bayGio) => KetThucLuc is DateTime kt && bayGio - kt <= NhoOCu
        && (TrangThai == TrangThaiGiuO.Huy ? OThucTeId == oId : TrangThai == TrangThaiGiuO.HetHan && OId == oId);

    public void DoLai(int oId, DateTime bayGio)
    {
        if (!TungOO(oId, bayGio)) return;
        OThucTeId = oId;
        TrangThai = oId == OId ? TrangThaiGiuO.DaDo : TrangThaiGiuO.DoOKhac;
        KetThucLuc = bayGio;
    }

    /// <summary>Ô xe đang đỗ theo lần giữ này (null: chưa đỗ / hết hạn / huỷ).</summary>
    public int? ODangDo => TrangThai is TrangThaiGiuO.DaDo or TrangThaiGiuO.DoOKhac ? OThucTeId : null;

    public bool HetHan(DateTime bayGio)
    {
        if (TrangThai != TrangThaiGiuO.DangGiu || bayGio < HetHanLuc) return false;
        KetThuc(TrangThaiGiuO.HetHan, bayGio);
        return true;
    }

    public void Huy(DateTime bayGio) => KetThuc(TrangThaiGiuO.Huy, bayGio);

    private void KetThuc(string tt, DateTime bayGio)
    {
        if (TrangThai != TrangThaiGiuO.DangGiu) return;
        TrangThai = tt;
        KetThucLuc = bayGio < BatDauLuc ? BatDauLuc : bayGio;
    }
}

/// <summary>Quy tắc chọn ô và xếp ô lên lưới (không phụ thuộc DB, test bằng dữ liệu giả).</summary>
public static class QuyTacO
{
    public record UngVienO(int Id, string MaO, int? Hang, int? Cot, bool Trong);

    /// <summary>
    /// Ô trống, không đang giữ cho xe khác, gần lối vào nhất. Lối vào ở đầu cột 1 (sơ đồ vẽ "← LỐI VÀO" bên trái),
    /// nên xét cột nhỏ trước, rồi hàng nhỏ, rồi mã ô. Ô chưa có hàng / cột xếp sau cùng. Không còn ô nào: null.
    /// </summary>
    public static UngVienO? ChonO(IEnumerable<UngVienO> o, IReadOnlySet<int> dangGiu) =>
        o.Where(x => x.Trong && !dangGiu.Contains(x.Id))
         .OrderBy(x => x.Cot is null).ThenBy(x => x.Cot).ThenBy(x => x.Hang).ThenBy(x => x.MaO, StringComparer.Ordinal)
         .FirstOrDefault();

    /// <summary>
    /// Hàng / cột để vẽ: ô đã đặt vị trí giữ nguyên; ô chưa đặt xếp nối tiếp bên dưới (10 ô một hàng, theo mã ô)
    /// để vẫn hiện trên sơ đồ cho tới khi Admin đặt vị trí.
    /// </summary>
    public static IReadOnlyDictionary<int, (int Hang, int Cot)> ViTriVe(IEnumerable<UngVienO> o, int soCotTuXep = 10)
    {
        var ds = o.ToList();
        var kq = ds.Where(x => x.Hang is not null && x.Cot is not null).ToDictionary(x => x.Id, x => (x.Hang!.Value, x.Cot!.Value));
        var hangDau = kq.Count == 0 ? 1 : kq.Values.Max(v => v.Item1) + 1;
        var i = 0;
        foreach (var x in ds.Where(x => x.Hang is null || x.Cot is null).OrderBy(x => x.MaO, StringComparer.Ordinal))
        {
            kq[x.Id] = (hangDau + i / soCotTuXep, i % soCotTuXep + 1);
            i++;
        }
        return kq;
    }
}
