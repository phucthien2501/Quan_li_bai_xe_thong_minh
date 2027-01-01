import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { KhungO } from '@/modules/bai-xe/components/KhungO';
import { SO_LAN_THANH_O } from '@/modules/bai-xe/utils/tuTimO';
import type { OCamera, TrangThaiO, TuTimO } from '@/modules/bai-xe/models';
import { chupKhung, cameraDaNho, cameraLanTruoc, lietKeCamera, NguonFileAnh, NguonFileVideo, NguonWebcam, nhoCamera, nhoDaTat, type INguonHinh } from '@/modules/cong-ra-vao/camera/nguonHinh';
import { usePhatHinh } from '@/modules/cong-ra-vao/camera/usePhatHinh';
import { LOAI_O_TO } from '../soDoBai';
import './cameraOTuQuet.css';

/** Hai giây một ảnh, AI thấy trạng thái mới 3 lần liên tiếp mới đổi: ô đổi sau khoảng 6 giây. */
const CHU_KY_MS = 2_000;
const SO_LAN_DOI = 3;
const SO_DONG_VUA_DOI = 8;
const TEN: Record<TrangThaiO, string> = { TRONG: 'Trống', CO_XE: 'Có xe' };
const LOP: Record<TrangThaiO, string> = { TRONG: 'trong', CO_XE: 'co-xe' };

interface DongDoi { luc: Date; maO: string; trangThai: TrangThaiO }

/**
 * Trang của bảo vệ: camera góc cao của khu ô tô, tự quét. Khác camera khu xe máy: không đọc biển số, chỉ xem từng ô trống hay có xe.
 * Mỗi 2 giây chụp một khung. Ô chưa biết ở đâu thì máy chủ tự tìm: chỗ nào AI khoanh liên tục khoảng 10 giây thì thành một ô, kể cả ô trống (Admin vẽ tay được khi cần).
 * Ô đã biết chỗ thì cũng mô hình đó xem trống / có xe, máy chủ đổi trạng thái
 * khi kết quả giống nhau 3 lần liên tiếp. Số chỗ trống, sơ đồ khu và ô giữ cho xe vừa qua cổng đều cập nhật theo.
 * tram: nằm trong màn hình của tài khoản trực một khu (TramKhuPage): không tiêu đề, không chọn khu, tự mở lại camera đã chọn trên máy này.
 */
