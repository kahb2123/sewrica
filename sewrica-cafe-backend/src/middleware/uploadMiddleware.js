const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const { UPLOAD_DIR } = require('../utils/uploadPaths');

const IMAGE_SIZE_LIMIT = 5 * 1024 * 1024;
const HERO_VIDEO_SIZE_LIMIT = 50 * 1024 * 1024;
const FOLDERS = new Set(['menu', 'staff', 'hero', 'giveaways', 'general']);

const imageMimeTypes = {
  '.jpg': ['image/jpeg', 'image/jpg'],
  '.jpeg': ['image/jpeg', 'image/jpg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
  '.gif': ['image/gif']
};
const heroVideoMimeTypes = {
  '.mp4': ['video/mp4'],
  '.webm': ['video/webm'],
  '.mov': ['video/quicktime', 'video/x-quicktime']
};

const createStorage = (folderName) => multer.diskStorage({
  destination(req, file, callback) {
    const destination = path.join(UPLOAD_DIR, folderName);
    fs.mkdir(destination, { recursive: true }, (error) => callback(error, destination));
  },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    callback(null, `${folderName}-${uniqueSuffix}${extension}`);
  }
});

const fileFilterFor = (folderName) => (req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowedMimeTypes = folderName === 'hero'
    ? { ...imageMimeTypes, ...heroVideoMimeTypes }
    : imageMimeTypes;

  if (allowedMimeTypes[extension]?.includes(file.mimetype)) {
    return callback(null, true);
  }

  callback(new Error(folderName === 'hero'
    ? 'Hero uploads must be JPEG, PNG, WEBP, GIF, MP4, WEBM, or MOV files'
    : 'Uploads must be JPEG, PNG, WEBP, or GIF images'));
};

const createUploader = (folderName) => {
  if (!FOLDERS.has(folderName)) {
    throw new Error(`Unsupported upload folder: ${folderName}`);
  }

  return multer({
    storage: createStorage(folderName),
    limits: { fileSize: folderName === 'hero' ? HERO_VIDEO_SIZE_LIMIT : IMAGE_SIZE_LIMIT },
    fileFilter: fileFilterFor(folderName)
  });
};

const respondToUploadError = (error, req, res, fieldName) => {
  if (!error) return false;

  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    const maxMb = req.uploadFolder === 'hero' ? 50 : 5;
    res.status(400).json({ success: false, message: `File too large. Maximum size is ${maxMb}MB.` });
    return true;
  }

  if (error instanceof multer.MulterError && error.code === 'LIMIT_UNEXPECTED_FILE') {
    res.status(400).json({ success: false, message: `Unexpected field name. Expected: ${fieldName}` });
    return true;
  }

  if (/^(Uploads must|Hero uploads must)/.test(error.message || '')) {
    res.status(400).json({ success: false, message: error.message });
    return true;
  }

  return false;
};

const uploadToFolder = (folderName, fieldName = 'image') => {
  const uploader = createUploader(folderName);

  return (req, res, next) => {
    req.uploadFolder = folderName;
    uploader.single(fieldName)(req, res, (error) => {
      if (error) {
        if (respondToUploadError(error, req, res, fieldName)) return;
        return next(error);
      }

      if (req.file) {
        const isImage = req.file.mimetype.startsWith('image/');
        if (folderName === 'hero' && isImage && req.file.size > IMAGE_SIZE_LIMIT) {
          return fs.unlink(req.file.path, (unlinkError) => {
            if (unlinkError) return next(unlinkError);
            res.status(400).json({
              success: false,
              message: 'Hero images cannot exceed 5MB.'
            });
          });
        }

        req.file.publicPath = `/uploads/${folderName}/${req.file.filename}`;
      }

      next();
    });
  };
};

const uploadMultipleImages = (fieldName = 'images', maxCount = 5) => {
  const uploader = createUploader('menu');

  return (req, res, next) => {
    req.uploadFolder = 'menu';
    uploader.array(fieldName, maxCount)(req, res, (error) => {
      if (error) {
        if (respondToUploadError(error, req, res, fieldName)) return;
        return next(error);
      }
      (req.files || []).forEach((file) => {
        file.publicPath = `/uploads/menu/${file.filename}`;
      });
      next();
    });
  };
};

const upload = createUploader('menu');

module.exports = {
  UPLOAD_DIR,
  upload,
  uploadToFolder,
  uploadMenuImage: (fieldName = 'image') => uploadToFolder('menu', fieldName),
  uploadSingleImage: (fieldName = 'image') => uploadToFolder('menu', fieldName),
  uploadStaffAvatar: (fieldName = 'profilePicture') => uploadToFolder('staff', fieldName),
  uploadSingleProfileImage: (fieldName = 'profilePicture') => uploadToFolder('staff', fieldName),
  uploadHeroMedia: (fieldName = 'media') => uploadToFolder('hero', fieldName),
  uploadGiveawayMedia: (fieldName = 'image') => uploadToFolder('giveaways', fieldName),
  uploadGeneralMedia: (fieldName = 'file') => uploadToFolder('general', fieldName),
  uploadMultipleImages
};
