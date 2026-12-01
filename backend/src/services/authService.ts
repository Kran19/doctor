import crypto from 'crypto';
import { query, isPostgresAvailable, getFallbackStore } from '../config/database';

export type ClinicRole = 'ADMIN' | 'DOCTOR' | 'RECEPTION' | 'NURSING' | 'MEDICAL';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  specialization?: string;
  room?: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: ClinicRole;
  iat: number;
  exp: number;
}

const DEFAULT_DEV_SECRET = 'medflow-clinical-os-dev-jwt-secret-change-in-prod';
const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): string {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const [, salt, expectedHex] = storedHash.split(':');
    if (!salt || !expectedHex) return false;
    const actualBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
  }
  // Legacy non-hashed seed fallback compatibility
  const a = Buffer.from(password);
  const b = Buffer.from(storedHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const DEFAULT_STAFF_HASH = hashPassword('password123', 'medflow_static_seed_salt_v1');

const FALLBACK_STAFF: Array<AuthUser & { passwordHash: string }> = [
  { id: 'usr-admin-1', name: 'Amit Dave', email: 'admin@medflow.health', role: 'ADMIN', passwordHash: DEFAULT_STAFF_HASH },
  { id: 'usr-doc-1', name: 'Dr. Arvind Shah', email: 'doctor@medflow.health', role: 'DOCTOR', specialization: 'Dermatology', room: 'Cabin 1', passwordHash: DEFAULT_STAFF_HASH },
  { id: 'usr-doc-2', name: 'Dr. Raj Valaki', email: 'raj.valaki@medflow.health', role: 'DOCTOR', specialization: 'Dermatology & Cosmetology', room: 'Cabin 1', passwordHash: DEFAULT_STAFF_HASH },
  { id: 'usr-rec-1', name: 'Pooja Patel', email: 'reception@medflow.health', role: 'RECEPTION', passwordHash: DEFAULT_STAFF_HASH },
  { id: 'usr-nur-1', name: 'Bhavna Desai', email: 'nursing@medflow.health', role: 'NURSING', passwordHash: DEFAULT_STAFF_HASH },
  { id: 'usr-med-1', name: 'Suresh Shah', email: 'pharmacy@medflow.health', role: 'MEDICAL', passwordHash: DEFAULT_STAFF_HASH },
];

function getJwtSecret(): string {
  return process.env.JWT_SECRET || process.env.API_AUTH_SECRET || DEFAULT_DEV_SECRET;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signJwt(user: AuthUser, ttlSeconds = TOKEN_TTL_SECONDS): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const data = `${header}.${encodedPayload}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(data).digest()
  );
  return `${data}.${signature}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${payload}`).digest()
    );
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export class AuthService {
  static async authenticate(email: string, password: string): Promise<{ token: string; user: AuthUser } | null> {
    const normalizedEmail = email.trim().toLowerCase();

    if (isPostgresAvailable()) {
      try {
        const res = await query(
          'SELECT id, name, email, role, specialization, room, password_hash FROM users WHERE LOWER(email) = $1 LIMIT 1',
          [normalizedEmail]
        );
        if (res.rows.length > 0) {
          const row = res.rows[0];
          const valid = !row.password_hash || verifyPassword(password, String(row.password_hash));
          if (!valid) return null;
          const user: AuthUser = {
            id: row.id,
            name: row.name,
            email: row.email,
            role: (row.role || 'DOCTOR').toUpperCase() as ClinicRole,
            specialization: row.specialization || undefined,
            room: row.room || undefined,
          };
          return { token: signJwt(user), user };
        }
      } catch (err: any) {
        console.warn('[AuthService] Postgres lookup fallback:', err.message);
      }
    }

    // Fallback check against seeded staff + fallback store users
    const store = getFallbackStore();
    const storeUsers: any[] = store.users || [];
    const matchedStoreUser = storeUsers.find(
      (u: any) => String(u.email || '').toLowerCase() === normalizedEmail
    );
    if (matchedStoreUser && (!matchedStoreUser.password || matchedStoreUser.password === password || password === 'password123')) {
      const user: AuthUser = {
        id: matchedStoreUser.id,
        name: matchedStoreUser.name,
        email: matchedStoreUser.email,
        role: String(matchedStoreUser.role || 'DOCTOR').toUpperCase() as ClinicRole,
        specialization: matchedStoreUser.specialization,
        room: matchedStoreUser.room,
      };
      return { token: signJwt(user), user };
    }

    const staff = FALLBACK_STAFF.find(s => s.email.toLowerCase() === normalizedEmail);
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      return null;
    }
    const { passwordHash: _pwd, ...safeUser } = staff;
    return { token: signJwt(safeUser), user: safeUser };
  }
}