export function CameraOTuQuetPage({ tram = false }: { tram?: boolean }) {
  const { services } = useApp();
  const soXe = useTaiDuLieu(() => services.timXe.laySoXeKhu(), [], 5_000);
  const taiLaiSoXe = soXe.taiLai;

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const oFile = useRef<HTMLInputElement>(null);
  const [thietBi, setThietBi] = useState<{ id: string; ten: string }[]>([]);
  const [nguon, setNguon] = useState<INguonHinh | null>(null);
  const [tiLe, setTiLe] = useState(16 / 9);
  const [dangQuet, setDangQuet] = useState(false);
  const [khuId, setKhuId] = useState(0);
  const [dsO, setDsO] = useState<OCamera[] | null>(null);
  const [vuaDoi, setVuaDoi] = useState<DongDoi[]>([]);
  const [loi, setLoi] = useState<string | null>(null);
  const [tuTim, setTuTim] = useState<TuTimO | null>(null);
  const [msAi, setMsAi] = useState<number | null>(null);
  const dangGui = useRef(false);

  const dsKhu = useMemo(() => (soXe.duLieu?.khu ?? []).filter((k) => k.loaiXeId === LOAI_O_TO && k.dangDung !== false), [soXe.duLieu]);
  useEffect(() => { if (!khuId && dsKhu.length) setKhuId(dsKhu[0].id); }, [khuId, dsKhu]);
  const khu = dsKhu.find((k) => k.id === khuId);
  const soO = dsO?.length ?? 0;
  const soCoVung = dsO?.filter((o) => o.vung).length ?? 0;

  useEffect(() => { void lietKeCamera().then(setThietBi).catch(() => setThietBi([])); }, []);
  useEffect(() => {
    const id = tram && khuId ? cameraDaNho(`o.${khuId}`) : null;
    if (id) setNguon(new NguonWebcam(id, 'Camera đã chọn'));
  }, [tram, khuId]);
  const doiCuoi = vuaDoi[0];
  usePhatHinh(tram && khuId ? `khu-${khuId}` : null, video, !!nguon,
    doiCuoi ? `Ô ${doiCuoi.maO}: ${TEN[doiCuoi.trangThai].toLowerCase()}` : null);
  useEffect(() => { if (tram && khuId && dangQuet) nhoCamera(`o.${khuId}`, video.current); }, [tram, khuId, dangQuet]);

  useEffect(() => {
    if (!khuId) return;
    setDsO(null); setVuaDoi([]); setLoi(null); setMsAi(null); setTuTim(null);
    let conDung = true;
    services.baiXe.layVungO(khuId).then((d) => { if (conDung) setDsO(d); }).catch((e: Error) => { if (conDung) setLoi(e.message); });
    return () => { conDung = false; };
  }, [khuId, services]);

  useEffect(() => {
    const v = video.current;
    if (!nguon || !v) return;
    let huy = false;
    setLoi(null);
    nguon.mo(v)
      .then(() => { if (!huy) { setDangQuet(true); void lietKeCamera().then(setThietBi); } })
      .catch((e: Error) => { if (!huy) { setLoi(e.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera: bấm biểu tượng camera trên thanh địa chỉ để cho phép.' : e.message); setDangQuet(false); } });
    return () => { huy = true; nguon.dong(v); setDangQuet(false); };
  }, [nguon]);

  // Vòng quét: chỉ gửi khi lần trước đã xong
  useEffect(() => {
    if (!dangQuet || !khuId || !soO) return;
    let conDung = true; // đổi khu giữa chừng: bỏ kết quả của khu cũ
    const quet = async () => {
      const v = video.current, c = canvas.current;
      if (dangGui.current || !v || !c || v.paused) return;
      dangGui.current = true;
      try {
        const anh = await chupKhung(v, c);
        if (!anh || !conDung) return;
        const bd = performance.now();
        const kq = await services.baiXe.nhanDienO(khuId, anh, true, true);
        if (!conDung) return;
        setMsAi(Math.round(performance.now() - bd));
        setLoi(null);
        setDsO(kq.o); setTuTim(kq.tuTim ?? null);
        const doi = kq.o.filter((o) => o.daCapNhat);
        if (doi.length) {
          const luc = new Date();
          setVuaDoi((ds) => [...doi.map((o) => ({ luc, maO: o.maO, trangThai: o.trangThai })), ...ds].slice(0, SO_DONG_VUA_DOI));
          void taiLaiSoXe();
        }
      } catch (e) { if (conDung) setLoi((e as Error).message); }
      finally { dangGui.current = false; }
    };
    void quet();
    const t = setInterval(() => void quet(), CHU_KY_MS);
    return () => { conDung = false; clearInterval(t); };
  }, [dangQuet, khuId, soO, services, taiLaiSoXe]);

  function chonNguon(gt: string) {
    if (gt === '__file') { oFile.current?.click(); return; }
    const tb = thietBi.find((c) => c.id === gt);
    setNguon(new NguonWebcam(tb?.id || null, tb?.ten ?? 'Camera mặc định'));
  }

  /** Ngắt hẳn camera (đèn camera tắt). Trạng thái các ô giữ như lần quét cuối. */
  function tatCamera() {
    setNguon(null); setDangQuet(false); setLoi(null); setMsAi(null); setTuTim(null);
    if (tram) nhoDaTat(`o.${khuId}`);
  }

  const nhan = (o: OCamera) => o.soLanThay ? `${o.maO} ${o.soLanThay}/${SO_LAN_DOI}` : o.doTinCay != null ? `${o.maO} ${Math.round(o.doTinCay * 100)}%` : o.maO;

  return (
    <div className="mc">
      <div className="mc-dau">
        {!tram && <h1>Camera ô đỗ ô tô</h1>}
        {!tram && <select className="mc-chon" value={khuId} onChange={(e) => setKhuId(Number(e.target.value))} aria-label="Chọn khu">
          {dsKhu.map((k) => <option key={k.id} value={k.id}>{k.ten}</option>)}
        </select>}
        <span className="mc-chip"><span className={`mc-cham ${dangQuet ? 'bat' : ''}`} />{nguon ? nguon.ten : 'Camera đang tắt'}</span>
        <select className="mc-chon" value="" onChange={(e) => chonNguon(e.target.value)} aria-label="Chọn nguồn hình">
          <option value="" disabled>Nguồn ▾</option>
          {thietBi.length === 0 && <option value="__mac-dinh">Camera mặc định</option>}
          {thietBi.map((c) => <option key={c.id} value={c.id}>{c.ten}</option>)}
          <option value="__file">File video hoặc ảnh…</option>
        </select>
        <input ref={oFile} type="file" accept="video/*,image/jpeg,image/png" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setNguon(f.type.startsWith('image/') ? new NguonFileAnh(f) : new NguonFileVideo(f)); e.target.value = ''; }} />
        <button className="mc-chip" disabled={!nguon} onClick={() => setDangQuet((q) => !q)}>{dangQuet ? 'Tạm dừng quét' : 'Quét tiếp'}</button>
        {nguon && <button className="mc-chip" onClick={tatCamera}>Tắt camera</button>}
      </div>

      {soXe.loi && <ThongBao loai="loi">{soXe.loi}</ThongBao>}
      {soXe.duLieu && dsKhu.length === 0 && <ThongBao loai="canh-bao">Chưa có khu ô tô nào đang dùng.</ThongBao>}
      {!!tuTim?.soXeNgoaiO && (
        <ThongBao loai="canh-bao">Thấy {tuTim.soXeNgoaiO} xe đỗ ngoài {soO} ô của {khu?.ten ?? 'khu'}. Camera có thể đang nhìn sang khu khác, bị xê dịch, hoặc số chỗ khai thiếu. Báo Admin kiểm tra ở trang Camera ô đỗ.</ThongBao>
      )}
      {dsO && soO > 0 && soCoVung < soO && (
        <ThongBao loai="tin">{dangQuet ? 'Đang tự tìm ô' : 'Mở camera để tự tìm ô'}: đã biết chỗ {soCoVung}/{soO} ô. Chỗ nào AI thấy liên tục khoảng 10 giây thì được nhớ; ô AI chưa thấy vẫn tính là trống.</ThongBao>
      )}

      <div className="mc-khung">
        <section>
          <div className="mc-cam" style={{ aspectRatio: String(tiLe) }}>
            <video ref={video} playsInline onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setTiLe(v.videoWidth / v.videoHeight); }} />
            {!nguon && (
              <div className="mc-trong">
                <p>Camera góc cao của {khu?.ten ?? 'khu'} đang tắt: số chỗ trống không tự cập nhật</p>
                <div className="hang-nut">
                  <button className="nut" onClick={() => chonNguon((tram && cameraLanTruoc(`o.${khuId}`)) || (thietBi[0]?.id ?? ''))}>Mở camera</button>
                  <button className="nut nut-phu" onClick={() => oFile.current?.click()}>Chọn video hoặc ảnh</button>
                </div>
              </div>
            )}
            {nguon && dsO?.map((o) => o.vung && (
              <KhungO key={o.oId} vung={o.vung} coXe={o.trangThai === 'CO_XE'} cho={!!o.soLanThay} nho={soCoVung > 20}>{nhan(o)}</KhungO>
            ))}
            {nguon && tuTim?.dangTheoDoi.map((x, i) => (
              <KhungO key={`t${i}`} vung={x.vung} cho nho>{x.lan}/{SO_LAN_THANH_O}</KhungO>
            ))}
          </div>
          <canvas ref={canvas} hidden />
          <div className="co-chu-thich">
            <span><i className="co-mau trong" /> Trống</span>
            <span><i className="co-mau co-xe" /> Có xe</span>
            <span>Khung vàng: đang chờ chắc chắn (1/3 ô đổi trạng thái, 1/5 chỗ mới thấy)</span>
            {msAi != null && <span className="mo">AI {msAi} ms mỗi ảnh</span>}
          </div>
          {loi && <p className="chu-loi mc-bao-loi">{loi}</p>}
        </section>

        <aside className="mc-ben">
          {khu && (
            <div className="mc-dem">
              <div><b>{khu.conLai}</b><span>Còn nhận xe</span></div>
              <div><b>{khu.soXe}</b><span>Có xe</span></div>
              <div><b>{khu.soGiu}</b><span>Đang giữ cho xe tới</span></div>
            </div>
          )}
          <div className="the">
            <h3>Các ô của {khu?.ten ?? 'khu'}</h3>
            <div className="cq-luoi">
              {dsO?.map((o) => (
                <div key={o.oId} className={`cq-o ${LOP[o.trangThai]} ${o.vung ? '' : 'chua'}`}><b>{o.maO}</b>{TEN[o.trangThai]}</div>
              ))}
            </div>
            {dsO?.length === 0 && <p className="mo">Khu này chưa có ô nào.</p>}
          </div>
          <div className="the">
            <h3>Vừa đổi</h3>
            {vuaDoi.length === 0 && <p className="mo">Chưa ô nào đổi trạng thái.</p>}
            {vuaDoi.map((d, i) => (
              <div key={i} className="mc-dong">
                <span className="mo">{d.luc.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                <code>{d.maO}</code>
                <span className={`nhan ${d.trangThai === 'CO_XE' ? 'nhan-loi' : 'nhan-ok'}`}>{TEN[d.trangThai]}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
