require('dotenv').config();

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const database = require('../src/config/database');
const { UPLOAD_DIR } = require('../src/utils/uploadPaths');

const MAX_DOWNLOAD_SIZE = 50 * 1024 * 1024;
const MIME_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov'
};
const MEDIA_FIELDS = [
  { table: 'menu_items', column: 'image', folder: 'menu' },
  { table: 'users', column: 'profile_image_url', folder: 'staff' },
  { table: 'giveaways', column: 'image', folder: 'giveaways' },
  { table: 'giveaways', column: 'image_url', folder: 'giveaways' }
];
const downloadedAssets = new Map();

const extensionFor = (url, contentType, folder) => {
  const mimeType = (contentType || '').split(';')[0].trim().toLowerCase();
  const mimeExtension = MIME_EXTENSIONS[mimeType];
  const urlExtension = path.extname(new URL(url).pathname).toLowerCase();
  const extension = mimeExtension || urlExtension;
  const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
  const videoExtensions = new Set(['.mp4', '.webm', '.mov']);

  if (imageExtensions.has(extension)) return extension;
  if (folder === 'hero' && videoExtensions.has(extension)) return extension;
  throw new Error(`Unsupported media type for ${folder}: ${mimeType || extension || 'unknown'}`);
};

const downloadCloudinaryAsset = async (url, folder) => {
  const assetUrl = new URL(url);
  if (assetUrl.protocol !== 'https:' || assetUrl.hostname !== 'res.cloudinary.com') {
    throw new Error(`Refusing unsupported media host: ${assetUrl.hostname}`);
  }

  const response = await fetch(assetUrl, { signal: AbortSignal.timeout(60000) });
  if (!response.ok || !response.body) {
    throw new Error(`Cloudinary download failed with HTTP ${response.status}`);
  }
  if (new URL(response.url).hostname !== 'res.cloudinary.com') {
    throw new Error('Cloudinary redirected the media request to an unsupported host');
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_DOWNLOAD_SIZE) {
    throw new Error(`Media exceeds the ${MAX_DOWNLOAD_SIZE / 1024 / 1024}MB migration limit`);
  }

  const extension = extensionFor(url, response.headers.get('content-type'), folder);
  const filename = `${folder}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
  const folderPath = path.join(UPLOAD_DIR, folder);
  const filePath = path.join(folderPath, filename);
  await fs.promises.mkdir(folderPath, { recursive: true });

  let downloadedBytes = 0;
  const sizeLimit = new Transform({
    transform(chunk, encoding, callback) {
      downloadedBytes += chunk.length;
      if (downloadedBytes > MAX_DOWNLOAD_SIZE) {
        return callback(new Error(`Media exceeds the ${MAX_DOWNLOAD_SIZE / 1024 / 1024}MB migration limit`));
      }
      callback(null, chunk);
    }
  });

  try {
    await pipeline(
      Readable.fromWeb(response.body),
      sizeLimit,
      fs.createWriteStream(filePath, { flags: 'wx' })
    );
  } catch (error) {
    try {
      await fs.promises.unlink(filePath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') {
        console.error(`Could not remove incomplete download ${filePath}:`, cleanupError.message);
      }
    }
    throw error;
  }

  return `/uploads/${folder}/${filename}`;
};

const localPathFor = async (url, folder) => {
  const cacheKey = `${folder}:${url}`;
  if (!downloadedAssets.has(cacheKey)) {
    downloadedAssets.set(cacheKey, downloadCloudinaryAsset(url, folder));
  }
  return downloadedAssets.get(cacheKey);
};

const migrateField = async ({ table, column, folder }) => {
  console.log(`\nScanning ${table}.${column} → ${folder}/`);
  const [rows] = await database.pool.query(
    `SELECT id, \`${column}\` AS media_url FROM \`${table}\` WHERE \`${column}\` IS NOT NULL AND \`${column}\` <> ''`
  );

  for (const row of rows) {
    const mediaUrl = String(row.media_url);
    if (mediaUrl.startsWith('/uploads/')) {
      console.log(`SKIP ${table}.${column} ${row.id}: already local`);
      continue;
    }
    if (!mediaUrl.includes('cloudinary.com')) continue;

    try {
      const localPath = await localPathFor(mediaUrl, folder);
      if (table === 'giveaways') {
        await database.pool.query(
          `UPDATE \`${table}\` SET \`${column}\` = ?, image_public_id = NULL WHERE id = ?`,
          [localPath, row.id]
        );
      } else {
        await database.pool.query(
          `UPDATE \`${table}\` SET \`${column}\` = ? WHERE id = ?`,
          [localPath, row.id]
        );
      }
      console.log(`MIGRATED ${table}.${column} ${row.id} → ${localPath}`);
    } catch (error) {
      console.error(`FAILED ${table}.${column} ${row.id}: ${error.message}`);
      process.exitCode = 1;
    }
  }
};

const migrate = async () => {
  console.log(`Cloudinary migration destination: ${UPLOAD_DIR}`);
  await database.pool.query('SELECT 1');
  for (const field of MEDIA_FIELDS) {
    await migrateField(field);
  }
  console.log('\nCloudinary media migration finished.');
};

const run = async () => {
  try {
    await migrate();
  } catch (error) {
    console.error('Cloudinary media migration failed:', error);
    process.exitCode = 1;
  }

  try {
    await database.close();
  } catch (error) {
    console.error('Could not close the database pool:', error);
    process.exitCode = 1;
  }
};

run();
