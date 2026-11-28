// 本地封面只用于预览。无法解码、超时或取消时，保留原文件供上传。
export function extractVideoFirstFrame(file: File, signal: AbortSignal): Promise<string | null> {
  if (signal.aborted) return Promise.resolve(null);
  return new Promise(resolve => {
    const video = document.createElement('video');
    let objectUrl: string | undefined;
    let settled = false;
    let seekRequested = false;
    let retriedDarkFrame = false;

    function finish(image: string | null) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
      if (objectUrl) {
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(objectUrl);
      }
      resolve(image);
    }
    const cancel = () => finish(null);
    const timeout = setTimeout(cancel, 10000);
    signal.addEventListener('abort', cancel, { once: true });

    function capture() {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) return finish(null);
        ctx.drawImage(video, 0, 0);
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const isDark = !data.some((value, i) => i % 4 !== 3 && value > 10);
        if (isDark) {
          const nextTime = Math.min(0.5, video.duration / 2);
          if (retriedDarkFrame || !(nextTime > video.currentTime)) return finish(null);
          retriedDarkFrame = true;
          video.currentTime = nextTime;
          return;
        }
        finish(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        cancel();
      }
    }

    video.preload = 'auto';
    video.muted = true;
    video.onerror = cancel;
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        seekRequested = true;
        video.currentTime = Math.min(0.1, video.duration / 2);
      }
    };
    video.onloadeddata = () => { if (!seekRequested) capture(); };
    video.onseeked = capture;
    try {
      objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;
    } catch {
      cancel();
    }
  });
}
