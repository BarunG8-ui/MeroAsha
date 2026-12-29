const multer = require("multer");

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const uploadCredentialDocuments = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
    fields: 10,
    parts: 13,
  },

  fileFilter: (req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return callback(
        new Error("Only PDF, JPEG and PNG documents are allowed.")
      );
    }

    callback(null, true);
  },
});

module.exports = uploadCredentialDocuments;
