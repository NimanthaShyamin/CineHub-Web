// server/models/AdminAuth.js
import mongoose from 'mongoose';

const SessionSchema = new mongoose.Schema(
  {
    id:         { type: String, required: true },
    tokenHash:  { type: String, required: true },
    deviceName: { type: String, default: 'Unknown Device' },
    browser:    { type: String, default: 'Browser' },
    os:         { type: String, default: 'Unknown OS' },
    ip:         { type: String, default: '' },
    trusted:    { type: Boolean, default: false },
    createdAt:  { type: Date, default: Date.now },
    lastUsedAt: { type: Date, default: Date.now },
    expiresAt:  { type: Date, required: true },
  },
  { _id: false }
);

const RecoveryCodeSchema = new mongoose.Schema(
  {
    id:        { type: String, required: true },
    salt:      { type: String, required: true },
    hash:      { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const OtpSchema = new mongoose.Schema(
  {
    salt:        { type: String, default: '' },
    hash:        { type: String, default: '' },
    attempts:    { type: Number, default: 0 },
    requestedAt: { type: Date, default: null },
    expiresAt:   { type: Date, default: null },
  },
  { _id: false }
);

const AdminAuthSchema = new mongoose.Schema(
  {
    key:               { type: String, default: 'admin', unique: true, trim: true },
    passwordSalt:      { type: String, required: true },
    passwordHash:      { type: String, required: true },
    passwordUpdatedAt: { type: Date, default: Date.now },
    sessions:          [SessionSchema],
    recoveryCodes:     [RecoveryCodeSchema],
    otp:               { type: OtpSchema, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('AdminAuth', AdminAuthSchema);
