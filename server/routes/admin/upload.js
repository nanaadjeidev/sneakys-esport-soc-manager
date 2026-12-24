/**
 * Admin Upload Routes
 * File upload (images) via multer
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicBase = path.join(__dirname, '../../public');

const logosDir = process.env.LOGOS_DIR
  ? path.resolve(process.env.LOGOS_DIR)
  : path.join(publicBase, 'logos');

const charactersDir = process.env.CHARACTERS_DIR
  ? path.resolve(process.env.CHARACTERS_DIR)
  : path.join(publicBase, 'characters');

// Ensure directories exist
fs.mkdirSync(logosDir, { recursive: true });
fs.mkdirSync(charactersDir, { recursive: true });

const imageFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|svg|webp/;
  const extOk = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimeOk = allowedTypes.test(file.mimetype);
  if (mimeOk && extOk) return cb(null, true);
  cb(new Error('Only image files are allowed'));
};

const makeStorage = (destDir) => multer.diskStorage({
  destination: (req, file, cb) => cb(null, destDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const nameWithoutExt = path.basename(file.originalname, ext);
    cb(null, nameWithoutExt + '-' + uniqueSuffix + ext);
  },
});

const upload = multer({
  storage: makeStorage(logosDir),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFilter,
});

const uploadCharacter = multer({
  storage: makeStorage(charactersDir),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFilter,
});

// Helper function to get client IP address
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',')[0].trim() : req.ip;
}

// ============================================================================
// FILE UPLOAD
// ============================================================================

/**
 * POST /api/admin/upload/logo
 * Upload a university logo
 */
router.post('/upload/logo', (req, res, next) => {
  // Use multer middleware
  upload.single('logo')(req, res, async (err) => {
    if (err) {
      // Pass error to error handling middleware
      return next(err);
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // Return the path that will be stored in the database
      const logoPath = `/public/logos/${req.file.filename}`;

      // Create audit log
      await createAuditLog(req.db, {
        adminUserId: req.adminUser.userId,
        actionType: 'upload_logo',
        actionDetails: { filename: req.file.filename, path: logoPath },
        ipAddress: getClientIp(req)
      });

      res.json({
        success: true,
        path: logoPath,
        filename: req.file.filename
      });
    } catch (error) {
      logger.error('admin.university.logo_upload_failed', ctx(req, { event: 'admin.university.logo_upload_failed', error: error.message }));
      sendError(res, 500, 'Failed to upload logo');
    }
  });
});

/**
 * POST /api/admin/upload/character-icon
 * Upload a character icon image
 */
router.post('/upload/character-icon', (req, res, next) => {
  uploadCharacter.single('icon')(req, res, async (err) => {
    if (err) return next(err);

    try {
      if (!req.file) {
        return sendError(res, 400, 'No file uploaded');
      }

      const iconPath = `/public/characters/${req.file.filename}`;

      await createAuditLog(req.db, {
        adminUserId: req.adminUser.userId,
        actionType: 'upload_character_icon',
        actionDetails: { filename: req.file.filename, path: iconPath },
        ipAddress: getClientIp(req),
      });

      res.json({ success: true, path: iconPath, filename: req.file.filename });
    } catch (error) {
      logger.error('admin.character.icon_upload_failed', ctx(req, { event: 'admin.character.icon_upload_failed', error: error.message }));
      sendError(res, 500, 'Failed to upload character icon');
    }
  });
});

export default router;
