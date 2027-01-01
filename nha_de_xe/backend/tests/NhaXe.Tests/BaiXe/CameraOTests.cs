using NhaXe.Modules.AiBienSo.Contracts;
using NhaXe.Modules.AiBienSo.Infrastructure;
using NhaXe.Modules.BaiXe.Application;
using NhaXe.Modules.BaiXe.Domain;
using NhaXe.SharedKernel;
using NhaXe.Tests.CongRaVao;

namespace NhaXe.Tests.BaiXe;

using Camera = NhaXe.Modules.BaiXe.Domain.Camera; // khỏi nhầm với namespace NhaXe.Camera

/// <summary>Camera ô đỗ: giải mã mô hình khung xoay, tự tìm ô, cập nhật trạng thái ô theo vùng đã vẽ, lưu vùng.</summary>
public class CameraOTests
{
    private static readonly DateTime T0 = new(2026, 12, 4, 8, 0, 0);

    /// <summary>Mô hình ô đỗ giả. Xem: trả kq theo thứ tự ô được hỏi và nhớ lại các vùng đã nhận; không đưa kq thì có xe ở mọi ô, trừ ô có mép trái nằm trong Trong.</summary>
    private class FakeNhanDienO(params KetQuaPhanLoaiO?[] kq) : INhanDienO
    {
        public IReadOnlyList<VungOAnh> DaHoi { get; private set; } = [];
        public List<OTimThay> Thay = [];
        public HashSet<double> Trong = [];
        public Task<IReadOnlyList<OTimThay>> TimAsync(byte[] anh, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<OTimThay>>(Thay.ToList());
        public Task<IReadOnlyList<KetQuaPhanLoaiO?>> XemAsync(byte[] anh, IReadOnlyList<VungOAnh> cacO, CancellationToken ct = default)
        {
            DaHoi = cacO;
            return Task.FromResult<IReadOnlyList<KetQuaPhanLoaiO?>>(kq.Length > 0 ? kq : cacO.Select(o => new KetQuaPhanLoaiO(!Trong.Contains(o.X), 0.95)).ToList());
        }
    }

    /// <summary>Kho ghi tối thiểu trên cùng danh sách với FakeCauHinhBaiQuery (đủ cho các use case camera ô).</summary>
    private class FakeRepo(FakeCauHinhBaiQuery q) : IBaiXeRepository
    {
        private int _idCamera = 100;
        public int SoLanLuu { get; private set; }
        public Task<KhuVuc?> TimKhuAsync(int id, CancellationToken ct) => Task.FromResult(q.Khu.FirstOrDefault(k => k.Id == id));
        public Task<bool> TrungTenKhuAsync(string ten, int? truId, CancellationToken ct) => Task.FromResult(false);
        public Task<int> DemOCuaKhuAsync(int khuId, CancellationToken ct) => Task.FromResult(q.O.Count(o => o.KhuId == khuId));
        public Task<int> DemCameraCuaKhuAsync(int khuId, CancellationToken ct) => Task.FromResult(0);
        public void Them(KhuVuc khu) { }
        public void Xoa(KhuVuc khu) { }
        public Task<ODo?> TimOAsync(int id, CancellationToken ct) => Task.FromResult(q.O.FirstOrDefault(o => o.Id == id));
        public Task<bool> TrungMaOAsync(string maO, int? truId, CancellationToken ct) => Task.FromResult(q.O.Any(o => o.MaO == maO));
        public Task<bool> TrungViTriOAsync(int khuId, int hang, int cot, int? truId, CancellationToken ct) => Task.FromResult(false);
        public void Them(ODo o) { FakeCongRaVaoRepository.DatId(o, 200 + q.O.Count); q.O.Add(o); }
        public void Xoa(ODo o) { }
        public Task<Camera?> TimCameraAsync(int id, CancellationToken ct) => Task.FromResult(q.Camera.FirstOrDefault(c => c.Id == id));
        public Task<bool> TrungTenCameraAsync(string ten, int? truId, CancellationToken ct) => Task.FromResult(q.Camera.Any(c => c.Ten == ten));
        public Task<int> DemOCuaCameraAsync(int cameraId, CancellationToken ct) => Task.FromResult(0);
        public void Them(Camera c) { FakeCongRaVaoRepository.DatId(c, ++_idCamera); q.Camera.Add(c); }
        public void Xoa(Camera c) { }
        public Task<TrangThaiO?> TimTrangThaiOAsync(int oId, CancellationToken ct) => Task.FromResult(q.TrangThai.FirstOrDefault(t => t.OId == oId));
        public void Them(TrangThaiO t) => q.TrangThai.Add(t);
        public Task LuuAsync(CancellationToken ct) { SoLanLuu++; return Task.CompletedTask; }
    }

