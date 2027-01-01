import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '@/app/AppContext';
import { ThongBao } from '@/shared/ui/ui';
import { useTaiDuLieu } from '@/shared/ui/useTaiDuLieu';
import type { KetQuaNhanDienO, OCamera, VungO, VungOLenh } from '../models';
import { KhungO } from '../components/KhungO';
import { ThuAnhO } from '../components/ThuAnhO';
import { locOMoi, xepTheoHang } from '../utils/tuTimO';
import { oChuaVe, oTaiDiem, vungTuKeo, type Diem } from '../utils/veVung';

type Tin = { loai: 'loi' | 'ok' | 'tin'; noiDung: string } | null;
const phanTram = (v: number) => `${Math.round(v * 100)}%`;
const TEN_TT = { TRONG: 'Trống', CO_XE: 'Có xe' } as const;

/**
 * Camera ô đỗ khu ô tô (module 10). Camera tự quét của khu đã tự tìm ô; trang này để xem, sửa hoặc vẽ tay khi cần:
 *  0. "Tự tìm ô": khoanh sẵn ô trống và ô có xe trên ảnh cho các ô chưa có vị trí, Admin xem lại rồi lưu.
 *  1. Tải ảnh camera giám sát của khu, chọn ô (A01, A02...) rồi kéo chuột quanh ô đó trên ảnh; vẽ xong tự nhảy sang ô kế tiếp.
 *     Bấm "Lưu vị trí ô": AI xem từng khung, xanh = trống, đỏ = có xe.
 *  2. Các lần sau: tải ảnh mới, bấm "Cập nhật trạng thái ô": ô nào AI thấy khác trạng thái đang lưu thì đổi (nguồn AI),
 *     sơ đồ từng ô và trang Tìm xe thấy ngay. Camera bị xê dịch thì phải vẽ lại.
 */
