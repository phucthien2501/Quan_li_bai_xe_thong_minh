// Chép từ nha_de_xe/frontend/src/modules/cong-ra-vao/components/NghiMat.tsx, sửa ở web thì nhớ sửa ở đây.
import { useState } from 'react';
import { Alert } from 'react-native';
import { thongDiepLoi } from '@/shared/api/loiApi';
import { useAuth } from '@/shared/auth/AuthContext';
import { Nut, ThongBao } from '@/shared/ui/ui';
import { hienThiBienSo } from '@/shared/utils/format';
import type { LuotGui } from '../models';
import { useRaVao } from '../RaVaoContext';
import { tinNghiMat } from '../tinYeuCau';

/**
 * Xe đang nghi mất, hiện cho chủ xe: bảo vệ chưa giữ thì chỉ giải thích; đã giữ thì có nút bỏ nghi mất.
 * Bỏ nghi mất KHÔNG mở cổng: lần lấy xe sau vẫn phải bấm "Cho xe ra".
 */
export function NghiMat({ l }: { l: LuotGui }) {
  const { services } = useAuth();
  const { taiLai } = useRaVao();
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);

  async function bo() {
    setDangGui(true); setLoi(null);
    try { await services.congRaVao.boNghiMat(l.id); }
    catch (e) { setLoi(thongDiepLoi(e)); }
    finally { setDangGui(false); void taiLai(); }
  }
  function hoi() {
    Alert.alert(`Bỏ nghi mất cho xe ${hienThiBienSo(l.bienSo)}?`,
      'Chỉ bỏ khi bạn chắc xe đang an toàn trong bãi. Cổng không tự mở: lần tới lấy xe, cổng ra vẫn hỏi bạn xác nhận.', [
        { text: 'Huỷ', style: 'cancel' },
        { text: 'Xe đã an toàn', onPress: () => void bo() },
      ]);
  }

  return (
    <>
      <ThongBao loai={l.giuXeLuc ? 'canh' : 'loi'}>{tinNghiMat(l)}</ThongBao>
      {loi && <ThongBao loai="loi">{loi}</ThongBao>}
      {l.boNghiMatDuoc && <Nut nhan="Xe đã an toàn, bỏ nghi mất" onPress={hoi} dangGui={dangGui} />}
    </>
  );
}
