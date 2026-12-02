import fs from 'fs';
import os from 'os';
import path from 'path';
import { get, put } from '@vercel/blob';

const BLOB_PATHNAME = 'parenting-schedule-state.json';
const LOCAL_FILE = path.join(os.tmpdir(), 'parenting-schedule-overrides.json');
const LEGACY_CLOSURES_FILE = path.join(os.tmpdir(), 'closures.json');

function hasBlobStorage() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function normalizeData(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    closures: src.closures && typeof src.closures === 'object' ? src.closures : {},
    edits: src.edits && typeof src.edits === 'object' ? src.edits : {},
    customHolidays: src.customHolidays && typeof src.customHolidays === 'object' ? src.customHolidays : {},
    proposals: src.proposals && typeof src.proposals === 'object' ? src.proposals : {},
  };
}

export async function loadOverrides() {
  if (hasBlobStorage()) {
    try {
      const result = await get(BLOB_PATHNAME, {
        access: 'private',
        useCache: false,
      });
      if (!result || !result.stream) {
        return normalizeData(null);
      }
      const text = await new Response(result.stream).text();
      return normalizeData(JSON.parse(text));
    } catch (e) {
      if (e && (e.name === 'BlobNotFoundError' || e.status === 404)) {
        return normalizeData(null);
      }
      console.error('Blob loadOverrides error:', e);
      throw e;
    }
  }

  // Local dev fallback
  try {
    if (fs.existsSync(LOCAL_FILE)) {
      return normalizeData(JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')));
    }
    if (fs.existsSync(LEGACY_CLOSURES_FILE)) {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_CLOSURES_FILE, 'utf8'));
      return normalizeData({ closures: legacy });
    }
  } catch (e) {}
  return normalizeData(null);
}

export async function saveOverrides(data) {
  const clean = normalizeData(data);

  if (hasBlobStorage()) {
    await put(BLOB_PATHNAME, JSON.stringify(clean), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    });
    return clean;
  }

  fs.writeFileSync(LOCAL_FILE, JSON.stringify(clean), 'utf8');
  return clean;
}
