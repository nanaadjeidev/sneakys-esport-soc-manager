/**
 * Admin Upload Routes
 * File upload (images) via multer
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for file uploads
const logosDir = process.env.LOGOS_DIR
  ? path.resolve(process.env.LOGOS_DIR)
  : path.join(__dirname, '../../public/logos');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, logosDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename: timestamp-originalname
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const nameWithoutExt = path.basename(file.originalname, ext);
    cb(null, nameWithoutExt + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept images only
    const allowedTypes = /jpeg|jpg|png|gif|svg|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'));
    }
  }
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

export default router;