    private static (FakeCauHinhBaiQuery q, KhuVuc khu) DuLieu(int soO = 3)
    {
        var q = new FakeCauHinhBaiQuery();
        var khu = KhuVuc.Tao("Khu ô tô", 1, [1, 2]);
        FakeCongRaVaoRepository.DatId(khu, 5);
        q.Khu.Add(khu);
        for (var i = 1; i <= soO; i++)
        {
            var o = ODo.Tao(khu, $"A0{i}", null);
            FakeCongRaVaoRepository.DatId(o, i);
            q.O.Add(o);
        }
        return (q, khu);
    }

    private static Camera CameraGiamSat(FakeCauHinhBaiQuery q, int khuId = 5)
    {
        var c = Camera.Tao(khuId, "Giám sát", "tai-anh-len", true);
        c.DatVaiTro(VaiTroCamera.GiamSat);
        FakeCongRaVaoRepository.DatId(c, 9);
        q.Camera.Add(c);
        return c;
    }

    // ---------------- Mô hình ô đỗ: giải mã, khung nghiêng ----------------

    /// <summary>Khung nghiêng 45 độ tâm (x, y), nửa dài a, nửa rộng b (toạ độ trên ảnh vuông).</summary>
    private static DiemTrenAnh[] Cheo(double x, double y, double a = 0.1, double b = 0.04) =>
        [new(x - a - b, y - a + b), new(x - a + b, y - a - b), new(x + a + b, y + a - b), new(x + a - b, y + a + b)];

    [Fact]
    public void DaGiac_DienTichPhanChung_KhongPhuThuocChieuVe()
    {
        DiemTrenAnh[] vuong = [new(0, 0), new(1, 0), new(1, 1), new(0, 1)], thoi = [new(0.5, 0), new(1, 0.5), new(0.5, 1), new(0, 0.5)];
        Assert.Equal(0.5, DaGiacAnh.Giao(vuong, thoi), 6);
        Assert.Equal(0.5, DaGiacAnh.Iou(thoi, vuong.Reverse().ToArray()), 6);
        Assert.Equal(0.25, DaGiacAnh.Giao(vuong, [new(0.5, 0.5), new(2, 0.5), new(2, 2), new(0.5, 2)]), 6);
        Assert.Equal(0, DaGiacAnh.Giao(vuong, [new(1, 0), new(2, 0), new(2, 1), new(1, 1)]), 6);
    }

    [Fact]
    public void GiaiMa_KhungNghieng_MotChoChiMotLoai_XemODuNhanDiemThap()
    {
        // Ảnh 640x320 phóng 2 lần, viền trên 320. Khung 0: nghiêng 90 độ, có xe 0,8; khung 1 trùng chỗ nhưng "trống" 0,5; khung 2: điểm quá thấp, bỏ hẳn;
        // khung 3: trống 0,2, ở chỗ khác: chưa đủ để thành ô mới nhưng đủ để xem ô đã biết chỗ
        const float v = MathF.PI / 2;
        float[] o = [200, 204, 600, 600, 420, 420, 600, 620, 100, 100, 100, 100, 40, 40, 80, 40, 0.1f, 0.5f, 0.02f, 0.2f, 0.8f, 0.1f, 0.01f, 0.1f, v, v, 0, 0];
        var ds = NhanDienOOnnx.GiaiMa(o, 4, 2, 0, 320, 640, 320);
        Assert.Equal([0.8f, 0.5f, 0.2f], ds.Select(k => k.Diem));
        Assert.Equal((90, 25, 110, 75), (Math.Round(ds[0].Goc.Min(p => p.X) * 640), Math.Round(ds[0].Goc.Min(p => p.Y) * 320), Math.Round(ds[0].Goc.Max(p => p.X) * 640), Math.Round(ds[0].Goc.Max(p => p.Y) * 320)));
        Assert.Equal([true, false], NhanDienOOnnx.LocTrung(ds).Select(k => k.CoXe));

        static VungOAnh O(DiemTrenAnh[] g, bool nghieng) { double x = g.Min(p => p.X), y = g.Min(p => p.Y); return new(x, y, g.Max(p => p.X) - x, g.Max(p => p.Y) - y, nghieng ? g : null); }
        Assert.True(NhanDienOOnnx.Xem(ds, O(ds[0].Goc, true))!.CoXe);
        Assert.True(NhanDienOOnnx.Xem(ds, O(ds[0].Goc, false))!.CoXe); // ô Admin vẽ khung đứng
        Assert.False(NhanDienOOnnx.Xem(ds, O(ds[2].Goc, true))!.CoXe);
        Assert.Null(NhanDienOOnnx.Xem(ds, new VungOAnh(0.8, 0.8, 0.1, 0.1)));
    }

