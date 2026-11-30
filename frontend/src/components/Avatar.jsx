import './avatar.css';

// The avatars a user can choose from. The ids must match AVATAR_IDS in the backend.
const LOOKS = {
  a1: { name: 'Aria', bg: '#f6d7c3', skin: '#f1c4a0', hair: '#2b1d14', style: 'long', shirt: '#99411c' },
  a2: { name: 'Kabir', bg: '#d9e4d0', skin: '#c98b5f', hair: '#1f1f1f', style: 'short', shirt: '#54634c' },
  a3: { name: 'Meera', bg: '#f3e1b8', skin: '#e7b48a', hair: '#4a3022', style: 'bun', shirt: '#b0803f' },
  a4: { name: 'Zane', bg: '#e6d7ee', skin: '#8d5a3a', hair: '#1f1f1f', style: 'curly', shirt: '#7b5a9e' },
  a5: { name: 'Lily', bg: '#cfe3ea', skin: '#f6d3b6', hair: '#c9a05a', style: 'bob', shirt: '#4a7f94' },
  a6: { name: 'Rohan', bg: '#f2d2d2', skin: '#a8683f', hair: '#2b1d14', style: 'cap', shirt: '#c25a5a' },
  a7: { name: 'Sana', bg: '#dfe9c9', skin: '#e7b48a', hair: '#7a4b2a', style: 'pony', shirt: '#6f8a63' },
  a8: { name: 'Leo', bg: '#d2dcef', skin: '#f1c4a0', hair: '#4a3022', style: 'buzz', shirt: '#4c6aa8' },
};

export const AVATARS = Object.entries(LOOKS).map(([id, look]) => ({ id, name: look.name }));

// The hair that sits behind the head, and the hair that sits on top of it
function Hair({ style, hair, shirt }) {
  const topCap = <path d="M20 27 C20 13 44 13 44 27 C39 21 25 21 20 27 Z" fill={hair} />;
  switch (style) {
    case 'long':
      return {
        back: <path d="M19 29 C19 11 45 11 45 29 L45 44 C45 47 41 47 41 44 L41 28 L23 28 L23 44 C23 47 19 47 19 44 Z" fill={hair} />,
        front: topCap,
      };
    case 'short':
      return { back: null, front: <path d="M19.5 29 C18 12 46 12 44.5 29 C41 22.5 23 22.5 19.5 29 Z" fill={hair} /> };
    case 'bun':
      return { back: <circle cx="32" cy="12" r="5.5" fill={hair} />, front: topCap };
    case 'curly':
      return {
        back: (
          <g fill={hair}>
            <circle cx="21" cy="23" r="5" />
            <circle cx="26" cy="16.5" r="5.5" />
            <circle cx="33" cy="14.5" r="5.5" />
            <circle cx="40" cy="17" r="5.5" />
            <circle cx="44" cy="24" r="5" />
            <circle cx="20" cy="30" r="4" />
            <circle cx="44" cy="30" r="4" />
          </g>
        ),
        front: <path d="M22 24 C24 17 40 17 42 24 C38 21 26 21 22 24 Z" fill={hair} />,
      };
    case 'bob':
      return {
        back: <path d="M19 31 C19 11 45 11 45 31 L45 38 C45 40 41 40 41 38 L41 28 L23 28 L23 38 C23 40 19 40 19 38 Z" fill={hair} />,
        front: <path d="M20 27 C20 13 44 13 44 27 C39 22 25 22 20 27 Z" fill={hair} />,
      };
    case 'cap':
      return {
        back: null,
        front: (
          <g>
            <path d="M20 25 C20 10 44 10 44 25 Z" fill={shirt} />
            <path d="M18 24.5 L50 24.5 C50 27 46 27.5 42 27.5 L18 27.5 Z" fill={shirt} />
            <path d="M18 27.5 L42 27.5 C46 27.5 50 27 50 24.5" stroke="#0000001f" strokeWidth="0.8" fill="none" />
          </g>
        ),
      };
    case 'pony':
      return {
        back: <path d="M43 19 C54 16 56 31 48 35" stroke={hair} strokeWidth="5" fill="none" strokeLinecap="round" />,
        front: topCap,
      };
    case 'buzz':
    default:
      return { back: null, front: <path d="M21 26 C21 15 43 15 43 26 C40 20 24 20 21 26 Z" fill={hair} opacity="0.8" /> };
  }
}

// A round avatar. With no valid id it shows the first letter of the name instead.
// wave = true makes the hand wave all the time. Inside an element with the class
// "avatar-tile" the hand also waves when the mouse is over it.
export default function Avatar({ id, name = '', size = 40, wave = false, className = '' }) {
  const look = LOOKS[id];
  const box = { width: size, height: size };

  if (!look) {
    return (
      <span
        role="img"
        aria-label={name ? `${name}'s profile picture` : 'Profile picture'}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-container text-white font-serif ${className}`}
        style={{ ...box, fontSize: size * 0.45 }}
      >
        {(name || '?').trim().charAt(0).toUpperCase() || '?'}
      </span>
    );
  }

  const { bg, skin, hair, style, shirt } = look;
  const parts = Hair({ style, hair, shirt });

  return (
    <span
      role="img"
      aria-label={`Avatar ${look.name}`}
      className={`inline-block shrink-0 overflow-hidden rounded-full ${wave ? 'avatar-wave' : ''} ${className}`}
      style={box}
    >
      <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" style={{ display: 'block' }}>
        <rect width="64" height="64" fill={bg} />
        {parts.back}
        {/* body, neck and head */}
        <path d="M8 66 C8 52 19 47 32 47 C45 47 56 52 56 66 Z" fill={shirt} />
        <rect x="28" y="38" width="8" height="11" rx="4" fill={skin} />
        <circle cx="32" cy="28" r="12" fill={skin} />
        {parts.front}
        {/* face */}
        <circle cx="27.5" cy="29" r="1.5" fill="#2b1d14" />
        <circle cx="36.5" cy="29" r="1.5" fill="#2b1d14" />
        <path d="M27.5 33.5 Q32 38 36.5 33.5" stroke="#2b1d14" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <circle cx="24.5" cy="33" r="2" fill="#f28c8c" opacity="0.45" />
        <circle cx="39.5" cy="33" r="2" fill="#f28c8c" opacity="0.45" />
        {/* the waving arm */}
        <g className="avatar-arm">
          <path d="M46 57 L54.5 40" stroke={skin} strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M46 57 L50 48.5" stroke={shirt} strokeWidth="8.5" strokeLinecap="round" fill="none" />
          <circle cx="55" cy="37.5" r="4.7" fill={skin} />
        </g>
      </svg>
    </span>
  );
}