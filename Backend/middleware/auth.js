import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Guard for private routes: checks the token before the route runs
export async function protect(req, res, next) {
  try {
    // The client sends:  Authorization: Bearer <token>
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.split(' ')[1] : null;

    if (!token) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    // Throws an error if the token is fake or expired
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Load the user (without the password) and attach to the request
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'This account no longer exists.' });
    }

    // A token made before the last password change is no longer valid
    if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
      return res.status(401).json({ message: 'Your password was changed. Please log in again.' });
    }

    req.user = user;
    next(); // let the request continue to the actual route
  } catch {
    res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }
}