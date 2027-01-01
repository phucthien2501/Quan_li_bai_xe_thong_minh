import { useApp } from '@/app/AppContext';
import { KhungTram } from '@/app/KhungTram';
import { CameraCongPage } from './CameraCongPage';

/** Màn hình duy nhất của tài khoản trực cổng (CongVao, CongRa). Máy chủ cũng chặn cổng kia (ChanNgoaiKhuTruc). */
export function TramCongPage() {
  const cong = useApp().phien?.congTruc === 'RA' ? 'ra' : 'vao';
  return <KhungTram ten={cong === 'ra' ? 'Cổng ra' : 'Cổng vào'}><CameraCongPage cong={cong} /></KhungTram>;
}
