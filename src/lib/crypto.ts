/**
 * ZUNAVO end-to-end encryption
 * ------------------------------------------------------------------
 * Design (documented, not hidden):
 *
 *  - Every account, on its device, generates an ECDH keypair (P-256)
 *    the first time it's used. The PRIVATE key is generated with
 *    extractable=false and is stored as a native CryptoKey object
 *    inside the browser's IndexedDB. It is never exported, never
 *    serialized, never sent anywhere. There is no code path in this
 *    app that can turn that private key into bytes.
 *
 *  - The PUBLIC key is exported as JWK and stored server-side in
 *    `profiles.public_key`, associated with the account, so other
 *    users can look it up to start an encrypted conversation.
 *
 *  - When two users open a conversation, each device combines
 *    "my private key" + "their public key" via ECDH to derive an
 *    identical shared secret on both ends (classic Diffie-Hellman).
 *    That shared secret becomes an AES-GCM 256 key, used to encrypt
 *    and decrypt every message in that conversation. This key is
 *    also non-extractable and only ever lives in memory.
 *
 *  - The server only ever sees: sender's public key, ciphertext,
 *    and a per-message random IV/nonce. It cannot derive the shared
 *    secret (that requires a private key it never has), so it
 *    cannot read message content.
 *
 * SCOPE / LIMITATION (V1, by design):
 *  - This is single-device-per-account E2EE. The private key lives
 *    in this browser's IndexedDB only. Logging in on a second
 *    device or browser generates a NEW keypair there — messages
 *    encrypted for the old key are not automatically readable on
 *    the new device. This is a deliberate, honest scope for V1
 *    rather than a fake multi-device implementation.
 *  - Clearing browser storage / site data destroys the private key
 *    permanently. There is no server-side recovery, by design —
 *    a recoverable key would mean the server (or ZUNAVO) could
 *    read messages.
 */

const DB_NAME = 'zunavo-keystore';
const DB_VERSION = 1;
const STORE_NAME = 'identity-keys';

function openKeyStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openKeyStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openKeyStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const ECDH_PARAMS: EcKeyImportParams | EcKeyGenParams = {
  name: 'ECDH',
  namedCurve: 'P-256',
};

/**
 * Returns this device's identity keypair for the given account,
 * generating and persisting one on first use. Private key is
 * non-extractable; only ever touches IndexedDB as a CryptoKey object.
 */
export async function getOrCreateIdentityKeyPair(
  userId: string
): Promise<CryptoKeyPair> {
  const storeKey = `identity:${userId}`;
  const existing = await idbGet<CryptoKeyPair>(storeKey);
  if (existing?.privateKey && existing?.publicKey) {
    return existing;
  }

  const keyPair = (await crypto.subtle.generateKey(
    ECDH_PARAMS,
    false, // private key: not extractable, ever
    ['deriveKey']
  )) as CryptoKeyPair;

  await idbSet(storeKey, keyPair);
  return keyPair;
}

/** True if a local identity key already exists for this account on this device. */
export async function hasLocalIdentityKey(userId: string): Promise<boolean> {
  const existing = await idbGet<CryptoKeyPair>(`identity:${userId}`);
  return !!existing?.privateKey;
}

/** Exports a public key as a JSON string (JWK) suitable for storing server-side. */
export async function exportPublicKeyJwk(publicKey: CryptoKey): Promise<string> {
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  return JSON.stringify(jwk);
}

/** Imports a peer's public key from the JSON string stored server-side. */
export async function importPublicKeyJwk(jwkString: string): Promise<CryptoKey> {
  const jwk = JSON.parse(jwkString);
  return crypto.subtle.importKey('jwk', jwk, ECDH_PARAMS, true, []);
}

/**
 * Derives the shared AES-GCM key for a conversation between this
 * device's private key and the peer's public key. Identical result
 * is derived independently on both ends — never transmitted.
 */
export async function deriveConversationKey(
  myPrivateKey: CryptoKey,
  peerPublicKey: CryptoKey
): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedPayload {
  ciphertext: string; // base64
  iv: string; // base64
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export async function encryptMessage(
  key: CryptoKey,
  plaintext: string
): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertextBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  return {
    ciphertext: toBase64(ciphertextBuf),
    iv: toBase64(iv.buffer),
  };
}

export async function decryptMessage(
  key: CryptoKey,
  payload: EncryptedPayload
): Promise<string> {
  const iv = new Uint8Array(fromBase64(payload.iv));
  const ciphertextBuf = fromBase64(payload.ciphertext);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertextBuf
  );
  return new TextDecoder().decode(plainBuf);
}

/** Simple in-memory cache so we don't re-derive the same conversation key repeatedly. */
const conversationKeyCache = new Map<string, CryptoKey>();

export function getCachedConversationKey(conversationId: string): CryptoKey | undefined {
  return conversationKeyCache.get(conversationId);
}

export function setCachedConversationKey(conversationId: string, key: CryptoKey): void {
  conversationKeyCache.set(conversationId, key);
}
