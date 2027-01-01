import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { hienThiBienSo } from '@/shared/utils/format';
import type { KhuCho } from '@/modules/tim-xe/models';
import type { XeBaoVe } from '@/modules/bai-xe/services/baiXeService';
import { cacViTri, ghepHinh, lyDoCanhBao, tenTrangOTo, tinhLuoi, tinHieu, type NguonHinhNhan, type O, type Trang } from '../giamSat';
import { cameraLanTruoc, NguonFileVideo, NguonWebcam } from '../camera/nguonHinh';
import { useCameraToanKhu } from '../camera/useCameraToanKhu';
import './giamSat.css';

const CHU_KY_HINH_MS = 2_000;
const TU_CHUYEN_MS = 10_000;
const TRANG_CON: Trang[] = ['xe-may', 'o-to-1', 'o-to-2'];

/** Hỏi máy chủ khung hình mới 2 giây một lần. Khung chưa có hình mới thì giữ hình đang có. */
function useKhungHinh() {
  const { services } = useApp();
  const [kq, setKq] = useState<{ nguon: NguonHinhNhan[]; nhanLuc: number }>({ nguon: [], nhanLuc: Date.now() });
  const [loi, setLoi] = useState<string | null>(null);
  useEffect(() => {
    let conDung = true, hen = 0, sau = 0;
    const giu = new Map<string, string>();
    const hoi = async () => {
      if (!document.hidden) {
        try {
          const d = await services.khungHinh.lay(sau);
          if (!conDung) return;
          sau = d.lucMs;
          const nguon = d.ds.map((k) => {
            const id = `${k.khoa}.${k.nguonId}`;
            if (k.anh) giu.set(id, `data:image/jpeg;base64,${k.anh}`);
            if (k.tat) giu.delete(id);
            return { ...k, anh: giu.get(id) ?? null };
          });
          setKq({ nguon, nhanLuc: Date.now() });
          setLoi(null);
        } catch (e) { if (conDung) setLoi((e as Error).message); }
      }
      if (conDung) hen = window.setTimeout(() => void hoi(), CHU_KY_HINH_MS);
    };
    void hoi();
    return () => { conDung = false; clearTimeout(hen); };
  }, [services]);
  return { ...kq, loi };
}

/**
 * Giám sát tổng (tài khoản toàn bãi, chỉ xem): camera toàn khu của mọi khu để xe trên một màn hình, không phải cuộn.
 * Khu xe máy: camera cắm vào chính máy giám sát này. Khu ô tô: hình camera góc cao do máy ở khu gửi về. Camera đọc biển ở cổng và ở lối vào / ra của khu không nằm ở đây.
 * Muốn nhiều màn hình như phòng điều khiển: mở nhiều cửa sổ, mỗi cửa sổ một trang (?trang=xe-may, o-to-1, o-to-2).
 */
