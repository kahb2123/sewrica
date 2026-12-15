const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const apiUrl = configuredApiUrl
  && !configuredApiUrl.includes('intuitive-youth-production-d56f17f0')
  ? configuredApiUrl
  : (import.meta.env.PROD
    ? 'https://sewrica.com/api'
    : 'http://localhost:5000/api');

const mediaOrigin = import.meta.env.PROD
  ? 'https://sewrica.com'
  : apiUrl.replace(/\/api\/?$/, '');

export const UPLOADS_URL = `${mediaOrigin}/uploads`;

export const resolveMediaUrl = (value) => {
  if (value === null || value === undefined || value === '') return null;

  const mediaUrl = String(value).trim();
  if (!mediaUrl || mediaUrl === 'default-food.jpg') return null;
  if (mediaUrl.startsWith('//')) return `https:${mediaUrl}`;
  if (/^(https?:|data:|blob:)/i.test(mediaUrl)) return mediaUrl;

  let mediaPath = mediaUrl.replace(/\\/g, '/');
  if (mediaPath.startsWith('/api/uploads/')) {
    mediaPath = mediaPath.slice('/api'.length);
  } else if (mediaPath.startsWith('uploads/')) {
    mediaPath = `/${mediaPath}`;
  } else if (!mediaPath.startsWith('/uploads/')) {
    mediaPath = `/uploads/${mediaPath.replace(/^\/+/, '')}`;
  }

  return `${mediaOrigin}${mediaPath}`;
};
