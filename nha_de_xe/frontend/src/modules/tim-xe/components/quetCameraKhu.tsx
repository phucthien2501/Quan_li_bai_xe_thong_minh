import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { hienThiBienSo } from '@/shared/utils/format';
import type { CameraBai } from '@/modules/bai-xe/models';
import { chupKhung, lietKeCamera, NguonWebcam, type INguonHinh } from '@/modules/cong-ra-vao/camera/nguonHinh';
import type { KetQuaCameraKhu } from '../models';
import { boDaRo, themChoChon } from './choChonBien';

/** Giống màn hình cổng: quét mỗi 1 giây, cùng một biển trong 30 giây chỉ xử lý một lần. */
const CHU_KY_MS = 1_000;
const CHONG_LAP_MS = 30_000;
const SO_DONG_VUA_QUET = 8;

export type Huong = 'vao' | 'ra';
/** vao: đã ghi xe vào khu · ra: đã ghi xe ra khỏi khu · bo: đọc lặp / không cần ghi · la: biển không thuộc xe nào trong bãi · nghi: AI chưa chắc. */
export type Loai = 'vao' | 'ra' | 'bo' | 'la' | 'nghi' | 'day' | 'sai';
interface DongQuet { luc: Date; bienSo: string; loai: Loai; nhan: string }

export const NHAN: Record<Loai, string> = { vao: 'Vào khu +1', ra: 'Ra khu −1', bo: 'Bỏ qua', la: 'Không khớp', nghi: 'Chờ chọn biển', day: 'Khu đầy, không +1', sai: 'Sai loại xe, không +1' };
export const LOP: Record<Loai, string> = { vao: 'ok', ra: 'ra', bo: 'cho', la: 'loi', nghi: 'nghi', day: 'loi', sai: 'loi' };

export function phanLoai(kq: KetQuaCameraKhu): Loai {
  if (kq.ketQua === 'DA_GHI') return kq.huong === 'RA' ? 'ra' : 'vao';
  if (kq.ketQua === 'BO_QUA') return 'bo';
  if (kq.ketQua === 'KHU_DAY') return 'day';
  if (kq.ketQua === 'SAI_LOAI_XE') return 'sai';
  return (kq.ungVien?.length ?? 0) > 0 && !kq.bienSo ? 'nghi' : 'la';
}

export const gioPhut = (d: Date) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/**
 * Một camera khu xe máy: mở nguồn hình, mỗi giây chụp một khung gửi AI đọc biển, giữ kết quả.
 * quetTiepKhiNghi = false: AI không chắc biển thì dừng quét chờ người chọn (trang của bảo vệ toàn bãi).
 * quetTiepKhiNghi = true: vẫn quét tiếp, biển chưa chắc xếp vào choChon (màn hình khu, không phải lúc nào cũng có người bấm).
 */
