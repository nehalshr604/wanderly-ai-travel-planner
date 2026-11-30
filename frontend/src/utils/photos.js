// Makes a photo small before it is uploaded.
// The browser draws the photo again on a canvas. This also removes hidden data in the file,
// such as the place where the photo was taken (GPS).

const FULL_SIDE = 1200; // longest side of the full photo, in pixels
const THUMB_SIDE = 320; // longest side of the thumbnail
const MAX_FULL_CHARS = 500000; // the server accepts a bit more than this
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

async function loadPicture(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // we try the older way below
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Draws the picture smaller and returns it as a JPEG data URL
function draw(source, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // PNG photos with a see-through background get a white one
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

// Returns { full, thumb }, or throws an Error with a message for the user
export async function compressPhoto(file) {
  if (!ALLOWED.includes(file.type)) {
    throw new Error('Please choose a JPG, PNG or WebP photo.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('This photo is too large. Please choose one under 20 MB.');
  }

  let source;
  try {
    source = await loadPicture(file);
  } catch {
    throw new Error('We could not read this photo. Please try a different one.');
  }

  try {
    let side = FULL_SIDE;
    let quality = 0.72;
    let full = draw(source, side, quality);

    // If it is still too big, lower the quality first and then the size
    for (let i = 0; i < 6 && full.length > MAX_FULL_CHARS; i++) {
      if (quality > 0.45) quality -= 0.1;
      else side = Math.round(side * 0.8);
      full = draw(source, side, quality);
    }
    if (full.length > MAX_FULL_CHARS) {
      throw new Error('This photo is too detailed to store. Please try a smaller one.');
    }

    return { full, thumb: draw(source, THUMB_SIDE, 0.7) };
  } finally {
    if (typeof source.close === 'function') source.close();
  }
}