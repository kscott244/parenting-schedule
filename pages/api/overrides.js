import { loadOverrides, saveOverrides } from '../../lib/store';
import { DEFAULT_HOLI_DIWALI } from '../../lib/schedule';
import { verifyEditPin } from '../../lib/auth';

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_MODES = new Set(['keep', 'dad', 'mom', 'dad-mom', 'mom-dad']);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const data = await loadOverrides();
      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const auth = verifyEditPin(body.pin);
      if (!auth.ok) {
        return res.status(auth.status).json({ error: auth.error });
      }
      const { action } = body;
      const data = await loadOverrides();
      const nowIso = new Date().toISOString();

      if (action === 'saveDay') {
        const { date, mode = 'keep', closed = false, closedNote = '', note = '', by = '', originalSummary = '' } = body;
        if (!date || !ISO_RE.test(date)) {
          return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) required' });
        }
        if (!VALID_MODES.has(mode)) {
          return res.status(400).json({ error: 'Invalid schedule mode' });
        }
        const editor = String(by || '').trim() || 'Parent';

        if (closed) {
          data.closures[date] = {
            note: String(closedNote || '').trim() || 'Daycare Closed',
            by: editor,
            at: nowIso,
          };
        } else {
          delete data.closures[date];
        }

        const trimmedNote = String(note || '').trim();
        if (mode !== 'keep' || trimmedNote) {
          data.edits[date] = {
            mode,
            note: trimmedNote,
            by: editor,
            at: nowIso,
            originalSummary: String(originalSummary || '').trim(),
          };
        } else {
          delete data.edits[date];
        }

        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      if (action === 'resetDay') {
        const { date, clearClosure = true } = body;
        if (!date || !ISO_RE.test(date)) {
          return res.status(400).json({ error: 'Valid date required' });
        }
        delete data.edits[date];
        if (clearClosure) delete data.closures[date];
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      if (action === 'deleteClosure') {
        const { date } = body;
        if (!date || !ISO_RE.test(date)) {
          return res.status(400).json({ error: 'Valid date required' });
        }
        delete data.closures[date];
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      if (action === 'deleteEdit') {
        const { date } = body;
        if (!date || !ISO_RE.test(date)) {
          return res.status(400).json({ error: 'Valid date required' });
        }
        delete data.edits[date];
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      if (action === 'saveHolidayDate') {
        const { year, kind, date, note = '', by = '' } = body;
        const yr = Number(year);
        if (!Number.isInteger(yr) || yr < 2026 || yr > 2100) {
          return res.status(400).json({ error: 'Valid year required' });
        }
        if (kind !== 'holi' && kind !== 'diwali') {
          return res.status(400).json({ error: 'Kind must be holi or diwali' });
        }
        if (!date || !ISO_RE.test(date) || !date.startsWith(`${yr}-`)) {
          return res.status(400).json({ error: `Valid date in ${yr} required` });
        }
        const editor = String(by || '').trim() || 'Parent';
        const defaultDate = (DEFAULT_HOLI_DIWALI[yr] && DEFAULT_HOLI_DIWALI[yr][kind]) || null;

        data.customHolidays[`${yr}-${kind}`] = {
          date,
          defaultDate,
          note: String(note || '').trim(),
          by: editor,
          at: nowIso,
        };
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      if (action === 'resetHolidayDate') {
        const { year, kind } = body;
        const yr = Number(year);
        if (!Number.isInteger(yr) || (kind !== 'holi' && kind !== 'diwali')) {
          return res.status(400).json({ error: 'Valid year and kind required' });
        }
        delete data.customHolidays[`${yr}-${kind}`];
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      return res.status(400).json({ error: 'Unknown action' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('/api/overrides error:', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
