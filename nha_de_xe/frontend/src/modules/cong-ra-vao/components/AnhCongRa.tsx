import { useEffect, useState } from 'react';
import { useApp } from '@/app/AppContext';

/** Ảnh camera cổng ra vừa chụp: chủ xe nhìn ảnh để biết có phải xe mình / người mình cho mượn không. Bấm ảnh để mở to. */
export function AnhCongRa({ luotGuiId, coAnh }: { luotGuiId: number; coAnh: boolean }) {
  const { services } = useApp();
  const [anh, setAnh] = useState<string | null>(null);
  const [loi, setLoi] = useState(false);
  useEffect(() => {
    if (!coAnh) return;
    let url: string | null = null, huy = false;
    setAnh(null); setLoi(false);
    services.congRaVao.layAnhCongRa(luotGuiId)
      .then((b) => { if (!huy) { url = URL.createObjectURL(b); setAnh(url); } })
      .catch(() => { if (!huy) setLoi(true); });
    return () => { huy = true; if (url) URL.revokeObjectURL(url); };
  }, [luotGuiId, coAnh, services]);

  if (!coAnh) return <div className="anh-cong-ra trong">Không có ảnh: bảo vệ gõ tay biển số. Gọi người mượn xe nếu chưa chắc.</div>;
  if (loi) return <div className="anh-cong-ra trong">Không tải được ảnh ở cổng ra.</div>;
  if (!anh) return <div className="anh-cong-ra trong">Đang tải ảnh ở cổng ra…</div>;
  return <a className="anh-cong-ra" href={anh} target="_blank" rel="noreferrer"><img src={anh} alt="Xe đang ở cổng ra" /></a>;
}
