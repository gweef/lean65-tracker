/**
 * Client-side image resizing helper using HTML5 Canvas.
 * Keeps uploads fast and within Gemini API payload limits.
 */

/**
 * Reads an image File and resizes it proportionally so its longest
 * dimension does not exceed `maxDim` pixels.
 *
 * @param {File} file
 * @param {number} [maxDim=1024]
 * @param {number} [quality=0.82]
 * @returns {Promise<{ dataUrl: string, base64: string, mimeType: string }>}
 */
export function resizeImageFileToJpeg(file, maxDim = 1024, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round(height * (maxDim / width));
            width = maxDim;
          } else {
            width = Math.round(width * (maxDim / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64 = dataUrl.split(',')[1];
        resolve({ dataUrl, base64, mimeType });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
