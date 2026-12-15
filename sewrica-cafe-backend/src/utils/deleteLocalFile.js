const fs = require('fs').promises;
const path = require('path');
const { UPLOAD_DIR } = require('./uploadPaths');
const trustedMediaHosts = new Set([
  'sewrica.com',
  'www.sewrica.com',
  'sewrica-production.up.railway.app',
  'sewrica-cafe-backend.onrender.com',
  'localhost',
  '127.0.0.1'
]);

(process.env.CORS_ORIGINS || '').split(',').forEach((origin) => {
  try {
    trustedMediaHosts.add(new URL(origin.trim()).hostname);
  } catch {
    return;
  }
});

const getRelativeUploadPath = (value) => {
  if (typeof value !== 'string' || value.trim() === '') return null;
  if (value.trim() === 'default-food.jpg') return null;

  let candidate = value.trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(candidate)) {
    let mediaUrl;
    try {
      mediaUrl = new URL(candidate);
    } catch {
      return null;
    }
    if (!trustedMediaHosts.has(mediaUrl.hostname)) return null;
    candidate = mediaUrl.pathname;
    if (!candidate.includes('/uploads/')) return null;
  }

  const uploadsMarker = candidate.indexOf('/uploads/');
  if (uploadsMarker !== -1) {
    candidate = candidate.slice(uploadsMarker + '/uploads/'.length);
  } else if (candidate.startsWith('uploads/')) {
    candidate = candidate.slice('uploads/'.length);
  } else if (path.isAbsolute(candidate)) {
    const relative = path.relative(UPLOAD_DIR, path.resolve(candidate));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
    candidate = relative;
  } else {
    candidate = candidate.replace(/^\/+/, '');
  }

  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    return null;
  }

  const normalized = path.normalize(candidate);
  if (!normalized || normalized === '.' || path.isAbsolute(normalized)) return null;

  const absolutePath = path.resolve(UPLOAD_DIR, normalized);
  const relativePath = path.relative(UPLOAD_DIR, absolutePath);
  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) return null;

  return absolutePath;
};

const deleteLocalFile = async (value) => {
  const filePath = getRelativeUploadPath(value);
  if (!filePath) return false;

  let realUploadDir;
  let realFilePath;
  try {
    [realUploadDir, realFilePath] = await Promise.all([
      fs.realpath(UPLOAD_DIR),
      fs.realpath(filePath)
    ]);
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }

  const relativePath = path.relative(realUploadDir, realFilePath);
  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) return false;

  await fs.unlink(filePath);
  return true;
};

module.exports = deleteLocalFile;
