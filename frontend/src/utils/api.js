const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'wanderly_token';
const USER_KEY = 'wanderly_user';
const DRAFT_KEY = 'wanderly_draft';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const isLoggedIn = () => !!getToken();

// The saved basic details of the user (name, email, avatar). Always an object, never an error.
export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || {};
  } catch {
    return {};
  }
}

const basics = (user) => ({ name: user.name, email: user.email, avatar: user.avatar || null });

// Save the token and basic user info after login / register
export function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(basics(user)));
}

// Update the saved name, email and avatar (after the user changes them)
export function updateStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(basics(user)));
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  // The planner draft belongs to this browser, so it should not be left for the next person
  localStorage.removeItem(DRAFT_KEY);
}

// One helper for every API call. It adds the token automatically
// and throws an Error with a readable message if something fails.
export async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Unable to reach the server. Please check your connection and try again.');
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // An expired or invalid token means the session is over
    if (res.status === 401 && token) logout();
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }
  return data;
}