import fs from 'fs';
import os from 'os';
import path from 'path';

const OVERRIDES_FILE = path.join(os.tmpdir(), 'parenting-schedule-overrides.json');
const LEGACY_CLOSURES_FILE = path.join(os.tmpdir(), 'closures.json');

function emptyData() {
  return { closures: {}, edits: {}, customHolidays: {} };
}

export function loadOverrides() {
  try {
    if (fs.existsSync(OVERRIDES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OVERRIDES_FILE, 'utf8'));
      return {
        closures: parsed.closures && typeof parsed.closures === 'object' ? parsed.closures : {},
        edits: parsed.edits && typeof parsed.edits === 'object' ? parsed.edits : {},
        customHolidays: parsed.customHolidays && typeof parsed.customHolidays === 'object' ? parsed.customHolidays : {},
      };
    }
    // Migrate legacy closures.json if present
    if (fs.existsSync(LEGACY_CLOSURES_FILE)) {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_CLOSURES_FILE, 'utf8'));
      if (legacy && typeof legacy === 'object') {
        return { closures: legacy, edits: {}, customHolidays: {} };
      }
    }
  } catch (e) {}
  return emptyData();
}

export function saveOverrides(data) {
  const clean = {
    closures: data.closures || {},
    edits: data.edits || {},
    customHolidays: data.customHolidays || {},
  };
  fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(clean), 'utf8');
  return clean;
}