export function AdminCameraOPage() {
  const { services } = useApp();
  const ch = useTaiDuLieu(() => services.baiXe.layCauHinh());
  /** thu: thử ảnh bất kỳ, không gắn khu, không đổi dữ liệu. */
  const [cheDo, setCheDo] = useState<'khu' | 'thu'>('khu');
  const oFile = useRef<HTMLInputElement>(null);
  const [khuId, setKhuId] = useState(0);
  const [dsO, setDsO] = useState<OCamera[]>([]);
  const [anh, setAnh] = useState<File | null>(null);
  const [urlAnh, setUrlAnh] = useState<string | null>(null);
  const [kq, setKq] = useState<KetQuaNhanDienO | null>(null);
  /** Ô đang chọn để vẽ (oId). */
  const [chon, setChon] = useState<number | null>(null);
  const [keo, setKeo] = useState<{ tu: Diem; den: Diem } | null>(null);
  /** Thay đổi chưa lưu: oId → vùng mới (null = bỏ vùng). */
  const [doi, setDoi] = useState<Map<number, VungO | null>>(new Map());
  const [dang, setDang] = useState(false);
  const [tin, setTin] = useState<Tin>(null);

  // Khu ô tô đang dùng có ô (mô hình học ô đỗ ô tô)
  const dsKhu = useMemo(() => {
    const d = ch.duLieu;
    if (!d) return [];
    const oTo = new Set(d.loaiXe.filter((l) => l.ten === 'O_TO').map((l) => l.id));
    return d.khu.filter((k) => k.dangDung && oTo.has(k.loaiXeId) && k.soO > 0);
  }, [ch.duLieu]);
  useEffect(() => { if (!khuId && dsKhu.length) setKhuId(dsKhu[0].id); }, [khuId, dsKhu]);

  useEffect(() => {
    if (!khuId) return;
    setKq(null); setChon(null); setKeo(null); setDsO([]); setDoi(new Map()); setTin(null);
    let conDung = true; // đổi khu nhanh: bỏ câu trả lời của khu cũ
    services.baiXe.layVungO(khuId).then((d) => { if (conDung) setDsO(d); })
      .catch((e: Error) => { if (conDung) setTin({ loai: 'loi', noiDung: e.message }); });
    return () => { conDung = false; };
  }, [khuId, services.baiXe]);

  useEffect(() => () => { if (urlAnh) URL.revokeObjectURL(urlAnh); }, [urlAnh]);

  // Vùng đang hiển thị của mỗi ô = vùng đã lưu, đè bởi thay đổi chưa lưu
  const vungHienTai = useMemo(() => {
    const m = new Map<number, VungO | null>(dsO.map((o) => [o.oId, o.vung]));
    doi.forEach((v, id) => m.set(id, v));
    return m;
  }, [dsO, doi]);
  const soDaLuu = dsO.filter((o) => o.vung).length;
  const soCoVung = [...vungHienTai.values()].filter(Boolean).length;
  const maO = useMemo(() => new Map(dsO.map((o) => [o.oId, o.maO])), [dsO]);
  const aiCuaO = useMemo(() => new Map((kq?.o ?? []).map((o) => [o.oId, o])), [kq]);

  async function chay(file: File, apDung: boolean) {
    if (!khuId) return;
    setDang(true); setTin(null);
    try {
      const r = await services.baiXe.nhanDienO(khuId, file, apDung);
      setKq(r);
      if (apDung) {
        setDsO(r.o);
        setTin({ loai: 'ok', noiDung: r.soODaCapNhat ? `Đã cập nhật ${r.soODaCapNhat} ô theo ảnh.` : 'Trạng thái các ô đã đúng với ảnh, không ô nào phải đổi.' });
      }
    } catch (e) { setTin({ loai: 'loi', noiDung: (e as Error).message }); }
    finally { setDang(false); }
  }

  function chonAnh(f: File | undefined) {
    if (!f) return;
    setAnh(f);
    setUrlAnh(URL.createObjectURL(f));
    setKq(null); setKeo(null);
    if (soDaLuu) void chay(f, false);
    else {
      setTin({ loai: 'tin', noiDung: 'Khu này chưa ô nào có vị trí. Bấm "Tự tìm ô" để AI khoanh sẵn, hoặc kéo chuột quanh từng ô, rồi bấm "Lưu vị trí ô".' });
      setChon((c) => c ?? oChuaVe(dsO, vungHienTai, null));
    }
  }

  /** Khoanh sẵn các ô trên ảnh cho những ô chưa có vị trí (chưa lưu). */
  async function tuTim() {
    if (!anh) return;
    setDang(true); setTin(null);
    try {
      const con = dsO.filter((o) => !vungHienTai.get(o.oId));
      const thay = locOMoi(await services.baiXe.timO(anh), [...vungHienTai.values()].filter((v) => v != null));
      const moi = xepTheoHang(thay.slice(0, con.length)); // nhiều hơn số ô còn lại thì lấy chỗ AI chắc nhất
      setDoi((m) => { const n = new Map(m); moi.forEach((x, i) => n.set(con[i].oId, x.vung)); return n; });
      setTin(thay.length > con.length
        ? { loai: 'tin', noiDung: `AI thấy ${thay.length} chỗ nhưng khu chỉ còn ${con.length} ô chưa có vị trí, nên lấy ${con.length} chỗ chắc nhất. Kiểm tra số chỗ của khu, hoặc camera có nhìn sang khu khác không.` }
        : { loai: 'tin', noiDung: moi.length ? `Đã khoanh ${moi.length} ô. Xem lại rồi bấm "Lưu vị trí ô".` : 'Không thấy thêm ô nào ngoài các ô đã có vị trí.' });
    } catch (e) { setTin({ loai: 'loi', noiDung: (e as Error).message }); }
    finally { setDang(false); }
  }

  function gan(oId: number, v: VungO | null) { setDoi((m) => new Map(m).set(oId, v)); }

  const diem = (e: PointerEvent<HTMLDivElement>): Diem => {
    const k = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - k.left) / k.width, y: (e.clientY - k.top) / k.height };
  };
  function nhan(e: PointerEvent<HTMLDivElement>) {
    if (dang || e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = diem(e);
    setKeo({ tu: d, den: d });
  }
  function tha(e: PointerEvent<HTMLDivElement>) {
    if (!keo) return;
    const d = diem(e), v = vungTuKeo(keo.tu, d);
    setKeo(null);
    if (!v) { // bấm (không kéo): chọn ô có khung ở chỗ đó
      const id = oTaiDiem(d, vungHienTai);
      if (id != null) setChon(id);
      return;
    }
    if (chon == null) { setTin({ loai: 'tin', noiDung: 'Chọn ô trong danh sách trước, rồi kéo chuột quanh ô đó trên ảnh.' }); return; }
    const daCo = !!vungHienTai.get(chon);
    gan(chon, v);
    if (!daCo) setChon(oChuaVe(dsO, new Map(vungHienTai).set(chon, v), chon)); // vẽ lại ô cũ thì đứng yên ở ô đó
  }

  async function luu() {
    if (!doi.size) return;
    const ds: VungOLenh[] = [...doi].map(([oId, v]) => ({ oId, x: v?.x ?? null, y: v?.y ?? null, rong: v?.rong ?? null, cao: v?.cao ?? null, goc: v?.goc }));
    setDang(true);
    try {
      const so = await services.baiXe.ganVungO(khuId, ds);
      setDsO(await services.baiXe.layVungO(khuId));
      setDoi(new Map());
      setTin({ loai: 'ok', noiDung: `Đã lưu vị trí ${so} ô.` });
      if (!ds.some((d) => d.x != null) && !dsO.some((o) => o.vung && !doi.has(o.oId))) setKq(null); // không còn khung nào
      else if (anh) {
        const r = await services.baiXe.nhanDienO(khuId, anh, false); // xem lại theo khung vừa lưu
        setKq(r);
      }
    } catch (e) { setTin({ loai: 'loi', noiDung: (e as Error).message }); }
    finally { setDang(false); }
  }

  const vungKeo = keo && vungTuKeo(keo.tu, keo.den);

  if (ch.loi) return <ThongBao loai="loi">{ch.loi}</ThongBao>;

  return (
    <div className="co-trang">
      <div className="tieu-de-trang">
        <div>
          <h1>Camera ô đỗ</h1>
        </div>
        {cheDo === 'khu' && dsKhu.length > 0 && (
          <label className="co-khu">Khu
            <select value={khuId} onChange={(e) => setKhuId(Number(e.target.value))}>
              {dsKhu.map((k) => <option key={k.id} value={k.id}>{k.ten}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="hang-nut co-che-do" role="group" aria-label="Chế độ">
        <button type="button" className={`nut nut-nho ${cheDo === 'khu' ? '' : 'nut-phu'}`} aria-pressed={cheDo === 'khu'} onClick={() => setCheDo('khu')}>Ô của khu</button>
        <button type="button" className={`nut nut-nho ${cheDo === 'thu' ? '' : 'nut-phu'}`} aria-pressed={cheDo === 'thu'} onClick={() => setCheDo('thu')}>Thử ảnh / video</button>
      </div>
      {cheDo === 'thu' && <ThuAnhO />}

      {cheDo === 'khu' && <>
      {!ch.dangTai && dsKhu.length === 0 && <ThongBao loai="tin">Chưa có khu ô tô nào có ô. Thêm ô ở trang Quản lý bãi trước.</ThongBao>}
      {tin && <ThongBao loai={tin.loai}>{tin.noiDung}</ThongBao>}

      {khuId > 0 && (
        <div className="co-luoi">
          <section className="the co-anh-the">
            <div className="hang-nut co-thanh">
              <button className="nut" disabled={dang} onClick={() => oFile.current?.click()}>{anh ? 'Chọn ảnh khác' : 'Tải ảnh camera'}</button>
              <button className="nut nut-phu" disabled={dang || !anh || !soDaLuu || doi.size > 0} onClick={() => anh && void chay(anh, true)}
                title={doi.size ? 'Lưu vị trí ô trước' : !soDaLuu ? 'Chưa ô nào có vị trí trên ảnh' : ''}>Cập nhật trạng thái ô</button>
              <button className="nut nut-phu" disabled={dang || !anh || soCoVung >= dsO.length} onClick={() => void tuTim()}>Tự tìm ô</button>
              <input ref={oFile} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => { chonAnh(e.target.files?.[0]); e.target.value = ''; }} />
              {dang && <span className="mo">AI đang xem ảnh…</span>}
            </div>

            {urlAnh ? (
              <div className="co-khung-anh" onPointerDown={nhan} onPointerMove={(e) => { if (keo) setKeo({ ...keo, den: diem(e) }); }}
                onPointerUp={tha} onPointerCancel={() => setKeo(null)}
                style={{ cursor: chon != null ? 'crosshair' : 'pointer', touchAction: chon != null ? 'none' : 'auto', userSelect: 'none' }}>
                <img src={urlAnh} alt="Ảnh camera giám sát" draggable={false} />
                {/* Xanh: AI thấy trống, đỏ: có xe. Trắng: AI không thấy hoặc chưa xem. Vàng: chưa lưu. */}
                {[...vungHienTai].map(([id, v]) => {
                  if (!v) return null;
                  const ai = doi.has(id) ? undefined : aiCuaO.get(id);
                  return (
                    <KhungO key={id} vung={v} cho={doi.has(id)} coXe={ai?.trangThaiAi ? ai.trangThaiAi === 'CO_XE' : null} chon={id === chon} nho={soCoVung > 20}>
                      {maO.get(id)}{ai?.trangThaiAi && ai.doTinCay != null ? ` ${phanTram(ai.doTinCay)}` : ''}
                    </KhungO>
                  );
                })}
                {vungKeo && <KhungO vung={vungKeo} cho>{chon != null ? maO.get(chon) : '?'}</KhungO>}
              </div>
            ) : (
              <div className="co-trong-anh">
                <p>Ảnh camera giám sát của khu: JPEG / PNG, chụp từ trên cao, rõ vạch ô.</p>
                <p className="mo">Ảnh không lưu trên máy chủ.</p>
              </div>
            )}

            {kq && (
              <div className="co-chu-thich">
                <span><i className="co-mau trong" /> Trống: {kq.soKhungTrong}</span>
                <span><i className="co-mau co-xe" /> Có xe: {kq.soKhungCoXe}</span>
                <span><i className="co-mau vung" /> Ô đã có vị trí: {soCoVung}/{dsO.length}</span>
              </div>
            )}
          </section>

          <aside className="co-ben">
            <div className="the co-huong-dan">
              <h3>Cách dùng</h3>
              <ol>
                <li><b>Thường không cần làm gì:</b> camera của khu tự tìm ô khi quét. Chỉ dùng trang này khi ô bị sai hoặc thiếu.</li>
                <li>Tải ảnh camera, bấm <b>Tự tìm ô</b>; hoặc vẽ tay: chọn ô ở danh sách dưới, <b>kéo chuột quanh ô đó</b> trên ảnh. Khung ôm vừa vạch ô, đừng lấn sang xe bên cạnh.</li>
                <li>Bấm <b>Lưu vị trí ô</b>. AI xem từng khung: <b className="co-chu-trong">xanh</b> trống, <b className="chu-loi">đỏ</b> có xe.</li>
                <li>Các lần sau chỉ cần tải ảnh mới và bấm <b>Cập nhật trạng thái ô</b>. Camera xê dịch thì bấm <b>Bỏ hết vị trí</b> rồi Lưu, camera sẽ tìm lại.</li>
              </ol>
            </div>

            <div className="hang-nut">
              <button className="nut nut-nho" disabled={dang || !doi.size} onClick={() => void luu()}>Lưu vị trí ô{doi.size ? ` (${doi.size})` : ''}</button>
              {soCoVung > 0 && <button className="nut nut-phu nut-nho" disabled={dang} onClick={() => setDoi(new Map(dsO.filter((o) => o.vung).map((o) => [o.oId, null])))}>Bỏ hết vị trí</button>}
              {doi.size > 0 && <button className="nut nut-phu nut-nho" disabled={dang} onClick={() => setDoi(new Map())}>Huỷ thay đổi</button>}
            </div>

            <div className="the co-ds">
              <h3>Ô của khu</h3>
              <ul>
                {dsO.map((o) => {
                  const ai = aiCuaO.get(o.oId);
                  const v = vungHienTai.get(o.oId);
                  return (
                    <li key={o.oId}>
                      <button className={`nut nut-nho ${chon === o.oId ? '' : 'nut-phu'}`} aria-pressed={chon === o.oId}
                        title={`Chọn ô ${o.maO} để vẽ`} onClick={() => setChon(chon === o.oId ? null : o.oId)}>{o.maO}</button>
                      <span className={`nhan ${o.trangThai === 'CO_XE' ? 'nhan-loi' : 'nhan-ok'}`}>{TEN_TT[o.trangThai]}</span>
                      <span className="mo co-ai">
                        {!v ? 'chưa có vị trí' : doi.has(o.oId) ? 'chưa lưu' : ai?.trangThaiAi ? `AI: ${TEN_TT[ai.trangThaiAi]}${ai.daCapNhat ? ' · vừa đổi' : ''}` : kq ? 'AI không thấy ô này' : 'có vị trí'}
                      </span>
                      {v && <button className="nut-x" title={`Bỏ vị trí ô ${o.maO}`} aria-label={`Bỏ vị trí ô ${o.maO}`} onClick={() => gan(o.oId, null)}>×</button>}
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      )}
      </>}
    </div>
  );
}

