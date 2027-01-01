import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { KhungTram } from '@/app/KhungTram';
import { DangTai, ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { hienThiBienSo } from '@/shared/utils/format';
import type { CameraBai } from '@/modules/bai-xe/models';
import { cameraDaNho, cameraLanTruoc, NguonFileVideo, NguonWebcam, nhoCamera, nhoDaTat } from '@/modules/cong-ra-vao/camera/nguonHinh';
import { gioPhut, KhungKetQua, LOP, useQuetCameraKhu } from '../components/quetCameraKhu';
import { TEN_MUC } from '../models';
import { LOAI_O_TO } from '../soDoBai';
import { CameraOTuQuetPage } from './CameraOTuQuetPage';
import './tramKhu.css';

/** Thứ tự khung trên màn hình: vào bên trái, ra bên phải. Khu kiểu cũ có một camera dùng chung hai hướng thì chỉ một khung. */
const THU_TU: Record<string, number> = { KHU_VAO: 0, KHU_RA: 1, LOI_VAO_KHU: 2 };
const TEN_HUONG: Record<string, string> = { KHU_VAO: 'Xe vào', KHU_RA: 'Xe ra', LOI_VAO_KHU: 'Vào và ra' };

/**
 * Màn hình duy nhất của tài khoản bảo vệ trực một khu: chỉ camera của khu đó, không menu, không chọn khu.
 * Máy chủ cũng chỉ trả dữ liệu và nhận ảnh của khu này (ChanNgoaiKhuTruc), nên sửa đường dẫn không xem được khu khác.
 */
export function TramKhuPage() {
  const { services, phien } = useApp();
  const soXe = useTaiDuLieu(() => services.timXe.laySoXeKhu(), [], 5_000);
  const khu = soXe.duLieu?.khu.find((k) => k.id === phien?.khuTrucId);

  return (
    <KhungTram ten={khu?.ten} them={khu && <>
      <span className={`nhan nhan-muc-${khu.muc}`}>{TEN_MUC[khu.muc]}</span>
      <span className="tram-cho">Còn <b>{khu.conLai}</b> / {khu.sucChua} chỗ</span>
    </>}>
      {soXe.loi && <ThongBao loai="loi">{soXe.loi}</ThongBao>}
      {!soXe.duLieu && soXe.dangTai && <DangTai />}
      {soXe.duLieu && !khu && <ThongBao loai="canh-bao">Bãi không còn khu mà tài khoản này trực. Báo Admin tạo tài khoản cho khu khác.</ThongBao>}
      {khu?.dangDung === false && <ThongBao loai="canh-bao">{khu.ten} đang tạm tắt nên camera không quét. Admin bật lại ở trang Quản lý bãi.</ThongBao>}
      {khu && khu.dangDung !== false && (khu.loaiXeId === LOAI_O_TO ? <CameraOTuQuetPage tram /> : <CameraXeMay tenKhu={khu.ten} khiGhi={soXe.taiLai} />)}
    </KhungTram>
  );
}

function CameraXeMay({ tenKhu, khiGhi }: { tenKhu: string; khiGhi: () => unknown }) {
  const { services } = useApp();
  const ch = useTaiDuLieu(() => services.baiXe.layCauHinhBaoVe());
  const cam = useMemo(() => (ch.duLieu?.camera ?? []).filter((c) => c.dangBat && c.vaiTro in THU_TU)
    .sort((a, b) => THU_TU[a.vaiTro] - THU_TU[b.vaiTro] || a.id - b.id), [ch.duLieu]);
  if (ch.loi) return <ThongBao loai="loi">{ch.loi}</ThongBao>;
  if (!ch.duLieu) return <DangTai />;
  if (cam.length === 0) return <ThongBao loai="canh-bao">{tenKhu} chưa có camera đọc biển nào đang bật. Báo Admin thêm camera "hướng vào" và "hướng ra" ở Quản lý bãi → Camera.</ThongBao>;
  return <div className="tram-luoi">{cam.map((c, i) => <KhungCamera key={c.id} cam={c} thuTu={i} khiGhi={khiGhi} />)}</div>;
}

/** Một camera của khu: hình, kết quả vừa đọc, biển chờ chọn. Các khung quét độc lập, cùng lúc. */
function KhungCamera({ cam, thuTu, khiGhi }: { cam: CameraBai; thuTu: number; khiGhi: () => unknown }) {
  const taiLai = useCallback(() => khiGhi(), [khiGhi]);
  const q = useQuetCameraKhu(cam, taiLai, true);
  const { setNguon } = q;
  const [goTay, setGoTay] = useState('');
  const viTri = `khu.${cam.id}`;
  useEffect(() => { const id = cameraDaNho(viTri); if (id) setNguon(new NguonWebcam(id, 'Camera đã chọn')); }, [viTri, setNguon]);
  useEffect(() => { if (q.dangQuet) nhoCamera(viTri, q.video.current); }, [q.dangQuet, q.video, viTri]);

  const kb = q.hien?.kq.khungBien;
  const ra = cam.vaiTro === 'KHU_RA';

  return (
    <section className={`tram-cam ${ra ? 'ra' : 'vao'}`} aria-label={TEN_HUONG[cam.vaiTro]}>
      <div className="tram-cam-dau">
        <h2>{TEN_HUONG[cam.vaiTro]}</h2>
        <span className="mc-chip"><span className={`mc-cham ${q.dangQuet ? 'bat' : ''}`} />{q.nguon ? (q.dangQuet ? 'Đang quét' : 'Tạm dừng') : 'Camera đang tắt'}</span>
        <select className="mc-chon" value="" onChange={(e) => q.chonNguon(e.target.value)} aria-label={`Nguồn hình ${TEN_HUONG[cam.vaiTro]}`}>
          <option value="" disabled>Nguồn ▾</option>
          {q.thietBi.filter((c) => c.id).map((c) => <option key={c.id} value={c.id}>{c.ten}</option>)}
          <option value="__file">File video…</option>
        </select>
        <input ref={q.oFile} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setNguon(new NguonFileVideo(f)); e.target.value = ''; }} />
        {q.nguon && <button className="mc-chip" onClick={() => { q.tatCamera(); nhoDaTat(viTri); }} aria-label={`Tắt camera ${TEN_HUONG[cam.vaiTro]}`}>Tắt camera</button>}
      </div>

      <div className="mc-cam" style={{ aspectRatio: String(q.tiLe) }}>
        <video ref={q.video} playsInline onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) q.setTiLe(v.videoWidth / v.videoHeight); }} />
        {!q.nguon && (
          <div className="mc-trong">
            <p>Camera {ra ? 'soi xe ra' : 'soi xe vào'} đang tắt: {ra ? 'xe ra' : 'xe vào'} không được tự ghi</p>
            <div className="hang-nut">
              <button className="nut" onClick={() => q.chonNguon(cameraLanTruoc(viTri) ?? (q.thietBi[thuTu] ?? q.thietBi[0])?.id ?? '')}>Mở camera</button>
              <button className="nut nut-phu" onClick={() => q.oFile.current?.click()}>Chọn file video</button>
            </div>
          </div>
        )}
        {q.nguon && kb && q.hien && (
          <div className={`mc-hop mc-${LOP[q.hien.loai]}`} style={{ left: `${kb.x * 100}%`, top: `${kb.y * 100}%`, width: `${kb.rong * 100}%`, height: `${kb.cao * 100}%` }}>
            <span>{hienThiBienSo(q.hien.kq.bienSo ?? '?')}</span>
          </div>
        )}
      </div>
      <canvas ref={q.canvas} hidden />
      {q.loi && <p className="chu-loi mc-bao-loi">{q.loi}</p>}

      {q.choChon.map((kq) => (
        <div key={kq.ungVien?.join()} className="tram-cho-chon" role="group" aria-label="Chọn biển số">
          <span>AI chưa chắc, chọn biển đúng:</span>
          <div className="mc-ung">
            {kq.ungVien?.map((b) => <button key={b} onClick={() => void q.guiTay(b).then((ok) => { if (ok) q.boChoChon(kq); })}>{hienThiBienSo(b)}</button>)}
            <button className="bo" onClick={() => q.boChoChon(kq)}>Bỏ qua</button>
          </div>
        </div>
      ))}

      {q.hien ? <KhungKetQua kq={q.hien.kq} loai={q.hien.loai} chon={(b) => void q.guiTay(b)} boQua={() => q.setHien(null)} />
        : <div className="mc-kq mc-cho-xe"><div className="mc-tt">{q.nguon ? 'Đang chờ xe' : 'Camera tắt · gõ tay biển số bên dưới'}</div></div>}

      {q.vuaQuet.length > 1 && (
        <div className="the tram-vua">
          {q.vuaQuet.slice(1, 5).map((d) => (
            <div key={d.luc.getTime()} className="mc-dong">
              <span className="mo">{gioPhut(d.luc)}</span><code>{hienThiBienSo(d.bienSo)}</code><span className={`mc-tag mc-${LOP[d.loai]}`}>{d.nhan}</span>
            </div>
          ))}
        </div>
      )}
      <form className="mc-duoi" onSubmit={(e) => { e.preventDefault(); void q.guiTay(goTay).then((ok) => { if (ok) setGoTay(''); }); }}>
        <input value={goTay} onChange={(e) => setGoTay(e.target.value)} aria-label={`Gõ tay biển số ${TEN_HUONG[cam.vaiTro]}`} placeholder="Gõ tay biển số" />
        <button className="nut nut-phu" disabled={!goTay.trim()}>{ra ? 'Ghi xe ra' : 'Ghi xe'}</button>
      </form>
    </section>
  );
}
