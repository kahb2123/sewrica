const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const cloudinaryConfig = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
};
const missingCloudinaryConfig = [
  ['CLOUDINARY_CLOUD_NAME', cloudinaryConfig.cloud_name],
  ['CLOUDINARY_API_KEY', cloudinaryConfig.api_key],
  ['CLOUDINARY_API_SECRET', cloudinaryConfig.api_secret]
]
  .filter(([, value]) => typeof value !== 'string' || value.trim() === '')
  .map(([name]) => name);

if (missingCloudinaryConfig.length) {
  throw new Error(`Missing required Cloudinary configuration: ${missingCloudinaryConfig.join(', ')}`);
}

cloudinary.config(cloudinaryConfig);

cloudinary.api.ping()
  .then(() => console.log('Cloudinary connected successfully'))
  .catch((error) => console.error('Cloudinary connection error:', error));

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);

    return {
      folder: 'sewrica-cafe/menu-items',
      allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
      public_id: `menu-${uniqueSuffix}`,
      transformation: [
        { width: 800, height: 600, crop: 'limit' },
        { quality: 'auto' },
        { fetch_format: 'auto' }
      ]
    };
  }
});

const giveawayStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);

    return {
      folder: 'sewrica-cafe/giveaways',
      allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
      public_id: `giveaway-${uniqueSuffix}`,
      transformation: [
        { width: 1200, height: 800, crop: 'limit' },
        { quality: 'auto' },
        { fetch_format: 'auto' }
      ]
    };
  }
});

const profileStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req) => ({
    folder: 'sewrica-cafe/staff-profiles',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    public_id: `staff-${req.user._id}-${Date.now()}-${Math.round(Math.random() * 1E9)}`,
    transformation: [
      { width: 512, height: 512, crop: 'limit' },
      { quality: 'auto' },
      { fetch_format: 'auto' }
    ]
  })
});

module.exports = { cloudinary, storage, giveawayStorage, profileStorage };
