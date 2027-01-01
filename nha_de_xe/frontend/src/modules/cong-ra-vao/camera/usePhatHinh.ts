import { useEffect, useRef, type RefObject } from 'react';
import { useApp } from '@/app/AppContext';
import { chupKhung } from './nguonHinh';

const CHU_KY_MS = 2_000;

/** Webcam bị rút dây: thẻ video vẫn giữ khung cuối. Không gửi khung đó, để giám sát báo mất tín hiệu. */
const conHinh = (v: HTMLVideoElement) => v.readyState >= 2 && (!(v.srcObject instanceof MediaStream) || v.srcObject.active);

/**
 * Gửi hình camera của máy trạm về màn hình giám sát tổng, 2 giây một khung nhỏ. Độc lập với việc quét AI: tạm dừng quét vẫn có hình.
 * bat: camera đang mở. Chuyển từ bật sang tắt thì báo máy chủ xoá hình, giám sát hiện "Đã tắt".
 */
export function usePhatHinh(khoa: string | null, video: RefObject<HTMLVideoElement>, bat: boolean, ketQua: string | null) {
  const { services } = useApp();
  const ketQuaMoi = useRef(ketQua);
  ketQuaMoi.current = ketQua;
  /** Các lời gọi nối đuôi nhau, để khung gửi dở không tới sau lệnh tắt. */
  const hang = useRef<Promise<unknown>>(Promise.resolve());
  const dangPhat = useRef<string | null>(null);

  useEffect(() => {
    if (!khoa) return;
    if (!bat) {
      if (dangPhat.current === khoa) {
        dangPhat.current = null;
        hang.current = hang.current.then(() => services.khungHinh.tat(khoa)).catch(() => { /* mất mạng: giám sát tự báo mất tín hiệu */ });
      }
      return;
    }
    dangPhat.current = khoa;
    let conDung = true, dangGui = false;
    const canvas = document.createElement('canvas');
    const gui = () => {
      if (dangGui) return;
      dangGui = true;
      hang.current = hang.current.then(async () => {
        const v = video.current;
        if (!conDung || !v || !conHinh(v)) return;
        const anh = await chupKhung(v, canvas, 720, 0.6);
        if (anh && conDung) await services.khungHinh.gui(khoa, anh, ketQuaMoi.current);
      }).catch(() => { /* mất mạng một lúc: khung sau gửi lại */ }).finally(() => { dangGui = false; });
    };
    gui();
    const t = setInterval(gui, CHU_KY_MS);
    return () => { conDung = false; clearInterval(t); };
  }, [khoa, bat, video, services]);
}