    [Fact]
    public void Vung_Nghieng_LuuRoiDocLaiGiuDuGoc_HaiOCheoCanhNhauLaHaiCho()
    {
        var a = VungChuNhat.TaoNghieng(Cheo(0.3, 0.3))!;
        Assert.Equal(a, VungChuNhat.TuJson(a.ThanhJson()));
        Assert.Equal(Cheo(0.3, 0.3).Select(p => (Math.Round(p.X, 4), Math.Round(p.Y, 4))), a.Goc.Select(p => (p.X, p.Y)));
        Assert.Equal((0.16, 0.28), (a.X, a.Rong));
        Assert.True(a.ThanhJson().Length < 200);

        var canh = VungChuNhat.TaoNghieng(Cheo(0.38, 0.22))!; // ô bên cạnh, khung đứng bao quanh chồng nhau nhiều
        Assert.False(TheoDoiODo.CungCho(a, canh));
        Assert.True(TheoDoiODo.CungCho(a, VungChuNhat.TaoNghieng(Cheo(0.31, 0.3))!));
        Assert.Null(VungChuNhat.TaoNghieng(Cheo(5, 5)));
    }

    // ---------------- Vùng ô ----------------

    [Fact]
    public void Vung_JsonQuaLaiGiuNguyen_VaChanVungRaNgoaiAnh()
    {
        var v = VungChuNhat.Tao(0.1, 0.2, 0.3, 0.25);
        Assert.Equal("[[0.1,0.2],[0.4,0.2],[0.4,0.45],[0.1,0.45]]", v.ThanhJson());
        Assert.Equal(v, VungChuNhat.TuJson(v.ThanhJson()));
        Assert.Null(VungChuNhat.TuJson("hỏng"));
        Assert.Equal("VUNG_O_SAI", Assert.Throws<LoiNghiepVu>(() => VungChuNhat.Tao(0.8, 0.1, 0.3, 0.1)).Ma);
    }

    [Fact]
    public void DoiCameraCuaO_BoVungCu()
    {
        var (q, khu) = DuLieu(1);
        var c = CameraGiamSat(q);
        var o = q.O[0];
        o.DatVungTrenAnh(c, VungChuNhat.Tao(0, 0, 0.1, 0.1));
        Assert.NotNull(o.VungTrenAnh);
        o.Sua(o.MaO, null);
        Assert.Null(o.VungTrenAnh);
        Assert.Equal("CAMERA_KHAC_KHU", Assert.Throws<LoiNghiepVu>(() => o.DatVungTrenAnh(CameraGiamSat(q, 7), VungChuNhat.Tao(0, 0, 0.1, 0.1))).Ma);
    }

    // ---------------- Use case ----------------

    private static NhanDienOCameraUseCase UseCase(FakeCauHinhBaiQuery q, FakePhatSuKien phat, params KetQuaPhanLoaiO?[] kq) =>
        new(new FakeNhanDienO(kq), q, new FakeRepo(q), new FakeClock { BayGio = T0 }, phat);

