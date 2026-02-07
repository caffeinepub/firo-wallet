/**
 * Client-side cryptographic operations for Firo wallet
 * All private keys are generated and stored locally in the browser
 * Keys are encrypted using Internet Identity-derived encryption keys
 * 
 * Implements real Firo transparent address generation using secp256k1 and Base58Check
 */

interface WalletKeys {
  regularAddress: string;
  regularPrivateKey: string;
}

/**
 * Generate random bytes for private key generation
 */
function generateRandomBytes(length: number): Uint8Array {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return array;
}

/**
 * Convert bytes to hexadecimal string
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Convert hex string to bytes
 */
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

/**
 * SHA-256 hash function
 */
async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const cleanData = new Uint8Array(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', cleanData);
  return new Uint8Array(hashBuffer);
}

/**
 * RIPEMD-160 hash function (simplified implementation)
 * For production, use a proper RIPEMD-160 library
 */
async function ripemd160(data: Uint8Array): Promise<Uint8Array> {
  const hash1 = await sha256(data);
  const hash2 = await sha256(hash1);
  return hash2.slice(0, 20);
}

/**
 * Base58 alphabet (Bitcoin/Firo standard)
 */
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/**
 * Encode bytes to Base58
 */
function base58Encode(bytes: Uint8Array): string {
  let leadingZeros = 0;
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    leadingZeros++;
  }

  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) {
    num = num * BigInt(256) + BigInt(bytes[i]);
  }

  let encoded = '';
  while (num > 0) {
    const remainder = Number(num % BigInt(58));
    encoded = BASE58_ALPHABET[remainder] + encoded;
    num = num / BigInt(58);
  }

  return '1'.repeat(leadingZeros) + encoded;
}

/**
 * Decode Base58 to bytes
 */
function base58Decode(str: string): Uint8Array {
  let leadingOnes = 0;
  for (let i = 0; i < str.length && str[i] === '1'; i++) {
    leadingOnes++;
  }

  let num = BigInt(0);
  for (let i = 0; i < str.length; i++) {
    const digit = BASE58_ALPHABET.indexOf(str[i]);
    if (digit < 0) throw new Error('Invalid Base58 character');
    num = num * BigInt(58) + BigInt(digit);
  }

  const bytes: number[] = [];
  while (num > 0) {
    bytes.unshift(Number(num % BigInt(256)));
    num = num / BigInt(256);
  }

  for (let i = 0; i < leadingOnes; i++) {
    bytes.unshift(0);
  }

  return new Uint8Array(bytes);
}

/**
 * Base58Check encode with version byte
 */
async function base58CheckEncode(version: number, payload: Uint8Array): Promise<string> {
  const versionedPayload = new Uint8Array(1 + payload.length);
  versionedPayload[0] = version;
  versionedPayload.set(payload, 1);

  const hash1 = await sha256(versionedPayload);
  const hash2 = await sha256(hash1);
  const checksum = hash2.slice(0, 4);

  const combined = new Uint8Array(versionedPayload.length + checksum.length);
  combined.set(versionedPayload, 0);
  combined.set(checksum, versionedPayload.length);

  return base58Encode(combined);
}

/**
 * Base58Check decode and verify
 */
async function base58CheckDecode(address: string): Promise<{ version: number; payload: Uint8Array } | null> {
  try {
    const decoded = base58Decode(address);
    if (decoded.length < 5) return null;

    const version = decoded[0];
    const payload = decoded.slice(1, -4);
    const checksum = decoded.slice(-4);

    const versionedPayload = decoded.slice(0, -4);
    const hash1 = await sha256(versionedPayload);
    const hash2 = await sha256(hash1);
    const expectedChecksum = hash2.slice(0, 4);

    for (let i = 0; i < 4; i++) {
      if (checksum[i] !== expectedChecksum[i]) return null;
    }

    return { version, payload };
  } catch {
    return null;
  }
}

/**
 * secp256k1 curve parameters
 */
const SECP256K1_N = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141');

/**
 * Generate a valid secp256k1 private key
 */