export function ManHinhBaoVePage() {
  const { services, phien, dangXuat } = useApp();
  const [thamSo, setThamSo] = useSearchParams();
  const soXe = useTaiDuLieu(() => services.timXe.laySoXeKhu(), [], 5_000);
  const soDo = useTaiDuLieu(() => services.baiXe.laySoDoBaoVe(), [], 5_000);
  const hinh = useKhungHinh();
  const [gio, setGio] = useState(new Date());
  const [tuChuyen, setTuChuyen] = useState(false);
  const [moId, setMoId] = useState<string | null>(null);
  const [toanManHinh, setToanManHinh] = useState(!!document.fullscreenElement);

  useEffect(() => { const t = setInterval(() => setGio(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const doi = () => setToanManHinh(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', doi);
    return () => document.removeEventListener('fullscreenchange', doi);
  }, []);

  const trang = (['tat-ca', ...TRANG_CON] as string[]).includes(thamSo.get('trang') ?? '') ? thamSo.get('trang') as Trang : 'tat-ca';
  const doiTrang = (t: Trang) => setThamSo(t === 'tat-ca' ? {} : { trang: t }, { replace: true });
  // Đang xem một camera phóng to thì không tự chuyển
  useEffect(() => {
    if (!tuChuyen || moId) return;
    const t = setTimeout(() => setThamSo({ trang: TRANG_CON[(TRANG_CON.indexOf(trang) + 1) % TRANG_CON.length] }, { replace: true }), TU_CHUYEN_MS);
    return () => clearTimeout(t);
  }, [tuChuyen, moId, trang, setThamSo]);

  const dsKhu = useMemo(() => soXe.duLieu?.khu ?? [], [soXe.duLieu]);
  const viTri = useMemo(() => cacViTri(dsKhu), [dsKhu]);
  const cam = useCameraToanKhu(viTri.filter((v) => v.trang === 'xe-may').map((v) => v.id));
  const tatCa = useMemo(() => ghepHinh(viTri, hinh.nguon, cam.ds), [viTri, hinh.nguon, cam.ds]);
  const hien = trang === 'tat-ca' ? tatCa : tatCa.filter((o) => o.trang === trang);
  const choThem = Math.max(0, gio.getTime() - hinh.nhanLuc);
  const khuCua = (o: O) => dsKhu.find((k) => k.id === o.khuId);
  const canhBao = tatCa.map((o) => ({ o, lyDo: lyDoCanhBao(o, khuCua(o), choThem) })).filter((x) => x.lyDo);
  const dangMo = moId ? tatCa.find((o) => o.id === moId) ?? tatCa.find((o) => o.id.split('.')[0] === moId.split('.')[0]) : undefined;
  const chuaDinhVi = soDo.duLieu?.xeChuaDinhVi ?? [];
  const loi = hinh.loi ?? soXe.loi ?? soDo.loi;

  async function thoat() {
    try { await services.auth.dangXuat(); } catch { /* mất mạng: vẫn thoát trên máy này */ }
    dangXuat();
  }
  const TEN_TRANG: [Trang, string][] = [
    ['tat-ca', `Tất cả (${tatCa.length})`], ['xe-may', 'Xe máy'],
    ['o-to-1', tenTrangOTo(viTri, dsKhu, 'o-to-1')], ['o-to-2', tenTrangOTo(viTri, dsKhu, 'o-to-2')],
  ];

  return (
    <main className="gs">
      <header className="gs-dau">
        <h1>Giám sát toàn bãi</h1>
        <nav className="gs-trang" aria-label="Nhóm camera">
          {TEN_TRANG.map(([t, ten]) => <button key={t} type="button" aria-pressed={trang === t} onClick={() => { setTuChuyen(false); doiTrang(t); }}>{ten}</button>)}
          <button type="button" aria-pressed={tuChuyen} onClick={() => { if (!tuChuyen && trang === 'tat-ca') doiTrang('xe-may'); setTuChuyen(!tuChuyen); }}>Tự chuyển 10 giây</button>
        </nav>
        <span className="gs-so"><b>{soDo.duLieu?.xeTrongBai.length ?? '–'}</b> xe trong bãi</span>
        {chuaDinhVi.length > 0 && (
          <details className="gs-chua">
            <summary><b>{chuaDinhVi.length}</b> xe chưa rõ khu</summary>
            <DanhSachXe xe={chuaDinhVi} />
          </details>
        )}
        <span className="gs-gio">{gio.toLocaleTimeString('vi-VN')}</span>
        <button type="button" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { /* trình duyệt chặn */ })}>{toanManHinh ? 'Thu nhỏ' : 'Toàn màn hình ⛶'}</button>
        <Link to="/bao-ve/tai-khoan">{phien?.hoTen ?? 'Tài khoản'}</Link>
        <button type="button" onClick={() => void thoat()}>Đăng xuất</button>
      </header>

      {(loi || canhBao.length > 0) && (
        <div className="gs-bao" role="status">
          {loi && <span className="gs-loi">Không lấy được dữ liệu mới: {loi}</span>}
          {canhBao.map(({ o, lyDo }) => (
            <button key={o.id} type="button" onClick={() => setMoId(o.id)}><b>{o.ten}</b> {lyDo}</button>
          ))}
        </div>
      )}

      {soXe.duLieu ? <Luoi o={hien} khuCua={khuCua} choThem={choThem} mo={setMoId} /> : <p className="gs-cho">{loi ? '' : 'Đang tải danh sách camera…'}</p>}
      {dangMo && <PhongTo o={dangMo} khu={khuCua(dangMo)} cungKhu={tatCa.filter((x) => x.khuId === dangMo.khuId && x.id !== dangMo.id)} choThem={choThem}
        xe={(soDo.duLieu?.xeTrongBai ?? []).filter((x) => x.khuId === dangMo.khuId)} mo={setMoId} dong={() => setMoId(null)}
        chonCam={dangMo.trang === 'xe-may' ? <ChonCamera key={dangMo.id} o={dangMo} cam={cam} /> : null} />}
    </main>
  );
}

function Luoi({ o, khuCua, choThem, mo }: { o: O[]; khuCua: (o: O) => KhuCho | undefined; choThem: number; mo: (id: string) => void }) {
  const khung = useRef<HTMLDivElement>(null);
  const [co, setCo] = useState({ rong: 1280, cao: 640 });
  useEffect(() => {
    const el = khung.current!;
    const do_ = () => { const s = getComputedStyle(el); setCo({ rong: el.clientWidth - parseFloat(s.paddingLeft) * 2, cao: el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) }); };
    do_();
    const ro = new ResizeObserver(do_);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const l = tinhLuoi(o.length, co.rong, co.cao);
  return (
    <div ref={khung} className={`gs-luoi ${l.cuon ? 'cuon' : ''}`}
      style={{ gridTemplateColumns: `repeat(${l.cot}, minmax(0, 1fr))`, gridTemplateRows: l.cuon ? `repeat(${l.hang}, ${Math.round((co.rong / l.cot) * 9 / 16)}px)` : `repeat(${l.hang}, minmax(0, 1fr))` }}>
      {o.map((x) => <Khung key={x.id} o={x} khu={khuCua(x)} choThem={choThem} bam={() => mo(x.id)} />)}
    </div>
  );
}

const gioPhut = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const CHU: Record<'tat' | 'chua', string> = { tat: 'Đã tắt camera', chua: 'Chưa kết nối' };
const CHU_CAM = { ...CHU, chua: 'Bấm để chọn camera', 'dang-mo': 'Đang mở camera…', mat: 'Mất tín hiệu', song: null };

/** Một camera: hình, tên khu, số chỗ còn, ô vừa đổi trạng thái (khu ô tô). bam trống: khung lớn, không bấm được. */
function Khung({ o, khu, choThem, bam }: { o: O; khu: KhuCho | undefined; choThem: number; bam?: () => void }) {
  const th = tinHieu(o, choThem);
  const lyDo = lyDoCanhBao(o, khu, choThem);
  const n = o.nguon;
  const chu = o.trang === 'xe-may' ? CHU_CAM[o.cam?.tt ?? 'chua']
    : th === 'mat' ? `Mất tín hiệu từ ${gioPhut(Date.now() - n!.tuoiMs - choThem)}` : th === 'song' ? null : CHU[th];
  const dong = th === 'mat' ? (lyDo === 'Mất tín hiệu' ? null : lyDo) : lyDo ?? (th === 'song' ? n?.ketQua : null);
  const trong = (
    <>
      {n?.anh && <img src={n.anh} alt="" />}
      {o.cam?.video && <HinhTrucTiep nguon={o.cam.video} />}
      {chu && <span className="gs-chu">{chu}</span>}
      <span className="gs-tren"><b>{o.ten}</b>{khu && <span>Còn {khu.conLai}/{khu.sucChua}</span>}</span>
      {dong && <span className="gs-duoi">{dong}</span>}
    </>
  );
  const lop = `gs-o ${th} ${lyDo ? 'bao' : ''}`;
  return bam ? <button type="button" className={lop} onClick={bam} aria-label={`Phóng to ${o.ten}${lyDo ? `, ${lyDo}` : ''}`}>{trong}</button> : <div className={lop}>{trong}</div>;
}

/** Chiếu lại một luồng đang mở; cùng lúc ở khung nhỏ và khung lớn đều được. */
function HinhTrucTiep({ nguon }: { nguon: HTMLVideoElement }) {
  const the = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = the.current!;
    if (nguon.srcObject) v.srcObject = nguon.srcObject; else v.src = nguon.src;
    v.play().catch(() => { /* khung vừa đóng */ });
    return () => { v.srcObject = null; v.removeAttribute('src'); };
  }, [nguon]);
  return <video ref={the} muted loop playsInline />;
}

