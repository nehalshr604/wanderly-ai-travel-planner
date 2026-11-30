import dns from 'dns/promises';

// Checks an email address before an account is made. It cannot prove that the mailbox exists,
// but it catches typos, made-up domains and throw-away addresses.

const FORMAT = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9_+])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

// Common typos of big email providers, and what they should have been
const TYPOS = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.cmo': 'gmail.com',
  'gmail.co': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'icloud.con': 'icloud.com',
};

// A short list of throw-away mail services. It is not complete, but it stops the common ones.
const DISPOSABLE = new Set([
  'mailinator.com', '10minutemail.com', 'guerrillamail.com', 'tempmail.com', 'temp-mail.org',
  'throwawaymail.com', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com',
  'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'mintemail.com',
]);

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map(); // domain -> { ok, at }

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms)),
  ]);

// "This domain does not exist" is clear. A timeout or a server problem is not, so we do not block anyone for it.
const clearlyMissing = (err) => err.code === 'ENOTFOUND' || err.code === 'ENODATA';

async function domainCanReceiveMail(domain) {
  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ok;

  let ok = true;
  try {
    const records = await withTimeout(dns.resolveMx(domain), 4000);
    ok = records.length > 0;
  } catch (err) {
    if (clearlyMissing(err)) {
      // A domain with no mail server can still take mail on its main address, so we check that too
      try {
        const addresses = await withTimeout(dns.resolve4(domain), 4000);
        ok = addresses.length > 0;
      } catch (err2) {
        ok = !clearlyMissing(err2);
      }
    }
  }

  cache.set(domain, { ok, at: Date.now() });
  return ok;
}

// Returns { ok: true } or { error: 'message for the user' }
export async function checkEmail(email) {
  if (typeof email !== 'string' || email.length > 254 || !FORMAT.test(email) || email.includes('..')) {
    return { error: 'Please enter a valid email address.' };
  }

  const [local, domain] = email.toLowerCase().split('@');

  if (TYPOS[domain]) {
    return { error: `Did you mean ${local}@${TYPOS[domain]}?` };
  }
  if (DISPOSABLE.has(domain)) {
    return { error: 'Please use a permanent email address, not a temporary one.' };
  }
  if (!(await domainCanReceiveMail(domain))) {
    return { error: `We could not find a mail server for "${domain}". Please check your email address.` };
  }
  return { ok: true };
}