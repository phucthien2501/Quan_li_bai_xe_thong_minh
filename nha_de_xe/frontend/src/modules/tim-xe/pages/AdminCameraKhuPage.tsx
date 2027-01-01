import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { hienThiBienSo } from '@/shared/utils/format';
import { NguonFileVideo } from '@/modules/cong-ra-vao/camera/nguonHinh';
import { gioPhut, KhungKetQua, LOP, useQuetCameraKhu, type Huong } from '../components/quetCameraKhu';
import { TEN_MUC } from '../models';

/**
 * Trang của bảo vệ trực toàn bãi: camera khu xe máy, chọn khu và hướng (bảo vệ trực một khu dùng TramKhuPage), cùng cách làm với camera cổng vào / cổng ra.
 * Mỗi khu có 2 camera: một camera soi hướng VÀO khu, một camera soi hướng RA khỏi khu.
 * Tự chụp khung hình mỗi giây, AI (Model A + PaddleOCR) đọc biển, khớp với xe đang gửi trong bãi rồi ghi vào database:
 * camera hướng vào → "xe X vào khu A" (số xe khu A +1), camera hướng ra → "xe X ra khỏi khu A" (số xe khu A −1).
 * Số xe từng khu hiện ngay ở trang Quản lý bãi và Sơ đồ chỗ trống.
 */