/** Chọn, tắt camera toàn khu của khu xe máy. Nằm trong khung phóng to để lưới không có nút. */
function ChonCamera({ o, cam }: { o: O; cam: ReturnType<typeof useCameraToanKhu> }) {
  const oFile = useRef<HTMLInputElement>(null);
  const bat = o.cam?.tt === 'song' || o.cam?.tt === 'dang-mo';
  const mo = (id: string) => cam.mo(o.id, new NguonWebcam(id || null, 'Camera đã chọn'));
  /** Camera dùng lần trước, không có thì camera chưa khu nào nhớ. */
  const goiY = () => cameraLanTruoc(`toan-khu.${o.id}`)
    ?? (cam.thietBi.find((t) => !Object.keys(cam.ds).some((id) => cameraLanTruoc(`toan-khu.${id}`) === t.id)) ?? cam.thietBi[0])?.id ?? '';
  return (
    <div className="gs-chon">
      <select value="" onChange={(e) => (e.target.value === '__file' ? oFile.current?.click() : mo(e.target.value))} aria-label={`Nguồn hình ${o.ten}`}>
        <option value="" disabled>Chọn camera của {o.ten} ▾</option>
        {cam.thietBi.filter((t) => t.id).map((t) => <option key={t.id} value={t.id}>{t.ten}</option>)}
        <option value="__file">File video…</option>
      </select>
      <input ref={oFile} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) cam.mo(o.id, new NguonFileVideo(f)); e.target.value = ''; }} />
      {bat ? <button type="button" onClick={() => cam.tat(o.id)}>Tắt camera</button> : <button type="button" onClick={() => mo(goiY())}>Mở camera</button>}
      {o.cam?.loi && <p className="gs-loi">{o.cam.loi}</p>}
    </div>
  );
}

