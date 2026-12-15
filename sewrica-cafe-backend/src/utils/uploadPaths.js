const path = require('path');

const defaultUploadDir = process.env.NODE_ENV === 'production'
  ? '/home/sewricqe/public_html/uploads'
  : path.join(__dirname, '../../public/uploads');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || defaultUploadDir);

module.exports = { UPLOAD_DIR };
