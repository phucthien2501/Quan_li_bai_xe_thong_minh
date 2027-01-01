import type { ReactNode } from 'react';
import type { VungO } from '../models';

const hop = (v: VungO) => ({ left: `${v.x * 100}%`, top: `${v.y * 100}%`, width: `${v.rong * 100}%`, height: `${v.cao * 100}%` });

/** Khung một ô đè lên ảnh camera: ô AI tự tìm thì vẽ nghiêng theo 4 góc, ô vẽ tay thì khung đứng. coXe null: chưa biết; cho: đang chờ chắc chắn (vàng). */
export function KhungO({ vung, coXe, cho, chon, sai, nho, children }: {
  vung: VungO; coXe?: boolean | null; cho?: boolean; chon?: boolean; sai?: boolean; nho?: boolean; children?: ReactNode;
}) {
  const mau = `${cho ? 'cho' : coXe == null ? '' : coXe ? 'co-xe' : 'trong'} ${chon || sai ? 'chon' : ''}`;
  return (
    <>
      <svg className={`co-o ${mau}`} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {vung.goc ? <polygon points={vung.goc.map((g) => `${g.x},${g.y}`).join(' ')} /> : <rect x={vung.x} y={vung.y} width={vung.rong} height={vung.cao} />}
      </svg>
      <div className={`co-nhan-o ${nho ? 'nho' : ''}`} style={hop(vung)}><span>{children}</span></div>
    </>
  );
}