    [Fact]
    public async Task ThuAnhBatKy_TraDungThuTu_KhongThayOLaNull_ChanKhungSai()
    {
        var uc = new ThuNhanDienOUseCase(new FakeNhanDienO(new KetQuaPhanLoaiO(true, 0.9), null, new KetQuaPhanLoaiO(false, 0.8)));
        var o = new VungODto(0.1, 0.1, 0.2, 0.2);
        Assert.Equal(new[] { new KetQuaThuODto(true, 0.9), new KetQuaThuODto(null, null), new KetQuaThuODto(false, 0.8) },
                     await uc.ThucHienAsync([1], [o, o, o]));
        Assert.Equal("THIEU_ANH", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync(null, [o]))).Ma);
        Assert.Equal("SO_KHUNG_SAI", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync([1], []))).Ma);
        Assert.Equal("VUNG_O_SAI", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync([1], [new VungODto(0.9, 0, 0.3, 0.1)]))).Ma);
        var tim = new TimOTrenAnhUseCase(new FakeNhanDienO { Thay = [ThayNghieng(0.3, 0.3, false), new(new(0.5, 0.5, 0.0001, 0.1), true, 0.9)] });
        var thay = Assert.Single(await tim.ThucHienAsync([1])); // khung quá nhỏ bị bỏ
        Assert.Equal((false, 4), (thay.CoXe, thay.Vung.Goc!.Count));
        Assert.Equal("THIEU_ANH", (await Assert.ThrowsAsync<LoiNghiepVu>(() => tim.ThucHienAsync(null))).Ma);
    }

    [Fact]
    public async Task XemTruoc_KhongDoiTrangThai()
    {
        var (q, _) = DuLieu();
        var c = CameraGiamSat(q);
        q.O[0].DatVungTrenAnh(c, VungChuNhat.Tao(0.1, 0.1, 0.1, 0.2));
        var phat = new FakePhatSuKien();
        var kq = await UseCase(q, phat, new KetQuaPhanLoaiO(true, 0.9)).ThucHienAsync(5, [1], apDung: false);

        Assert.Equal((0, 1, 1, 0), (kq.SoKhungTrong, kq.SoKhungCoXe, kq.SoOCoVung, kq.SoODaCapNhat));
        Assert.Equal(("A01", TrangThaiOMa.CoXe, TrangThaiOMa.Trong), (kq.Khung[0].MaO, kq.O[0].TrangThaiAi, kq.O[0].TrangThai));
        Assert.Empty(q.TrangThai);
        Assert.Empty(phat.DaPhat);
    }

    [Fact]
    public async Task ApDung_CapNhatOCoVung_NguonAi_OKhongPhanLoaiDuocGiuNguyen()
    {
        var (q, _) = DuLieu();
        var c = CameraGiamSat(q);
        q.O[0].DatVungTrenAnh(c, VungChuNhat.Tao(0.1, 0.1, 0.1, 0.2)); // AI thấy có xe → đổi
        q.O[1].DatVungTrenAnh(c, VungChuNhat.Tao(0.3, 0.1, 0.1, 0.2)); // AI thấy trống, đang trống → không đổi
        q.O[2].DatVungTrenAnh(c, VungChuNhat.Tao(0.6, 0.6, 0.1, 0.1)); // AI không phân loại được → giữ CO_XE cũ
        q.TrangThai.Add(TrangThaiO.Tao(3, TrangThaiOMa.CoXe, NguonTrangThai.Admin, T0.AddHours(-1)));
        var phat = new FakePhatSuKien();

        var kq = await UseCase(q, phat,
            new KetQuaPhanLoaiO(true, 0.9), new KetQuaPhanLoaiO(false, 0.8), null).ThucHienAsync(5, [1], apDung: true);

        Assert.Equal(1, kq.SoODaCapNhat);
        var t1 = q.TrangThai.Single(t => t.OId == 1);
        Assert.Equal((TrangThaiOMa.CoXe, NguonTrangThai.Ai), (t1.TrangThai, t1.Nguon));
        Assert.DoesNotContain(q.TrangThai, t => t.OId == 2);
        Assert.Equal(TrangThaiOMa.CoXe, q.TrangThai.Single(t => t.OId == 3).TrangThai);
        Assert.Null(kq.O[2].TrangThaiAi);
        Assert.Single(phat.DaPhat);
    }

    [Fact]
    public async Task TuQuet_ThayTrangThaiMoi3LanLienTiepMoiDoi_XenGiuaThiDemLai()
    {
        var (q, _) = DuLieu(1);
        q.O[0].DatVungTrenAnh(CameraGiamSat(q), VungChuNhat.Tao(0.1, 0.1, 0.1, 0.2));
        var phat = new FakePhatSuKien();
        var onDinh = new OnDinhTrangThaiO();
        var gio = new FakeClock { BayGio = T0 };
        async Task<(int Lan, string TrangThai)> Quet(bool coXe, int sauGiay = 2)
        {
            gio.BayGio = gio.BayGio.AddSeconds(sauGiay);
            var kq = await new NhanDienOCameraUseCase(new FakeNhanDienO(new KetQuaPhanLoaiO(coXe, 0.9)), q, new FakeRepo(q), gio, phat, onDinh)
                .ThucHienAsync(5, [1], apDung: true, tuDong: true);
            return (kq.O[0].SoLanThay, kq.O[0].TrangThai);
        }
        Assert.Equal((1, "TRONG"), await Quet(true));
        Assert.Equal((2, "TRONG"), await Quet(true));
        Assert.Equal((0, "TRONG"), await Quet(false)); // xe chỉ chạy ngang qua
        Assert.Equal((1, "TRONG"), await Quet(true));
        Assert.Equal((1, "TRONG"), await Quet(true, sauGiay: 60)); // dừng quét quá lâu: không còn liên tiếp
        Assert.Equal((2, "TRONG"), await Quet(true));
        Assert.Empty(phat.DaPhat);
        Assert.Equal((0, "CO_XE"), await Quet(true));
        Assert.Single(phat.DaPhat);
    }

    [Fact]
    public async Task BoSungO_TaoDuTheoSoCho_NoiTiepMa_GiamSoChoKhongXoa()
    {
        var (q, _) = DuLieu(0);
        var khu = KhuVuc.Tao("Khu J", 1, [1, 2]);
        FakeCongRaVaoRepository.DatId(khu, 6);
        var uc = new BoSungOUseCase(new FakeRepo(q), new FakeClock { BayGio = T0 });
        khu.DatSucChua(12);
        Assert.Equal(12, await uc.ThucHienAsync(khu));
        Assert.Equal(("J01", 1, 1), (q.O[0].MaO, q.O[0].Hang, q.O[0].Cot));
        Assert.Equal(("J12", 2, 2), (q.O[11].MaO, q.O[11].Hang, q.O[11].Cot));
        Assert.Equal(12, q.TrangThai.Count(t => t.TrangThai == TrangThaiOMa.Trong));
        khu.DatSucChua(5);
        Assert.Equal(0, await uc.ThucHienAsync(khu));
        khu.DatSucChua(13);
        Assert.Equal(1, await uc.ThucHienAsync(khu));
        Assert.Equal("J13", q.O.Last().MaO);
    }

    [Fact]
    public async Task ChiHoiAiCacOCoVung_KetQuaVeDungO()
    {
        var (q, _) = DuLieu();
        q.O[1].DatVungTrenAnh(CameraGiamSat(q), VungChuNhat.Tao(0.3, 0.1, 0.1, 0.2)); // chỉ A02 có vùng
        var ai = new FakeNhanDienO(new KetQuaPhanLoaiO(true, 0.9));
        var kq = await new NhanDienOCameraUseCase(ai, q, new FakeRepo(q), new FakeClock { BayGio = T0 }).ThucHienAsync(5, [1], apDung: true);

        Assert.Equal(new VungOAnh(0.3, 0.1, 0.1, 0.2), Assert.Single(ai.DaHoi));
        Assert.Equal([null, TrangThaiOMa.CoXe, null], kq.O.Select(o => o.TrangThaiAi));
        Assert.Equal(2, Assert.Single(q.TrangThai).OId);
    }

    [Fact]
    public async Task ThieuAnh_HoacKhuSai_BaoLoi()
    {
        var (q, _) = DuLieu();
        var uc = UseCase(q, new FakePhatSuKien());
        Assert.Equal("THIEU_ANH", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync(5, null, false))).Ma);
        Assert.Equal("KHONG_TIM_THAY_KHU", (await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync(99, [1], false))).Ma);
    }

    [Fact]
    public async Task GanVung_KhuChuaCoCamera_TaoCameraGiamSat_VaBoVung()
    {
        var (q, _) = DuLieu();
        var repo = new FakeRepo(q);
        var uc = new GanVungOUseCase(repo, q, new FakeClock { BayGio = T0 });

        var so = await uc.ThucHienAsync(5, new GanVungOLenh([new(1, 0.1, 0.1, 0.1, 0.2), new(2, 0.3, 0.1, 0.1, 0.2)]));
        Assert.Equal(2, so);
        var cam = Assert.Single(q.Camera);
        Assert.Equal((VaiTroCamera.GiamSat, 5), (cam.VaiTro, cam.KhuId));
        Assert.Equal(cam.Id, q.O[0].CameraId);
        Assert.Equal("[[0.1,0.1],[0.2,0.1],[0.2,0.3],[0.1,0.3]]", q.O[0].VungTrenAnh);

        q.TrangThai.Add(TrangThaiO.Tao(1, TrangThaiOMa.CoXe, NguonTrangThai.Ai, T0));
        q.TrangThai.Add(TrangThaiO.Tao(3, TrangThaiOMa.CoXe, NguonTrangThai.Admin, T0));
        await uc.ThucHienAsync(5, new GanVungOLenh([new(1, null, null, null, null), new(3, null, null, null, null)]));
        Assert.Equal(new[] { TrangThaiOMa.Trong, TrangThaiOMa.CoXe }, q.TrangThai.Select(t => t.TrangThai)); // chỉ bỏ "có xe" do camera thấy
        Assert.Null(q.O[0].VungTrenAnh);
        Assert.Single(q.Camera); // lần sau dùng lại camera đã có

        var xem = await new XemVungOUseCase(q).ThucHienAsync(5);
        Assert.Null(xem[0].Vung);
        Assert.Equal(0.3, xem[1].Vung!.X);
    }

    [Fact]
    public async Task GanVung_OKhuKhac_BiChan()
    {
        var (q, _) = DuLieu(1);
        var khac = KhuVuc.Tao("Khu B", 1, [1, 2]);
        FakeCongRaVaoRepository.DatId(khac, 6);
        q.Khu.Add(khac);
        var uc = new GanVungOUseCase(new FakeRepo(q), q);
        var loi = await Assert.ThrowsAsync<LoiNghiepVu>(() => uc.ThucHienAsync(6, new GanVungOLenh([new(1, 0.1, 0.1, 0.1, 0.1)])));
        Assert.Equal("O_KHAC_KHU", loi.Ma);
    }

    // ---------------- Tự tìm ô ----------------

    private static OTimThay Thay(double x, double y, bool coXe = true) => new(new(x, y, 0.1, 0.1), coXe, 0.9);
    private static OTimThay ThayNghieng(double x, double y, bool coXe) { var g = Cheo(x, y); return new(new(g.Min(p => p.X), g.Min(p => p.Y), 0.28, 0.28, g), coXe, 0.9); }

    private static (FakeNhanDienO ai, FakePhatSuKien phat, Func<Task<KetQuaNhanDienODto>> quet) MayTuTim(FakeCauHinhBaiQuery q)
    {
        var ai = new FakeNhanDienO(); var phat = new FakePhatSuKien(); var gio = new FakeClock { BayGio = T0 };
        var repo = new FakeRepo(q);
        var uc = new NhanDienOCameraUseCase(ai, q, repo, gio, phat, new OnDinhTrangThaiO(),
            new TuTimOUseCase(ai, new TheoDoiODo(), new GanVungOUseCase(repo, q), q, repo, gio, phat));
        return (ai, phat, () => { gio.BayGio = gio.BayGio.AddSeconds(2); return uc.ThucHienAsync(5, [1], apDung: true, tuDong: true); });
    }

    [Fact]
    public async Task TuTimO_Thay5LanThanhO_CaOTrong_XeChayNgangKhongTinh_XeDiThiOTrong()
    {
        var (q, _) = DuLieu(3);
        var (ai, phat, quet) = MayTuTim(q);
        ai.Trong.Add(0.3);
        KetQuaNhanDienODto kq = null!;
        for (var i = 0; i < 5; i++)
        {
            ai.Thay = [Thay(0.5, 0.5), Thay(0.1, 0.5), Thay(0.3, 0.5, coXe: false), Thay(0.1 * i, 0.1)]; // hai xe đỗ, một ô trống, một xe chạy ngang
            kq = await quet();
            if (i < 4) Assert.Equal((0, 0), (kq.SoOCoVung, kq.TuTim!.OMoi.Count));
        }
        Assert.Equal(3, kq.TuTim!.OMoi.Count);
        Assert.Equal(new double?[] { 0.1, 0.3, 0.5 }, kq.O.Select(o => o.Vung?.X).Order()); // xe chạy ngang không thành ô
        Assert.Equal([(0.1, "CO_XE"), (0.3, "TRONG"), (0.5, "CO_XE")], kq.O.OrderBy(o => o.Vung!.X).Select(o => (o.Vung!.X, o.TrangThai)));
        Assert.Equal(2, phat.DaPhat.Count); // chỉ hai ô có xe là đổi trạng thái

        ai.Trong.Add(0.1); ai.Thay = [Thay(0.5, 0.5)];
        for (var i = 0; i < 3; i++) kq = await quet();
        Assert.Equal([(0.1, "TRONG"), (0.3, "TRONG"), (0.5, "CO_XE")], kq.O.OrderBy(o => o.Vung!.X).Select(o => (o.Vung!.X, o.TrangThai))); // ô vẫn nhớ chỗ sau khi xe đi
    }

    [Fact]
    public async Task TuTimO_ONghieng_LuuDuGoc_VaHoiAiDungGocDo()
    {
        var (q, _) = DuLieu(2);
        var (ai, _, quet) = MayTuTim(q);
        ai.Thay = [ThayNghieng(0.3, 0.3, false), ThayNghieng(0.38, 0.22, true)]; // hai ô chéo cạnh nhau
        for (var i = 0; i < 5; i++) await quet();
        Assert.Equal(2, ai.DaHoi.Count);
        Assert.All(ai.DaHoi, v => Assert.Equal(4, v.Goc!.Count));
        Assert.Contains(q.O, o => o.VungTrenAnh == VungChuNhat.TaoNghieng(Cheo(0.3, 0.3))!.ThanhJson());
    }

    [Fact]
    public async Task TuTimO_KhongGhiDeOVeTay_ThayNhieuHonSoOThiLayChacNhat_VaBaoXeNgoai()
    {
        var (q, _) = DuLieu(2);
        q.O[0].DatVungTrenAnh(CameraGiamSat(q), VungChuNhat.Tao(0.1, 0.5, 0.1, 0.1)); // vẽ tay
        var (ai, _, quet) = MayTuTim(q);
        ai.Thay = [Thay(0.11, 0.51)]; // trùng ô vẽ tay
        KetQuaNhanDienODto kq = null!;
        for (var i = 0; i < 6; i++) kq = await quet();
        Assert.Equal(1, kq.SoOCoVung);
        Assert.Equal(0.1, kq.O[0].Vung!.X);

        ai.Thay = [Thay(0.5, 0.5), Thay(0.3, 0.5), Thay(0.7, 0.5, coXe: false)]; // mô hình xếp chỗ chắc nhất trước
        for (var i = 0; i < 5; i++) kq = await quet();
        Assert.Equal((2, 1, 1), (kq.SoOCoVung, kq.TuTim!.OMoi.Count, kq.TuTim.SoXeNgoaiO)); // chỗ trống thừa không phải là xe đỗ ngoài
        Assert.Equal(0.5, kq.O[1].Vung!.X);
        for (var i = 0; i < 4; i++) kq = await quet();
        Assert.Equal((0, 1), (kq.TuTim!.OMoi.Count, kq.TuTim.SoXeNgoaiO));
    }

    // ---------------- Mô hình thật ----------------

    [Fact]
    public async Task MoHinhThat_ThayOCoXe_XemLaiDungODo()
    {
        using var m = new NhanDienOOnnx(new TuyChonMoHinh(Path.Combine(AppContext.BaseDirectory, "models")));
        // Ảnh ghép 2 ô thật của ACPDS, trái có xe (lấy từ tập train: chỉ để biết code chạy đúng, không phải để đo độ chính xác)
        var anh = await File.ReadAllBytesAsync(Path.Combine(AppContext.BaseDirectory, "AiBienSo", "anh-mau", "o-co-xe-va-trong.png"));
        var o = (await m.TimAsync(anh))[0];
        Assert.True(o.CoXe);
        Assert.InRange(o.Vung.X + o.Vung.Rong / 2, 0, 0.5);
        Assert.Equal(new KetQuaPhanLoaiO(true, o.DoTinCay), (await m.XemAsync(anh, [o.Vung]))[0]);
        Assert.Empty(await m.XemAsync(anh, []));
    }
}
