import DEFAULT_IMAGE from '../assets/media-fallback.png';
import DEFAULT_AVATAR from '../assets/avatar-fallback.png';

export { DEFAULT_IMAGE, DEFAULT_AVATAR };

export function optimizedImageUrl(source, width) {
  if (!source || !width) return source;
  try {
    const url = new URL(source);
    const imagePath = url.pathname.match(/^\/(\w[\w-]*)\/image\/upload\/(v\d+\/.+)$/);
    if (url.hostname !== 'res.cloudinary.com' || url.search || !imagePath) return source;
    url.protocol = 'https:';
    url.pathname = `/${imagePath[1]}/image/upload/c_limit,w_${width}/q_auto/f_auto/${imagePath[2]}`;
    return url.href;
  } catch {
    return source;
  }
}
