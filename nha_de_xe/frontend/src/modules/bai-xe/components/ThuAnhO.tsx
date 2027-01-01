import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useApp } from '@/app/AppContext';
import { ThongBao } from '@/shared/ui/ui';
import { chupKhung } from '@/modules/cong-ra-vao/camera/nguonHinh';
import type { KetQuaThuO, VungO } from '../models';
import { gopLanQuet, SO_LAN_DOI } from '../utils/onDinhKetQua';
import { gopOThay, locOMoi, SO_LAN_THANH_O, type OTheoDoi } from '../utils/tuTimO';
import { oTaiDiem } from '../utils/veVung';
import { KhungO } from './KhungO';

interface Khung { id: number; vung: VungO; kq: KetQuaThuO; /** Người dùng thấy AI đoán sai ô này. */ sai: boolean; /** Video: đã thấy trạng thái ngược lại mấy lần liên tiếp. */ soLan: number }
interface DongDoi { giay: number; so: number; coXe: boolean }
const SO_KHUNG_TOI_DA = 200;
/** Giống camera thật của khu ô tô: 2 giây một ảnh. */
const CHU_KY_MS = 2_000;
const phutGiay = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Thu ảnh về cạnh dài 1920 (camera thật cũng chỉ cỡ này), xoay đúng chiều ảnh điện thoại, để gửi nhanh và không vượt giới hạn máy chủ. */
async function thuAnh(f: File): Promise<File> {
  const a = await createImageBitmap(f).catch(() => { throw new Error('Không đọc được ảnh này. Hãy dùng ảnh JPEG hoặc PNG.'); });
  const tiLe = Math.min(1, 1920 / Math.max(a.width, a.height));
  const c = document.createElement('canvas');
  c.width = Math.round(a.width * tiLe); c.height = Math.round(a.height * tiLe);
  c.getContext('2d')!.drawImage(a, 0, 0, c.width, c.height);
  a.close();
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
  if (!b) throw new Error('Không đọc được ảnh này. Hãy dùng ảnh JPEG hoặc PNG.');
  return new File([b], 'thu.jpg', { type: 'image/jpeg' });
}

/**
 * Thử mô hình ô đỗ trên ảnh hoặc video bất kỳ (chụp từ trên cao, góc nghiêng). Không gắn với khu, không lưu ảnh, không đổi số chỗ thật.
 * Ảnh: khoanh ngay mọi ô trống và ô có xe. Video: chạy đúng như camera thật của khu (nhớ chỗ từng ô sau 5 lần thấy, đổi trạng thái sau 3 lần),
 * video không tải lên máy chủ, chỉ gửi từng khung hình.
 */
