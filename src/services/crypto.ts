// Client-side End-to-End Encryption (AES-GCM-256 + PBKDF2) & WebAuthn Biometric Lock

const DEFAULT_VAULT_KEY_STORAGE = 'pgmj_local_vault_key_v1';
const BIOMETRIC_CRED_STORAGE = 'pgmj_biometric_cred_v1';

function toBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getOrCreateDevicePassphrase(uid?: string | null): string {
  const custom = localStorage.getItem('pgmj_custom_e2e_passphrase');
  if (custom && custom.length >= 6) return custom;

  const existing = localStorage.getItem(DEFAULT_VAULT_KEY_STORAGE);
  if (existing) return existing;

  const randomBytes = crypto.getRandomValues(new Uint8Array(24));
  const generated = `kanto-${uid?.slice(0, 8) || 'local'}-${toBase64(randomBytes)}`;
  localStorage.setItem(DEFAULT_VAULT_KEY_STORAGE, generated);
  return generated;
}

export function setCustomE2EPassphrase(passphrase: string): void {
  if (passphrase.trim().length >= 6) {
    localStorage.setItem('pgmj_custom_e2e_passphrase', passphrase.trim());
  }
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface EncryptedEnvelope {
  ciphertext: string;
  iv: string;
  salt: string;
  checksum: string;
}

export async function encryptPayload(plaintext: string, passphrase: string): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded
  );
  const checksum = await sha256Hex(plaintext);
  return {
    ciphertext: toBase64(cipherBuffer),
    iv: toBase64(iv),
    salt: toBase64(salt),
    checksum,
  };
}

export async function decryptPayload(
  ciphertext: string,
  ivB64: string,
  saltB64: string,
  passphrase: string
): Promise<string> {
  const iv = fromBase64(ivB64);
  const salt = fromBase64(saltB64);
  const cipherBytes = fromBase64(ciphertext);
  const key = await deriveAesKey(passphrase, salt);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    cipherBytes as unknown as BufferSource
  );
  return new TextDecoder().decode(plainBuffer);
}

export interface BiometricStatus {
  supported: boolean;
  enrolled: boolean;
  method: 'webauthn' | 'pin';
}

export function getBiometricStatus(): BiometricStatus {
  const supported =
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials !== 'undefined';
  const credRaw = localStorage.getItem(BIOMETRIC_CRED_STORAGE);
  if (!credRaw) {
    return { supported, enrolled: false, method: supported ? 'webauthn' : 'pin' };
  }
  try {
    const parsed = JSON.parse(credRaw) as { method: 'webauthn' | 'pin' };
    return { supported, enrolled: true, method: parsed.method };
  } catch {
    return { supported, enrolled: false, method: 'pin' };
  }
}

export async function enrollBiometricOrPin(trainerName: string, fallbackPin: string): Promise<{ method: 'webauthn' | 'pin'; detail: string }> {
  if (typeof window !== 'undefined' && window.PublicKeyCredential && navigator.credentials) {
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'Pokémon Grand Master Journey' },
          user: {
            id: userId,
            name: trainerName || 'kanto-trainer',
            displayName: trainerName || 'Kanto Trainer',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            userVerification: 'preferred',
          },
          timeout: 30000,
        },
      })) as PublicKeyCredential | null;

      if (credential) {
        const pinHash = await sha256Hex(fallbackPin || '0000');
        localStorage.setItem(
          BIOMETRIC_CRED_STORAGE,
          JSON.stringify({
            method: 'webauthn',
            credentialId: toBase64(credential.rawId),
            pinHash,
            enrolledAt: new Date().toISOString(),
          })
        );
        return { method: 'webauthn', detail: 'Platform biometric passkey registered.' };
      }
    } catch {
      // Sandboxed iframe or user cancelled WebAuthn; fall back cleanly to cryptographic PIN lock
    }
  }

  const pinHash = await sha256Hex(fallbackPin || '2501');
  localStorage.setItem(
    BIOMETRIC_CRED_STORAGE,
    JSON.stringify({
      method: 'pin',
      pinHash,
      enrolledAt: new Date().toISOString(),
    })
  );
  return { method: 'pin', detail: 'Cryptographic Vault PIN lock registered.' };
}

export async function verifyBiometricOrPin(pinInput?: string): Promise<boolean> {
  const raw = localStorage.getItem(BIOMETRIC_CRED_STORAGE);
  if (!raw) return true;
  const parsed = JSON.parse(raw) as { method: 'webauthn' | 'pin'; credentialId?: string; pinHash: string };

  if (parsed.method === 'webauthn' && parsed.credentialId && navigator.credentials && !pinInput) {
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [
            {
              type: 'public-key',
              id: fromBase64(parsed.credentialId) as unknown as BufferSource,
            },
          ],
          userVerification: 'preferred',
          timeout: 30000,
        },
      });
      if (assertion) return true;
    } catch {
      return false;
    }
  }

  if (pinInput) {
    const hash = await sha256Hex(pinInput);
    return hash === parsed.pinHash;
  }
  return false;
}

export function clearBiometricLock(): void {
  localStorage.removeItem(BIOMETRIC_CRED_STORAGE);
}
