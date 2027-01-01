import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameraDaNho, cameraLanTruoc, NguonWebcam, nhoDaTat } from './nguonHinh';

const luongGia = () => { const stop = vi.fn(); return { stop, getTracks: () => [{ stop }] }; };
const videoGia = () => ({ srcObject: null, muted: false, play: vi.fn().mockResolvedValue(undefined) }) as unknown as HTMLVideoElement;

describe('tắt camera', () => {
  beforeEach(() => {
    const kho = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kho.get(k) ?? null, setItem: (k: string, v: string) => kho.set(k, v), removeItem: (k: string) => kho.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('tắt khi camera còn đang khởi động: luồng tới sau vẫn bị ngắt', async () => {
    const luong = luongGia();
    let tra!: (l: unknown) => void;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => new Promise((ok) => { tra = ok; }) } });
    const v = videoGia(), n = new NguonWebcam('a', 'Cam A');
    const mo = n.mo(v);
    n.dong(v);
    tra(luong);
    await mo;
    expect(luong.stop).toHaveBeenCalled();
    expect(v.srcObject).toBeNull();
  });

  it('nhớ đã tắt theo từng vị trí, vẫn biết camera cũ để mở lại', () => {
    localStorage.setItem('nhaxe.camera.khu.1', 'a');
    localStorage.setItem('nhaxe.camera.khu.2', 'b');
    nhoDaTat('khu.1');
    expect([cameraDaNho('khu.1'), cameraLanTruoc('khu.1'), cameraDaNho('khu.2')]).toEqual([null, 'a', 'b']);
  });
});
