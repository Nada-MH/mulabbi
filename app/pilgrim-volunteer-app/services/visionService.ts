// Mulabbi Platform v4 — Vision Service
// Camera utilities for the Vision Assistant
// Uses standard HTML5 <video> and <canvas> APIs — no dependencies

// ==================== Camera Management ====================

let activeStream: MediaStream | null = null;

export function isCameraSupported(): boolean {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export async function startCamera(
    videoElement: HTMLVideoElement,
    facingMode: 'user' | 'environment' = 'environment'
): Promise<MediaStream> {
    // Stop any existing stream first
    stopCamera();

    const constraints: MediaStreamConstraints = {
        video: {
            facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
        },
        audio: false,
    };

    try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        activeStream = stream;
        videoElement.srcObject = stream;
        await videoElement.play();
        return stream;
    } catch (err: any) {
        // Fallback: if rear camera fails, try any camera
        if (facingMode === 'environment') {
            try {
                const fallbackStream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });
                activeStream = fallbackStream;
                videoElement.srcObject = fallbackStream;
                await videoElement.play();
                return fallbackStream;
            } catch {
                throw new Error('Could not access any camera. Please check permissions.');
            }
        }
        throw new Error(`Camera error: ${err.message || 'Permission denied'}`);
    }
}

export function stopCamera(): void {
    if (activeStream) {
        activeStream.getTracks().forEach(track => track.stop());
        activeStream = null;
    }
}

export function getActiveStream(): MediaStream | null {
    return activeStream;
}

// ==================== Frame Capture ====================

/**
 * Capture the current video frame as a base64 JPEG string.
 * Resizes to maxDim (default 512px) to keep API payload small & fast.
 * Returns the base64 string WITHOUT the data:image/jpeg;base64, prefix.
 */
export function captureFrame(
    videoElement: HTMLVideoElement,
    maxDim: number = 512,
    quality: number = 0.7
): string | null {
    const rawW = videoElement.videoWidth || videoElement.clientWidth;
    const rawH = videoElement.videoHeight || videoElement.clientHeight;

    // Wait if video dimensions are strictly 0 across the board
    if (!rawW || !rawH) return null;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Calculate scaled dimensions preserving aspect ratio
    let w = rawW;
    let h = rawH;
    if (w > h) {
        if (w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
    } else {
        if (h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
    }

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(videoElement, 0, 0, w, h);

    // Convert to base64 JPEG
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    // Strip the prefix "data:image/jpeg;base64,"
    return dataUrl.split(',')[1] || null;
}

/**
 * Capture frame and return the full data URL (with prefix).
 * Useful for displaying as a thumbnail.
 */
export function captureFrameAsDataUrl(
    videoElement: HTMLVideoElement,
    maxDim: number = 256,
    quality: number = 0.6
): string | null {
    const rawW = videoElement.videoWidth || videoElement.clientWidth;
    const rawH = videoElement.videoHeight || videoElement.clientHeight;

    if (!rawW || !rawH) return null;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let w = rawW;
    let h = rawH;
    if (w > h) {
        if (w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
    } else {
        if (h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
    }

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(videoElement, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
}
