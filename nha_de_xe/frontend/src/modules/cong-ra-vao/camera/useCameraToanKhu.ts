import { useCallback, useEffect, useRef, useState } from 'react';
import { cameraDaNho, lietKeCamera, nhoCamera, nhoDaTat, NguonWebcam, type INguonHinh } from './nguonHinh';

/** tat: người trực đã tắt · mat: không mở được hoặc camera bị rút dây (xem loi). Không có trong danh sách: chưa chọn camera. */
export interface CameraMo { tt: 'dang-mo' | 'song' | 'mat' | 'tat'; video: HTMLVideoElement | null; loi: string | null }

const LOI_QUYEN = 'Chưa cho phép dùng camera: bấm biểu tượng camera trên thanh địa chỉ để cho phép.';

/**
 * Các camera toàn khu cắm vào chính máy giám sát, mỗi vị trí một camera. Trình duyệt nhớ camera của từng vị trí và tự mở lại.
 * Hình được giữ ở đây chứ không ở từng khung, nên đổi trang hay phóng to không phải mở lại camera.
 */
export function useCameraToanKhu(viTri: string[]) {
  const [ds, setDs] = useState<Record<string, CameraMo>>({});
  const [thietBi, setThietBi] = useState<{ id: string; ten: string }[]>([]);
  const dangMo = useRef(new Map<string, { nguon: INguonHinh; video: HTMLVideoElement }>());
  const dat = (id: string, c: CameraMo) => setDs((cu) => ({ ...cu, [id]: c }));
  const quetThietBi = useCallback(() => void lietKeCamera().then(setThietBi).catch(() => setThietBi([])), []);

  const dong = useCallback((id: string) => {
    const c = dangMo.current.get(id);
    dangMo.current.delete(id);
    c?.nguon.dong(c.video);
  }, []);

  const mo = useCallback((id: string, nguon: INguonHinh) => {
    dong(id);
    const video = document.createElement('video');
    video.playsInline = true;
    dangMo.current.set(id, { nguon, video });
    const conDung = () => dangMo.current.get(id)?.video === video;
    dat(id, { tt: 'dang-mo', video: null, loi: null });
    nguon.mo(video).then(() => {
      if (!conDung()) return;
      nhoCamera(`toan-khu.${id}`, video);
      if (video.srcObject instanceof MediaStream) video.srcObject.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (conDung()) dat(id, { tt: 'mat', video: null, loi: 'Camera bị ngắt: kiểm tra dây rồi mở lại.' });
      });
      dat(id, { tt: 'song', video, loi: null });
      quetThietBi();
    }).catch((e: Error) => { if (conDung()) dat(id, { tt: 'mat', video: null, loi: e.name === 'NotAllowedError' ? LOI_QUYEN : e.message }); });
  }, [dong, quetThietBi]);

  const tat = useCallback((id: string) => { dong(id); nhoDaTat(`toan-khu.${id}`); dat(id, { tt: 'tat', video: null, loi: null }); }, [dong]);

  const khoa = viTri.join('|');
  useEffect(() => {
    for (const id of khoa ? khoa.split('|') : []) {
      const cam = cameraDaNho(`toan-khu.${id}`);
      if (cam && !dangMo.current.has(id)) mo(id, new NguonWebcam(cam, 'Camera đã chọn'));
    }
  }, [khoa, mo]);
  useEffect(() => {
    quetThietBi();
    const giu = dangMo.current;
    return () => { for (const id of [...giu.keys()]) dong(id); };
  }, [quetThietBi, dong]);

  return { ds, thietBi, mo, tat };
}
