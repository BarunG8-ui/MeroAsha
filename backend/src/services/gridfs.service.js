const mongoose = require("mongoose");
const { GridFSBucket } = require("mongodb");
const crypto = require("crypto");

const BUCKET_NAME = "doctorCredentialDocuments";

const getCredentialBucket = () => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error("MongoDB is not connected.");
  }

  return new GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME,
  });
};

const uploadCredentialDocument = ({
  buffer,
  originalName,
  contentType,
  uploadedBy,
  doctorId,
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("A valid document buffer is required.");
  }

  const bucket = getCredentialBucket();

  const fileId = new mongoose.Types.ObjectId();
  const filename = `${crypto.randomUUID()}`;

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStreamWithId(
      fileId,
      filename,
      {
        contentType,
        metadata: {
          documentType: "DOCTOR_CREDENTIAL",
          originalName,
          uploadedBy: String(uploadedBy),
          doctorId: String(doctorId),
          uploadedAt: new Date(),
        },
      }
    );

    uploadStream.once("error", reject);

    uploadStream.once("finish", () => {
      resolve({
        fileId: uploadStream.id,
        filename,
        contentType,
        length: buffer.length,
      });
    });

    uploadStream.end(buffer);
  });
};

const openCredentialDocument = (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    throw new Error("Invalid document ID.");
  }

  const bucket = getCredentialBucket();

  return bucket.openDownloadStream(
    new mongoose.Types.ObjectId(fileId)
  );
};

const deleteCredentialDocument = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    throw new Error("Invalid document ID.");
  }

  const bucket = getCredentialBucket();

  await bucket.delete(
    new mongoose.Types.ObjectId(fileId)
  );
};

module.exports = {
  getCredentialBucket,
  uploadCredentialDocument,
  openCredentialDocument,
  deleteCredentialDocument,
};
