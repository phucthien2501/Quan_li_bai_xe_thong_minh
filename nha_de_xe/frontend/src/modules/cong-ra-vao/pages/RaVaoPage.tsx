import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DangTai, ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { useNgheThongBao } from '@/shared/realtime/useNgheThongBao';
import { useApp } from '@/app/AppContext';
import { soId, toSang, useKhiMoTuThongBao, useThamSoMotLan } from '@/shared/ui/useDichDen';
import { dinhDangNgay, dinhDangTien, hienThiBienSo } from '@/shared/utils/format';
import type { LuotGui, YeuCauXacNhan } from '../models';
import { TEN_TRANG_THAI_LUOT } from '../models';
import { AnhCongRa } from '../components/AnhCongRa';
import { NghiMat } from '../components/NghiMat';
import { DemNguoc } from '../components/DemNguoc';
import { LoiApi } from '@/shared/models';
import { HoiXacNhan } from '@/shared/ui/HoiXacNhan';

/**
 * Trang khách "Ra vào": xe ở cổng ra thì chủ xe xem ảnh, bấm "Cho xe ra" hoặc "Không phải tôi, giữ xe lại" trong 60 giây.
 * Lỡ bấm giữ xe thì có "Tôi bấm nhầm" trong 60 giây: gỡ nghi mất, cổng không tự mở, xe phải được thấy lại ở cổng.
 * Bảo vệ đã giữ xe nghi mất và đưa về bãi thì có nút "Xe đã an toàn, bỏ nghi mất" (không giới hạn thời gian).
 * Còn phí quá hạn thì trả trên app, trả xong barrier tự mở. Tải lại khi có thông báo và mỗi 3 giây.
 */
