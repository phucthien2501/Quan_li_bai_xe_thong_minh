using NhaXe.Modules.AiBienSo.Contracts;
using NhaXe.Modules.BaiXe.Domain;
using NhaXe.SharedKernel;

namespace NhaXe.Modules.BaiXe.Application;

// =====================================================================================================================
// Camera giám sát ô đỗ khu ô tô + AI ô đỗ (module 10, một mô hình khung xoay vừa tìm ô vừa biết trống / có xe):
//   1. Vị trí ô (o_do.vung_tren_anh, camera GIAM_SAT của khu) có hai cách:
//      a. TỰ TÌM (TuTimOUseCase, khi camera tự quét): chỗ nào mô hình khoanh liên tục khoảng 10 giây thì gán cho một ô chưa có vị trí,
//         kể cả ô đang trống.
//      b. Dự phòng: Admin tải ảnh camera, vẽ khung quanh từng ô. Ô đã có vị trí thì không bị tự tìm ghi đè.
//   2. Mỗi ảnh mới: AI xem từng ô ở vị trí đã nhớ, trả trống / có xe → cập nhật trạng thái ô, nguồn AI
//      (qua DatTrangThaiOUseCase.CapNhat: trạng thái thật sự đổi thì phát TrangThaiODaDoi, TimXe xử lý ô đang giữ).
//      Chế độ TỰ QUÉT (trang của bảo vệ, vài giây một ảnh): chỉ đổi khi AI thấy trạng thái mới 3 lần quét liên tiếp (OnDinhTrangThaiO).
//   Ô chưa có vị trí GIỮ NGUYÊN trạng thái (mặc định trống), nên ô bị che hoặc AI chưa thấy không làm sai số chỗ.
//   Camera xê dịch thì Admin bỏ vị trí các ô để camera tìm lại.
// =====================================================================================================================

public record KhungODoDto(int ChiSo, double X, double Y, double Rong, double Cao, bool CoXe, double DoTinCay, int? OId, string? MaO);
/// <param name="Goc">4 góc của ô nghiêng (camera tự tìm). null: khung đứng.</param>
public record VungODto(double X, double Y, double Rong, double Cao, IReadOnlyList<DiemTrenAnh>? Goc = null)
{
    internal static VungODto? Tu(VungChuNhat? v) => v is null ? null : new(v.X, v.Y, v.Rong, v.Cao, v.DaGiac is null ? null : v.Goc);
    internal VungChuNhat ThanhVung() => Goc is not { Count: > 0 } ? VungChuNhat.Tao(X, Y, Rong, Cao)
        : VungChuNhat.TaoNghieng(Goc) ?? throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "VUNG_O_SAI", "Vùng ô trên ảnh phải nằm trong ảnh (toạ độ 0..1).");
}
/// <param name="SoLanThay">Tự quét: AI đã thấy trạng thái mới mấy lần liên tiếp (chưa đủ thì chưa đổi). 0: không có gì đang chờ.</param>
/// <param name="TrangThaiAi">Trạng thái AI thấy (TRONG / CO_XE). null: ô chưa có vùng, hoặc AI không thấy ô ở đó (bị che, quá nhỏ).</param>
public record OCameraDto(int OId, string MaO, int? Hang, int? Cot, VungODto? Vung, string TrangThai, string? TrangThaiAi, double? DoTinCay, bool DaCapNhat,
                         int SoLanThay = 0);
public record KetQuaNhanDienODto(int KhuId, string TenKhu, int SoKhungTrong, int SoKhungCoXe, int SoOCoVung, int SoODaCapNhat,
                                 IReadOnlyList<KhungODoDto> Khung, IReadOnlyList<OCameraDto> O, TuTimODto? TuTim = null);

/// <summary>Chỗ mô hình thấy ngoài các ô đã biết. Lan: đã thấy mấy lần liên tiếp.</summary>
public record OTheoDoiDto(VungODto Vung, bool CoXe, int Lan);
/// <param name="OMoi">Các ô (oId) vừa tự tìm được vị trí ở lần quét này.</param>
/// <param name="SoXeNgoaiO">Khu đã hết ô mà vẫn thấy chừng này xe đỗ ngoài các ô: số chỗ khai thiếu, hoặc camera nhìn sang khu khác.</param>
public record TuTimODto(IReadOnlyList<int> OMoi, int SoXeNgoaiO, IReadOnlyList<OTheoDoiDto> DangTheoDoi);

