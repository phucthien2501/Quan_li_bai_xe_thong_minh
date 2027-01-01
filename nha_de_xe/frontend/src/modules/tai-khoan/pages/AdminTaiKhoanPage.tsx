import { useState, type FormEvent } from 'react';
import { DangTai, ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import { useApp } from '@/app/AppContext';
import { dinhDangNgay } from '@/shared/utils/format';
import type { TaiKhoanAdmin } from '../services/adminTaiKhoanService';
import { LOAI_O_TO } from '@/modules/tim-xe/soDoBai';
import { ONhapSdt } from '@/shared/ui/ONhapSdt';
import { hienThiSdt, loiSdt } from '@/shared/utils/sdt';

const TOAN_BAI = 'toan-bai';

/** Admin: danh sách tài khoản, tìm theo tên / SĐT, khoá, mở khoá và xoá (không khoá, không xoá được tài khoản quản trị). */
export function AdminTaiKhoanPage() {
  const { services } = useApp();
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState({ tuKhoa: '', trangThai: '' });
  const ds = useTaiDuLieu(() => services.adminTaiKhoan.layDanhSach(loc.tuKhoa, loc.trangThai), [loc]);
  const [loi, setLoi] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [suaId, setSuaId] = useState<number | null>(null);
  const [suaForm, setSuaForm] = useState({ hoTen: '', sdt: '', email: '' });
  const [dangLuuSua, setDangLuuSua] = useState(false);
  const [matKhauTam, setMatKhauTam] = useState<{ ten: string; dangNhap: string; mk: string } | null>(null);
  const [daChep, setDaChep] = useState(false);
  const [viTri, setViTri] = useState(''); // '' chưa chọn · TOAN_BAI · 'VAO' / 'RA' (cổng) · id khu
  const dsKhu = useTaiDuLieu(() => services.timXe.laySoXeKhu());
  const khu = dsKhu.duLieu?.khu ?? [];
  const daCo = (khuId: number) => ds.duLieu?.some((t) => t.khuTrucId === khuId && t.trangThai !== 'KHOA') ? ' (đã có tài khoản)' : '';
  const daCoCong = (cong: 'VAO' | 'RA') => ds.duLieu?.some((t) => t.congTruc === cong && t.trangThai !== 'KHOA') ? ' (đã có tài khoản)' : '';
  const chonKhu = (k: { id: number; ten: string }) => <option key={k.id} value={k.id}>{k.ten}{daCo(k.id)}</option>;
  const [dangTaoBaoVe, setDangTaoBaoVe] = useState(false);

  /** Admin tạo tài khoản bảo vệ theo khu trực; mật khẩu chỉ hiển thị một lần. */
  async function taoTaiKhoanBaoVe(e: FormEvent) {
    e.preventDefault(); setLoi(null); setOk(null); setMatKhauTam(null); setDaChep(false);
    if (!viTri) { setLoi('Chọn chỗ trực cho tài khoản bảo vệ.'); return; }
    setDangTaoBaoVe(true);
    try {
      const kq = await services.adminTaiKhoan.taoBaoVe(viTri === TOAN_BAI ? { toanBai: true } : viTri === 'VAO' || viTri === 'RA' ? { cong: viTri } : { khuId: Number(viTri) });
      setMatKhauTam({ ten: kq.hoTen, dangNhap: kq.tenDangNhap, mk: kq.matKhauTam });
      setOk(`Đã tạo tài khoản ${kq.hoTen}. Tên đăng nhập: ${kq.tenDangNhap}.`);
      setViTri('');
      await ds.taiLai();
    } catch (e) { setLoi((e as Error).message); }
    finally { setDangTaoBaoVe(false); }
  }

  /** Cấp lại mật khẩu tạm sau khi xác minh danh tính nhân viên/người dùng. */
  async function capMatKhauTam(t: TaiKhoanAdmin) {
    if (!confirm(`Cấp mật khẩu tạm cho ${t.hoTen} (${t.tenDangNhap ?? t.sdt})?\n\nPhiên đang đăng nhập sẽ bị thu hồi, mật khẩu cũ hết hiệu lực và tài khoản phải đổi mật khẩu ngay lần tiếp theo.`)) return;
    setLoi(null); setOk(null); setMatKhauTam(null); setDaChep(false);
    try {
      const { matKhauTam: mk } = await services.adminTaiKhoan.capMatKhauTam(t.id);
      setMatKhauTam({ ten: t.hoTen, dangNhap: t.tenDangNhap ?? t.sdt, mk });
      await ds.taiLai();
    } catch (e) { setLoi((e as Error).message); }
  }

  async function doi(id: number, ten: string, khoa: boolean) {
    if (khoa && !confirm(`Khoá tài khoản ${ten}? Người này sẽ bị đăng xuất và không đăng nhập được.`)) return;
    setLoi(null); setOk(null);
    try {
      await (khoa ? services.adminTaiKhoan.khoa(id) : services.adminTaiKhoan.moKhoa(id));
      setOk(`${khoa ? 'Đã khoá' : 'Đã mở khoá'} ${ten}.`);
      await ds.taiLai();
    } catch (e) { setLoi((e as Error).message); }
  }

  async function xoa(t: TaiKhoanAdmin) {
    if (!confirm(`Xoá tài khoản ${t.hoTen} (${t.tenDangNhap ?? t.sdt})?\n\nKhông khôi phục được. Lịch sử gửi xe và thanh toán (nếu có) vẫn giữ, nhưng không còn tên và số điện thoại. Xe đã đăng ký bị xoá, nhóm do người này làm chủ bị giải tán. Chỉ muốn chặn tạm thời thì dùng Khoá.`)) return;
    setLoi(null); setOk(null); setMatKhauTam(null);
    try {
      const { xoaHan } = await services.adminTaiKhoan.xoa(t.id);
      setOk(`Đã xoá tài khoản ${t.hoTen}.${xoaHan ? '' : ' Lịch sử gửi xe và thanh toán vẫn giữ, không còn thông tin cá nhân.'}`);
      await ds.taiLai();
    } catch (e) { setLoi((e as Error).message); }
  }

  async function luuSua(id: number) {
    setLoi(null); setOk(null);
    const ls = loiSdt(suaForm.sdt); if (ls) { setLoi(ls); return; }
    setDangLuuSua(true);
    try {
      await services.adminTaiKhoan.sua(id, suaForm);
      setOk('Đã cập nhật thông tin tài khoản.'); setSuaId(null); await ds.taiLai();
    } catch (e) { setLoi((e as Error).message); }
    finally { setDangLuuSua(false); }
  }

  return (
    <>
      <h1>Quản lý tài khoản</h1>
      <section className="the" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>Tạo tài khoản bảo vệ</h2>
        <p className="mo">Mỗi cổng, mỗi khu một tài khoản, chỉ mở được màn hình camera của chỗ đó. Tài khoản giám sát thấy mọi camera nhưng chỉ xem. Không có quyền quản trị. Mật khẩu tạm tạo ngẫu nhiên, phải đổi khi đăng nhập lần đầu.</p>
        <form className="form tk-form" onSubmit={(e) => void taoTaiKhoanBaoVe(e)}>
          <label>Chỗ trực
            <select required value={viTri} onChange={(e) => setViTri(e.target.value)}>
              <option value="" disabled>Chọn cổng, khu hoặc giám sát</option>
              <option value={TOAN_BAI}>Giám sát toàn bãi (chỉ xem)</option>
              <optgroup label="Cổng">
                <option value="VAO">Cổng vào{daCoCong('VAO')}</option>
                <option value="RA">Cổng ra{daCoCong('RA')}</option>
              </optgroup>
              <optgroup label="Khu xe máy">{khu.filter((k) => k.loaiXeId !== LOAI_O_TO).map(chonKhu)}</optgroup>
              <optgroup label="Khu ô tô">{khu.filter((k) => k.loaiXeId === LOAI_O_TO).map(chonKhu)}</optgroup>
            </select>
          </label>
          <div className="hang-nut"><button className="nut" disabled={dangTaoBaoVe || !viTri}>{dangTaoBaoVe ? 'Đang tạo tài khoản…' : 'Tạo tài khoản bảo vệ'}</button></div>
        </form>
      </section>
      <form className="the hang-form" onSubmit={(e) => { e.preventDefault(); setLoc({ ...loc, tuKhoa }); }}>
        <input value={tuKhoa} onChange={(e) => setTuKhoa(e.target.value)} placeholder="Tìm theo tên, số điện thoại hoặc tên đăng nhập" />
        <select value={loc.trangThai} onChange={(e) => setLoc({ ...loc, trangThai: e.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          <option value="HOAT_DONG">Đang hoạt động</option>
          <option value="KHOA">Đã khoá</option>
        </select>
        <button className="nut">Tìm</button>
      </form>
      {ok && <ThongBao loai="ok">{ok}</ThongBao>}
      {loi && <ThongBao loai="loi">{loi}</ThongBao>}
      {matKhauTam && (
        <div className="the mk-tam" role="status">
          <div className="mk-tam-chu">
            <strong>Mật khẩu tạm của {matKhauTam.ten} (đăng nhập: {matKhauTam.dangNhap})</strong>
            <p className="mo">Chỉ hiện một lần. Tài khoản phải đặt mật khẩu mới khi đăng nhập.</p>
          </div>
          <code className="mk-tam-ma">{matKhauTam.mk}</code>
          <div className="hang-nut">
            <button className="nut nut-nho" onClick={() => void navigator.clipboard?.writeText(matKhauTam.mk).then(() => setDaChep(true)).catch(() => { /* trình duyệt chặn: Admin tự chép */ })}>
              {daChep ? 'Đã chép ✓' : 'Sao chép'}
            </button>
            <button className="nut nut-phu nut-nho" onClick={() => setMatKhauTam(null)}>Đóng</button>
          </div>
        </div>
      )}
      {ds.loi && <ThongBao loai="loi">{ds.loi}</ThongBao>}
      {ds.dangTai && !ds.duLieu && <DangTai />}
      {ds.duLieu && (
        <div className="bang-cuon">
          <table className="bang">
            <thead><tr><th>Người dùng</th><th>SĐT / tên đăng nhập</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th className="tka-cot-nut">Thao tác</th></tr></thead>
            <tbody>
              {ds.duLieu.map((t) => (
                <tr key={t.id}>
                  <td className="tka-nguoi">{suaId === t.id ? <div className="tka-sua">
                      <input aria-label="Họ tên" placeholder="Họ tên" value={suaForm.hoTen} onChange={(e) => setSuaForm({ ...suaForm, hoTen: e.target.value })} />
                      <input aria-label="Email" placeholder="Email" type="email" value={suaForm.email} onChange={(e) => setSuaForm({ ...suaForm, email: e.target.value })} />
                    </div> : <>
                      <strong>{t.hoTen}</strong>{t.vaiTro === 'ADMIN' && <span className="nhan nhan-tin tka-vai">Quản trị</span>}{t.vaiTro === 'BAO_VE' && <span className="nhan nhan-cho tka-vai">Bảo vệ</span>}
                      <span className="tka-email">{t.vaiTro === 'BAO_VE' ? (t.khuTrucId ? 'Chỉ màn hình camera của khu' : t.congTruc ? 'Chỉ màn hình của cổng' : 'Giám sát toàn bãi, chỉ xem') : t.email ?? 'Chưa có email'}</span>
                    </>}</td>
                  <td>{suaId === t.id ? <ONhapSdt aria-label="Số điện thoại" id={`sdt-${t.id}`} value={suaForm.sdt} onChange={(v) => setSuaForm({ ...suaForm, sdt: v })} /> : t.tenDangNhap ? <code>{t.tenDangNhap}</code> : hienThiSdt(t.sdt)}</td>
                  <td>
                    <div className="tka-tt">
                      <span className={`nhan ${t.trangThai === 'KHOA' ? 'nhan-loi' : 'nhan-ok'}`}>{t.trangThai === 'KHOA' ? 'Đã khoá' : 'Hoạt động'}</span>
                      {t.dangTamKhoaDangNhap && <span className="nhan nhan-cho" title="Nhập sai mật khẩu nhiều lần, tạm khoá đăng nhập một lúc">Tạm khoá đăng nhập</span>}
                    </div>
                  </td>
                  <td>{dinhDangNgay(t.dangNhapLuc)}</td>
                  <td className="tka-cot-nut">
                    {suaId === t.id ? (
                      <div className="hang-nut tka-nut">
                        <button className="nut nut-nho" disabled={dangLuuSua} onClick={() => void luuSua(t.id)}>Lưu</button>
                        <button className="nut nut-phu nut-nho" onClick={() => setSuaId(null)}>Huỷ</button>
                      </div>
                    ) : <div className="hang-nut tka-nut">
                      {!t.tenDangNhap && <button className="nut nut-phu nut-nho" onClick={() => { setSuaId(t.id); setSuaForm({ hoTen: t.hoTen, sdt: t.sdt, email: t.email ?? '' }); }}>Sửa</button>}
                      {t.vaiTro !== 'ADMIN' && t.trangThai !== 'KHOA' && (
                        <button className="nut nut-phu nut-nho" title="Cấp mật khẩu tạm (khách quên mật khẩu, không nhận được email)" onClick={() => void capMatKhauTam(t)}>🔑 Mật khẩu tạm</button>
                      )}
                      {t.vaiTro !== 'ADMIN' && (t.trangThai === 'KHOA'
                        ? <button className="nut nut-phu nut-nho" onClick={() => void doi(t.id, t.hoTen, false)}>Mở khoá</button>
                        : <button className="nut nut-nguy nut-nho" onClick={() => void doi(t.id, t.hoTen, true)}>Khoá</button>)}
                      {t.vaiTro !== 'ADMIN' && <button className="nut nut-nguy nut-nho" onClick={() => void xoa(t)}>Xoá</button>}
                    </div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