export function RaVaoPage() {
  const { services } = useApp();
  const rv = useTaiDuLieu(() => services.congRaVao.layRaVaoCuaToi(), [], 3_000);
  useNgheThongBao(() => void rv.taiLai());
  const choTra = rv.duLieu?.lichSu.filter((l) => l.trangThai === 'CHO_THANH_TOAN') ?? [];

  // Mở từ thông báo: ?luot=123 (&xacNhan=1 nếu là yêu cầu xác nhận ra). Đọc một lần rồi xoá khỏi URL.
  const [thamSo] = useThamSoMotLan('luot', 'xacNhan');
  const [tinMo, setTinMo] = useState<{ loai: 'tin' | 'canh-bao'; noiDung: string } | null>(null);
  const [ketQuaBao, setKetQuaBao] = useState<{ loai: 'ok' | 'loi'; noiDung: string } | null>(null);
  const [hoiBao, setHoiBao] = useState<LuotGui | null>(null);
  const [dangBao, setDangBao] = useState<number | null>(null);
  const [daBao, setDaBao] = useState<ReadonlySet<number>>(new Set());
  const d = rv.duLieu;

  async function baoMat(luotGuiId: number, bienSo: string) {
    setKetQuaBao(null); setDangBao(luotGuiId);
    try {
      await services.congRaVao.baoMatXe(luotGuiId);
      setDaBao((s) => new Set(s).add(luotGuiId));
      setKetQuaBao({ loai: 'ok', noiDung: `Đã gửi cảnh báo xe ${hienThiBienSo(bienSo)} cho Admin.` });
      void rv.taiLai();
    } catch (e) {
      if (e instanceof LoiApi && e.ma === 'DA_BAO_MAT') setDaBao((s) => new Set(s).add(luotGuiId));
      setKetQuaBao({ loai: 'loi', noiDung: (e as Error).message });
    }
    finally { setDangBao(null); setHoiBao(null); }
  }
  useKhiMoTuThongBao(thamSo, !!d, (t) => {
    const luotMo = soId(t.luot);
    if (!d || luotMo === null) return;
    setTinMo(null);
    if (d.dangCho.some((y) => y.luotGuiId === luotMo)) { toSang(`yc-luot-${luotMo}`); return; }
    const l = d.lichSu.find((x) => x.id === luotMo);
    if (!l) { setTinMo({ loai: 'tin', noiDung: 'Lượt gửi này đã cũ, không còn trong 30 lượt gần nhất.' }); return; }
    if (l.trangThai === 'CHO_THANH_TOAN') { toSang(`tra-luot-${l.id}`); return; }
    if (l.trangThai === 'NGHI_MAT' && toSang(`nghi-mat-luot-${l.id}`)) return;
    toSang(`luot-${l.id}`);
    if (t.xacNhan) setTinMo(tinYeuCauDaKetThuc(l));
  });

  return (
    <>
      <div className="tieu-de-trang">
        <h1>Ra vào</h1>
        <button className="nut nut-phu nut-nho" onClick={() => rv.taiLai()} disabled={rv.dangTai}>Tải lại</button>
      </div>
      {rv.loi && <ThongBao loai="loi">{rv.loi}</ThongBao>}
      {rv.dangTai && !rv.duLieu && <DangTai />}
      {tinMo && <ThongBao loai={tinMo.loai}>{tinMo.noiDung}</ThongBao>}
      {ketQuaBao && <ThongBao loai={ketQuaBao.loai}>{ketQuaBao.noiDung}</ThongBao>}
      {rv.duLieu && (
        <>
          {choTra.map((l) => <ChoThanhToan key={l.id} l={l} />)}
          {rv.duLieu.lichSu.filter((l) => l.rutLaiYeuCauId).map((l) => (
            <BamNham key={l.rutLaiYeuCauId} l={l} khiXong={(tin) => { setTinMo(tin); void rv.taiLai(); }} />
          ))}

          {rv.duLieu.lichSu.filter((l) => l.trangThai === 'NGHI_MAT' && !l.rutLaiYeuCauId).map((l) => (
            <div key={l.id} className="the yeu-cau" data-dich={`nghi-mat-luot-${l.id}`}>
              <div className="xe-dau"><div className="bien-so">{hienThiBienSo(l.bienSo)}</div><span className="nhan nhan-loi">Nghi mất xe</span></div>
              <NghiMat l={l} khiXong={() => void rv.taiLai()} />
            </div>
          ))}

          <h2>Chờ xác nhận ra</h2>
          {rv.duLieu.dangCho.length === 0
            ? <p className="mo">Không có xe nào ở cổng ra.</p>
            : <div className="luoi-xe">{rv.duLieu.dangCho.map((y) => <XacNhanRa key={y.id} y={y} khiXong={() => rv.taiLai()} />)}</div>}

          <h2>Lịch sử ra vào</h2>
          {hoiBao && (
            <HoiXacNhan tieuDe={`Báo mất xe / ra vào sai cho xe ${hienThiBienSo(hoiBao.bienSo)}?`}
              noiDung={<>Lượt vào {dinhDangNgay(hoiBao.thoiGianVao)}. Admin sẽ đối chiếu ảnh ở cổng và liên hệ lại.</>}
              nutDongY="Gửi cảnh báo cho Admin" ban={dangBao !== null} khiHuy={() => setHoiBao(null)}
              khiDongY={() => void baoMat(hoiBao.id, hoiBao.bienSo)} />
          )}
          {rv.duLieu.lichSu.length === 0 ? <p className="mo">Chưa có lượt gửi nào.</p> : (
            <div className="bang-cuon">
              <table className="bang bang-the">
                <thead><tr><th>Biển số</th><th>Vào lúc</th><th>Ra lúc</th><th>Trạng thái</th><th aria-label="Báo mất xe" /></tr></thead>
                <tbody>
                  {rv.duLieu.lichSu.map((l) => (
                    <tr key={l.id} data-dich={`luot-${l.id}`}>
                      <td className="bien-so nho bt-chinh">{hienThiBienSo(l.bienSo)}</td>
                      <td data-nhan="Vào lúc">{dinhDangNgay(l.thoiGianVao)}</td>
                      <td data-nhan="Ra lúc">{dinhDangNgay(l.thoiGianRa)}</td>
                      <td className="bt-tt"><span className={`nhan ${l.trangThai === 'NGHI_MAT' ? 'nhan-loi' : l.trangThai === 'DA_RA' ? 'nhan-ok' : 'nhan-cho'}`}>{TEN_TRANG_THAI_LUOT[l.trangThai]}</span></td>
                      <td className="rv-o-bao bt-nut">{l.dangBaoMat || daBao.has(l.id)
                        ? <span className="nhan nhan-cho">Đã báo, chờ Admin</span>
                        : <button className="rv-nut-bao" disabled={dangBao !== null} title="Xe bị lấy không rõ lý do hoặc lượt ra vào sai"
                            onClick={() => { setKetQuaBao(null); setHoiBao(l); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>⚠ Báo mất / sai</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Mở yêu cầu xác nhận từ thông báo nhưng yêu cầu không còn chờ: nói rõ trạng thái hiện tại, KHÔNG có nút làm tiếp. */
function tinYeuCauDaKetThuc(l: LuotGui): { loai: 'tin' | 'canh-bao'; noiDung: string } {
  const bien = hienThiBienSo(l.bienSo);
  const gio = l.yeuCauHetHanLuc ? new Date(l.yeuCauHetHanLuc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : null;
  if (l.trangThai === 'DA_RA') return { loai: 'tin', noiDung: `Yêu cầu xác nhận của xe ${bien} đã xong: xe đã ra bãi lúc ${dinhDangNgay(l.thoiGianRa)}.` };
  if (l.trangThai === 'NGHI_MAT') return { loai: 'canh-bao', noiDung: `Xe ${bien} đã được báo "Không phải tôi". ${l.giuXeLuc ? 'Bảo vệ đã giữ xe và đưa về bãi.' : 'Cổng không mở, bảo vệ đang giữ xe để kiểm tra.'}` };
  if (l.yeuCauKetQua === 'HET_HAN')
    return { loai: 'canh-bao', noiDung: `Yêu cầu xác nhận của xe ${bien} đã hết hạn${gio ? ` lúc ${gio}` : ''}, cổng không mở. Admin đang xử lý.` };
  return { loai: 'tin', noiDung: `Yêu cầu xác nhận của xe ${bien} đã kết thúc. Trạng thái hiện tại: ${TEN_TRANG_THAI_LUOT[l.trangThai]}.` };
}

function ChoThanhToan({ l }: { l: LuotGui }) {
  return (
    <div className="the yeu-cau yeu-cau-khach" data-dich={`tra-luot-${l.id}`}>
      <div className="xe-dau">
        <div>
          <div className="mo">Xe đang chờ ở cổng ra</div>
          <div className="bien-so">{hienThiBienSo(l.bienSo)}</div>
        </div>
        <span className="nhan nhan-cho">Chờ thanh toán</span>
      </div>
      <p>Gói đã quá hạn{l.phiQuaHan ? `, còn nợ ${dinhDangTien(l.phiQuaHan)}` : ''}. Trả phí trên app, barrier sẽ tự mở.</p>
      <div className="hang-nut"><Link className="nut" to={`/phi-qua-han/${l.xeId}`}>Trả phí quá hạn</Link></div>
    </div>
  );
}

/** Vừa báo "Không phải tôi" mà bấm nhầm: 60 giây để rút lại. Cổng KHÔNG tự mở, máy ở cổng thấy lại xe mới hỏi lần nữa. */
function BamNham({ l, khiXong }: { l: LuotGui; khiXong: (tin: { loai: 'tin' | 'canh-bao'; noiDung: string }) => void }) {
  const { services } = useApp();
  const [dangGui, setDangGui] = useState(false);
  async function rutLai() {
    setDangGui(true);
    try {
      await services.congRaVao.rutLaiKhongPhaiToi(l.rutLaiYeuCauId!);
      khiXong({ loai: 'tin', noiDung: `Đã gỡ nghi mất cho xe ${hienThiBienSo(l.bienSo)}. Cổng chưa mở: chờ máy ở cổng hỏi lại rồi bấm "Cho xe ra".` });
    } catch (e) { khiXong({ loai: 'canh-bao', noiDung: (e as Error).message }); }
    finally { setDangGui(false); }
  }
  return (
    <div className="the yeu-cau yeu-cau-khach" data-dich={`nham-luot-${l.id}`}>
      <div className="xe-dau">
        <div>
          <div className="mo">Đã báo không phải bạn, bảo vệ đang giữ xe</div>
          <div className="bien-so">{hienThiBienSo(l.bienSo)}</div>
        </div>
        <DemNguoc soGiay={l.rutLaiConGiay ?? 0} />
      </div>
      <p className="mo">Bấm nhầm thì sửa ngay tại đây. Mỗi lần gửi xe chỉ sửa được một lần.</p>
      <div className="hang-nut"><button className="nut nut-phu" onClick={() => void rutLai()} disabled={dangGui}>Tôi bấm nhầm</button></div>
    </div>
  );
}

function XacNhanRa({ y, khiXong }: { y: YeuCauXacNhan; khiXong: () => void }) {
  const { services } = useApp();
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [hoiKhong, setHoiKhong] = useState(false);

  async function traLoi(dongY: boolean) {
    setLoi(null); setDangGui(true); setHoiKhong(false);
    try { await services.congRaVao.nguoiDungXeTraLoi(y.id, dongY); khiXong(); }
    catch (e) { setLoi((e as Error).message); khiXong(); }
    finally { setDangGui(false); }
  }

  return (
    <div className="the yeu-cau yeu-cau-khach" data-dich={`yc-luot-${y.luotGuiId}`}>
      <div className="xe-dau">
        <div>
          <div className="mo">Xe đang ở cổng ra</div>
          <div className="bien-so">{hienThiBienSo(y.bienSo)}</div>
        </div>
        <DemNguoc soGiay={y.soGiayConLai} />
      </div>
      {y.nguoiDungXeDongY === null ? (
        <>
          <p className="yc-cau-hoi">Bạn có cho xe ra không?</p>
          <AnhCongRa luotGuiId={y.luotGuiId} coAnh={!!y.coAnhRa} />
          <p className="mo">Xem ảnh xem có đúng xe và đúng người bạn cho mượn không. Quá 60 giây không trả lời thì barrier không mở.</p>
          {!hoiKhong && <div className="hang-nut">
            <button className="nut" onClick={() => traLoi(true)} disabled={dangGui}>Cho xe ra</button>
            <button className="nut nut-nguy" onClick={() => setHoiKhong(true)} disabled={dangGui}>Không phải tôi, giữ xe lại</button>
          </div>}
          {/* Hỏi lại ngay trong thẻ: hộp confirm của trình duyệt làm đứng đồng hồ đếm ngược */}
          {hoiKhong && <HoiXacNhan tieuDe="Giữ xe lại ở cổng?" noiDung="Xe bị coi là nghi mất, bảo vệ giữ xe và Admin được báo ngay."
            nutDongY="Đúng, giữ xe lại" ban={dangGui} khiHuy={() => setHoiKhong(false)} khiDongY={() => void traLoi(false)} />}
        </>
      ) : <p className="mo">Đã được {y.nguoiDungXeTraLoi ?? 'người dùng xe'} {y.nguoiDungXeDongY ? 'xác nhận' : 'báo không phải mình'}.</p>}
      {loi && <ThongBao loai="canh-bao">{loi}</ThongBao>}
    </div>
  );
}