export function ThuAnhO() {
  const { services } = useApp();
  const oFile = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  /** Đang thử bằng video: mỗi lần quét chụp khung hình đang chiếu. */
  const [laVideo, setLaVideo] = useState(false);
  const [dangChay, setDangChay] = useState(false);
  const [giay, setGiay] = useState(0);
  const [dai, setDai] = useState(0);
  const [khung, setKhung] = useState<Khung[]>([]);
  /** Chỗ thấy trong video nhưng chưa đủ số lần để thành ô. */
  const [dangXem, setDangXem] = useState<OTheoDoi[]>([]);
  const [vuaDoi, setVuaDoi] = useState<DongDoi[]>([]);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dangQuet = useRef(false);
  const soId = useRef(0);
  const lanAnh = useRef(0); // đổi ảnh: bỏ câu trả lời của ảnh cũ

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function chonFile(f: File | undefined) {
    if (!f) return;
    const lan = ++lanAnh.current;
    const moi = (tep: File, v: boolean) => { setUrl(URL.createObjectURL(tep)); setLaVideo(v); setKhung([]); setDangXem([]); setVuaDoi([]); setDangChay(false); setGiay(0); setDai(0); };
    dangQuet.current = false; setDang(false); setLoi(null);
    if (f.type.startsWith('video/')) { moi(f, true); return; }
    try {
      const a = await thuAnh(f);
      if (lan !== lanAnh.current) return;
      moi(a, false); setDang(true);
      const ds = await services.baiXe.timO(a);
      if (lan !== lanAnh.current) return;
      setKhung(ds.map(({ vung, coXe, doTinCay }) => ({ id: ++soId.current, vung, kq: { coXe, doTinCay }, sai: false, soLan: 0 })));
      if (!ds.length) setLoi('Không tìm thấy ô đỗ nào. Thử ảnh gốc rõ hơn, chụp từ trên cao và thấy vạch ô.');
    } catch (e) { if (lan === lanAnh.current) setLoi((e as Error).message); }
    finally { if (lan === lanAnh.current) setDang(false); }
  }

  /** Quét khung hình đang chiếu, giống một lần quét của camera thật. */
  async function quet() {
    const v = video.current;
    if (!v || !canvas.current || dangQuet.current) return;
    dangQuet.current = true;
    const lan = lanAnh.current, luc = v.currentTime;
    try {
      const hinh = await chupKhung(v, canvas.current);
      if (!hinh) return;
      const thay = await services.baiXe.timO(hinh);
      const kq = khung.length ? await services.baiXe.thuNhanDienO(hinh, khung.map((k) => k.vung)) : [];
      if (lan !== lanAnh.current) return;
      const gop = new Map(khung.map((k, i) => [k.id, gopLanQuet(k, kq[i])]));
      const doi = khung.flatMap((k, i): DongDoi[] => { const g = gop.get(k.id)!; return g.doi ? [{ giay: luc, so: i + 1, coXe: !!g.kq?.coXe }] : []; });
      const { dangXem: xem, oMoi } = gopOThay(dangXemRef.current, locOMoi(thay, khung.map((k) => k.vung)));
      setDangXem(xem);
      setKhung((ks) => [
        ...ks.map((k) => { const g = gop.get(k.id); return g ? { ...k, kq: g.kq ?? k.kq, soLan: g.soLan, sai: k.sai && !g.doi } : k; }),
        ...oMoi.map((o): Khung => ({ id: ++soId.current, vung: o.vung, kq: { coXe: o.coXe, doTinCay: null }, sai: false, soLan: 0 })),
      ].slice(0, SO_KHUNG_TOI_DA));
      if (doi.length) setVuaDoi((ds) => [...doi, ...ds].slice(0, 30));
      setLoi(null);
    } catch (e) { if (lan === lanAnh.current) setLoi((e as Error).message); }
    finally { if (lan === lanAnh.current) dangQuet.current = false; }
  }
  const dangXemRef = useRef(dangXem);
  dangXemRef.current = dangXem;
  const quetMoi = useRef(quet);
  quetMoi.current = quet;
  useEffect(() => {
    if (!laVideo || !dangChay) return;
    void quetMoi.current();
    const t = setInterval(() => void quetMoi.current(), CHU_KY_MS);
    return () => clearInterval(t);
  }, [laVideo, dangChay]);

  /** Bấm vào ô: đánh dấu AI sai / đúng. */
  function danhDau(e: MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const id = oTaiDiem({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, new Map(khung.map((k) => [k.id, k.vung])));
    if (id != null) setKhung((ks) => ks.map((k) => (k.id === id ? { ...k, sai: !k.sai } : k)));
  }

  const soTrong = khung.filter((k) => !k.kq.coXe).length, soSai = khung.filter((k) => k.sai).length;
  /** Nhiều ô: nhãn ngắn để không che hình, màu khung đã cho biết trống hay có xe. */
  const nhanNgan = khung.length > 20;

  return (
    <div className="co-luoi">
      <section className="the co-anh-the">
        <div className="hang-nut co-thanh">
          <button type="button" className="nut" onClick={() => oFile.current?.click()}>{url ? 'Chọn ảnh / video khác' : 'Tải ảnh hoặc video'}</button>
          <input ref={oFile} type="file" accept="image/jpeg,image/png,image/webp,video/*" hidden aria-label="Ảnh hoặc video bãi ô tô để thử"
            onChange={(e) => { void chonFile(e.target.files?.[0]); e.target.value = ''; }} />
          {dang && <span className="mo">AI đang xem…</span>}
        </div>
        {loi && <ThongBao loai="loi">{loi}</ThongBao>}
        {url && laVideo && khung.length === 0 && <p className="mo">Bấm Phát và quét: chỗ nào AI thấy liên tục khoảng 10 giây thì được nhớ thành một ô.</p>}

        {url ? (
          <div className="co-khung-anh" onClick={danhDau} style={{ cursor: khung.length ? 'pointer' : 'default', userSelect: 'none' }}>
            {laVideo
              ? <video ref={video} key={url} src={url} muted playsInline preload="auto" aria-label="Video bãi ô tô đang thử"
                  onLoadedMetadata={(e) => setDai(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
                  onTimeUpdate={(e) => setGiay(e.currentTarget.currentTime)}
                  onPlay={() => setDangChay(true)} onPause={() => setDangChay(false)} onEnded={() => setDangChay(false)}
                  onError={() => setLoi('Trình duyệt không mở được video này. Hãy đổi sang MP4 (H.264); iPhone: Cài đặt → Camera → Định dạng → Tương thích nhất.')} />
              : <img src={url} alt="Ảnh bãi ô tô đang thử" draggable={false} />}
            {khung.map((k, i) => (
              <KhungO key={k.id} vung={k.vung} coXe={k.kq.coXe} sai={k.sai} nho={nhanNgan}>
                {k.soLan ? `${k.soLan}/${SO_LAN_DOI}` : laVideo ? i + 1 : `${nhanNgan ? '' : k.kq.coXe ? 'Xe ' : 'Trống '}${Math.round((k.kq.doTinCay ?? 1) * 100)}%`}{k.sai && ' SAI'}
              </KhungO>
            ))}
            {dangXem.map((x, i) => <KhungO key={`t${i}`} vung={x.vung} cho nho>{x.lan}/{SO_LAN_THANH_O}</KhungO>)}
          </div>
        ) : (
          <div className="co-trong-anh">
            <p>Ảnh hoặc video bãi ô tô bất kỳ: chụp từ trên cao, góc nghiêng, thấy rõ từng ô.</p>
            <p className="mo">Chỉ để thử: không lưu ảnh hay video, không đổi số chỗ trống của bãi.</p>
          </div>
        )}
        {url && laVideo && (
          <div className="hang-nut co-thanh co-phat">
            <button type="button" className="nut nut-nho" onClick={() => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => { /* lỗi mở video đã báo ở onError */ }); else v.pause(); }}>{dangChay ? 'Dừng' : 'Phát và quét'}</button>
            <input type="range" min={0} max={dai || 0} step={0.1} value={Math.min(giay, dai)} disabled={!dai} aria-label="Tua video"
              onChange={(e) => { const g = Number(e.target.value); setGiay(g); if (video.current) video.current.currentTime = g; }} />
            <span className="mo">{phutGiay(giay)} / {phutGiay(dai)}</span>
          </div>
        )}
        <canvas ref={canvas} hidden />
      </section>

      <aside className="co-ben">
        {khung.length > 0 && (
          <div className="the">
            <h3>Kết quả</h3>
            <p><span className="nhan nhan-ok">Trống: {soTrong}</span> <span className="nhan nhan-loi">Có xe: {khung.length - soTrong}</span></p>
            <p>{soSai ? <>Bạn đánh dấu sai {soSai}, AI đúng <b>{khung.length - soSai}/{khung.length}</b> ô.</> : 'Thấy ô nào AI sai thì bấm vào khung đó để đếm.'}</p>
          </div>
        )}
        {laVideo && khung.length > 0 && (
          <div className="the">
            <h3>Ô vừa đổi</h3>
            {vuaDoi.length === 0 && <p className="mo">Chưa ô nào đổi.</p>}
            {vuaDoi.map((d, i) => (
              <div key={i} className="mc-dong"><span className="mo">{phutGiay(d.giay)}</span><code>Ô {d.so}</code>
                <span className={`nhan ${d.coXe ? 'nhan-loi' : 'nhan-ok'}`}>{d.coXe ? 'Có xe' : 'Trống'}</span></div>
            ))}
          </div>
        )}
        <div className="the co-huong-dan">
          <h3>Cách thử</h3>
          <ol>
            <li><b>Ảnh:</b> tải lên là AI tự khoanh. <b className="co-chu-trong">Xanh</b> là ô trống, <b className="chu-loi">đỏ</b> là ô có xe. Dùng ảnh gốc, không dùng ảnh chụp màn hình.</li>
            <li><b>Video:</b> máy quay phải đứng yên. Bấm <b>Phát và quét</b>: chạy đúng như camera thật, khoảng 10 giây đầu để nhớ chỗ từng ô (khung vàng), sau đó ô đổi màu khi AI thấy khác 3 lần liên tiếp (khoảng 6 giây).</li>
            <li>Bấm vào khung AI đoán sai để đếm tỉ lệ đúng.</li>
          </ol>
        </div>
      </aside>
    </div>
  );
}
