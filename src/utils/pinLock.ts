const PIN_HASH_KEY = 'jurnale_pin_hash_v1';

async function sha256Hex(text: string): Promise<string> {
  const input = `jurnale-pin:${text}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash when WebCrypto subtle is unavailable (e.g. insecure localhost context)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function hasPinLock(): boolean {
  try {
    return Boolean(localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

function notifyPinChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('jurnale-pin-change'));
  }
}

export async function savePinLock(pin: string): Promise<void> {
  const clean = pin.trim();
  if (!isValidPinFormat(clean)) {
    throw new Error('PIN harus berupa 4 sampai 6 digit angka.');
  }
  const hashed = await sha256Hex(clean);
  localStorage.setItem(PIN_HASH_KEY, hashed);
  notifyPinChange();
}

export async function verifyPinLock(pin: string): Promise<boolean> {
  try {
    const stored = localStorage.getItem(PIN_HASH_KEY);
    if (!stored) return true;
    const hashed = await sha256Hex(pin.trim());
    return hashed === stored;
  } catch {
    return false;
  }
}

export function clearPinLock(): void {
  try {
    localStorage.removeItem(PIN_HASH_KEY);
    notifyPinChange();
  } catch {
    // ignore storage restriction
  }
}