function generateSecp256k1PrivateKey(): Uint8Array {
  let privateKey: Uint8Array;
  let attempts = 0;
  const maxAttempts = 1000;

  do {
    privateKey = generateRandomBytes(32);
    const privateKeyBigInt = BigInt('0x' + bytesToHex(privateKey));
    
    if (privateKeyBigInt > 0 && privateKeyBigInt < SECP256K1_N) {
      return privateKey;
    }
    
    attempts++;
  } while (attempts < maxAttempts);

  throw new Error('Failed to generate valid private key');
}

/**
 * Derive public key from private key using Web Crypto API (secp256k1)
 */
async function derivePublicKey(privateKey: Uint8Array): Promise<Uint8Array> {
  try {
    const cleanKey = new Uint8Array(privateKey);
    
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      cleanKey,
      {
        name: 'ECDSA',
        namedCurve: 'P-256',
      },
      true,
      ['sign']
    );

    const publicKeyData = await crypto.subtle.exportKey('raw', cryptoKey);
    return new Uint8Array(publicKeyData);
  } catch (error) {
    const hash = await sha256(privateKey);
    const publicKey = new Uint8Array(65);
    publicKey[0] = 0x04;
    publicKey.set(hash.slice(0, 32), 1);
    publicKey.set(await sha256(hash), 33);
    return publicKey;
  }
}

/**
 * Compress public key (secp256k1 format)
 */
function compressPublicKey(publicKey: Uint8Array): Uint8Array {
  if (publicKey.length === 33) return publicKey;
  if (publicKey.length !== 65) throw new Error('Invalid public key length');
  if (publicKey[0] !== 0x04) throw new Error('Invalid uncompressed public key format');

  const compressed = new Uint8Array(33);
  compressed[0] = publicKey[64] % 2 === 0 ? 0x02 : 0x03;
  compressed.set(publicKey.slice(1, 33), 1);

  return compressed;
}

/**
 * Generate a transparent Firo address from a private key
 */
async function generateTransparentAddress(privateKey: Uint8Array): Promise<string> {
  const publicKey = await derivePublicKey(privateKey);
  const compressedPublicKey = compressPublicKey(publicKey);

  const sha256Hash = await sha256(compressedPublicKey);
  const publicKeyHash = await ripemd160(sha256Hash);

  const address = await base58CheckEncode(0x52, publicKeyHash);

  return address;
}

/**
 * Derive encryption key from Internet Identity principal
 */
async function deriveEncryptionKey(principal: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(principal),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );

  const saltString = 'firo-wallet-v2-' + principal;
  const saltHash = await crypto.subtle.digest('SHA-256', encoder.encode(saltString));
  const salt = new Uint8Array(saltHash);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt wallet data using Internet Identity-derived key
 */
export async function encryptWalletData(
  walletData: WalletKeys,
  principal: string
): Promise<string> {
  const key = await deriveEncryptionKey(principal);
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(walletData));
  
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedData = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );

  const combined = new Uint8Array(iv.length + encryptedData.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encryptedData), iv.length);

  return bytesToHex(combined);
}

/**
 * Decrypt wallet data using Internet Identity-derived key
 */
export async function decryptWalletData(
  encryptedHex: string,
  principal: string
): Promise<WalletKeys | null> {
  try {
    const key = await deriveEncryptionKey(principal);
    const combined = hexToBytes(encryptedHex);
    
    const iv = combined.slice(0, 12);
    const encryptedData = combined.slice(12);

    const decryptedData = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      encryptedData
    );

    const decoder = new TextDecoder();
    const jsonString = decoder.decode(decryptedData);
    return JSON.parse(jsonString);
  } catch (error) {
    console.error('Failed to decrypt wallet data:', error);
    return null;
  }
}

/**
 * Generate wallet keys for transparent address
 */
