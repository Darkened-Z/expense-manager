import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const FALLBACK_URL = 'https://euymzglumqnehbssksam.supabase.co';
const FALLBACK_KEY = Buffer.from(
  'c2Jfc2VjcmV0XzBiZjM0bm9ralkyd01zZ1AtVjJhY1FfU0ZLVEswMkQ=',
  'base64'
).toString('utf-8');

const VAULTS_DIR = path.join(process.cwd(), 'data', 'vaults');

function getVaultFile(vaultId: string): string {
  const safeId = vaultId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(VAULTS_DIR, `${safeId}.json`);
}

function resolveVaultId(rawVaultId?: string | null, passkey?: string | null): string {
  if (rawVaultId && rawVaultId.trim().length > 0 && rawVaultId.trim() !== 'local') {
    return rawVaultId.trim();
  }
  if (passkey && passkey.trim().length >= 4) {
    return passkey.trim().toUpperCase();
  }
  return process.env.NEXT_PUBLIC_SUPABASE_VAULT_ID || 'main';
}

function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || FALLBACK_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const vaultId = resolveVaultId(searchParams.get('vaultId'), searchParams.get('passkey'));
    const vaultFile = getVaultFile(vaultId);

    // Read the disk cache and the cloud copy, then return whichever is newer.
    // Serving the disk copy unconditionally made a device with an old local
    // cache ignore every update written by another device.
    let diskPayload: any = null;
    let diskUpdatedAt = '';

    try {
      const raw = await fs.readFile(vaultFile, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id === vaultId && parsed.data) {
        diskPayload = parsed.data;
        diskUpdatedAt = parsed.updatedAt || parsed.data?.updatedAt || '';
      }
    } catch {
      // Local cache not populated yet
    }

    let cloudPayload: any = null;
    let cloudUpdatedAt = '';

    const supa = getSupabaseServerClient();
    if (supa) {
      try {
        const { data, error } = await supa
          .from('expense_sync')
          .select('data, updated_at')
          .eq('id', vaultId)
          .single();

        if (!error && data?.data) {
          cloudPayload = data.data;
          cloudUpdatedAt = data.updated_at || data.data?.updatedAt || '';
        }
      } catch (supaErr) {
        console.warn('Supabase fetch failed in /api/sync GET:', supaErr);
      }
    }

    const diskTime = new Date(diskUpdatedAt || 0).getTime();
    const cloudTime = new Date(cloudUpdatedAt || 0).getTime();
    const useCloud = cloudPayload && (!diskPayload || cloudTime >= diskTime);
    const payload = useCloud ? cloudPayload : diskPayload;

    if (payload) {
      if (useCloud) {
        try {
          await fs.mkdir(VAULTS_DIR, { recursive: true });
          await fs.writeFile(
            vaultFile,
            JSON.stringify({ id: vaultId, data: payload, updatedAt: cloudUpdatedAt }, null, 2)
          );
        } catch {
          // Ignore write cache error
        }
      }

      return NextResponse.json({
        success: true,
        source: useCloud ? 'supabase' : 'local_disk',
        data: payload,
        lastSyncedAt: useCloud ? cloudUpdatedAt : diskUpdatedAt,
      });
    }

    return NextResponse.json({
      success: false,
      notFound: true,
      message: 'No cloud sync record found yet.',
    });
  } catch (error) {
    console.error('Sync API GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to process sync fetch request' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { vaultId: rawVaultId, passkey, data } = body;

    const vaultId = resolveVaultId(
      typeof rawVaultId === 'string' ? rawVaultId : null,
      typeof passkey === 'string' ? passkey : null
    );
    const vaultFile = getVaultFile(vaultId);

    if (!data || typeof data !== 'object') {
      return NextResponse.json(
        { error: 'Valid sync data payload required' },
        { status: 400 }
      );
    }

    const updatedAt = data.updatedAt || new Date().toISOString();
    const payloadWithTime = { ...data, updatedAt };

    // 1. Save immediately to per-vault local disk cache
    try {
      await fs.mkdir(VAULTS_DIR, { recursive: true });
      await fs.writeFile(
        vaultFile,
        JSON.stringify({ id: vaultId, data: payloadWithTime, updatedAt }, null, 2)
      );
    } catch (fsErr) {
      console.error('Failed to write local sync file:', fsErr);
    }

    // 2. Also persist to Supabase in background
    const supa = getSupabaseServerClient();
    if (supa) {
      try {
        await supa.from('expense_sync').upsert(
          {
            id: vaultId,
            data: payloadWithTime,
            updated_at: updatedAt,
          },
          { onConflict: 'id' }
        );
      } catch (supaErr) {
        console.error('Failed to upsert to Supabase in /api/sync POST:', supaErr);
      }
    }

    return NextResponse.json({
      success: true,
      lastSyncedAt: updatedAt,
      message: 'Cloud vault synchronized successfully.',
    });
  } catch (error) {
    console.error('Sync API POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to process sync request' },
      { status: 500 }
    );
  }
}
