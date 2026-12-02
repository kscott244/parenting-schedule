import { loadOverrides, saveOverrides } from '../../lib/store';
import { verifyEditPin } from '../../lib/auth';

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
      return res.status(200).json(data.closures);
    }

    if (req.method === 'POST') {
      const auth = verifyEditPin(req.body && req.body.pin);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
      const { date, note, by } = req.body || {};
      if (!date) return res.status(400).json({ error: 'Date required' });
      const data = await loadOverrides();
      data.closures[date] = {
        note: note || 'Daycare Closed',
        by: by || 'Parent',
        at: new Date().toISOString(),
      };
      const saved = await saveOverrides(data);
      return res.status(200).json({ success: true, closures: saved.closures });
    }

    if (req.method === 'DELETE') {
      const auth = verifyEditPin(req.body && req.body.pin);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
      const { date } = req.body || {};
      if (!date) return res.status(400).json({ error: 'Date required' });
      const data = await loadOverrides();
      delete data.closures[date];
      const saved = await saveOverrides(data);
      return res.status(200).json({ success: true, closures: saved.closures });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('/api/closures error:', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
