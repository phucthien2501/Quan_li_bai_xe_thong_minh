import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminBaiXePage, AdminCameraOPage, AdminQuanLyBaiPage } from '@/modules/bai-xe';
import { AdminBaoMatXePage, ManHinhBaoVePage, RaVaoPage, TramCongPage } from '@/modules/cong-ra-vao';
import { AdminDuyetXePage, AdminGoiGiaPage, MuaGoiPage, PhiQuaHanPage, XeCuaToiPage } from '@/modules/goi-cho';
import { AdminTaiKhoanPage, BaoVe, DangNhapPage, DangKyPage, QuenMatKhauPage, DoiMatKhauPage, TaiKhoanCuaToiPage } from '@/modules/tai-khoan';
import { SoDoChoTrongPage, SoDoOKhuPage, TimXePage, TramKhuPage } from '@/modules/tim-xe';
import { AdminBaoCaoPage } from '@/modules/bao-cao';
import { BAT_NHOM_GIA_DINH } from '@/shared/tinhNang';
import { NhomGiaDinhPage } from '@/modules/nhom-gia-dinh';
import { AdminThongBaoPage, ThongBaoPage } from '@/modules/thong-bao';
import { Layout } from './Layout';
import { LayoutBaoVe } from './LayoutBaoVe';

/** Lắp các trang của từng module vào đường dẫn. Thêm module mới: export trang ở index.ts của module rồi thêm Route ở đây. */
export function App() {
  return (
    <Routes>
      {/* 1. TaiKhoan */}
      <Route path="/dang-nhap" element={<DangNhapPage />} />
      <Route path="/dang-ky" element={<DangKyPage />} />
      <Route path="/quen-mat-khau" element={<QuenMatKhauPage />} />
      <Route element={<BaoVe vaiTro="USER" />}>
        <Route element={<Layout />}>
          {/* 2. GoiCho (khách) */}
          <Route path="/xe" element={<XeCuaToiPage />} />
          <Route path="/mua-goi" element={<MuaGoiPage />} />
          <Route path="/phi-qua-han/:xeId" element={<PhiQuaHanPage />} />
          {/* 3. NhomGiaDinh */}
          {BAT_NHOM_GIA_DINH && <Route path="/nhom-gia-dinh" element={<NhomGiaDinhPage />} />}
          {/* 5. CongRaVao (khách xác nhận xe ra) */}
          <Route path="/ra-vao" element={<RaVaoPage />} />
          {/* 6. ThongBao (hộp thư khách) */}
          <Route path="/thong-bao" element={<ThongBaoPage />} />
          {/* 8. TimXe (xe máy và ô tô, mức khu: khu đang ở, mời vào khu, đường đi, "Đã đỗ xe", mức chỗ). Ô trống từng ô ô tô: AI ô trống ở trang Admin Camera ô đỗ. */}
          <Route path="/tim-xe" element={<TimXePage />} />
          <Route path="/cho-trong" element={<Navigate to="/so-do" replace />} />
          {/* Sơ đồ chỗ trống (người dùng và Admin cùng xem) */}
          <Route path="/so-do" element={<SoDoChoTrongPage />} />
          {/* Sơ đồ từng ô của khu ô tô: Trống / Có xe / Đang đỗ (nhấp nháy) */}
          <Route path="/so-do/khu/:khuId" element={<SoDoOKhuPage />} />
          {/* 1. TaiKhoan: xem và sửa thông tin của mình, nút sang Đổi mật khẩu */}
          <Route path="/tai-khoan" element={<TaiKhoanCuaToiPage />} />
          <Route path="/doi-mat-khau" element={<DoiMatKhauPage />} />
        </Route>
      </Route>
      {/* Không gian riêng của nhân viên bảo vệ: giám sát toàn bãi, chỉ xem. */}
      <Route element={<BaoVe vaiTro="BAO_VE" />}>
        <Route element={<LayoutBaoVe />}>
          <Route path="/bao-ve" element={<ManHinhBaoVePage />} />
          <Route path="/bao-ve/tai-khoan" element={<TaiKhoanCuaToiPage />} />
          <Route path="/bao-ve/doi-mat-khau" element={<DoiMatKhauPage />} />
        </Route>
      </Route>
      {/* Tài khoản bảo vệ trực một khu: đúng một màn hình, chỉ camera của khu đó, không menu. */}
      <Route element={<BaoVe vaiTro="BAO_VE" truc="KHU" />}>
        <Route path="/tram-khu" element={<TramKhuPage />} />
      </Route>
      {/* Tài khoản trực cổng (CongVao, CongRa): đúng một màn hình của cổng đó. */}
      <Route element={<BaoVe vaiTro="BAO_VE" truc="CONG" />}>
        <Route path="/tram-cong" element={<TramCongPage />} />
      </Route>
      <Route element={<BaoVe vaiTro="ADMIN" />}>
        <Route element={<Layout />}>
          {/* Camera nhận diện (cổng vào, cổng ra, camera khu) chỉ có ở tài khoản bảo vệ: xem /tram-cong, /tram-khu bên trên */}
          <Route path="/admin/bao-mat-xe" element={<AdminBaoMatXePage />} />
          {/* 7. BaiXe */}
          <Route path="/admin/bai-xe" element={<AdminBaiXePage />} />
          <Route path="/admin/quan-ly-bai" element={<AdminQuanLyBaiPage />} />
          {/* 10. AI ô trống: ảnh camera giám sát khu ô tô → trạng thái từng ô */}
          <Route path="/admin/camera-o" element={<AdminCameraOPage />} />
          {/* 8. TimXe (Admin) */}
          <Route path="/admin/so-do" element={<SoDoChoTrongPage />} />
          <Route path="/admin/so-do/khu/:khuId" element={<SoDoOKhuPage />} />
          <Route path="/admin/doi-soat" element={<Navigate to="/admin/quan-ly-bai" replace />} />
          {/* 9. BaoCao */}
          <Route path="/admin/bao-cao" element={<AdminBaoCaoPage />} />
          {/* 1. TaiKhoan (Admin) */}
          <Route path="/admin/tai-khoan" element={<AdminTaiKhoanPage />} />
          {/* 2. GoiCho (Admin) */}
          <Route path="/admin/duyet-xe" element={<AdminDuyetXePage />} />
          <Route path="/admin/goi-gia" element={<AdminGoiGiaPage />} />
          {/* 6. ThongBao */}
          <Route path="/admin/thong-bao" element={<AdminThongBaoPage />} />
          <Route path="/admin/tai-khoan-cua-toi" element={<TaiKhoanCuaToiPage />} />
          <Route path="/admin/doi-mat-khau" element={<DoiMatKhauPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/dang-nhap" replace />} />
    </Routes>
  );
}
