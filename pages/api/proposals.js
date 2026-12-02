import crypto from 'crypto';
import { loadOverrides, saveOverrides } from '../../lib/store';
import { verifyEditPin } from '../../lib/auth';
import { getDecreeDayInfo, applyModeToOwnerDropper, describeSchedule } from '../../lib/schedule';

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_MODES = new Set(['dad', 'mom', 'dad-mom', 'mom-dad', 'keep']);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const data = await loadOverrides();
      const { id } = req.query || {};
      if (id) {
        const proposal = data.proposals[String(id)];
        if (!proposal) return res.status(404).json({ error: 'Proposal not found.' });
        return res.status(200).json({ proposal });
      }
      const list = Object.values(data.proposals || {}).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      return res.status(200).json({ proposals: list });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const { action } = body;
      const nowIso = new Date().toISOString();

      // Create a new proposal — requires PIN
      if (action === 'create') {
        const auth = verifyEditPin(body.pin);
        if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

        const title = String(body.title || '').trim();
        if (!title) return res.status(400).json({ error: 'Proposal title is required.' });

        const rawChanges = Array.isArray(body.changes) ? body.changes : [];
        if (rawChanges.length === 0 || rawChanges.length > 31) {
          return res.status(400).json({ error: 'Include between 1 and 31 dates in a proposal.' });
        }

        const data = await loadOverrides();
        const holidayCache = {};
        const seenDates = new Set();
        const changes = [];

        for (const item of rawChanges) {
          const date = String(item.date || '').trim();
          const mode = String(item.mode || 'keep').trim();
          if (!ISO_RE.test(date)) {
            return res.status(400).json({ error: `Invalid date: ${date}` });
          }
          if (!VALID_MODES.has(mode)) {
            return res.status(400).json({ error: `Invalid schedule mode for ${date}` });
          }
          if (seenDates.has(date)) {
            return res.status(400).json({ error: `Duplicate date in proposal: ${date}` });
          }
          seenDates.add(date);

          const [y, m, d] = date.split('-').map(Number);
          const base = getDecreeDayInfo(y, m, d, data.customHolidays, holidayCache);
          const originalSummary = base ? base.summary : '';
          const applied = base ? applyModeToOwnerDropper(mode, base.owner, base.dropper) : { owner: null, dropper: null };
          const proposedSummary = base
            ? describeSchedule(applied.owner, applied.dropper, mode === 'keep' ? base.exception : null)
            : mode;

          changes.push({
            date,
            mode,
            originalSummary,
            proposedSummary,
            detail: String(item.detail || '').trim(),
          });
        }

        changes.sort((a, b) => a.date.localeCompare(b.date));

        const id = crypto.randomBytes(6).toString('hex');
        const proposal = {
          id,
          title,
          note: String(body.note || '').trim(),
          proposedBy: String(body.proposedBy || 'Ken (Dad)').trim() || 'Ken (Dad)',
          createdAt: nowIso,
          status: 'pending',
          respondedAt: null,
          respondedBy: null,
          responseNote: '',
          changes,
        };

        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // Respond (confirm or decline) — no PIN required, locked strictly to one pending proposal ID
      if (action === 'respond') {
        const id = String(body.id || '').trim();
        const decision = String(body.decision || '').trim();
        if (!id) return res.status(400).json({ error: 'Proposal ID required.' });
        if (decision !== 'confirm' && decision !== 'decline') {
          return res.status(400).json({ error: 'Decision must be confirm or decline.' });
        }

        const data = await loadOverrides();
        const proposal = data.proposals[id];
        if (!proposal) return res.status(404).json({ error: 'Proposal not found.' });
        if (proposal.status !== 'pending') {
          return res.status(409).json({
            error: `This proposal was already ${proposal.status}.`,
            proposal,
          });
        }

        const responder = String(body.respondedBy || 'Madu (Mom)').trim() || 'Madu (Mom)';
        const responseNote = String(body.responseNote || '').trim();

        proposal.status = decision === 'confirm' ? 'confirmed' : 'declined';
        proposal.respondedAt = nowIso;
        proposal.respondedBy = responder;
        proposal.responseNote = responseNote;

        if (decision === 'confirm') {
          for (const ch of proposal.changes) {
            const noteParts = [proposal.title];
            if (ch.detail) noteParts.push(ch.detail);
            if (responseNote) noteParts.push(`Note: ${responseNote}`);
            data.edits[ch.date] = {
              mode: ch.mode,
              note: noteParts.join(' · '),
              by: `${proposal.proposedBy} · Confirmed by ${responder}`,
              at: nowIso,
              originalSummary: ch.originalSummary || '',
              proposalId: proposal.id,
              confirmedAt: nowIso,
              confirmedBy: responder,
            };
          }
        }

        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // Cancel a pending proposal — requires PIN
      if (action === 'cancel') {
        const auth = verifyEditPin(body.pin);
        if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

        const id = String(body.id || '').trim();
        const data = await loadOverrides();
        const proposal = data.proposals[id];
        if (!proposal) return res.status(404).json({ error: 'Proposal not found.' });
        if (proposal.status !== 'pending') {
          return res.status(409).json({ error: `Proposal is already ${proposal.status}.` });
        }

        proposal.status = 'cancelled';
        proposal.respondedAt = nowIso;
        proposal.respondedBy = 'Ken (Dad)';
        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // Delete a proposal from history — requires PIN (does not delete already-applied edits)
      if (action === 'delete') {
        const auth = verifyEditPin(body.pin);
        if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

        const id = String(body.id || '').trim();
        const data = await loadOverrides();
        if (!data.proposals[id]) return res.status(404).json({ error: 'Proposal not found.' });
        delete data.proposals[id];
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      return res.status(400).json({ error: 'Unknown action.' });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    console.error('/api/proposals error:', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