public record VungOLenh(int OId, double? X, double? Y, double? Rong, double? Cao, IReadOnlyList<DiemTrenAnh>? Goc = null);
/// <summary>Gán (X..Cao đủ) hoặc bỏ vùng (X null) của nhiều ô cùng lúc.</summary>
public record GanVungOLenh(IReadOnlyList<VungOLenh> DanhSach);

/// <summary>
/// POST /api/admin/camera-o/khu/{khuId}/nhan-dien: AI xem từng ô đã có vùng trên ảnh.
/// apDung = false: chỉ xem trước. apDung = true: cập nhật trạng thái các ô đó (nguồn AI).
/// tuDong = true (kèm apDung): camera tự quét, chờ kết quả ổn định rồi mới đổi.
/// </summary>
public class NhanDienOCameraUseCase(INhanDienO ai, ICauHinhBaiQuery q, IBaiXeRepository repo, IClock clock, IPhatSuKien? phat = null,
                                    OnDinhTrangThaiO? onDinh = null, TuTimOUseCase? tuTim = null)
{
    public async Task<KetQuaNhanDienODto> ThucHienAsync(int khuId, byte[]? anh, bool apDung, CancellationToken ct = default, bool tuDong = false)
    {
        if (anh is not { Length: > 0 })
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "THIEU_ANH", "Chọn ảnh camera (JPEG hoặc PNG).");
        var khu = (await q.LayKhuAsync(ct)).FirstOrDefault(k => k.Id == khuId)
                  ?? throw Loi.KhongThay("KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        var oMoi = tuDong && apDung && tuTim is not null ? await tuTim.ThucHienAsync(khuId, anh, ct) : null;

        var dsO = (await q.LayOAsync(ct)).Where(o => o.KhuId == khuId).OrderBy(o => o.MaO).ToList();
        var trangThai = (await q.LayTrangThaiOAsync(ct)).ToDictionary(t => t.OId);
        var coVung = dsO.Select(o => (o.Id, Vung: VungChuNhat.TuJson(o.VungTrenAnh))).Where(x => x.Vung is not null)
                        .Select(x => (x.Id, Vung: x.Vung!)).ToList();
        var phanLoai = await ai.XemAsync(anh, coVung.Select(x => x.Vung.ThanhVungAnh()).ToList(), ct);
        var aiCuaO = coVung.Select((x, i) => (x.Id, Kq: phanLoai[i])).ToDictionary(x => x.Id, x => x.Kq);

        var bayGio = clock.BayGio;
        var ketQuaO = new List<OCameraDto>();
        foreach (var o in dsO)
        {
            var hienTai = TrangThaiO.HienThi(trangThai.GetValueOrDefault(o.Id));
            string? aiThay = null; double? diem = null; var daCapNhat = false; var soLan = 0;
            var choOnDinh = tuDong && apDung ? onDinh : null;
            if (aiCuaO.GetValueOrDefault(o.Id) is { } k)
            {
                aiThay = k.CoXe ? TrangThaiOMa.CoXe : TrangThaiOMa.Trong;
                diem = k.DoTinCay;
                if (aiThay == hienTai) choOnDinh?.DatLai(o.Id);
                else if (apDung)
                {
                    if (choOnDinh is not null) soLan = choOnDinh.ThayKhac(o.Id, aiThay, bayGio);
                    if (choOnDinh is null || soLan >= OnDinhTrangThaiO.SoLan)
                    {
                        await DatTrangThaiOUseCase.CapNhat(repo, phat, o.Id, aiThay, NguonTrangThai.Ai, bayGio, ct);
                        hienTai = aiThay; daCapNhat = true; soLan = 0;
                    }
                }
            }
            else choOnDinh?.DatLai(o.Id);
            ketQuaO.Add(new OCameraDto(o.Id, o.MaO, o.Hang, o.Cot, VungODto.Tu(VungChuNhat.TuJson(o.VungTrenAnh)),
                                       hienTai, aiThay, diem, daCapNhat || oMoi?.OMoi.Contains(o.Id) == true, soLan));
        }

        var dsKhung = ketQuaO.Where(o => o.Vung is not null && o.TrangThaiAi is not null)
            .Select((o, i) => new KhungODoDto(i, o.Vung!.X, o.Vung.Y, o.Vung.Rong, o.Vung.Cao,
                                              o.TrangThaiAi == TrangThaiOMa.CoXe, o.DoTinCay!.Value, o.OId, o.MaO)).ToList();
        return new KetQuaNhanDienODto(khu.Id, khu.Ten, dsKhung.Count(k => !k.CoXe), dsKhung.Count(k => k.CoXe), coVung.Count,
                                      ketQuaO.Count(o => o.DaCapNhat), dsKhung, ketQuaO, oMoi);
    }
}

