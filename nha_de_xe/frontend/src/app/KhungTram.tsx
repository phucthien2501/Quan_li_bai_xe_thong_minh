import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from './AppContext';
import './khungTram.css';

/** Khung chung của máy trạm (một khu hoặc một cổng): tên chỗ trực, đồng hồ, toàn màn hình, đăng xuất. Không có menu. */
export function KhungTram({ ten, them, children }: { ten?: string; them?: ReactNode; children: ReactNode }) {
  const { services, phien, dangXuat } = useApp();
  const [gio, setGio] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setGio(new Date()), 1000); return () => clearInterval(t); }, []);

  async function thoat() {
    if (!confirm('Đăng xuất? Camera sẽ ngừng quét.')) return;
    try { await services.auth.dangXuat(); } catch { /* mất mạng: vẫn thoát trên máy này */ }
    dangXuat();
  }

  return (
    <div className="tram">
      <header className="tram-dau">
        <h1>{ten ?? phien?.hoTen}</h1>
        {them}
        <span className="tram-gio">{gio.toLocaleTimeString('vi-VN')}</span>
        <button className="mc-chip" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>Toàn màn hình ⛶</button>
        <button className="mc-chip" onClick={() => void thoat()}>Đăng xuất</button>
      </header>
      <main>{children}</main>
    </div>
  );
}
