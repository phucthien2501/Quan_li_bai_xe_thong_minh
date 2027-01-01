import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { hienThiBienSo } from '@/shared/utils/format';
import type { ChiDan } from '@/modules/tim-xe/models';
import type { KetQuaCong, LuotCanXuLy as LuotCho, LuotCong } from '../models';
import { TEN_TRANG_THAI_LUOT } from '../models';
import { ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { dinhDangNgay } from '@/shared/utils/format';
import { toSang } from '@/shared/ui/useDichDen';
import { cameraDaNho, cameraLanTruoc, chupKhung, lietKeCamera, NguonFileVideo, NguonWebcam, nhoCamera, nhoDaTat, type INguonHinh } from '../camera/nguonHinh';

/** Giá trị đã chốt trong đề cương v10: quét mỗi 1 giây, cùng một biển trong 30 giây chỉ xử lý một lần. */
const CHU_KY_MS = 1_000;
const CHONG_LAP_MS = 30_000;
const SO_DONG_VUA_QUET = 6;

export type Cong = 'vao' | 'ra';
/** ok: mời vào · ra: mời ra · cho: đang chờ xác nhận trên app · thanhtoan: chờ trả phí quá hạn · goi / dk / loi: từ chối · nghi: AI chưa chắc · mat: bấm "Không phải tôi", giữ xe. */
type Loai = 'ok' | 'ra' | 'cho' | 'thanhtoan' | 'goi' | 'dk' | 'nghi' | 'loi' | 'mat';
interface DongQuet { luc: Date; bienSo: string; loai: Loai; nhan: string }
/** Kết quả đang hiện: kq của backend + trạng thái mới nhất của lượt (cổng ra) + ảnh lúc ra vừa chụp. */
interface HienThi { kq: KetQuaCong; loai: Loai; thongDiep: string; anhRa: string | null; anhGoc: File | null; nhanLuc: number; /** Chủ xe vừa rút lại "Không phải tôi": chờ thấy lại xe rồi hỏi lần nữa. */ bamNham?: boolean }

/** Kết quả backend → kiểu khung hiện trên màn hình. Lý do từ chối lấy đúng câu backend trả (XeVaoUseCase / XeRaUseCase). */
export function phanLoai(kq: KetQuaCong): Loai {
  if (kq.loai === 'RA') {
    if (kq.choQua) return 'ra';
    if (kq.nghiMat) return 'mat';
    if (kq.dangChoXacNhan) return 'cho';
    if (kq.choThanhToan) return 'thanhtoan';
  } else if (kq.choQua) return 'ok';
  if ((kq.ungVien?.length ?? 0) > 0 || kq.cheDoThuCong) return 'nghi';
  const td = kq.thongDiep.toLowerCase();
  if (td.includes('chưa đăng ký')) return 'dk';
  if (kq.loai === 'VAO' && (td.includes('gói') || td.includes('chưa có chỗ'))) return 'goi';
  return 'loi';
}

const NHAN: Record<Loai, string> = {
  ok: 'Đã cho vào', ra: 'Đã cho ra', cho: 'Chờ xác nhận app', thanhtoan: 'Chờ trả phí',
  goi: 'Chưa mua gói', dk: 'Chưa đăng ký', nghi: 'Chờ chọn biển', loi: 'Từ chối', mat: 'Không phải chủ xe',
};

const gioPhut = (d: Date | string) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
/** "2 giờ 15 phút" / "3 ngày 4 giờ": thời gian đỗ hiện ở cổng ra. */
export function thoiGianDo(tu: string, den = Date.now()): string {
  const phut = Math.max(0, Math.floor((den - new Date(tu).getTime()) / 60_000));
  const ngay = Math.floor(phut / 1440), gio = Math.floor((phut % 1440) / 60), p = phut % 60;
  if (ngay > 0) return `${ngay} ngày ${gio} giờ`;
  if (gio > 0) return `${gio} giờ ${p} phút`;
  return `${p} phút`;
}

/**
 * Màn hình camera ở cổng (module Hành trình xe). Tự chụp khung hình mỗi giây, AI (Model A + PaddleOCR) đọc biển.
 * Cổng vào: có gói thì mở lượt gửi + ảnh đối chứng, barie mở, chỉ khu. Cổng ra: tìm lượt gửi, đối chiếu ảnh vào / ảnh ra,
 * thời gian đỗ, chờ người dùng xác nhận trên app (60 giây) rồi barie mở.
 */
export function CameraCongPage({ cong }: { cong: Cong }) {
  const { services } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const oFile = useRef<HTMLInputElement>(null);

  const [camera, setCamera] = useState<{ id: string; ten: string }[]>([]);
  const [nguon, setNguon] = useState<INguonHinh | null>(null);
  const [tiLe, setTiLe] = useState(16 / 9);
  const [dangQuet, setDangQuet] = useState(false);
  const [hien, setHien] = useState<HienThi | null>(null);
  const [chiDan, setChiDan] = useState<ChiDan | null>(null);
  const [vuaQuet, setVuaQuet] = useState<DongQuet[]>([]);
  const [dem, setDem] = useState({ qua: 0, tuChoi: 0 });
  const [goTay, setGoTay] = useState('');
  const [tinGiu, setTinGiu] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [msAi, setMsAi] = useState<number | null>(null);
  const [gio, setGio] = useState(new Date());
  const dangGui = useRef(false);
  const daXuLy = useRef(new Map<string, number>());

  useEffect(() => { const t = setInterval(() => setGio(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { void lietKeCamera().then(setCamera).catch(() => setCamera([])); }, []);
  // Đổi cổng (vào ↔ ra) thì bắt đầu lại từ đầu
  useEffect(() => { setHien(null); setChiDan(null); setVuaQuet([]); setDem({ qua: 0, tuChoi: 0 }); daXuLy.current.clear(); }, [cong]);

  // Máy trạm: mở lại đúng camera đã chọn lần trước, trừ khi bảo vệ đã tắt
  const viTri = `cong.${cong}`;
  useEffect(() => { const id = cameraDaNho(viTri); if (id) setNguon(new NguonWebcam(id, 'Camera đã chọn')); }, [viTri]);
  useEffect(() => { if (dangQuet) nhoCamera(viTri, video.current); }, [dangQuet, viTri]);

  // Đổi nguồn: đóng nguồn cũ, mở nguồn mới, tự bắt đầu quét
  useEffect(() => {
    const v = video.current;
    if (!nguon || !v) return;
    let huy = false;
    setLoi(null);
    nguon.mo(v)
      .then(() => { if (!huy) { setDangQuet(true); void lietKeCamera().then(setCamera); } })
      .catch((e: Error) => { if (!huy) { setLoi(e.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera: bấm biểu tượng camera trên thanh địa chỉ để cho phép.' : e.message); setDangQuet(false); } });
    return () => { huy = true; nguon.dong(v); setDangQuet(false); };
  }, [nguon]);

  const ghiDong = useCallback((bienSo: string, loai: Loai) => {
    setVuaQuet((ds) => [{ luc: new Date(), bienSo, loai, nhan: NHAN[loai] }, ...ds].slice(0, SO_DONG_VUA_QUET));
    if (loai === 'ok' || loai === 'ra') setDem((d) => ({ ...d, qua: d.qua + 1 }));
    else if (loai !== 'nghi' && loai !== 'cho' && loai !== 'thanhtoan') setDem((d) => ({ ...d, tuChoi: d.tuChoi + 1 }));
  }, []);

  const hienKetQua = useCallback(async (kq: KetQuaCong, anh: File | null) => {
    const loai = phanLoai(kq);
    setHien((cu) => { if (cu?.anhRa) URL.revokeObjectURL(cu.anhRa); return { kq, loai, thongDiep: kq.thongDiep, anhRa: anh && cong === 'ra' ? URL.createObjectURL(anh) : null, anhGoc: anh, nhanLuc: Date.now() }; });
    setChiDan(null); setTinGiu(null);
    ghiDong(kq.bienSo ?? kq.ungVien?.[0] ?? '—', loai);
    // Chờ chọn biển / chờ người dùng xác nhận / đang giữ xe: barie đóng, xe chưa đi được nên tạm dừng quét
    if (loai === 'nghi' || loai === 'cho' || loai === 'thanhtoan' || loai === 'mat') setDangQuet(false);
    if (kq.loai === 'VAO' && kq.choQua && kq.luotGuiId) setChiDan(await services.timXe.layChiDan(kq.luotGuiId).catch(() => null));
  }, [services, cong, ghiDong]);

  // Cổng ra đang chờ xác nhận trên app, hoặc đang giữ xe (chờ bảo vệ mở tay): hỏi trạng thái lượt mỗi giây
  const luotCho = hien && (hien.loai === 'cho' || hien.loai === 'thanhtoan' || hien.loai === 'mat') ? hien.kq.luotGuiId : null;
  useEffect(() => {
    if (!luotCho) return;
    const t = setInterval(async () => {
      const l: LuotCong | null = await services.congRaVao.layLuot(luotCho).catch(() => null);
      if (!l) return;
      const bien = hien?.kq.bienSo ?? '—';
      const doi = (loai: Loai, thongDiep: string) => {
        setHien((h) => (h ? { ...h, loai, thongDiep } : h));
        ghiDong(bien, loai);
        if (loai !== 'thanhtoan' && loai !== 'mat') setDangQuet(!!nguon);
      };
      if (l.trangThai === 'DA_RA') doi('ra', hien?.loai === 'mat' ? 'Bảo vệ đã kiểm tra và mở barie thủ công' : 'Chủ xe đã đồng ý cho xe ra');
      else if (hien?.loai === 'mat') {
        if (l.trangThai !== 'DANG_GUI') return;
        // Chủ xe bấm nhầm: barie vẫn đóng, camera quét lại; thấy xe còn ở cổng thì mới gửi yêu cầu mới
        daXuLy.current.delete(bien);
        setHien((h) => (h ? { ...h, loai: 'loi', bamNham: true, thongDiep: 'Chủ xe báo vừa bấm nhầm "Không phải tôi"' } : h));
        setDangQuet(!!nguon);
      }
      else if (l.trangThai === 'CHO_THANH_TOAN' && hien?.loai !== 'thanhtoan') doi('thanhtoan', 'Đã xác nhận nhưng còn phí quá hạn: trả trên app rồi quét lại');
      else if (l.trangThai === 'NGHI_MAT') doi('mat', 'Chủ xe vừa bấm "Không phải tôi" trên app');
      else if (l.trangThai === 'DANG_GUI') doi('loi', 'Hết thời gian, không ai xác nhận: barie không mở. Kiểm tra rồi bấm "Mở barie thủ công".');
    }, 1_000);
    return () => clearInterval(t);
  }, [luotCho, services, hien?.kq.bienSo, hien?.loai, nguon, ghiDong]);

  // Vòng quét: mỗi giây chụp một khung, chỉ gửi khi lần trước đã xong
  useEffect(() => {
    if (!dangQuet) return;
    const t = setInterval(async () => {
      const v = video.current, c = canvas.current;
      if (dangGui.current || !v || !c || v.paused) return;
      dangGui.current = true;
      try {
        const anh = await chupKhung(v, c);
        if (!anh) return;
        const bd = performance.now();
        const kq = cong === 'vao'
          ? await services.congRaVao.xeVaoBangAnh(anh, undefined, true)
          : await services.congRaVao.xeRaBangAnh(anh, undefined, true);
        setMsAi(Math.round(performance.now() - bd));
        if (kq.khongThayBien || (!kq.bienSo && !kq.ungVien?.length && !kq.cheDoThuCong)) return;
        const khoa = kq.bienSo ?? kq.ungVien![0];
        const truoc = daXuLy.current.get(khoa);
        if (truoc && Date.now() - truoc < CHONG_LAP_MS) return; // xe còn đứng trước camera
        daXuLy.current.set(khoa, Date.now());
        await hienKetQua(kq, anh);
      } catch (e) { setLoi((e as Error).message); }
      finally { dangGui.current = false; }
    }, CHU_KY_MS);
    return () => clearInterval(t);
  }, [dangQuet, services, hienKetQua, cong]);

  /** Quản lý gõ tay hoặc bấm chọn biển AI đoán: gửi biển, xong thì quét tiếp. */
  async function guiTay(bienSo: string) {
    if (!bienSo.trim()) return;
    setLoi(null);
    try {
      const hienTai = hien;
      const bienSoAiDoc = hienTai?.kq.bienSo ?? hienTai?.kq.ungVien?.[0] ?? null;
      const anhGoc = hienTai?.anhGoc ?? null;
      const doTinCay = hienTai?.kq.doTinCay ?? null;
      // Cổng ra: gửi kèm khung hình đang thấy để chủ xe có ảnh mà quyết định (không có camera thì chỉ gửi biển)
      const v = video.current, c = canvas.current;
      const anhLucGui = cong === 'ra' && nguon && v && c ? await chupKhung(v, c).catch(() => null) : null;
      const kq = cong === 'vao' ? await services.congRaVao.xeVao(bienSo.trim())
        : anhLucGui ? await services.congRaVao.xeRaBangAnh(anhLucGui, bienSo.trim()) : await services.congRaVao.xeRa(bienSo.trim());
      if (anhGoc && bienSoAiDoc && doTinCay != null && kq.luotGuiId != null &&
          bienSoAiDoc.replace(/[\s.\-]/g, '').toUpperCase() !== bienSo.trim().replace(/[\s.\-]/g, '').toUpperCase()) {
        try {
          await services.congRaVao.luuMauHuanLuyenBienSo(anhGoc, bienSoAiDoc, doTinCay, bienSo.trim(), cong === 'vao' ? 'VAO' : 'RA', kq.luotGuiId);
        } catch (e) {
          setLoi(`Đã xử lý lượt gửi, nhưng chưa lưu được mẫu huấn luyện AI: ${(e as Error).message}`);
        }
      }
      if (kq.bienSo) daXuLy.current.set(kq.bienSo, Date.now());
      await hienKetQua(kq, anhLucGui);
      setGoTay('');
      if (nguon && !['cho', 'mat'].includes(phanLoai(kq))) setDangQuet(true);
    } catch (e) { setLoi((e as Error).message); }
  }

  function chonNguon(gt: string) {
    if (gt === '__file') { oFile.current?.click(); return; }
    const cam = camera.find((c) => c.id === gt);
    setNguon(new NguonWebcam(gt || null, cam?.ten ?? 'Camera mặc định'));
  }

  /** Đã giữ xe nghi mất: quét xe tiếp theo; 30 giây tới bỏ qua chính xe này vì nó còn đang được dắt khỏi cổng. */
  function daGiuXe() {
    const bien = hien?.kq.bienSo;
    if (bien) daXuLy.current.set(bien, Date.now());
    setTinGiu(`Đã giữ xe ${bien ? hienThiBienSo(bien) : ''} và báo chủ xe. Dắt xe vào khu còn chỗ, camera khu sẽ tự ghi nhận.`);
    setHien(null); setDangQuet(!!nguon);
  }

  /** Ngắt hẳn camera. Kết quả đang chờ (chọn biển, chờ xác nhận) vẫn giữ để xử lý nốt. */
  function tatCamera() { setNguon(null); setDangQuet(false); setLoi(null); nhoDaTat(viTri); }

  const kb = hien?.kq.khungBien;
  const [luotMo, setLuotMo] = useState<number | null>(null);

  return (
    <div className="mc">
      <div className="mc-dau">
        <span className="mc-goi-y">Tự quét mỗi 1 giây · chống đọc lặp 30 giây</span>
        <span className="mc-chip"><span className={`mc-cham ${dangQuet ? 'bat' : ''}`} />{nguon ? nguon.ten : 'Camera đang tắt'}</span>
        <select className="mc-chon" value="" onChange={(e) => chonNguon(e.target.value)} aria-label="Chọn nguồn hình">
          <option value="" disabled>Nguồn ▾</option>
          {camera.length === 0 && <option value="">Camera mặc định</option>}
          {camera.map((c) => <option key={c.id} value={c.id}>{c.ten}</option>)}
          <option value="__file">File video…</option>
        </select>
        <input ref={oFile} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setNguon(new NguonFileVideo(f)); e.target.value = ''; }} />
        {nguon && <button className="mc-chip" onClick={tatCamera}>Tắt camera</button>}
      </div>

      {cong === 'ra' && <DanhSachCanXuLy dangMo={luotMo} mo={setLuotMo} />}
      {cong === 'ra' && luotMo !== null && <LuotCanXuLy luotGuiId={luotMo} dong={() => setLuotMo(null)} />}

      <div className="mc-khung">
        <section>
          <div className="mc-cam" style={{ aspectRatio: String(tiLe) }}>
            <video ref={video} playsInline onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setTiLe(v.videoWidth / v.videoHeight); }} />
            {!nguon && (
              <div className="mc-trong">
                <p>Camera {cong === 'vao' ? 'cổng vào' : 'cổng ra'} đang tắt: gõ tay biển số bên dưới</p>
                <div className="hang-nut">
                  <button className="nut" onClick={() => chonNguon(cameraLanTruoc(viTri) ?? camera[0]?.id ?? '')}>Mở camera</button>
                  <button className="nut nut-phu" onClick={() => oFile.current?.click()}>Chọn file video</button>
                </div>
              </div>
            )}
            {nguon && kb && hien && (
              <div className={`mc-hop mc-${hien.loai}`} style={{ left: `${kb.x * 100}%`, top: `${kb.y * 100}%`, width: `${kb.rong * 100}%`, height: `${kb.cao * 100}%` }}>
                <span>{hienThiBienSo(hien.kq.bienSo ?? '?')}{hien.kq.doTinCay != null && ` · ${Math.round(hien.kq.doTinCay * 100)}%`}</span>
              </div>
            )}
            {nguon && (
              <div className="mc-tren">
                <span className="mc-nhan"><span className={`mc-rec ${dangQuet ? '' : 'dung'}`} />{dangQuet ? 'ĐANG QUÉT' : 'TẠM DỪNG'} · {gio.toLocaleTimeString('vi-VN')}</span>
                <span className="mc-nhan">Model A + PaddleOCR{msAi != null && ` · ${msAi} ms`}</span>
              </div>
            )}
          </div>
          <canvas ref={canvas} hidden />
          <form className="mc-duoi" onSubmit={(e) => { e.preventDefault(); void guiTay(goTay); }}>
            <input value={goTay} onChange={(e) => setGoTay(e.target.value)} placeholder="Gõ tay biển số nếu AI không đọc được, VD: 29B1-123.45" />
            <button className="nut" disabled={!goTay.trim()}>{cong === 'vao' ? 'Cho vào' : 'Xử lý xe ra'}</button>
            <button type="button" className="nut nut-phu" disabled={!nguon} onClick={() => setDangQuet((q) => !q)}>{dangQuet ? 'Tạm dừng quét' : 'Quét tiếp'}</button>
          </form>
          {loi && <p className="chu-loi mc-bao-loi">{loi}</p>}
        </section>

        <aside className="mc-ben">
          {hien ? <KhungKetQua h={hien} chiDan={chiDan} gio={gio} chon={guiTay}
                               boQua={() => { setHien(null); setDangQuet(!!nguon); }} daGiu={daGiuXe} />
            : <div className="mc-kq mc-cho-xe">{tinGiu && <ThongBao loai="ok">{tinGiu}</ThongBao>}<div className="mc-tt">Đang chờ xe</div><p className="mo">Biển số cần nằm rõ trong khung hình.</p></div>}
          <div className="mc-dem">
            <div><b>{dem.qua}</b><span>{cong === 'vao' ? 'Đã cho vào' : 'Đã cho ra'}</span></div>
            <div><b>{dem.tuChoi}</b><span>Từ chối</span></div>
            <div><b>{vuaQuet.filter((d) => d.loai === 'nghi' || d.loai === 'cho').length}</b><span>{cong === 'vao' ? 'Chờ chọn biển' : 'Đã gửi xác nhận'}</span></div>
          </div>
          <div className="the">
            <h3>Vừa quét</h3>
            {vuaQuet.length === 0 && <p className="mo">Chưa có xe nào.</p>}
            {vuaQuet.map((d, i) => (
              <div key={i} className="mc-dong">
                <span className="mo">{gioPhut(d.luc)}</span>
                <code>{hienThiBienSo(d.bienSo)}</code>
                <span className={`mc-tag mc-${d.loai}`}>{d.nhan}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

const TIEU_DE: Record<Loai, { icon: string; tt: string }> = {
  ok: { icon: '✓', tt: 'Mời vào' }, ra: { icon: '✓', tt: 'Mời ra' }, cho: { icon: '…', tt: 'Đang chờ xác nhận trên app' },
  thanhtoan: { icon: '₫', tt: 'Chờ trả phí quá hạn' }, goi: { icon: '!', tt: 'Không cho vào' }, dk: { icon: '✕', tt: 'Không cho vào' },
  nghi: { icon: '?', tt: 'AI chưa chắc · chọn biển đúng' }, loi: { icon: '!', tt: 'Barie không mở' },
  mat: { icon: '✕', tt: 'Nghi mất xe · barie không mở' },
};

function KhungKetQua({ h, chiDan, gio, chon, boQua, daGiu }: {
  h: HienThi; chiDan: ChiDan | null; gio: Date; chon: (b: string) => void; boQua: () => void; daGiu: () => void;
}) {
  const { kq, loai } = h;
  const t = TIEU_DE[loai];
  const tinCay = kq.doTinCay != null ? `AI đọc ${Math.round(kq.doTinCay * 100)}%` : 'Nhập tay';
  // Đếm ngược theo số giây server trả (không so giờ hai máy, tránh lệch đồng hồ / múi giờ)
  const conLai = kq.soGiayConLai != null ? Math.max(0, kq.soGiayConLai - Math.floor((gio.getTime() - h.nhanLuc) / 1000)) : null;
  return (
    <div className={`mc-kq mc-${loai}`} role="status" aria-live="assertive">
      <div className="mc-tt"><span className="mc-icon">{t.icon}</span>{t.tt}
        {(loai === 'ok' || loai === 'ra') && <span className="mc-barie">▲ Barie đang mở</span>}
      </div>
      {kq.bienSo && <div className="mc-bien">{hienThiBienSo(kq.bienSo)}</div>}
      <div className="mo">{tinCay}{kq.khopGanDung && ' · khớp gần đúng'}</div>

      {loai === 'ok' && (
        <>
          <div className="mc-chinh">Mời xe vào bãi</div>
          <div className="mc-phu">Đã mở lượt gửi lúc {kq.thoiGianVao ? gioPhut(kq.thoiGianVao) : gioPhut(gio)}{kq.coAnhVao && ', đã lưu ảnh đối chứng'}.</div>
          {chiDan && (
            <div className="mc-khu">
              <div className="mc-khu-chu">{chiDan.khu}</div>
              <div><b>{chiDan.maO ? `Đỗ ở ô ${chiDan.maO}` : 'Khu được chỉ'}</b><div className="mo">Giữ chỗ tới {gioPhut(chiDan.hetHanLuc)}</div></div>
              <div className="mc-mui">➜</div>
            </div>
          )}
        </>
      )}
      {loai === 'mat' && (
        <>
          <div className="mc-chinh">KHÔNG PHẢI CHỦ XE</div>
          <div className="mc-phu mc-nhan-manh">Giữ xe lại, không cho ra. {h.thongDiep}.</div>
          {kq.luotGuiId && <GiuXe luotGuiId={kq.luotGuiId} khiXong={daGiu} />}
        </>
      )}
      {kq.loai === 'RA' && kq.thoiGianVao && (
        <>
          {loai === 'ra' && <div className="mc-chinh">Mời xe ra</div>}
          {loai === 'cho' && <div className="mc-chinh mc-nho">Đã gửi yêu cầu tới app của chủ xe{conLai != null && ` · còn ${conLai} giây`}</div>}
          <div className="mc-phu">Vào lúc {new Date(kq.thoiGianVao).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })} · đã gửi <b>{thoiGianDo(kq.thoiGianVao, gio.getTime())}</b></div>
          <DoiChung luotGuiId={kq.luotGuiId} coAnhVao={!!kq.coAnhVao} anhRa={h.anhRa} />
        </>
      )}
      {(loai === 'thanhtoan' || (loai === 'loi' && kq.loai === 'RA')) && <div className="mc-phu mc-nhan-manh">{h.thongDiep}</div>}
      {h.bamNham && kq.bienSo && (
        <>
          <div className="mc-phu">Xe còn ở cổng thì hỏi lại chủ xe (camera tự hỏi sau tối đa 30 giây).</div>
          <div className="hang-nut"><button type="button" className="nut" onClick={() => chon(kq.bienSo!)}>Hỏi lại chủ xe ngay</button></div>
        </>
      )}
      {loai === 'loi' && kq.loai === 'RA' && kq.luotGuiId && <MoBarieTay luotGuiId={kq.luotGuiId} />}
      {loai === 'mat' && kq.luotGuiId && (
        <>
          <div className="mc-phu">Người lấy xe đúng là chủ xe? Kiểm tra giấy tờ rồi mới mở barie:</div>
          <MoBarieTay luotGuiId={kq.luotGuiId} />
        </>
      )}
      {loai === 'goi' && (
        <>
          <div className="mc-chinh">Xe chưa mua gói gửi xe</div>
          <div className="mc-phu">{kq.thongDiep}. Vui lòng mở app <b>Nhà xe thông minh</b> → <b>Gói chỗ</b> để mua gói tháng hoặc năm, sau đó quay lại cổng.</div>
        </>
      )}
      {loai === 'dk' && (
        <>
          <div className="mc-chinh">Xe chưa đăng ký</div>
          <div className="mc-phu">Biển số này chưa có trong hệ thống. Chủ xe cần tải app, đăng ký tài khoản, thêm xe và mua gói trước khi gửi.</div>
        </>
      )}
      {loai === 'loi' && kq.loai === 'VAO' && <div className="mc-chinh mc-nho">{kq.thongDiep}</div>}
      {loai === 'loi' && kq.loai === 'RA' && !kq.thoiGianVao && <div className="mc-chinh mc-nho">{kq.thongDiep}</div>}
      {loai === 'nghi' && (
        <>
          <div className="mc-phu">{kq.cheDoThuCong ? kq.thongDiep : 'Chọn biển đúng hoặc gõ tay ở ô dưới camera:'}</div>
          <div className="mc-ung">
            {kq.ungVien?.map((b, i) => <button key={b} className={i === 0 ? 'chon' : ''} onClick={() => chon(b)}>{hienThiBienSo(b)}</button>)}
            <button className="bo" onClick={boQua}>Bỏ qua</button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Bảo vệ không có hộp thư thông báo như Admin, nên các lượt đang vướng ở cổng ra (hết 60 giây, nghi mất, chờ trả phí)
 * hiện thẳng thành danh sách để bấm xử lý; tải lại trang cũng không mất.
 */
function DanhSachCanXuLy({ dangMo, mo }: { dangMo: number | null; mo: (luotGuiId: number) => void }) {
  const { services } = useApp();
  const ds = useTaiDuLieu<LuotCho[]>(async () => (await services.congRaVao.layManHinhCong()).canXuLy ?? [], [], 5_000);
  if (ds.loi) return <ThongBao loai="loi">Không tải được lượt cần xử lý: {ds.loi}</ThongBao>;
  if (!ds.duLieu?.length) return null;
  return (
    <section className="the mc-xu-ly" aria-label="Danh sách lượt cần xử lý">
      <h3>Cần xử lý ({ds.duLieu.length})</h3>
      {ds.duLieu.map((l) => (
        <div key={l.luotGuiId} className="xe-dau">
          <span><b>{hienThiBienSo(l.bienSo)}</b> <span className="mo">· {TEN_TRANG_THAI_LUOT[l.trangThai]} · {l.lyDo}</span></span>
          <button type="button" className="nut nut-phu nut-nho" disabled={dangMo === l.luotGuiId} onClick={() => mo(l.luotGuiId)}>Xử lý</button>
        </div>
      ))}
    </section>
  );
}

/** Xe nghi mất: bảo vệ giữ xe, đưa về bãi. Xe vẫn nghi mất, chỉ chủ xe bỏ được trên app; bấm lại không báo trùng. */
function GiuXe({ luotGuiId, khiXong }: { luotGuiId: number; khiXong: () => void }) {
  const { services } = useApp();
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  async function giu() {
    setDangGui(true); setLoi(null);
    try { await services.congRaVao.giuXeNghiMat(luotGuiId); khiXong(); }
    catch (e) { setLoi((e as Error).message); setDangGui(false); }
  }
  return (
    <>
      <div className="hang-nut"><button type="button" className="nut" disabled={dangGui} onClick={() => void giu()}>{dangGui ? 'Đang gửi…' : 'Đã giữ xe, đưa về bãi'}</button></div>
      {loi && <div className="chu-loi">{loi}</div>}
    </>
  );
}

/** Mở barie thủ công (UC-A10) ngay tại màn hình cổng ra: hết 60 giây không ai xác nhận, nghi mất đã kiểm tra, app / AI lỗi. Bắt buộc lý do. */
/**
 * Khung "Lượt cần xử lý": biển số, lý do, ảnh đối chứng. Bảo vệ có thêm nút mở barie tay; Admin (trang Báo mất xe) chỉ xem.
 * Lượt đã kết thúc (xe đã ra) thì chỉ hiện trạng thái, không có nút.
 */
export function LuotCanXuLy({ luotGuiId, dong }: { luotGuiId: number; dong: () => void }) {
  const { services, phien } = useApp();
  const [luot, setLuot] = useState<LuotCong | null>(null);
  const [tt, setTt] = useState<{ bienSo: string | null; lyDo: string | null }>({ bienSo: null, lyDo: null });
  const [anhRa, setAnhRa] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  useEffect(() => {
    let huy = false, url: string | null = null;
    setLoi(null); setLuot(null); setAnhRa(null);
    Promise.all([services.congRaVao.layLuot(luotGuiId), services.congRaVao.layManHinhCong().catch(() => null)])
      .then(([l, mh]) => {
        if (huy) return;
        const c = mh?.canXuLy?.find((x) => x.luotGuiId === luotGuiId);
        setLuot(l);
        setTt({ bienSo: c?.bienSo ?? mh?.xe.find((x) => x.xeId === l.xeId)?.bienSo ?? null, lyDo: c?.lyDo ?? null });
        requestAnimationFrame(() => toSang('luot-can-xu-ly'));
        if (l.coAnhRa) services.congRaVao.layAnhDoiChung(luotGuiId, 'ra')
          .then((b) => { if (!huy) { url = URL.createObjectURL(b); setAnhRa(url); } }).catch(() => { /* không có ảnh ra */ });
      })
      .catch((e) => { if (!huy) setLoi((e as Error).message); });
    return () => { huy = true; if (url) URL.revokeObjectURL(url); };
  }, [luotGuiId, services]);

  const xong = luot?.trangThai === 'DA_RA';
  return (
    <section className="the mc-xu-ly" data-dich="luot-can-xu-ly" aria-label="Lượt cần xử lý">
      <div className="xe-dau">
        <div>
          <div className="mo">Lượt cần xử lý</div>
          <div className="bien-so">{tt.bienSo ? hienThiBienSo(tt.bienSo) : `Lượt #${luotGuiId}`}</div>
        </div>
        <span className="hang-nut" style={{ marginTop: 0 }}>
          {luot && <span className={`nhan ${xong ? 'nhan-ok' : luot.trangThai === 'NGHI_MAT' ? 'nhan-loi' : 'nhan-cho'}`}>{TEN_TRANG_THAI_LUOT[luot.trangThai]}</span>}
          <button type="button" className="nut nut-phu nut-nho" onClick={dong}>Đóng</button>
        </span>
      </div>
      {loi && <ThongBao loai="loi">Không mở được lượt này: {loi}</ThongBao>}
      {luot && (
        <>
          {tt.lyDo && <p>{tt.lyDo}</p>}
          <p className="mo">Vào bãi lúc {dinhDangNgay(luot.thoiGianVao)}</p>
          {xong
            ? <ThongBao loai="tin">Lượt này đã kết thúc: xe đã ra lúc {dinhDangNgay(luot.thoiGianRa)}. Không cần xử lý nữa.</ThongBao>
            : <><DoiChung luotGuiId={luotGuiId} coAnhVao={luot.coAnhVao} anhRa={anhRa} />{phien?.vaiTro === 'BAO_VE' ? <>
                {luot.trangThai === 'NGHI_MAT' && (luot.giuXeLuc
                  ? <p>Đã giữ xe lúc {dinhDangNgay(luot.giuXeLuc)}, chờ chủ xe bỏ nghi mất trên app.</p>
                  : <GiuXe luotGuiId={luotGuiId} khiXong={dong} />)}
                <MoBarieTay luotGuiId={luotGuiId} /></>
                : <p className="mo">Cần mở barie thì báo bảo vệ xử lý ở màn hình Cổng ra.</p>}</>}
        </>
      )}
    </section>
  );
}

function MoBarieTay({ luotGuiId }: { luotGuiId: number }) {
  const { services } = useApp();
  const [lyDo, setLyDo] = useState('');
  const [tin, setTin] = useState<{ ok: boolean; noiDung: string } | null>(null);
  const [dangGui, setDangGui] = useState(false);
  if (tin?.ok) return <div className="mc-phu"><b>{tin.noiDung}</b></div>;
  return (
    <form className="mc-duoi" onSubmit={async (e) => {
      e.preventDefault();
      setDangGui(true);
      try { const kq = await services.congRaVao.moTay(luotGuiId, lyDo.trim()); setTin({ ok: true, noiDung: kq.thongDiep || 'Đã mở barie thủ công.' }); }
      catch (er) { setTin({ ok: false, noiDung: (er as Error).message }); }
      finally { setDangGui(false); }
    }}>
      <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do mở tay, VD: đã kiểm tra giấy tờ" required />
      <button className="nut" disabled={dangGui || !lyDo.trim()}>Mở barie thủ công</button>
      {tin && !tin.ok && <span className="chu-loi">{tin.noiDung}</span>}
    </form>
  );
}

/** Ảnh đối chứng ở cổng ra: ảnh chụp lúc vào (từ server) và ảnh vừa chụp lúc ra, đặt cạnh nhau để quản lý đối chiếu. */
function DoiChung({ luotGuiId, coAnhVao, anhRa }: { luotGuiId: number | null; coAnhVao: boolean; anhRa: string | null }) {
  const { services } = useApp();
  const [anhVao, setAnhVao] = useState<string | null>(null);
  useEffect(() => {
    if (!luotGuiId || !coAnhVao) { setAnhVao(null); return; }
    let url: string | null = null, huy = false;
    services.congRaVao.layAnhDoiChung(luotGuiId, 'vao')
      .then((b) => { if (!huy) { url = URL.createObjectURL(b); setAnhVao(url); } })
      .catch(() => setAnhVao(null));
    return () => { huy = true; if (url) URL.revokeObjectURL(url); };
  }, [luotGuiId, coAnhVao, services]);
  return (
    <div className="mc-doi-chung">
      <figure>{anhVao ? <img src={anhVao} alt="Ảnh lúc vào" /> : <div className="mc-khong-anh">Không có ảnh lúc vào</div>}<figcaption>Lúc vào</figcaption></figure>
      <figure>{anhRa ? <img src={anhRa} alt="Ảnh lúc ra" /> : <div className="mc-khong-anh">Nhập tay, không có ảnh</div>}<figcaption>Lúc ra</figcaption></figure>
    </div>
  );
}
