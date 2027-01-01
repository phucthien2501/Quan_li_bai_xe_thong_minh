import { Navigate, Outlet } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import type { VaiTro } from '@/shared/models';
import { DoiMatKhauBatBuocPage } from '../pages/DoiMatKhauBatBuocPage';
import { duongMacDinh } from '../duongDan';

/** Bảo vệ route theo vai trò. truc: nhóm trang của tài khoản trực một khu / một cổng, tách hẳn với giám sát toàn bãi. Đây chỉ là lớp giao diện; API vẫn phải kiểm tra JWT/Roles ở Backend. */
export function BaoVe({ vaiTro, truc }: { vaiTro: VaiTro | VaiTro[]; truc?: 'KHU' | 'CONG' }) {
  const { phien } = useApp();
  if (!phien) return <Navigate to="/dang-nhap" replace />;
  if (phien.phaiDoiMatKhau) return <DoiMatKhauBatBuocPage />;
  const choPhep = Array.isArray(vaiTro) ? vaiTro.includes(phien.vaiTro) : phien.vaiTro === vaiTro;
  const dangTruc = phien.khuTrucId ? 'KHU' : phien.congTruc ? 'CONG' : undefined;
  if (!choPhep || truc !== dangTruc) return <Navigate to={duongMacDinh(phien)} replace />;
  return <Outlet />;
}
