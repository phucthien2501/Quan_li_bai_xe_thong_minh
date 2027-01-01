import { useApp } from '@/app/AppContext';
import { useNgheThongBao } from '@/shared/realtime/useNgheThongBao';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { dinhDangNgay } from '@/shared/utils/format';
import type { LuotGui } from './models';

/** Lượt gửi đang mở của từng xe (xeId → lượt), để thẻ xe hiện đúng "Nghi mất xe", "Chờ thanh toán"… thay vì chỉ "Đang gửi". */
export function luotDangMoTheoXe(lichSu: LuotGui[] | undefined): Map<number, LuotGui> {
  return new Map((lichSu ?? []).filter((l) => l.thoiGianRa === null && l.trangThai !== 'DA_RA').map((l) => [l.xeId, l]));
}

/** Tải lại khi có thông báo cổng và mỗi 10 giây. Lỗi tải thì trả bảng rỗng: thẻ xe vẫn hiện như thường. */
export function useTrangThaiLuot() {
  const { services } = useApp();
  const rv = useTaiDuLieu(() => services.congRaVao.layRaVaoCuaToi(), [], 10_000);
  useNgheThongBao((s) => { if (['VAO', 'RA', 'NGHI_MAT'].includes(s.loai)) void rv.taiLai(); });
  return { luot: luotDangMoTheoXe(rv.duLieu?.lichSu), taiLai: rv.taiLai };
}

/** Câu giải thích cho chủ xe khi xe nghi mất: trước và sau khi bảo vệ giữ được xe. */
export const tinNghiMat = (l: Pick<LuotGui, 'giuXeLuc'>) => l.giuXeLuc
  ? `Bảo vệ đã giữ xe an toàn lúc ${dinhDangNgay(l.giuXeLuc)} và đưa về bãi. Xe chưa ra cổng được cho tới khi bạn bỏ nghi mất.`
  : 'Bạn đã báo "Không phải tôi" nên cổng ra không mở cho xe này. Muốn lấy xe, hãy gặp bảo vệ ở cổng ra để kiểm tra giấy tờ.';