function PhongTo({ o, khu, cungKhu, xe, choThem, mo, dong, chonCam }: {
  o: O; khu: KhuCho | undefined; cungKhu: O[]; xe: XeBaoVe[]; choThem: number; mo: (id: string) => void; dong: () => void; chonCam: ReactNode;
}) {
  const nut = useRef<HTMLButtonElement>(null);
  const dongMoi = useRef(dong);
  dongMoi.current = dong;
  useEffect(() => {
    const truoc = document.activeElement as HTMLElement | null;
    nut.current?.focus();
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') dongMoi.current(); };
    window.addEventListener('keydown', phim);
    return () => { window.removeEventListener('keydown', phim); truoc?.focus?.(); };
  }, []);
  return (
    <div className="gs-lon" role="dialog" aria-modal="true" aria-label={o.ten}>
      <Khung o={o} khu={khu} choThem={choThem} />
      <aside>
        <button ref={nut} type="button" onClick={dong}>Đóng (Esc)</button>
        {chonCam}
        {cungKhu.map((x) => <Khung key={x.id} o={x} khu={khu} choThem={choThem} bam={() => mo(x.id)} />)}
        {khu && <><h2>Xe trong khu ({xe.length})</h2>{xe.length ? <DanhSachXe xe={xe} /> : <p>Chưa có xe nào được ghi nhận.</p>}</>}
      </aside>
    </div>
  );
}

function DanhSachXe({ xe }: { xe: XeBaoVe[] }) {
  return <ul className="gs-xe">{xe.map((x) => <li key={x.luotGuiId}><code>{hienThiBienSo(x.bienSo)}</code> <span>{x.maO ? `Ô ${x.maO}` : x.tenChuXe}</span></li>)}</ul>;
}