/** Trang của tài khoản bảo vệ: lấy cấu hình bản rút gọn (chỉ khu + camera) vì không có quyền đọc cấu hình của Admin. */
export function AdminCameraKhuPage() {
  const { services } = useApp();
  const ch = useTaiDuLieu(() => services.baiXe.layCauHinhBaoVe());
  const soXe = useTaiDuLieu(() => services.timXe.laySoXeKhu(), [], 5_000);
  const taiLaiSoXe = soXe.taiLai;

  const [khuId, setKhuId] = useState(0);
  const [huong, setHuong] = useState<Huong>('vao');
  const [goTay, setGoTay] = useState('');
  const [gio, setGio] = useState(new Date());
  // Khu có camera khu đang bật (hướng vào / hướng ra / kiểu cũ hai hướng). Khu ô tô dùng camera góc cao nên camera đọc biển đã tắt (V030)
  const cameraKhu = useMemo(() => ch.duLieu?.camera.filter((c) => c.dangBat && (c.vaiTro === 'KHU_VAO' || c.vaiTro === 'KHU_RA' || c.vaiTro === 'LOI_VAO_KHU')) ?? [], [ch.duLieu]);
  // Chỉ khu đang dùng (khu tạm tắt không hiện; bật lại ở Quản lý bãi)
  const dsKhu = useMemo(() => (ch.duLieu?.khu ?? []).filter((k) => k.dangDung && cameraKhu.some((c) => c.khuId === k.id)), [ch.duLieu, cameraKhu]);
  useEffect(() => { if (!khuId && dsKhu.length) setKhuId(dsKhu[0].id); }, [khuId, dsKhu]);
  const cam = cameraKhu.find((c) => c.khuId === khuId && c.vaiTro === (huong === 'vao' ? 'KHU_VAO' : 'KHU_RA'))
    ?? cameraKhu.find((c) => c.khuId === khuId && c.vaiTro === 'LOI_VAO_KHU');
  const khuSo = soXe.duLieu?.khu.find((k) => k.id === khuId);
  const tenKhu = dsKhu.find((k) => k.id === khuId)?.ten ?? '';

  const { video, canvas, oFile, thietBi, nguon, setNguon, tiLe, setTiLe, dangQuet, setDangQuet, hien, setHien, vuaQuet, dem, loi, msAi, chonNguon, guiTay: gui } =
    useQuetCameraKhu(cam, taiLaiSoXe);

  useEffect(() => { const t = setInterval(() => setGio(new Date()), 1000); return () => clearInterval(t); }, []);

  async function guiTay(bienSo: string) { if (await gui(bienSo)) setGoTay(''); }

  const kb = hien?.kq.khungBien;
  return (
    <div className="mc">
      <div className="mc-dau">
        <h1>Camera khu xe máy</h1>
        <select className="mc-chon" value={khuId} onChange={(e) => setKhuId(Number(e.target.value))} aria-label="Chọn khu">
          {dsKhu.map((k) => <option key={k.id} value={k.id}>{k.ten}</option>)}
        </select>
        <div className="mc-huong" role="group" aria-label="Hướng camera">
          <button className={huong === 'vao' ? 'chon' : ''} onClick={() => setHuong('vao')}>⇥ Hướng vào khu</button>
          <button className={huong === 'ra' ? 'chon' : ''} onClick={() => setHuong('ra')}>⇤ Hướng ra khỏi khu</button>
        </div>
        <span className="mc-chip"><span className={`mc-cham ${dangQuet ? 'bat' : ''}`} />{nguon ? nguon.ten : 'Chưa chọn nguồn'}</span>
        <select className="mc-chon" value="" onChange={(e) => chonNguon(e.target.value)} aria-label="Chọn nguồn hình">
          <option value="" disabled>Nguồn ▾</option>
          {thietBi.length === 0 && <option value="">Camera mặc định</option>}
          {thietBi.map((c) => <option key={c.id} value={c.id}>{c.ten}</option>)}
          <option value="__file">File video…</option>
        </select>
        <input ref={oFile} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setNguon(new NguonFileVideo(f)); e.target.value = ''; }} />
        <button className="mc-chip" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>Toàn màn hình ⛶</button>
      </div>

      {ch.loi && <ThongBao loai="loi">{ch.loi}</ThongBao>}
      {ch.duLieu && dsKhu.length === 0 && <ThongBao loai="canh-bao">Chưa có camera khu nào. Báo Admin thêm camera "hướng vào" và "hướng ra" cho từng khu ở trang Quản lý bãi → Camera.</ThongBao>}
      {ch.duLieu && dsKhu.length > 0 && !cam && (
        <ThongBao loai="canh-bao">{tenKhu} chưa có camera {huong === 'vao' ? 'hướng vào' : 'hướng ra'}. Báo Admin thêm ở trang Quản lý bãi → Camera.</ThongBao>
      )}

      <div className="mc-khung">
        <section>
          <div className="mc-cam" style={{ aspectRatio: String(tiLe) }}>
            <video ref={video} playsInline onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setTiLe(v.videoWidth / v.videoHeight); }} />
            {!nguon && (
              <div className="mc-trong">
                <p>Chọn nguồn hình để camera {huong === 'vao' ? 'hướng vào' : 'hướng ra'} {tenKhu} bắt đầu quét</p>
                <div className="hang-nut">
                  <button className="nut" onClick={() => chonNguon(thietBi[0]?.id ?? '')}>Mở camera</button>
                  <button className="nut nut-phu" onClick={() => oFile.current?.click()}>Chọn file video</button>
                </div>
              </div>
            )}
            {kb && hien && (
              <div className={`mc-hop mc-${LOP[hien.loai]}`} style={{ left: `${kb.x * 100}%`, top: `${kb.y * 100}%`, width: `${kb.rong * 100}%`, height: `${kb.cao * 100}%` }}>
                <span>{hienThiBienSo(hien.kq.bienSo ?? '?')}{hien.kq.doTinCay != null && ` · ${Math.round(hien.kq.doTinCay * 100)}%`}</span>
              </div>
            )}
            {nguon && (
              <div className="mc-tren">
                <span className="mc-nhan"><span className={`mc-rec ${dangQuet ? '' : 'dung'}`} />{dangQuet ? 'ĐANG QUÉT' : 'TẠM DỪNG'} · {cam?.ten ?? '—'} · {gio.toLocaleTimeString('vi-VN')}</span>
                <span className="mc-nhan">Model A + PaddleOCR{msAi != null && ` · ${msAi} ms`}</span>
              </div>
            )}
          </div>
          <canvas ref={canvas} hidden />
          <form className="mc-duoi" onSubmit={(e) => { e.preventDefault(); void guiTay(goTay); }}>
            <input value={goTay} onChange={(e) => setGoTay(e.target.value)} placeholder="Gõ tay biển số nếu AI không đọc được, VD: 29B1-123.45" />
            <button className="nut" disabled={!goTay.trim() || !cam}>{huong === 'vao' ? 'Ghi vào khu' : 'Ghi ra khỏi khu'}</button>
            <button type="button" className="nut nut-phu" disabled={!nguon} onClick={() => setDangQuet((q) => !q)}>{dangQuet ? 'Tạm dừng quét' : 'Quét tiếp'}</button>
          </form>
          {loi && <p className="chu-loi mc-bao-loi">{loi}</p>}
        </section>

        <aside className="mc-ben">
          {hien ? <KhungKetQua kq={hien.kq} loai={hien.loai} chon={guiTay} boQua={() => { setHien(null); setDangQuet(!!nguon); }} />
            : <div className="mc-kq mc-cho-xe"><div className="mc-tt">Đang chờ xe</div>
                <p className="mo">Nhận diện biển xong sẽ {huong === 'vao' ? 'cộng 1' : 'trừ 1'} số xe của {tenKhu}.</p></div>}
          {khuSo && (
            <div className={`the khu-cho muc-${khuSo.muc}`}>
              <div className="khu-cho-dau"><strong>{khuSo.ten}</strong><span className={`nhan nhan-muc-${khuSo.muc}`}>{TEN_MUC[khuSo.muc]}</span></div>
              <div className="khu-cho-so"><span className="lon">{khuSo.soXe}</span> <span className="mo">xe đang trong khu · sức chứa {khuSo.sucChua} · còn {khuSo.conLai} chỗ</span></div>
              <div className="thanh"><div className="thanh-day" style={{ width: `${Math.min(100, khuSo.sucChua ? ((khuSo.soXe + khuSo.soGiu) / khuSo.sucChua) * 100 : 100)}%` }} /></div>
            </div>
          )}
          <div className="mc-dem">
            <div><b>{dem.vao}</b><span>Đã ghi vào khu</span></div>
            <div><b>{dem.ra}</b><span>Đã ghi ra khu</span></div>
          </div>
          <div className="the">
            <h3>Vừa quét</h3>
            {vuaQuet.length === 0 && <p className="mo">Chưa có xe nào.</p>}
            {vuaQuet.map((d, i) => (
              <div key={i} className="mc-dong">
                <span className="mo">{gioPhut(d.luc)}</span>
                <code>{hienThiBienSo(d.bienSo)}</code>
                <span className={`mc-tag mc-${LOP[d.loai]}`}>{d.nhan}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
