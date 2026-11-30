import { Navigate, useLocation } from 'react-router-dom';
import { isLoggedIn } from '../utils/api';

// Wraps a page: if there is no token, send the user to the login page.
// We remember where they wanted to go, so login can bring them back.
export default function ProtectedRoute({ children }) {
  const location = useLocation();
  return isLoggedIn() ? children : <Navigate to="/login" replace state={{ from: location }} />;
}