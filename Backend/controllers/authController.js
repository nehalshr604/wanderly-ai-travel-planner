import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import Trip from '../models/Trip.js';
import JournalEntry from '../models/JournalEntry.js';
import { checkEmail } from '../services/emailCheck.js';

const MIN_PASSWORD = 6;
const MAX_PASSWORD = 72; // bcrypt only reads the first 72 characters

// The avatars a user can choose from. Anything else is refused.
const AVATAR_IDS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'];

// Creates a signed token that stores the user's id and expires in 7 days
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Only send safe fields to the client (never the password)
const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
  avatar: user.avatar || null,
  hasPassword: user.hasPassword !== false, // accounts made before this field existed have a password
  google: !!user.googleId,
});

// A name is one line of plain text, up to 60 characters
const cleanName = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

const passwordProblem = (password) => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return `Password must be at least ${MIN_PASSWORD} characters.`;
  }
  if (password.length > MAX_PASSWORD) {
    return `Password must be at most ${MAX_PASSWORD} characters.`;
  }
  return null;
};

// ---------- Google sign-in ----------
// The browser gives us a signed "ID token". We check with Google that it is real,
// that it was made for our app, and that Google has verified the email.
let googleClient = null;

async function verifyGoogleCredential(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return { notConfigured: true };
  if (typeof credential !== 'string' || credential.length < 20 || credential.length > 4096) return null;

  try {
    googleClient = googleClient || new OAuth2Client(clientId);
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || p.email_verified !== true) return null;
    return {
      googleId: p.sub,
      email: p.email.toLowerCase(),
      name: cleanName(p.name) || cleanName(p.email.split('@')[0]) || 'Traveler',
    };
  } catch {
    return null;
  }
}

// POST /api/auth/register
export async function register(req, res, next) {
  try {
    const name = cleanName(req.body.name);
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const { password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required.' });
    }

    const mail = await checkEmail(email);
    if (mail.error) return res.status(400).json({ message: mail.error });

    const problem = passwordProblem(password);
    if (problem) return res.status(400).json({ message: problem });

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // Hash the password (10 = how many rounds of scrambling)
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashed, hasPassword: true });

    res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/login
export async function login(req, res, next) {
  try {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const { password } = req.body;

    if (!email || !password || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });

    // An account made with Google has no password to check
    if (user && user.hasPassword === false) {
      return res.status(400).json({
        message: 'This account uses Google sign-in. Please use the "Continue with Google" button.',
      });
    }

    // Same message for "no user" and "wrong password" so attackers cannot find valid emails
    const ok = user && (await bcrypt.compare(password, user.password));
    if (!ok) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    res.json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/google : sign in or sign up with a Google account
export async function googleLogin(req, res, next) {
  try {
    const info = await verifyGoogleCredential(req.body?.credential);
    if (info?.notConfigured) {
      return res.status(503).json({ message: 'Google sign-in is not set up on the server.' });
    }
    if (!info) {
      return res.status(401).json({ message: 'Google sign-in could not be verified. Please try again.' });
    }

    // 1) A user who signed in with Google before
    let user = await User.findOne({ googleId: info.googleId });

    // 2) A user with the same email. Google has verified this email, so it is safe to link the two.
    if (!user) {
      user = await User.findOne({ email: info.email });
      if (user) {
        user.googleId = info.googleId;
        await user.save();
      }
    }

    // 3) A new user. Nobody knows the password, so a random one is stored.
    if (!user) {
      const unusable = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      try {
        user = await User.create({
          name: info.name,
          email: info.email,
          password: unusable,
          hasPassword: false,
          googleId: info.googleId,
        });
      } catch (err) {
        // Two sign-ins at the same moment made the same account. Use the one that won.
        if (err.code !== 11000) throw err;
        user = await User.findOne({ email: info.email });
      }
    }

    res.json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me (protected)
export function me(req, res) {
  res.json({ user: publicUser(req.user) });
}

// PATCH /api/auth/me (protected): change the name and/or the avatar
export async function updateProfile(req, res, next) {
  try {
    const { name, avatar } = req.body || {};

    if (name === undefined && avatar === undefined) {
      return res.status(400).json({ message: 'There is nothing to update.' });
    }

    if (name !== undefined) {
      const clean = cleanName(name);
      if (!clean) return res.status(400).json({ message: 'Please enter your name.' });
      req.user.name = clean;
    }

    if (avatar !== undefined) {
      // null means "go back to showing my initial". Otherwise it must be one of our avatars.
      if (avatar !== null && !AVATAR_IDS.includes(avatar)) {
        return res.status(400).json({ message: 'Please choose one of the available avatars.' });
      }
      req.user.avatar = avatar;
    }

    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (err) {
    next(err);
  }
}

// PUT /api/auth/password (protected)
// A wrong current password returns 400, not 401, because the app logs people out on a 401.
export async function changePassword(req, res, next) {
  try {
    if (req.user.hasPassword === false) {
      return res.status(400).json({ message: 'Your account uses Google sign-in, so it has no password to change.' });
    }

    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ message: 'Please enter your current password.' });
    }
    const problem = passwordProblem(newPassword);
    if (problem) return res.status(400).json({ message: problem.replace('Password', 'New password') });

    // req.user has no password field, so load it
    const user = await User.findById(req.user._id);
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(400).json({ message: 'Your current password is not correct.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'Your new password must be different from the current one.' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordChangedAt = new Date(); // every older token stops working
    await user.save();

    // The user stays logged in on this device with a fresh token
    res.json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/auth/me (protected): deletes the account and everything that belongs to it.
// A password account confirms with its password. A Google-only account confirms with Google again.
export async function deleteAccount(req, res, next) {
  try {
    const user = await User.findById(req.user._id);

    if (user.hasPassword === false) {
      const info = await verifyGoogleCredential(req.body?.credential);
      if (!info || info.notConfigured || info.googleId !== user.googleId) {
        return res.status(400).json({ message: 'We could not confirm your identity with Google. Please try again.' });
      }
    } else {
      const { password } = req.body || {};
      if (typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Please enter your password to confirm.' });
      }
      if (!(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({ message: 'Your password is not correct.' });
      }
    }

    // Remove the user's data first, then the user
    await Trip.deleteMany({ user: user._id });
    await JournalEntry.deleteMany({ user: user._id });
    await User.deleteOne({ _id: user._id });

    res.json({ message: 'Your account and all its data were deleted.' });
  } catch (err) {
    next(err);
  }
}