/// <summary>Kết quả thử một khung. CoXe null: mô hình không thấy ô ở khung đó.</summary>
public record KetQuaThuODto(bool? CoXe, double? DoTinCay);

/// <summary>
/// POST /api/admin/camera-o/thu: trang thử của Admin, xem trạng thái các ô đã nhớ trên khung hình video đang chiếu.
/// Không gắn với khu nào, không đọc / ghi database: trạng thái ô và số chỗ trống thật không đổi. Kết quả cùng thứ tự khung gửi lên.
/// </summary>
public class ThuNhanDienOUseCase(INhanDienO ai)
{
    public const int SoKhungToiDa = 200;

    public async Task<IReadOnlyList<KetQuaThuODto>> ThucHienAsync(byte[]? anh, IReadOnlyList<VungODto>? khung, CancellationToken ct = default)
    {
        if (anh is not { Length: > 0 })
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "THIEU_ANH", "Chọn ảnh camera (JPEG hoặc PNG).");
        if (khung is not { Count: > 0 and <= SoKhungToiDa })
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "SO_KHUNG_SAI", $"Vẽ từ 1 đến {SoKhungToiDa} khung ô trên ảnh.");
        var vung = khung.Select(k => k.ThanhVung().ThanhVungAnh()).ToList();
        return (await ai.XemAsync(anh, vung, ct)).Select(k => new KetQuaThuODto(k?.CoXe, k?.DoTinCay)).ToList();
    }
}

