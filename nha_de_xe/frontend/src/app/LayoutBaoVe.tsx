import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from './AppContext';
import './layoutBaoVe.css';

/** Khung của tài khoản giám sát toàn bãi: trang giám sát chiếm trọn màn hình; trang tài khoản có thanh trên để quay lại. */
export function LayoutBaoVe() {
  const { phien, dangXuat, services } = useApp();
  const nav = useNavigate();
  const giamSat = useLocation().pathname === '/bao-ve';
  const [dangThoat, setDangThoat] = useState(false);

  async function thoat() {
    setDangThoat(true);
    try { await services.auth.dangXuat(); } catch { /* mất mạng: vẫn thoát trên máy này */ }
    dangXuat(); nav('/dang-nhap');
  }

  if (giamSat) return <Outlet />; // tự có nút tài khoản, đăng xuất
  return (
    <div className="lbv">
      <header className="lbv-thanh">
        <nav aria-label="Màn hình bảo vệ">
          <NavLink to="/bao-ve" end>Giám sát</NavLink>
        </nav>
        <div className="lbv-phai">
          <NavLink to="/bao-ve/tai-khoan">{phien?.hoTen ?? 'Tài khoản'}</NavLink>
          <button type="button" disabled={dangThoat} onClick={() => void thoat()}>Đăng xuất</button>
        </div>
      </header>
      <main className="lbv-noi-dung"><Outlet /></main>
    </div>
  );
}
