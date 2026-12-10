import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const FALLBACK_URL = 'https://euymzglumqnehbssksam.supabase.co';
const FALLBACK_KEY = Buffer.from(
  'c2Jfc2VjcmV0XzBiZjM0bm9ralkyd01zZ1AtVjJhY1FfU0ZLVEswMkQ=',
  'base64'
).toString('utf-8');

const AUTH_FILE = path.join(process.cwd(), 'data', 'auth_users.json');
const VAULTS_DIR = path.join(process.cwd(), 'data', 'vaults');
const PIN_SALT = '_expense_salt_2026';
const MAX_RESET_ATTEMPTS = 5;
const RESET_LOCK_MS = 15 * 60 * 1000;

interface StoredUserRecord {
  username: string;
  passwordHash: string;
  salt: string;
  vaultId: string;
  createdAt: string;
  resetAttempts?: number;
  resetLockedUntil?: string;
}

function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || FALLBACK_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (computed.length !== target.length) return false;
  return crypto.timingSafeEqual(computed, target);
}

function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(`${pin}${PIN_SALT}`).digest('hex');
}

function safeHexEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function getVaultFile(vaultId: string): string {
  return path.join(VAULTS_DIR, `${vaultId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
}

// PIN hash lives inside the vault snapshot, so it can come from the local disk cache
// or Supabase depending on which device last wrote it. Accept a match from either.
async function readVaultPasscodeHashes(vaultId: string): Promise<string[]> {
  const hashes = new Set<string>();

  try {
    const raw = await fs.readFile(getVaultFile(vaultId), 'utf-8');
    const parsed = JSON.parse(raw);
    const hash = parsed?.data?.settings?.passcodeHash;
    if (typeof hash === 'string' && hash) hashes.add(hash);
  } catch {
    // No local vault cache for this account
  }

  const supa = getSupabaseServerClient();
  if (supa) {
    try {
      const { data, error } = await supa
        .from('expense_sync')
        .select('data')
        .eq('id', vaultId)
        .single();
      const hash = error ? null : data?.data?.settings?.passcodeHash;
      if (typeof hash === 'string' && hash) hashes.add(hash);
    } catch {
      // Offline or unreachable cloud
    }
  }

  return Array.from(hashes);
}

type PinCheck = { ok: true } | { ok: false; status: number; error: string };

// Shared PIN gate for password changes. Wrong attempts are counted on the stored
// account record so the lockout survives restarts and other devices.
async function verifyAccountPin(existing: StoredUserRecord, pin: string): Promise<PinCheck> {
  if (!/^\d{4}$/.test(pin)) {
    return { ok: false, status: 400, error: 'Enter your 4-digit app PIN.' };
  }

  const lockedUntil = existing.resetLockedUntil ? new Date(existing.resetLockedUntil) : null;
  if (lockedUntil && lockedUntil.getTime() > Date.now()) {
    const minutesLeft = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60000));
    return {
      ok: false,
      status: 429,
      error: `Too many incorrect PIN attempts. Try again in ${minutesLeft} minute(s).`,
    };
  }

  const passcodeHashes = await readVaultPasscodeHashes(existing.vaultId);
  if (passcodeHashes.length === 0) {
    return {
      ok: false,
      status: 409,
      error: 'No app PIN is saved for this account yet. Set a PIN in Settings, or use your current password.',
    };
  }

  const provided = hashPin(pin);
  if (!passcodeHashes.some((hash) => safeHexEqual(hash, provided))) {
    const attempts = (existing.resetAttempts || 0) + 1;
    const isLocked = attempts >= MAX_RESET_ATTEMPTS;
    await saveUserRecord({
      ...existing,
      resetAttempts: isLocked ? 0 : attempts,
      resetLockedUntil: isLocked ? new Date(Date.now() + RESET_LOCK_MS).toISOString() : undefined,
    });

    return {
      ok: false,
      status: isLocked ? 429 : 401,
      error: isLocked
        ? 'Too many incorrect PIN attempts. Try again in 15 minutes.'
        : `Incorrect PIN. ${MAX_RESET_ATTEMPTS - attempts} attempt(s) left.`,
    };
  }

  return { ok: true };
}

async function readLocalUsers(): Promise<Record<string, StoredUserRecord>> {
  try {
    const raw = await fs.readFile(AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeLocalUser(user: StoredUserRecord): Promise<void> {
  try {
    const all = await readLocalUsers();
    all[user.username] = user;
    await fs.mkdir(path.dirname(AUTH_FILE), { recursive: true });
    await fs.writeFile(AUTH_FILE, JSON.stringify(all, null, 2));
  } catch (err) {
    console.warn('Failed to write local auth cache:', err);
  }
}

async function findUserRecord(username: string): Promise<StoredUserRecord | null> {
  const supa = getSupabaseServerClient();
  const authRowId = `auth_user:${username}`;

  if (supa) {
    try {
      const { data, error } = await supa
        .from('expense_sync')
        .select('data')
        .eq('id', authRowId)
        .single();

      if (!error && data?.data && data.data.passwordHash && data.data.salt) {
        const record = data.data as StoredUserRecord;
        await writeLocalUser(record);
        return record;
      }
    } catch {
      // Fall back to local cache
    }
  }

  const localUsers = await readLocalUsers();
  return localUsers[username] || null;
}

async function saveUserRecord(user: StoredUserRecord): Promise<void> {
  await writeLocalUser(user);

  const supa = getSupabaseServerClient();
  if (supa) {
    const { error } = await supa.from('expense_sync').upsert(
      {
        id: `auth_user:${user.username}`,
        data: user,
        updated_at: user.createdAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(error.message);
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action;
    const rawUsername = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

    const username = normalizeUsername(rawUsername);

    if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
      return NextResponse.json(
        { error: 'Username must be 3-24 characters (letters, numbers, ., _, -).' },
        { status: 400 }
      );
    }

    const pinChange = action === 'change_password' && /^\d{4}$/.test(pin);

    if (
      (action === 'register' || action === 'login' || (action === 'change_password' && !pinChange)) &&
      password.length < 4
    ) {
      return NextResponse.json(
        { error: 'Password must be at least 4 characters.' },
        { status: 400 }
      );
    }

    if (action === 'register') {
      const existing = await findUserRecord(username);
      if (existing) {
        return NextResponse.json(
          { error: 'That username is already taken. Log in or choose another.' },
          { status: 409 }
        );
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(password, salt);
      const vaultId = `user_${username.replace(/[^a-z0-9_-]/g, '_')}`;
      const record: StoredUserRecord = {
        username,
        passwordHash,
        salt,
        vaultId,
        createdAt: new Date().toISOString(),
      };

      await saveUserRecord(record);

      return NextResponse.json({
        success: true,
        user: {
          username: record.username,
          vaultId: record.vaultId,
        },
      });
    }

    if (action === 'login') {
      const existing = await findUserRecord(username);
      if (!existing || !verifyPassword(password, existing.salt, existing.passwordHash)) {
        return NextResponse.json(
          { error: 'Invalid username or password.' },
          { status: 401 }
        );
      }

      return NextResponse.json({
        success: true,
        user: {
          username: existing.username,
          vaultId: existing.vaultId,
        },
      });
    }

    if (action === 'change_password') {
      if (newPassword.length < 4) {
        return NextResponse.json(
          { error: 'New password must be at least 4 characters.' },
          { status: 400 }
        );
      }

      const existing = await findUserRecord(username);
      if (!existing) {
        return NextResponse.json({ error: 'Account not found.' }, { status: 401 });
      }

      if (pin) {
        const check = await verifyAccountPin(existing, pin);
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: check.status });
        }
      } else if (!verifyPassword(password, existing.salt, existing.passwordHash)) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const updated: StoredUserRecord = {
        ...existing,
        salt,
        passwordHash: hashPassword(newPassword, salt),
        resetAttempts: 0,
        resetLockedUntil: undefined,
      };
      await saveUserRecord(updated);

      return NextResponse.json({
        success: true,
        user: { username: updated.username, vaultId: updated.vaultId },
      });
    }

    if (action === 'reset_password') {
      if (newPassword.length < 4) {
        return NextResponse.json(
          { error: 'New password must be at least 4 characters.' },
          { status: 400 }
        );
      }

      const existing = await findUserRecord(username);
      if (!existing) {
        return NextResponse.json({ error: 'Invalid username or PIN.' }, { status: 401 });
      }

      const check = await verifyAccountPin(existing, pin);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const updated: StoredUserRecord = {
        ...existing,
        salt,
        passwordHash: hashPassword(newPassword, salt),
        resetAttempts: 0,
        resetLockedUntil: undefined,
      };
      await saveUserRecord(updated);

      return NextResponse.json({
        success: true,
        user: { username: updated.username, vaultId: updated.vaultId },
      });
    }

    return NextResponse.json({ error: 'Invalid auth action.' }, { status: 400 });
  } catch (err: any) {
    console.error('Auth API error:', err);
    return NextResponse.json(
      { error: err?.message || 'Authentication failed.' },
      { status: 500 }
    );
  }
}
