import { useState } from 'react';
import { useApp } from '@/app/AppContext';
import { HoiXacNhan } from '@/shared/ui/HoiXacNhan';
import { ThongBao } from '@/shared/ui/ui';
import { hienThiBienSo } from '@/shared/utils/format';
import type { LuotGui } from '../models';
import { tinNghiMat } from '../useTrangThaiLuot';

/**
 * Xe đang nghi mất, hiện cho chủ xe: bảo vệ chưa giữ thì chỉ giải thích; đã giữ thì có nút bỏ nghi mất.
 * Bỏ nghi mất KHÔNG mở cổng: lần lấy xe sau vẫn phải bấm "Cho xe ra".
 */
export function NghiMat({ l, khiXong }: { l: LuotGui; khiXong: () => void }) {
  const { services } = useApp();
  const [hoi, setHoi] = useState(false);
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  async function bo() {
    setDangGui(true); setLoi(null);
    try { await services.congRaVao.boNghiMat(l.id); }
    catch (e) { setLoi((e as Error).message); }
    finally { setDangGui(false); setHoi(false); khiXong(); }
  }
  return (
    <>
      <ThongBao loai={l.giuXeLuc ? 'canh-bao' : 'loi'}>{tinNghiMat(l)}</ThongBao>
      {loi && <ThongBao loai="loi">{loi}</ThongBao>}
      {hoi && (
        <HoiXacNhan tieuDe={`Bỏ nghi mất cho xe ${hienThiBienSo(l.bienSo)}?`}
          noiDung="Chỉ bỏ khi bạn chắc xe đang an toàn trong bãi. Cổng không tự mở: lần tới lấy xe, cổng ra vẫn hỏi bạn xác nhận."
          nutDongY="Xe đã an toàn" ban={dangGui} khiHuy={() => setHoi(false)} khiDongY={() => void bo()} />
      )}
      {l.boNghiMatDuoc && !hoi && (
        <div className="hang-nut"><button type="button" className="nut" onClick={() => setHoi(true)}>Xe đã an toàn, bỏ nghi mất</button></div>
      )}
    </>
  );
}