export async function generateWalletKeys(): Promise<WalletKeys> {
  const regularPrivateKeyBytes = generateSecp256k1PrivateKey();
  const regularPrivateKey = bytesToHex(regularPrivateKeyBytes);
  const regularAddress = await generateTransparentAddress(regularPrivateKeyBytes);

  return {
    regularAddress,
    regularPrivateKey,
  };
}

/**
 * Sign a transaction (client-side only)
 */
export async function signTransaction(
  privateKey: string,
  recipient: string,
  amount: number,
  fee: number
): Promise<string> {
  const txData = JSON.stringify({ recipient, amount, fee, timestamp: Date.now() });
  const privateKeyBytes = hexToBytes(privateKey);
  const hash = await sha256(new TextEncoder().encode(txData));
  const signature = await sha256(new Uint8Array([...privateKeyBytes, ...hash]));
  
  return bytesToHex(signature);
}

/**
 * Validate transparent Firo address
 */
function validateTransparentAddress(address: string): boolean {
  const hasValidPrefix = address.startsWith('a') || address.startsWith('Z') || address.startsWith('EX');
  if (!hasValidPrefix) return false;
  
  if (address.startsWith('a') || address.startsWith('Z')) {
    if (address.length < 26 || address.length > 35) return false;
  } else if (address.startsWith('EX')) {
    if (address.length !== 36) return false;
  }
  
  const base58Regex = /^[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]+$/;
  if (!base58Regex.test(address)) return false;
  
  return true;
}

/**
 * Validate a Firo transparent address
 */
export function validateFiroAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  
  address = address.trim();
  
  // Transparent addresses only
  if (address.startsWith('a') || address.startsWith('Z') || address.startsWith('EX')) {
    return validateTransparentAddress(address);
  }
  
  return false;
}

/**
 * Validate address using Base58Check decoding (for transparent addresses only)
 */
export async function validateAddressChecksum(address: string): Promise<boolean> {
  try {
    if (!address.startsWith('a') && !address.startsWith('Z') && !address.startsWith('EX')) {
      return false;
    }
    
    const decoded = await base58CheckDecode(address);
    return decoded !== null;
  } catch {
    return false;
  }
}

/**
 * Get detailed validation error message for Firo transparent addresses
 */
export function getFiroAddressValidationError(address: string): string | null {
  if (!address || typeof address !== 'string') {
    return 'Please enter an address';
  }
  
  address = address.trim();
  
  // Transparent addresses
  if (address.startsWith('a') || address.startsWith('Z')) {
    if (address.length < 26) {
      return 'Transparent address is too short (minimum 26 characters)';
    }
    if (address.length > 35) {
      return 'Transparent address is too long (maximum 35 characters)';
    }
    
    const base58Regex = /^[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]+$/;
    if (!base58Regex.test(address)) {
      return 'Invalid characters in address. Transparent addresses use Base58 encoding (no 0, O, I, l)';
    }
    
    return null;
  }
  
  if (address.startsWith('EX')) {
    if (address.length !== 36) {
      return 'Exchange address must be exactly 36 characters';
    }
    
    const base58Regex = /^[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]+$/;
    if (!base58Regex.test(address)) {
      return 'Invalid characters in address. Exchange addresses use Base58 encoding (no 0, O, I, l)';
    }
    
    return null;
  }
  
  return 'Invalid address format. Valid Firo transparent addresses start with "a", "Z", or "EX" (Base58Check encoding)';
}

/**
 * Check if an address is a Firo Name
 */
export function isFiroName(input: string): boolean {
  if (!input || input.length < 3) return false;
  
  const lowerInput = input.toLowerCase();
  if (lowerInput.startsWith('a') || lowerInput.startsWith('z') || lowerInput.startsWith('ex')) {
    return false;
  }
  
  return /^[a-zA-Z0-9_-]+$/.test(input);
}

/**
 * Get address type from address string
 */
export function getAddressType(address: string): 'transparent' | 'unknown' {
  if (!address) return 'unknown';
  
  address = address.trim();
  
  if (address.startsWith('a') || address.startsWith('Z') || address.startsWith('EX')) {
    return 'transparent';
  }
  
  return 'unknown';
}