/// <summary>
/// Camera khu ô tô tự tìm vị trí ô, chạy trong mỗi lần tự quét. Chỗ nào mô hình khoanh liên tục đủ lâu mà chưa thuộc ô nào thì gán cho một ô
/// CHƯA CÓ VỊ TRÍ của khu, trạng thái theo đúng lúc đó (trống hoặc có xe). Từ đó ô được theo dõi như ô vẽ tay.
/// Camera không đọc được mã sơn trên nền nên mã ô gán theo thứ tự nhìn thấy trên hình: số chỗ đúng, mã có thể khác vạch sơn.
/// </summary>
public class TuTimOUseCase(INhanDienO ai, TheoDoiODo theoDoi, GanVungOUseCase ganVung, ICauHinhBaiQuery q, IBaiXeRepository repo,
                           IClock clock, IPhatSuKien? phat = null)
{
    public async Task<TuTimODto> ThucHienAsync(int khuId, byte[] anh, CancellationToken ct = default)
    {
        var bayGio = clock.BayGio;
        var dsO = (await q.LayOAsync(ct)).Where(o => o.KhuId == khuId).ToList();
        if (dsO.Count == 0) return new TuTimODto([], 0, []);
        var daBiet = dsO.Select(o => VungChuNhat.TuJson(o.VungTrenAnh)).OfType<VungChuNhat>().ToList();
        var chuaBiet = dsO.Where(o => VungChuNhat.TuJson(o.VungTrenAnh) is null).ToList();

        var cho = new List<(VungChuNhat Vung, bool CoXe)>();
        foreach (var t in await ai.TimAsync(anh, ct))
            if (t.Vung.ThanhVungChuNhat() is { } v && !daBiet.Any(b => TheoDoiODo.CungCho(b, v)) && !cho.Any(c => TheoDoiODo.CungCho(c.Vung, v))) cho.Add((v, t.CoXe));
        var thay = theoDoi.Ghi(khuId, cho, bayGio);

        // Thấy nhiều chỗ hơn số ô còn lại thì lấy chỗ mô hình chắc nhất. Rồi xếp hàng xa camera trước, trái sang phải để nhận mã theo thứ tự trên hình.
        var moi = thay.Where(x => x.Lan >= TheoDoiODo.SoLan).Take(chuaBiet.Count)
                      .OrderBy(x => Math.Floor((x.Vung.Y + x.Vung.Cao) * 8)).ThenBy(x => x.Vung.X).ToList();
        var oMoi = new List<int>();
        if (moi.Count > 0)
        {
            var trangThai = (await q.LayTrangThaiOAsync(ct)).ToDictionary(t => t.OId, TrangThaiO.HienThi);
            var con = chuaBiet.OrderBy(o => o.MaO).ToList();
            var cap = new List<(ODo O, VungChuNhat Vung, string TrangThai)>();
            foreach (var x in moi)
            {
                // Ưu tiên ô đang ghi cùng trạng thái: xe đã ghi ở ô nào thì ô đó nhận chỗ có xe
                var tt = x.CoXe ? TrangThaiOMa.CoXe : TrangThaiOMa.Trong;
                var o = con.FirstOrDefault(o => trangThai.GetValueOrDefault(o.Id, TrangThaiOMa.Trong) == tt) ?? con[0];
                con.Remove(o);
                cap.Add((o, x.Vung, tt));
            }
            await ganVung.ThucHienAsync(khuId, new GanVungOLenh(cap.Select(c => new VungOLenh(c.O.Id, c.Vung.X, c.Vung.Y, c.Vung.Rong, c.Vung.Cao, c.Vung.Goc)).ToList()), ct);
            foreach (var c in cap.Where(c => c.TrangThai != trangThai.GetValueOrDefault(c.O.Id, TrangThaiOMa.Trong)))
                await DatTrangThaiOUseCase.CapNhat(repo, phat, c.O.Id, c.TrangThai, NguonTrangThai.Ai, bayGio, ct);
            oMoi = cap.Select(c => c.O.Id).ToList();
            thay = thay.Except(moi).ToList();
        }
        var hetO = chuaBiet.Count <= oMoi.Count;
        return new TuTimODto(oMoi, hetO ? thay.Count(x => x.CoXe && x.Lan >= TheoDoiODo.SoLan) : 0,
                             thay.Select(x => new OTheoDoiDto(VungODto.Tu(x.Vung)!, x.CoXe, x.Lan)).ToList());
    }
}

/// <summary>Đổi qua lại giữa vùng lưu trong database và vùng của module AI.</summary>
internal static class DoiVung
{
    public static VungOAnh ThanhVungAnh(this VungChuNhat v) => new(v.X, v.Y, v.Rong, v.Cao, v.DaGiac is null ? null : v.Goc);
    /// <summary>null: khung quá nhỏ hoặc nằm ngoài ảnh, bỏ qua thay vì làm hỏng cả lần quét.</summary>
    public static VungChuNhat? ThanhVungChuNhat(this VungOAnh v) =>
        v.Goc is null ? (v is { X: >= 0, Y: >= 0, Rong: > 0.003, Cao: > 0.003 } && v.X + v.Rong <= 1 && v.Y + v.Cao <= 1 ? VungChuNhat.Tao(v.X, v.Y, v.Rong, v.Cao) : null)
                      : VungChuNhat.TaoNghieng(v.Goc);
}

/// <summary>Một ô mô hình khoanh được trên ảnh thử.</summary>
public record OTrenAnhDto(VungODto Vung, bool CoXe, double DoTinCay);

/// <summary>POST /api/admin/camera-o/tim: trang thử của Admin, tự khoanh mọi ô trên ảnh bất kỳ. Không đọc / ghi database.</summary>
public class TimOTrenAnhUseCase(INhanDienO ai)
{
    public async Task<IReadOnlyList<OTrenAnhDto>> ThucHienAsync(byte[]? anh, CancellationToken ct = default)
    {
        if (anh is not { Length: > 0 })
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "THIEU_ANH", "Chọn ảnh camera (JPEG hoặc PNG).");
        return (await ai.TimAsync(anh, ct)).Select(o => (O: o, V: o.Vung.ThanhVungChuNhat())).Where(x => x.V is not null).Take(ThuNhanDienOUseCase.SoKhungToiDa)
            .Select(x => new OTrenAnhDto(VungODto.Tu(x.V)!, x.O.CoXe, x.O.DoTinCay)).ToList();
    }
}

