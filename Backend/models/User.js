import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // The password is never stored as plain text. It is hashed before it is saved.
    // A Google account gets a random hash that nobody knows, and hasPassword is false.
    password: { type: String, required: true, minlength: 6 },
    // false only for accounts that were made with Google. Older accounts do not have this field.
    hasPassword: { type: Boolean },
    // The Google id of the account, when the user signed in with Google
    googleId: { type: String, unique: true, sparse: true },
    // The id of the avatar the user picked (a1 to a8). null means "show my initial".
    avatar: { type: String, default: null },
    // When the password was last changed. Tokens made before this time stop working.
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

export default mongoose.model('User', userSchema);