export function useQuetCameraKhu(cam: Pick<CameraBai, 'id'> | undefined, khiGhi: () => unknown, quetTiepKhiNghi = false) {
  const { services } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const oFile = useRef<HTMLInputElement>(null);
  const [thietBi, setThietBi] = useState<{ id: string; ten: string }[]>([]);
  const [nguon, setNguon] = useState<INguonHinh | null>(null);
  const [tiLe, setTiLe] = useState(16 / 9);
  const [dangQuet, setDangQuet] = useState(false);
  const [hien, setHien] = useState<{ kq: KetQuaCameraKhu; loai: Loai } | null>(null);
  const [choChon, setChoChon] = useState<KetQuaCameraKhu[]>([]);
  const [vuaQuet, setVuaQuet] = useState<DongQuet[]>([]);
  const [dem, setDem] = useState({ vao: 0, ra: 0 });
  const [loi, setLoi] = useState<string | null>(null);
  const [msAi, setMsAi] = useState<number | null>(null);
  const dangGui = useRef(false);
  const daXuLy = useRef(new Map<string, number>());

  useEffect(() => { void lietKeCamera().then(setThietBi).catch(() => setThietBi([])); }, []);
  // Đổi camera (khu / hướng): bắt đầu lại phần kết quả
  useEffect(() => { setHien(null); setChoChon([]); daXuLy.current.clear(); }, [cam?.id]);

  useEffect(() => {
    const v = video.current;
    if (!nguon || !v) return;
    let huy = false;
    setLoi(null);
    nguon.mo(v)
      .then(() => { if (!huy) { setDangQuet(true); void lietKeCamera().then(setThietBi); } })
      .catch((e: Error) => { if (!huy) { setLoi(e.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera: bấm biểu tượng camera trên thanh địa chỉ để cho phép.' : e.message || 'Không mở được camera này. Kiểm tra dây cắm rồi chọn lại nguồn.'); setDangQuet(false); } });
    return () => { huy = true; nguon.dong(v); setDangQuet(false); };
  }, [nguon]);

  const hienKetQua = useCallback((kq: KetQuaCameraKhu) => {
    const loai = phanLoai(kq);
    if (loai === 'nghi' && quetTiepKhiNghi) { setChoChon((ds) => themChoChon(ds, kq)); return; }
    setChoChon((ds) => boDaRo(ds, kq.bienSo));
    setHien({ kq, loai });
    setVuaQuet((ds) => [{ luc: new Date(), bienSo: kq.bienSo ?? kq.ungVien?.[0] ?? '—', loai, nhan: NHAN[loai] }, ...ds].slice(0, SO_DONG_VUA_QUET));
    if (loai === 'vao') setDem((d) => ({ ...d, vao: d.vao + 1 }));
    if (loai === 'ra') setDem((d) => ({ ...d, ra: d.ra + 1 }));
    if (loai === 'vao' || loai === 'ra') void khiGhi();
    if (loai === 'nghi') setDangQuet(false); // chờ quản lý chọn biển
  }, [khiGhi, quetTiepKhiNghi]);

  // Vòng quét: mỗi giây chụp một khung, chỉ gửi khi lần trước đã xong
  useEffect(() => {
    if (!dangQuet || !cam) return;
    const t = setInterval(async () => {
      const v = video.current, c = canvas.current;
      if (dangGui.current || !v || !c || v.paused) return;
      dangGui.current = true;
      try {
        const anh = await chupKhung(v, c);
        if (!anh) return;
        const bd = performance.now();
        const kq = await services.timXe.cameraKhuAnh(cam.id, anh, undefined, true);
        setMsAi(Math.round(performance.now() - bd));
        if (kq.ketQua === 'KHONG_THAY_BIEN') return;
        const khoa = kq.bienSo ?? kq.ungVien?.[0];
        if (!khoa) return;
        const truoc = daXuLy.current.get(khoa);
        if (truoc && Date.now() - truoc < CHONG_LAP_MS) return; // xe còn đứng trước camera
        daXuLy.current.set(khoa, Date.now());
        hienKetQua(kq);
      } catch (e) { setLoi((e as Error).message); }
      finally { dangGui.current = false; }
    }, CHU_KY_MS);
    return () => clearInterval(t);
  }, [dangQuet, cam, services, hienKetQua]);

  /** Gõ tay hoặc bấm chọn biển AI đoán. Trả về false nếu chưa gửi được. */
  async function guiTay(bienSo: string): Promise<boolean> {
    if (!bienSo.trim() || !cam) return false;
    setLoi(null);
    try {
      const kq = await services.timXe.cameraKhuBienSo(cam.id, bienSo.trim());
      if (kq.bienSo) daXuLy.current.set(kq.bienSo, Date.now());
      hienKetQua(kq);
      if (nguon) setDangQuet(true);
      return true;
    } catch (e) { setLoi((e as Error).message); return false; }
  }

  function chonNguon(gt: string) {
    if (gt === '__file') { oFile.current?.click(); return; }
    const tb = thietBi.find((c) => c.id === gt);
    setNguon(new NguonWebcam(gt || null, tb?.ten ?? 'Camera mặc định'));
  }
  /** Ngắt hẳn camera (đèn camera tắt), ngừng gửi ảnh. Biển đang chờ chọn vẫn giữ để người trực chọn nốt. */
  function tatCamera() { setNguon(null); setDangQuet(false); setHien(null); setLoi(null); }
  const boChoChon = (kq: KetQuaCameraKhu) => setChoChon((ds) => ds.filter((x) => x !== kq));

  return { video, canvas, oFile, thietBi, nguon, setNguon, tiLe, setTiLe, dangQuet, setDangQuet, hien, setHien, choChon, boChoChon, vuaQuet, dem, loi, msAi, chonNguon, tatCamera, guiTay };
}

const TIEU_DE: Record<Loai, { icon: string; tt: string }> = {
  vao: { icon: '✓', tt: 'Đã ghi xe vào khu' }, ra: { icon: '✓', tt: 'Đã ghi xe ra khỏi khu' },
  bo: { icon: '…', tt: 'Bỏ qua' }, la: { icon: '!', tt: 'Không khớp xe trong bãi' }, nghi: { icon: '?', tt: 'AI chưa chắc · chọn biển' },
  day: { icon: '■', tt: 'Khu đã đầy · không cho vào, không +1' },
  sai: { icon: '■', tt: 'Sai loại xe · không cho vào, không +1' },
};

export function KhungKetQua({ kq, loai, chon, boQua }: { kq: KetQuaCameraKhu; loai: Loai; chon: (b: string) => void; boQua: () => void }) {
  const t = TIEU_DE[loai];
  return (
    <div className={`mc-kq mc-${LOP[loai]}`} role="status" aria-live="assertive">
      <div className="mc-tt"><span className="mc-icon">{t.icon}</span>{t.tt}</div>
      {kq.bienSo && <div className="mc-bien">{hienThiBienSo(kq.bienSo)}</div>}
      <div className="mo">{kq.doTinCay != null && kq.doTinCay < 1 ? `AI đọc ${Math.round(kq.doTinCay * 100)}%` : 'Nhập tay'}</div>
      {(loai === 'vao' || loai === 'ra') && (
        <div className="mc-khu">
          <div className="mc-khu-chu">{loai === 'vao' ? '+1' : '−1'}</div>
          <div><b>{kq.khu}</b><div className="mo">{kq.soXeTrongKhu != null ? `Khu hiện có ${kq.soXeTrongKhu} xe` : ''}{kq.sucChua != null ? ` / sức chứa ${kq.sucChua}` : ''}</div></div>
        </div>
      )}
      <div className="mc-phu">{kq.thongDiep}</div>
      {loai === 'nghi' && (
        <div className="mc-ung">
          {kq.ungVien?.map((b, i) => <button key={b} className={i === 0 ? 'chon' : ''} onClick={() => chon(b)}>{hienThiBienSo(b)}</button>)}
          <button className="bo" onClick={boQua}>Bỏ qua</button>
        </div>
      )}
    </div>
  );
}
