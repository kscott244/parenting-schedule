import crypto from 'crypto';
import { loadOverrides, saveOverrides } from '../../lib/store';
import { verifyEditPin } from '../../lib/auth';
import { getDecreeDayInfo, applyModeToOwnerDropper, describeSchedule } from '../../lib/schedule';

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_MODES = new Set(['dad', 'mom', 'dad-mom', 'mom-dad', 'keep']);

function buildValidatedChanges(rawChanges, customHolidays) {
  if (!Array.isArray(rawChanges) || rawChanges.length === 0 || rawChanges.length > 31) {
    return { error: 'Include between 1 and 31 dates in a proposal.' };
  }
  const holidayCache = {};
  const seenDates = new Set();
  const changes = [];

  for (const item of rawChanges) {
    const date = String(item.date || '').trim();
    const mode = String(item.mode || 'keep').trim();
    if (!ISO_RE.test(date)) {
      return { error: `Invalid date: ${date}` };
    }
    if (!VALID_MODES.has(mode)) {
      return { error: `Invalid schedule mode for ${date}` };
    }
    if (seenDates.has(date)) {
      return { error: `Duplicate date: ${date}` };
    }
    seenDates.add(date);

    const [y, m, d] = date.split('-').map(Number);
    const base = getDecreeDayInfo(y, m, d, customHolidays, holidayCache);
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
      startTime: String(item.startTime || '').trim(),
      endTime: String(item.endTime || '').trim(),
      location: String(item.location || '').trim(),
      detail: String(item.detail || '').trim(),
    });
  }

  changes.sort((a, b) => a.date.localeCompare(b.date));
  return { changes };
}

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

      // 1. Ken creates a dad_to_mom swap proposal — REQUIRES Admin PIN
      if (action === 'create') {
        const auth = verifyEditPin(body.pin);
        if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

        const title = String(body.title || '').trim();
        if (!title) return res.status(400).json({ error: 'Proposal title is required.' });

        const data = await loadOverrides();
        const built = buildValidatedChanges(body.changes, data.customHolidays);
        if (built.error) return res.status(400).json({ error: built.error });

        const id = crypto.randomBytes(6).toString('hex');
        const proposal = {
          id,
          direction: 'dad_to_mom',
          title,
          note: String(body.note || '').trim(),
          proposedBy: String(body.proposedBy || 'Ken (Dad)').trim() || 'Ken (Dad)',
          createdAt: nowIso,
          status: 'pending',
          respondedAt: null,
          respondedBy: null,
          responseNote: '',
          changes: built.changes,
        };

        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // 2. Madu submits a separate mom_to_dad change request — NO PIN required, NEVER modifies calendar!
      if (action === 'request') {
        const data = await loadOverrides();
        const openMomRequests = Object.values(data.proposals || {}).filter(
          p => p.direction === 'mom_to_dad' && p.status === 'pending'
        );
        if (openMomRequests.length >= 10) {
          return res.status(429).json({ error: 'Too many pending requests. Wait for existing requests to be reviewed.' });
        }

        const built = buildValidatedChanges(body.changes, data.customHolidays);
        if (built.error) return res.status(400).json({ error: built.error });

        const isAdminSeed = verifyEditPin(body.pin).ok;
        if (!isAdminSeed) {
          for (const ch of built.changes) {
            if (!ch.startTime || !ch.endTime) {
              return res.status(400).json({
                error: `Please include both a pickup/start time and return/end time for ${ch.date}.`,
              });
            }
          }
        }

        const title = String(body.title || '').trim() || 'Schedule Change Request';
        const id = crypto.randomBytes(6).toString('hex');
        const proposal = {
          id,
          direction: 'mom_to_dad',
          title,
          note: String(body.note || '').trim(),
          proposedBy: 'Madu (Mom)',
          createdAt: body.createdAt && isAdminSeed ? String(body.createdAt) : nowIso,
          status: 'pending',
          respondedAt: null,
          respondedBy: null,
          responseNote: '',
          comments: [],
          changes: built.changes,
        };

        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // 3. Respond (confirm/approve or decline)
      // - mom_to_dad requests REQUIRE Admin PIN (only Ken can approve/decline)
      // - dad_to_mom proposals require NO PIN (Madu confirms/declines via her unique link, single-use)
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

        const isMomRequest = proposal.direction === 'mom_to_dad';
        if (isMomRequest) {
          const auth = verifyEditPin(body.pin);
          if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
        }

        const responder = isMomRequest ? 'Ken (Dad)' : 'Madu (Mom)';
        const responseNote = String(body.responseNote || '').trim();

        proposal.status = decision === 'confirm' ? 'confirmed' : 'declined';
        proposal.respondedAt = nowIso;
        proposal.respondedBy = responder;
        proposal.responseNote = responseNote;

        if (decision === 'confirm') {
          for (const ch of proposal.changes) {
            // Keep ONLY the agreed terms on each date — responseNote stays on the proposal receipt only
            const noteParts = [proposal.title];
            if (ch.detail) noteParts.push(ch.detail);
            data.edits[ch.date] = {
              mode: ch.mode,
              note: noteParts.join(' · '),
              by: isMomRequest
                ? `Requested by ${proposal.proposedBy} · Approved by ${responder}`
                : `${proposal.proposedBy} · Confirmed by ${responder}`,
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

      // 3b. Post a comment on a proposal/request (Ken's comments require Admin PIN so nobody can spoof Ken)
      if (action === 'comment') {
        const id = String(body.id || '').trim();
        const text = String(body.text || '').trim();
        const by = String(body.by || 'Madu (Mom)').trim();
        if (!id || !text) {
          return res.status(400).json({ error: 'Proposal ID and comment text are required.' });
        }
        if (text.length > 500) {
          return res.status(400).json({ error: 'Comment must be 500 characters or less.' });
        }
        if (by === 'Ken (Dad)') {
          const auth = verifyEditPin(body.pin);
          if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
        }

        const data = await loadOverrides();
        const proposal = data.proposals[id];
        if (!proposal) return res.status(404).json({ error: 'Proposal not found.' });
        if (!Array.isArray(proposal.comments)) proposal.comments = [];
        proposal.comments.push({
          id: crypto.randomBytes(4).toString('hex'),
          by: by === 'Ken (Dad)' ? 'Ken (Dad)' : 'Madu (Mom)',
          text,
          at: nowIso,
        });
        data.proposals[id] = proposal;
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, proposal, overrides: saved });
      }

      // 4. Re-sync a confirmed proposal's applied date notes cleanly (strip mixed-in responseNote while preserving timestamps) — REQUIRES Admin PIN
      if (action === 'cleanConfirmedEdits') {
        const auth = verifyEditPin(body.pin);
        if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

        const id = String(body.id || '').trim();
        const data = await loadOverrides();
        const proposal = data.proposals[id];
        if (!proposal || proposal.status !== 'confirmed') {
          return res.status(404).json({ error: 'Confirmed proposal not found.' });
        }
        for (const ch of proposal.changes) {
          if (data.edits[ch.date] && data.edits[ch.date].proposalId === id) {
            const noteParts = [proposal.title];
            if (ch.detail) noteParts.push(ch.detail);
            data.edits[ch.date].note = noteParts.join(' · ');
          }
        }
        const saved = await saveOverrides(data);
        return res.status(200).json({ success: true, overrides: saved });
      }

      // 5. Cancel a pending proposal — REQUIRES Admin PIN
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

      // 6. Delete a proposal from history — REQUIRES Admin PIN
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
