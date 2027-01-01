using System.Runtime.CompilerServices;
using Microsoft.ML.OnnxRuntime;
using NhaXe.Modules.AiBienSo.Contracts;
using NhaXe.SharedKernel;

namespace NhaXe.Modules.AiBienSo.Infrastructure;

/// <summary>
/// models/o_do_obb.onnx (YOLO11s-OBB tự train trên ACPDS + MetaPKLot): đầu vào 1x3x1280x1280 RGB 0..1, letterbox viền 114;
/// đầu ra 1x7x33600 (cx, cy, w, h, điểm ô trống, điểm ô có xe, góc xoay radian).
/// </summary>
public sealed class NhanDienOOnnx(TuyChonMoHinh tuyChon) : INhanDienO, IDisposable
{
    public const int KichThuoc = 1280;
    /// <summary>Tìm ô mới: ngưỡng chọn lúc chấm điểm khi train (ket_qua_obb.json).</summary>
    public const float NguongTim = 0.4f;
    /// <summary>Xem ô đã biết chỗ: chỉ cần biết nghiêng về trống hay có xe, nên nhận cả khung điểm thấp để ít khi bỏ sót.</summary>
    public const float NguongXem = 0.05f;
    public const double IouTrung = 0.4, IouCungO = 0.5;

    public readonly record struct Khung(DiemTrenAnh[] Goc, bool CoXe, float Diem);

    private InferenceSession? _phien;
    private readonly SemaphoreSlim _gioiHan = new(1);
    /// <summary>Kết quả theo đúng mảng ảnh đã đưa vào; ảnh hết dùng thì tự mất.</summary>
    private readonly ConditionalWeakTable<byte[], List<Khung>> _daXem = new();

    public async Task<IReadOnlyList<OTimThay>> TimAsync(byte[] anh, CancellationToken ct = default) =>
        LocTrung((await ChayAsync(anh, ct)).Where(k => k.Diem >= NguongTim)).Select(k =>
        {
            double x1 = Kep(k.Goc.Min(p => p.X)), y1 = Kep(k.Goc.Min(p => p.Y));
            return new OTimThay(new VungOAnh(x1, y1, Kep(k.Goc.Max(p => p.X)) - x1, Kep(k.Goc.Max(p => p.Y)) - y1, k.Goc), k.CoXe, Math.Round(k.Diem, 3));
        }).ToList();

    public async Task<IReadOnlyList<KetQuaPhanLoaiO?>> XemAsync(byte[] anh, IReadOnlyList<VungOAnh> cacO, CancellationToken ct = default)
    {
        if (cacO.Count == 0) return [];
        var khung = await ChayAsync(anh, ct);
        return cacO.Select(o => Xem(khung, o)).ToList();
    }

    /// <summary>Khung chắc nhất trong các khung nằm đúng chỗ ô (khung xếp sẵn từ điểm cao xuống). Ô vẽ tay là khung đứng thì so bằng khung đứng.</summary>
    public static KetQuaPhanLoaiO? Xem(IReadOnlyList<Khung> khung, VungOAnh o)
    {
        var dung = new DiemTrenAnh[] { new(o.X, o.Y), new(o.X + o.Rong, o.Y), new(o.X + o.Rong, o.Y + o.Cao), new(o.X, o.Y + o.Cao) };
        foreach (var k in khung)
            if (DaGiacAnh.Iou(o.Goc is null ? KhungDung(k.Goc) : k.Goc, o.Goc ?? dung) >= IouCungO) return new KetQuaPhanLoaiO(k.CoXe, Math.Round(k.Diem, 3));
        return null;
    }

    private static double Kep(double v) => Math.Clamp(v, 0, 1);
    private static DiemTrenAnh[] KhungDung(DiemTrenAnh[] g)
    {
        double x1 = Kep(g.Min(p => p.X)), y1 = Kep(g.Min(p => p.Y)), x2 = Kep(g.Max(p => p.X)), y2 = Kep(g.Max(p => p.Y));
        return [new(x1, y1), new(x2, y1), new(x2, y2), new(x1, y2)];
    }

    private async Task<List<Khung>> ChayAsync(byte[] anh, CancellationToken ct)
    {
        if (_daXem.TryGetValue(anh, out var co)) return co;
        var img = AnhRgb.GiaiMa(anh);
        await _gioiHan.WaitAsync(ct);
        try
        {
            try
            {
                if (!File.Exists(tuyChon.ODo)) throw new FileNotFoundException(tuyChon.ODo);
                using var so = new SessionOptions { IntraOpNumThreads = Math.Clamp(Environment.ProcessorCount / 2, 1, 4) };
                _phien ??= new InferenceSession(tuyChon.ODo, so);
            }
            catch (Exception ex) when (ex is FileNotFoundException or OnnxRuntimeException)
            { throw new LoiNghiepVu(LoaiLoi.XungDot, "AI_O_DO_KHONG_SAN_SANG", "Chưa nạp được mô hình ô đỗ (models/o_do_obb.onnx)."); }
            var phien = _phien;
            var kq = await Task.Run(() =>
            {
                var (t, tl, trai, tren) = ModelATimBien.Letterbox(img, KichThuoc);
                using var ra = phien.Run([NamedOnnxValue.CreateFromTensor(phien.InputMetadata.Keys.First(), t)]);
                var o = ra[0].AsTensor<float>();
                return GiaiMa(o.ToArray(), o.Dimensions[2], tl, trai, tren, img.Rong, img.Cao);
            }, ct);
            _daXem.AddOrUpdate(anh, kq);
            return kq;
        }
        finally { _gioiHan.Release(); }
    }

    /// <summary>Đổi đầu ra thành 4 góc theo tỉ lệ ảnh gốc, điểm cao trước. Tách riêng để kiểm thử không cần mô hình.</summary>
    public static List<Khung> GiaiMa(float[] o, int n, float tl, int trai, int tren, int rong, int cao)
    {
        var ds = new List<Khung>();
        for (var i = 0; i < n; i++)
        {
            float trong = o[4 * n + i], xe = o[5 * n + i], diem = Math.Max(trong, xe);
            if (diem < NguongXem) continue;
            double cx = (o[i] - trai) / tl, cy = (o[n + i] - tren) / tl, w = o[2 * n + i] / 2 / tl, h = o[3 * n + i] / 2 / tl;
            var (sin, cos) = Math.SinCos(o[6 * n + i]);
            DiemTrenAnh G(double a, double b) => new((cx + a * w * cos - b * h * sin) / rong, (cy + a * w * sin + b * h * cos) / cao);
            ds.Add(new Khung([G(-1, -1), G(1, -1), G(1, 1), G(-1, 1)], xe > trong, diem));
        }
        return ds.OrderByDescending(k => k.Diem).ToList();
    }

    /// <summary>Lọc trùng chung cho cả hai loại: một chỗ chỉ là trống HOẶC có xe. Vào phải xếp điểm cao trước.</summary>
    public static List<Khung> LocTrung(IEnumerable<Khung> ds)
    {
        var giu = new List<Khung>();
        foreach (var k in ds) if (giu.All(g => DaGiacAnh.Iou(g.Goc, k.Goc) < IouTrung)) giu.Add(k);
        return giu;
    }

    public void Dispose() => _phien?.Dispose();
}