/// <summary>
/// PUT /api/admin/camera-o/khu/{khuId}/vung: lưu vị trí các ô trên ảnh camera. Vùng gắn với camera GIAM_SAT của khu;
/// khu chưa có camera giám sát thì tạo một camera (nguồn "tai-anh-len": ảnh do Admin tải lên, chưa nối camera thật).
/// </summary>
public class GanVungOUseCase(IBaiXeRepository repo, ICauHinhBaiQuery q, IClock? clock = null)
{
    public async Task<int> ThucHienAsync(int khuId, GanVungOLenh lenh, CancellationToken ct = default)
    {
        var khu = await repo.TimKhuAsync(khuId, ct) ?? throw Loi.KhongThay("KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        if (lenh.DanhSach is not { Count: > 0 }) return 0;

        var camId = (await q.LayCameraAsync(ct)).Where(c => c.KhuId == khuId && c.VaiTro == VaiTroCamera.GiamSat)
                                                .OrderBy(c => c.Id).Select(c => (int?)c.Id).FirstOrDefault();
        Camera camera;
        if (camId is int id) camera = await repo.TimCameraAsync(id, ct) ?? throw Loi.KhongThay("KHONG_TIM_THAY_CAMERA", "Không tìm thấy camera.");
        else
        {
            var ten = $"Giám sát ô {khu.Ten}";
            if (ten.Length > 50) ten = ten[..50];
            if (await repo.TrungTenCameraAsync(ten, null, ct)) ten = $"{(ten.Length > 40 ? ten[..40] : ten)} #{khuId}";
            camera = Camera.Tao(khuId, ten, "tai-anh-len", true);
            camera.DatVaiTro(VaiTroCamera.GiamSat);
            repo.Them(camera);
            await repo.LuuAsync(ct); // cần Id camera trước khi gán cho ô
        }

        var soO = 0;
        foreach (var v in lenh.DanhSach.DistinctBy(v => v.OId))
        {
            var o = await repo.TimOAsync(v.OId, ct) ?? throw Loi.KhongThay("KHONG_TIM_THAY_O", "Không tìm thấy ô.");
            if (o.KhuId != khuId) throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "O_KHAC_KHU", $"Ô {o.MaO} không thuộc khu này.");
            if (v.X is null)
            {
                o.BoVungTrenAnh();
                // "Có xe" do camera thấy ở vị trí cũ không còn căn cứ: trả về trống, camera tìm lại xe thì ghi lại. Trạng thái do người đặt thì giữ.
                if (clock is not null && await repo.TimTrangThaiOAsync(o.Id, ct) is { TrangThai: TrangThaiOMa.CoXe, Nguon: NguonTrangThai.Ai } t)
                    t.CapNhat(TrangThaiOMa.Trong, NguonTrangThai.Ai, clock.BayGio);
            }
            else o.DatVungTrenAnh(camera, new VungODto(v.X.Value, v.Y ?? -1, v.Rong ?? 0, v.Cao ?? 0, v.Goc).ThanhVung());
            soO++;
        }
        await repo.LuuAsync(ct);
        return soO;
    }
}

/// <summary>GET /api/admin/camera-o/khu/{khuId}: các ô của khu kèm vùng đã gán và trạng thái hiện tại (mở trang lần đầu).</summary>
public class XemVungOUseCase(ICauHinhBaiQuery q)
{
    public async Task<IReadOnlyList<OCameraDto>> ThucHienAsync(int khuId, CancellationToken ct = default)
    {
        if ((await q.LayKhuAsync(ct)).All(k => k.Id != khuId)) throw Loi.KhongThay("KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        var trangThai = (await q.LayTrangThaiOAsync(ct)).ToDictionary(t => t.OId);
        return (await q.LayOAsync(ct)).Where(o => o.KhuId == khuId).OrderBy(o => o.MaO).Select(o =>
            new OCameraDto(o.Id, o.MaO, o.Hang, o.Cot, VungODto.Tu(VungChuNhat.TuJson(o.VungTrenAnh)),
                           TrangThaiO.HienThi(trangThai.GetValueOrDefault(o.Id)), null, null, false)).ToList();
    }
}
