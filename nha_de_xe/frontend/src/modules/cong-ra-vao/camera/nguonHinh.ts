/**
 * Nguồn hình cho màn hình camera cổng (SOLID: trang chỉ biết INguonHinh).
 * Thêm nguồn mới (VD camera IP qua backend) = thêm một lớp, không sửa trang.
 */
export interface INguonHinh {
  readonly ten: string;
  /** Gắn nguồn vào thẻ <video> và bắt đầu phát. */
  mo(video: HTMLVideoElement): Promise<void>;
  dong(video: HTMLVideoElement): void;
}

/** Webcam / camera USB / điện thoại làm webcam (DroidCam, Iriun). Cần localhost hoặc HTTPS. */
export class NguonWebcam implements INguonHinh {
  private luong: MediaStream | null = null;
  private lanMo = 0;
  constructor(private readonly thietBiId: string | null, readonly ten: string) {}

  async mo(video: HTMLVideoElement) {
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error('Trình duyệt chặn camera: hãy mở trang bằng http://localhost hoặc HTTPS.');
    const lan = ++this.lanMo;
    const luong = await navigator.mediaDevices.getUserMedia({
      video: { ...(this.thietBiId ? { deviceId: { exact: this.thietBiId } } : {}), width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    if (lan !== this.lanMo) { luong.getTracks().forEach((t) => t.stop()); return; } // đã tắt trong lúc camera còn đang khởi động
    this.luong = luong;
    video.srcObject = this.luong;
    video.muted = true;
    await video.play();
  }

  dong(video: HTMLVideoElement) {
    this.lanMo++;
    this.luong?.getTracks().forEach((t) => t.stop());
    this.luong = null;
    video.srcObject = null;
  }
}

/** File video quay ở bãi: phát lặp lại, quét như camera thật (dùng để demo). */
export class NguonFileVideo implements INguonHinh {
  private url: string | null = null;
  constructor(private readonly file: File) {}
  get ten() { return `Video: ${this.file.name}`; }

  async mo(video: HTMLVideoElement) {
    this.url = URL.createObjectURL(this.file);
    video.srcObject = null;
    video.src = this.url;
    video.loop = true;
    video.muted = true;
    await video.play();
  }

  dong(video: HTMLVideoElement) {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

/** Một ảnh chụp bãi, chiếu như camera đứng yên: để thử khi chưa có camera hay video. */
export class NguonFileAnh implements INguonHinh {
  private hen: number | undefined;
  private lanMo = 0;
  constructor(private readonly file: File) {}
  get ten() { return `Ảnh: ${this.file.name}`; }

  async mo(video: HTMLVideoElement) {
    const lan = ++this.lanMo;
    const anh = await createImageBitmap(this.file).catch(() => { throw new Error('Không đọc được ảnh này. Hãy dùng ảnh JPEG hoặc PNG.'); });
    if (lan !== this.lanMo) { anh.close(); return; }
    const c = document.createElement('canvas');
    const tiLe = Math.min(1, 1920 / Math.max(anh.width, anh.height));
    c.width = Math.round(anh.width * tiLe); c.height = Math.round(anh.height * tiLe);
    const ve = () => c.getContext('2d')!.drawImage(anh, 0, 0, c.width, c.height);
    ve();
    video.srcObject = c.captureStream(5);
    video.muted = true;
    this.hen = window.setInterval(ve, 200); // canvas phải vẽ lại thì luồng hình mới có khung mới
    await video.play();
  }

  dong(video: HTMLVideoElement) {
    this.lanMo++;
    window.clearInterval(this.hen);
    video.srcObject = null;
  }
}

/** Danh sách camera của máy. Tên thiết bị chỉ có sau khi người dùng đã cho phép camera một lần. */
export async function lietKeCamera(): Promise<{ id: string; ten: string }[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const ds = await navigator.mediaDevices.enumerateDevices();
  return ds.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, ten: d.label || `Camera ${i + 1}` }));
}

/** Máy đặt cố định ở khu: nhớ camera đã chọn cho từng vị trí để lần sau mở trang là tự quét. Chỉ lưu trên máy này. */
export const nhoCamera = (viTri: string, video: HTMLVideoElement | null) => {
  const luong = video?.srcObject;
  const id = luong instanceof MediaStream ? luong.getVideoTracks()[0]?.getSettings().deviceId : undefined;
  if (!id) return; // file video: không nhớ
  try { localStorage.setItem(`nhaxe.camera.${viTri}`, id); localStorage.removeItem(`nhaxe.camera.${viTri}.tat`); } catch { /* trình duyệt chặn lưu: lần sau chọn lại */ }
};
/** Camera dùng lần trước ở vị trí này, kể cả khi đang tắt: bấm Mở camera thì mở lại đúng camera đó. */
export const cameraLanTruoc = (viTri: string): string | null => { try { return localStorage.getItem(`nhaxe.camera.${viTri}`); } catch { return null; } };
/** Bảo vệ đã tắt camera: tải lại trang không tự mở nữa, đến khi mở lại bằng tay. */
export const nhoDaTat = (viTri: string) => { try { localStorage.setItem(`nhaxe.camera.${viTri}.tat`, '1'); } catch { /* trình duyệt chặn lưu */ } };
/** Camera cần tự mở khi vào trang; null: chưa chọn bao giờ hoặc đã tắt. */
export const cameraDaNho = (viTri: string): string | null => {
  try { return localStorage.getItem(`nhaxe.camera.${viTri}.tat`) ? null : cameraLanTruoc(viTri); } catch { return null; }
};

/** Chụp khung hình đang chiếu thành JPEG. Mặc định cạnh dài tối đa 1280 px, đủ nét để gửi cho AI. */
export function chupKhung(video: HTMLVideoElement, canvas: HTMLCanvasElement, canhDai = 1280, chatLuong = 0.85): Promise<File | null> {
  const w0 = video.videoWidth, h0 = video.videoHeight;
  if (!w0 || !h0) return Promise.resolve(null);
  const tiLe = Math.min(1, canhDai / Math.max(w0, h0));
  canvas.width = Math.round(w0 * tiLe);
  canvas.height = Math.round(h0 * tiLe);
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob(
    (b) => ok(b ? new File([b], `khung-${Date.now()}.jpg`, { type: 'image/jpeg' }) : null), 'image/jpeg', chatLuong));
}
