import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { BanDoBai } from './BanDoBai';

type BanDoProps = ComponentProps<typeof BanDoBai>;
const MUC_TOI_DA = 4;
const BUOC = 0.5;

/** Bản đồ nhỏ trong thẻ, bấm vào bản đồ hoặc nút "Phóng to" thì mở toàn màn hình. Chỉ dùng cho bản đồ chỉ xem (không có onChamKhu). */
export function BanDoPhongTo({ tieuDe, ...banDo }: { tieuDe: string } & Omit<BanDoProps, 'onChamKhu' | 'children'>) {
  const [mo, setMo] = useState(false);
  const nut = useRef<HTMLButtonElement>(null);
  const dong = useCallback(() => { setMo(false); nut.current?.focus(); }, []);
  return (
    <div className="bd-khung">
      <div className="bd-bam" onClick={() => setMo(true)}><BanDoBai {...banDo} /></div>
      <button ref={nut} type="button" className="nut nut-phu nut-nho bd-nut" onClick={() => setMo(true)}>⛶ Phóng to</button>
      {mo && createPortal(<LopPhongTo tieuDe={tieuDe} banDo={banDo} onDong={dong} />, document.body)}
    </div>
  );
}

/** Lớp phủ toàn màn hình: nút − / +, lăn chuột để phóng, giữ chuột kéo để xem chỗ khác (điện thoại: vuốt). Esc hoặc ✕ để đóng. */
function LopPhongTo({ tieuDe, banDo, onDong }: { tieuDe: string; banDo: BanDoProps; onDong: () => void }) {
  // Màn hình dọc: vừa khít thì bản đồ chẳng to hơn trong thẻ, nên mở sẵn ở 200%
  const [zoom, setZoom] = useState(() => (window.innerWidth < window.innerHeight ? 2 : 1));
  const khung = useRef<HTMLDivElement>(null);
  const nutDong = useRef<HTMLButtonElement>(null);
  /** Điểm trên bản đồ (tỉ lệ 0..1) phải nằm yên ở vị trí px, py của khung sau khi đổi mức phóng. */
  const neo = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const doiZoom = useCallback((buoc: number, px?: number, py?: number) => {
    const k = khung.current;
    if (k) {
      const x = px ?? k.clientWidth / 2, y = py ?? k.clientHeight / 2;
      neo.current = { x: (k.scrollLeft + x) / k.scrollWidth, y: (k.scrollTop + y) / k.scrollHeight, px: x, py: y };
    }
    setZoom((z) => Math.min(MUC_TOI_DA, Math.max(1, z + buoc)));
  }, []);

  useLayoutEffect(() => {
    const k = khung.current, n = neo.current;
    if (!k) return;
    k.scrollLeft = n ? n.x * k.scrollWidth - n.px : (k.scrollWidth - k.clientWidth) / 2;
    k.scrollTop = n ? n.y * k.scrollHeight - n.py : (k.scrollHeight - k.clientHeight) / 2;
  }, [zoom]);

  useEffect(() => {
    const k = khung.current!;
    nutDong.current?.focus();
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDong();
      else if (e.key === '+' || e.key === '=') doiZoom(BUOC);
      else if (e.key === '-') doiZoom(-BUOC);
    };
    const lan = (e: WheelEvent) => {
      e.preventDefault(); // cần passive: false nên không dùng onWheel của React
      const r = k.getBoundingClientRect();
      doiZoom(e.deltaY < 0 ? BUOC / 2 : -BUOC / 2, e.clientX - r.left, e.clientY - r.top);
    };
    window.addEventListener('keydown', phim);
    k.addEventListener('wheel', lan, { passive: false });
    const cu = document.body.style.overflow; document.body.style.overflow = 'hidden'; // không cuộn trang phía sau
    return () => { window.removeEventListener('keydown', phim); k.removeEventListener('wheel', lan); document.body.style.overflow = cu; };
  }, [onDong, doiZoom]);

  /** Chuột: giữ và kéo. Cảm ứng: để trình duyệt tự cuộn. */
  const keo = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !(e.buttons & 1)) return;
    e.currentTarget.scrollLeft -= e.movementX;
    e.currentTarget.scrollTop -= e.movementY;
  };

  return (
    <div className="lop-phu bd-lop" role="dialog" aria-modal="true" aria-label={`${tieuDe}, bản đồ phóng to`}>
      <div className="lop-phu-cong-cu">
        <b className="bd-tieu-de">{tieuDe}</b>
        <button type="button" className="nut nut-phu nut-nho" onClick={() => doiZoom(-BUOC)} disabled={zoom <= 1} aria-label="Thu nhỏ">−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" className="nut nut-phu nut-nho" onClick={() => doiZoom(BUOC)} disabled={zoom >= MUC_TOI_DA} aria-label="Phóng to thêm">+</button>
        <button ref={nutDong} type="button" className="nut nut-nho" onClick={onDong}>✕ Đóng</button>
      </div>
      <div ref={khung} className={`bd-cuon ${zoom > 1 ? 'bd-keo' : ''}`} onPointerMove={keo}>
        <div className="bd-to" style={{ width: `calc(min(100vw - 24px, (100dvh - 104px) * 683 / 342) * ${zoom})` }}><BanDoBai {...banDo} /></div>
      </div>
    </div>
  );
}
