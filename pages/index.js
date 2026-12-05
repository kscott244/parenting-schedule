import { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import {
  FIRST_YEAR,
  FIRST_MONTH_INDEX,
  MONTH_NAMES,
  EXCEPTIONS,
  DEFAULT_HOLI_DIWALI,
  isoFromParts,
  monthToIndex,
  indexToMonth,
  getDefaultRange,
  formatMonthRange,
  formatKeyDate,
  formatFullDate,
  formatTimestamp,
  getDecreeDayInfo,
  getEffectiveDayInfo,
  getMonthHolidayKeyItems,
  applyModeToOwnerDropper,
  describeSchedule,
} from '../lib/schedule';

const DAD_COLOR   = '#3b82f6';
const MOM_COLOR   = '#ef4444';
const HOL_COLOR   = '#7c3aed';
const EXC_COLOR   = '#8e44ad';
const DC_COLOR    = '#d97706';
const EDIT_COLOR  = '#ea580c';
const PROP_COLOR  = '#059669';

const INITIAL_RANGE = getDefaultRange(2026, 12);
const EDITORS = ['Ken (Dad)', 'Madu (Mom)'];

export default function Home() {
  const [overrides, setOverrides] = useState({ closures: {}, edits: {}, customHolidays: {}, proposals: {} });
  const [range, setRange] = useState(INITIAL_RANGE);
  const [selectedView, setSelectedView] = useState('upcoming');
  const [currentYM, setCurrentYM] = useState({ yr: 2026, mo: 12 });
  const [todayIso, setTodayIso] = useState('');
  const [bannerOpen, setBannerOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [openHolidayMonths, setOpenHolidayMonths] = useState({});
  const [lastEditor, setLastEditor] = useState('Ken (Dad)');

  // PIN state (in-memory only for current browser session; verified server-side)
  const [sessionPin, setSessionPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinPrompt, setPinPrompt] = useState(null); // { title, payload, endpoint, onSuccess }

  // Day edit / closure / request modal state
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayModalMode, setDayModalMode] = useState('request'); // 'request' (no PIN, pending approval) | 'admin' (PIN required)
  const [editDate, setEditDate] = useState('');
  const [editBy, setEditBy] = useState('Ken (Dad)');
  const [editMode, setEditMode] = useState('keep');
  const [editClosed, setEditClosed] = useState(false);
  const [editClosedNote, setEditClosedNote] = useState('');
  const [editNote, setEditNote] = useState('');
  const [reqStartTime, setReqStartTime] = useState('');
  const [reqEndTime, setReqEndTime] = useState('');
  const [reqLocation, setReqLocation] = useState('Daycare / School');
  const [reqSubmitted, setReqSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Holi / Diwali modal state
  const [hdModalOpen, setHdModalOpen] = useState(false);
  const [hdYear, setHdYear] = useState(2027);
  const [hdKind, setHdKind] = useState('holi');
  const [hdDate, setHdDate] = useState('');
  const [hdNote, setHdNote] = useState('');
  const [hdBy, setHdBy] = useState('Ken (Dad)');

  // Propose Swap / Confirmation workflow state
  const [propModalOpen, setPropModalOpen] = useState(false);
  const [propTab, setPropTab] = useState('new'); // 'new' | 'list'
  const [propTitle, setPropTitle] = useState('');
  const [propNote, setPropNote] = useState('');
  const [propRows, setPropRows] = useState([
    { date: '', mode: 'dad', detail: '' },
    { date: '', mode: 'mom', detail: '' },
  ]);
  const [createdProposal, setCreatedProposal] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Confirmation card (when opening ?proposal=<id> or previewing a proposal)
  const [activeProposal, setActiveProposal] = useState(null);
  const [activeProposalError, setActiveProposalError] = useState('');
  const [respondNote, setRespondNote] = useState('');
  const [responding, setResponding] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBy, setCommentBy] = useState('Ken (Dad)');
  const [postingComment, setPostingComment] = useState(false);

  useEffect(() => {
    const now = new Date();
    const yr = now.getFullYear();
    const mo = now.getMonth() + 1;
    const day = now.getDate();
    setCurrentYM({ yr, mo });
    setTodayIso(isoFromParts(yr, mo, day));
    setRange(getDefaultRange(yr, mo));

    try {
      const savedEditor = localStorage.getItem('ps-last-editor');
      if (savedEditor && EDITORS.includes(savedEditor)) {
        setLastEditor(savedEditor);
        setEditBy(savedEditor);
        setHdBy(savedEditor);
      }
    } catch (e) {}

    const fetchOverrides = () => {
      fetch('/api/overrides')
        .then(r => r.json())
        .then(data => {
          if (data && typeof data === 'object') {
            setOverrides({
              closures: data.closures || {},
              edits: data.edits || {},
              customHolidays: data.customHolidays || {},
              proposals: data.proposals || {},
            });
          }
        })
        .catch(() => {});
    };

    fetchOverrides();

    // Check if opened via a confirmation link (?proposal=<id>)
    try {
      const params = new URLSearchParams(window.location.search);
      const pid = params.get('proposal');
      if (pid) {
        fetch(`/api/proposals?id=${encodeURIComponent(pid)}`)
          .then(r => r.json().then(d => ({ ok: r.ok, d })))
          .then(({ ok, d }) => {
            if (ok && d.proposal) {
              setActiveProposal(d.proposal);
              setActiveProposalError('');
              if (d.proposal.changes && d.proposal.changes[0]) {
                ensureDateVisible(d.proposal.changes[0].date);
              }
            } else {
              setActiveProposalError(d.error || 'This proposal link was not found.');
            }
          })
          .catch(() => setActiveProposalError('Could not load proposal. Please refresh.'));
      }
    } catch (e) {}

    const interval = setInterval(fetchOverrides, 30000);
    return () => clearInterval(interval);
  }, []);

  function rememberEditor(name) {
    setLastEditor(name);
    try {
      localStorage.setItem('ps-last-editor', name);
    } catch (e) {}
  }

  function ensureDateVisible(iso) {
    if (!iso) return;
    const [cy, cm] = iso.split('-').map(Number);
    if (!cy || !cm) return;
    const cIdx = monthToIndex(cy, cm);
    if (cIdx >= FIRST_MONTH_INDEX) {
      setRange(prev => {
        if (cIdx >= prev.start && cIdx <= prev.end) return prev;
        setSelectedView('custom');
        return {
          start: Math.min(prev.start, cIdx),
          end: Math.max(prev.end, cIdx),
        };
      });
    }
  }

  function openDayModal(iso = '', forcedMode = null) {
    const targetIso = iso || '';
    const initialMode = forcedMode || (sessionPin ? 'admin' : 'request');
    setDayModalMode(initialMode);
    setReqSubmitted(false);
    setEditDate(targetIso);
    setEditBy('Ken (Dad)');
    setPinInput(sessionPin);
    setPinError('');

    if (targetIso && initialMode === 'admin') {
      const existingEdit = overrides.edits[targetIso];
      const rawClosure = overrides.closures[targetIso];
      const existingClosure = rawClosure
        ? (typeof rawClosure === 'string' ? { note: rawClosure } : rawClosure)
        : null;
      setEditMode(existingEdit ? existingEdit.mode : 'keep');
      setEditNote(existingEdit ? existingEdit.note || '' : '');
      setEditClosed(!!existingClosure);
      setEditClosedNote(existingClosure ? existingClosure.note || '' : '');
    } else {
      setEditMode(initialMode === 'request' ? 'keep' : 'keep');
      setEditNote('');
      setReqStartTime('');
      setReqEndTime('');
      setReqLocation('Daycare / School');
      setEditClosed(false);
      setEditClosedNote('');
    }
    setDayModalOpen(true);
  }

  function switchDayModalMode(nextMode) {
    setDayModalMode(nextMode);
    setReqSubmitted(false);
    setPinError('');
    if (nextMode === 'admin' && editDate) {
      const existingEdit = overrides.edits[editDate];
      const rawClosure = overrides.closures[editDate];
      const existingClosure = rawClosure
        ? (typeof rawClosure === 'string' ? { note: rawClosure } : rawClosure)
        : null;
      setEditMode(existingEdit ? existingEdit.mode : 'keep');
      setEditNote(existingEdit ? existingEdit.note || '' : '');
      setEditClosed(!!existingClosure);
      setEditClosedNote(existingClosure ? existingClosure.note || '' : '');
    } else if (nextMode === 'request') {
      setEditMode('keep');
      setEditNote('');
      setReqStartTime('');
      setReqEndTime('');
      setReqLocation('Daycare / School');
    }
  }

  async function submitMomRequest() {
    if (!editDate) {
      setPinError('Please select a date.');
      return;
    }
    if (!reqStartTime.trim() || !reqEndTime.trim()) {
      setPinError('Please include both a pickup/start time and a return/end time.');
      return;
    }
    const detailParts = [
      `Pickup/Start: ${reqStartTime.trim()}`,
      `Return/End: ${reqEndTime.trim()}`,
      `Location: ${reqLocation}`,
    ];
    if (editNote.trim()) detailParts.push(editNote.trim());
    const fullDetail = detailParts.join(' · ');
    const isVisitOnly = editMode === 'keep';

    setSaving(true);
    setPinError('');
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          title: isVisitOnly
            ? `Visit Request (${formatKeyDate(editDate)})`
            : `Change Request (${formatKeyDate(editDate)})`,
          note: editNote.trim(),
          changes: [{
            date: editDate,
            mode: editMode,
            startTime: reqStartTime.trim(),
            endTime: reqEndTime.trim(),
            location: reqLocation,
            detail: fullDetail,
          }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request.');
      if (data.overrides) {
        setOverrides({
          closures: data.overrides.closures || {},
          edits: data.overrides.edits || {},
          customHolidays: data.overrides.customHolidays || {},
          proposals: data.overrides.proposals || {},
        });
      }
      setReqSubmitted(true);
    } catch (e) {
      setPinError(e.message || 'Could not submit request.');
    }
    setSaving(false);
  }

  function handleModalDateChange(newIso) {
    setEditDate(newIso);
    const existingEdit = overrides.edits[newIso];
    const rawClosure = overrides.closures[newIso];
    const existingClosure = rawClosure
      ? (typeof rawClosure === 'string' ? { note: rawClosure } : rawClosure)
      : null;
    setEditMode(existingEdit ? existingEdit.mode : 'keep');
    setEditNote(existingEdit ? existingEdit.note || '' : '');
    setEditClosed(!!existingClosure);
    setEditClosedNote(existingClosure ? existingClosure.note || '' : '');
  }

  function openHoliDiwaliModal(year, kind = 'holi') {
    const yr = year || Math.max(2027, currentYM.yr);
    const key = `${yr}-${kind}`;
    const custom = overrides.customHolidays[key];
    const defaultDate = (DEFAULT_HOLI_DIWALI[yr] && DEFAULT_HOLI_DIWALI[yr][kind]) || '';
    setHdYear(yr);
    setHdKind(kind);
    setHdDate(custom ? custom.date : defaultDate);
    setHdNote(custom ? custom.note || '' : '');
    setHdBy(lastEditor);
    setPinInput(sessionPin);
    setPinError('');
    setHdModalOpen(true);
  }

  function switchHoliDiwaliSelection(yr, kind) {
    const key = `${yr}-${kind}`;
    const custom = overrides.customHolidays[key];
    const defaultDate = (DEFAULT_HOLI_DIWALI[yr] && DEFAULT_HOLI_DIWALI[yr][kind]) || '';
    setHdYear(yr);
    setHdKind(kind);
    setHdDate(custom ? custom.date : defaultDate);
    setHdNote(custom ? custom.note || '' : '');
    setPinError('');
  }

  async function postOverride(payload, pinToUse, endpoint = '/api/overrides') {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, pin: pinToUse }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || 'Failed to save change.');
      err.status = res.status;
      throw err;
    }
    setSessionPin(pinToUse);
    if (data.overrides) {
      setOverrides({
        closures: data.overrides.closures || {},
        edits: data.overrides.edits || {},
        customHolidays: data.overrides.customHolidays || {},
        proposals: data.overrides.proposals || {},
      });
    }
    return data;
  }

  async function runProtectedInline(title, payload, onSuccess, endpoint = '/api/overrides') {
    if (sessionPin) {
      try {
        await postOverride(payload, sessionPin, endpoint);
        if (onSuccess) onSuccess();
        return;
      } catch (e) {
        if (e.status === 401) {
          setSessionPin('');
        } else {
          alert(e.message || 'Failed to update.');
          return;
        }
      }
    }
    setPinInput('');
    setPinError('');
    setPinPrompt({ title, payload, endpoint, onSuccess });
  }

  async function submitPinPrompt() {
    if (!pinPrompt) return;
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setPinError('Please enter the PIN.');
      return;
    }
    setSaving(true);
    setPinError('');
    try {
      await postOverride(pinPrompt.payload, trimmed, pinPrompt.endpoint || '/api/overrides');
      const cb = pinPrompt.onSuccess;
      setPinPrompt(null);
      if (cb) cb();
    } catch (e) {
      setPinError(e.message || 'Incorrect PIN.');
    }
    setSaving(false);
  }

  function getProposalUrl(id) {
    if (typeof window !== 'undefined' && window.location && window.location.origin) {
      return `${window.location.origin}/?proposal=${id}`;
    }
    return `https://parenting-schedule.vercel.app/?proposal=${id}`;
  }

  function buildOfwMessage(proposal) {
    const url = getProposalUrl(proposal.id);
    const lines = [
      `Hi Madu,`,
      ``,
      `Here is the confirmation link for our proposed schedule update (${proposal.title}):`,
      url,
      ``,
      ...proposal.changes.map(
        c => `• ${formatFullDate(c.date)}: ${c.proposedSummary}${c.detail ? ` (${c.detail})` : ''}`
      ),
    ];
    if (proposal.note) {
      lines.push('', proposal.note);
    }
    lines.push('', 'Once you tap Confirm on that link, our shared calendar will update automatically.');
    return lines.join('\n');
  }

  function copyText(text, key) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(prev => (prev === key ? '' : prev)), 2500);
      }).catch(() => {});
    }
  }

  function openProposalModal(initialTab = 'new') {
    setPropTab(initialTab);
    setCreatedProposal(null);
    setPinInput(sessionPin);
    setPinError('');
    setPropModalOpen(true);
  }

  function updatePropRow(idx, field, val) {
    setPropRows(rows => rows.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  }

  function addPropRow() {
    setPropRows(rows => [...rows, { date: '', mode: 'dad', detail: '' }]);
  }

  function removePropRow(idx) {
    setPropRows(rows => (rows.length > 1 ? rows.filter((_, i) => i !== idx) : rows));
  }

  async function createProposal() {
    const title = propTitle.trim();
    if (!title) {
      setPinError('Please enter a short title for this swap.');
      return;
    }
    const validRows = propRows.filter(r => r.date);
    if (validRows.length === 0) {
      setPinError('Please select at least one date.');
      return;
    }
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter the PIN to create a proposal.');
      return;
    }
    setSaving(true);
    setPinError('');
    try {
      const data = await postOverride(
        {
          action: 'create',
          title,
          note: propNote.trim(),
          proposedBy: 'Ken (Dad)',
          changes: validRows,
        },
        trimmedPin,
        '/api/proposals'
      );
      setCreatedProposal(data.proposal);
      setPropTitle('');
      setPropNote('');
      setPropRows([
        { date: '', mode: 'dad', detail: '' },
        { date: '', mode: 'mom', detail: '' },
      ]);
    } catch (e) {
      setPinError(e.message || 'Failed to create proposal.');
    }
    setSaving(false);
  }

  function cancelProposal(proposal) {
    runProtectedInline(
      `Cancel pending proposal "${proposal.title}"`,
      { action: 'cancel', id: proposal.id },
      () => {
        if (activeProposal && activeProposal.id === proposal.id) {
          setActiveProposal(prev => (prev ? { ...prev, status: 'cancelled' } : null));
        }
      },
      '/api/proposals'
    );
  }

  async function respondToProposal(decision) {
    if (!activeProposal) return;
    const isMomReq = activeProposal.direction === 'mom_to_dad';
    const trimmedPin = pinInput.trim();
    if (isMomReq && !trimmedPin) {
      setActiveProposalError('Admin PIN is required to approve or decline this request.');
      return;
    }
    setResponding(true);
    setActiveProposalError('');
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'respond',
          id: activeProposal.id,
          decision,
          respondedBy: isMomReq ? 'Ken (Dad)' : 'Madu (Mom)',
          responseNote: respondNote.trim(),
          pin: isMomReq ? trimmedPin : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.proposal) setActiveProposal(data.proposal);
        setActiveProposalError(data.error || 'Could not submit response.');
      } else {
        if (isMomReq && trimmedPin) setSessionPin(trimmedPin);
        setActiveProposal(data.proposal);
        setRespondNote('');
        if (data.overrides) {
          setOverrides({
            closures: data.overrides.closures || {},
            edits: data.overrides.edits || {},
            customHolidays: data.overrides.customHolidays || {},
            proposals: data.overrides.proposals || {},
          });
        }
        if (decision === 'confirm' && data.proposal.changes && data.proposal.changes[0]) {
          ensureDateVisible(data.proposal.changes[0].date);
        }
      }
    } catch (e) {
      setActiveProposalError('Network error. Please try again.');
    }
    setResponding(false);
  }

  function reviewMomRequestInline(proposal, decision) {
    const verb = decision === 'confirm' ? 'Approve & Apply' : 'Decline';
    runProtectedInline(
      `${verb}: "${proposal.title}"`,
      { action: 'respond', id: proposal.id, decision, respondedBy: 'Ken (Dad)' },
      () => {
        if (decision === 'confirm' && proposal.changes && proposal.changes[0]) {
          ensureDateVisible(proposal.changes[0].date);
        }
      },
      '/api/proposals'
    );
  }

  function closeConfirmModal() {
    setActiveProposal(null);
    setActiveProposalError('');
    setRespondNote('');
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('proposal')) {
        url.searchParams.delete('proposal');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    } catch (e) {}
  }

  async function saveDayOverride() {
    if (!editDate) {
      setPinError('Please select a date.');
      return;
    }
    if (!editBy) {
      setPinError('Please select who is making this change.');
      return;
    }
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter the PIN to save changes.');
      return;
    }
    const [y, m, d] = editDate.split('-').map(Number);
    const base = getDecreeDayInfo(y, m, d, overrides.customHolidays);
    const originalSummary = base ? base.summary : '';

    rememberEditor(editBy);
    setSaving(true);
    setPinError('');
    try {
      await postOverride(
        {
          action: 'saveDay',
          date: editDate,
          mode: editMode,
          closed: editClosed,
          closedNote: editClosedNote || 'Daycare Closed',
          note: editNote,
          by: editBy,
          originalSummary,
        },
        trimmedPin
      );
      ensureDateVisible(editDate);
      setDayModalOpen(false);
    } catch (e) {
      setPinError(e.message || 'Failed to save change.');
    }
    setSaving(false);
  }

  async function resetDayOverride(date, clearClosure = true) {
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter the PIN to reset this date.');
      return;
    }
    setSaving(true);
    setPinError('');
    try {
      await postOverride({ action: 'resetDay', date, clearClosure }, trimmedPin);
      setDayModalOpen(false);
    } catch (e) {
      setPinError(e.message || 'Failed to reset.');
    }
    setSaving(false);
  }

  function deleteClosure(date) {
    runProtectedInline(`Remove daycare closure (${formatKeyDate(date)})`, { action: 'deleteClosure', date });
  }

  function deleteEditOnly(date) {
    runProtectedInline(`Restore default schedule (${formatKeyDate(date)})`, { action: 'deleteEdit', date });
  }

  async function saveHoliDiwali() {
    if (!hdDate) {
      setPinError('Please select a date.');
      return;
    }
    if (!hdDate.startsWith(`${hdYear}-`)) {
      setPinError(`Please pick a date in ${hdYear}.`);
      return;
    }
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter the PIN to save changes.');
      return;
    }
    rememberEditor(hdBy);
    setSaving(true);
    setPinError('');
    try {
      await postOverride(
        {
          action: 'saveHolidayDate',
          year: hdYear,
          kind: hdKind,
          date: hdDate,
          note: hdNote,
          by: hdBy,
        },
        trimmedPin
      );
      ensureDateVisible(hdDate);
      setHdModalOpen(false);
    } catch (e) {
      setPinError(e.message || 'Failed to save holiday date.');
    }
    setSaving(false);
  }

  async function resetHoliDiwali(year, kind, fromModal = false) {
    const label = kind === 'holi' ? 'Holi' : 'Diwali';
    if (!fromModal) {
      runProtectedInline(`Restore default ${label} ${year} date`, { action: 'resetHolidayDate', year, kind });
      return;
    }
    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Please enter the PIN to reset this holiday date.');
      return;
    }
    setSaving(true);
    setPinError('');
    try {
      await postOverride({ action: 'resetHolidayDate', year, kind }, trimmedPin);
      const defaultDate = (DEFAULT_HOLI_DIWALI[year] && DEFAULT_HOLI_DIWALI[year][kind]) || '';
      setHdDate(defaultDate);
      setHdNote('');
    } catch (e) {
      setPinError(e.message || 'Failed to reset holiday date.');
    }
    setSaving(false);
  }

  function handleViewChange(value) {
    setSelectedView(value);
    if (value === 'upcoming') {
      setRange(getDefaultRange(currentYM.yr, currentYM.mo));
    } else if (value !== 'custom') {
      const yr = Number(value);
      const start = Math.max(FIRST_MONTH_INDEX, monthToIndex(yr, 1));
      const end = monthToIndex(yr, 12);
      setRange({ start, end });
    }
  }

  function loadEarlier() {
    setSelectedView('custom');
    setRange(prev => ({
      start: Math.max(FIRST_MONTH_INDEX, prev.start - 12),
      end: prev.end,
    }));
  }

  function loadMore() {
    setSelectedView('custom');
    setRange(prev => ({
      start: prev.start,
      end: prev.end + 12,
    }));
  }

  // Build global list of ALL manual edits, daycare closures, and custom Holi/Diwali changes across all months
  const allChanges = useMemo(() => {
    const list = [];
    const cache = {};

    for (const [date, edit] of Object.entries(overrides.edits || {})) {
      const [y, m, d] = date.split('-').map(Number);
      const base = y && m && d ? getDecreeDayInfo(y, m, d, overrides.customHolidays, cache) : null;
      const orig = edit.originalSummary || (base ? base.summary : '');
      const eff = base
        ? (() => {
            if (!edit.mode || edit.mode === 'keep') return orig;
            const applied = applyModeToOwnerDropper(edit.mode, base.owner, base.dropper);
            return describeSchedule(applied.owner, applied.dropper, null);
          })()
        : '';
      list.push({
        id: `edit-${date}`,
        type: 'EDITED',
        date,
        by: edit.by || 'Parent',
        at: edit.at || '',
        detail:
          edit.mode && edit.mode !== 'keep' && orig && eff && orig !== eff
            ? `${orig} → ${eff}`
            : (edit.note || 'Manual edit'),
        note: edit.mode && edit.mode !== 'keep' ? edit.note : '',
      });
    }

    for (const [key, ch] of Object.entries(overrides.customHolidays || {})) {
      const [yrStr, kind] = key.split('-');
      const label = kind === 'holi' ? 'Holi' : 'Diwali';
      const movedText = ch.defaultDate && ch.defaultDate !== ch.date
        ? `${label} ${yrStr} moved from ${formatKeyDate(ch.defaultDate)} → ${formatKeyDate(ch.date)}`
        : `${label} ${yrStr} confirmed for ${formatKeyDate(ch.date)}`;
      list.push({
        id: `hol-${key}`,
        type: 'HOLIDAY EDITED',
        date: ch.date,
        by: ch.by || 'Parent',
        at: ch.at || '',
        detail: movedText,
        note: ch.note || '',
        holidayKey: { year: Number(yrStr), kind },
      });
    }

    for (const [date, raw] of Object.entries(overrides.closures || {})) {
      const c = typeof raw === 'string' ? { note: raw } : raw;
      list.push({
        id: `closed-${date}`,
        type: 'CLOSED',
        date,
        by: c.by || 'Parent',
        at: c.at || '',
        detail: c.note || 'Daycare Closed',
        note: '',
      });
    }

    list.sort((a, b) => a.date.localeCompare(b.date));
    return list;
  }, [overrides]);

  const months = [];
  for (let idx = range.start; idx <= range.end; idx++) {
    months.push(indexToMonth(idx));
  }

  const endYear = indexToMonth(range.end).yr;
  const maxYearOption = Math.max(currentYM.yr + 5, endYear + 5);
  const yearOptions = [];
  for (let y = FIRST_YEAR; y <= maxYearOption; y++) {
    yearOptions.push(y);
  }

  const hasEarlier = range.start > FIRST_MONTH_INDEX;
  const prevStart = Math.max(FIRST_MONTH_INDEX, range.start - 12);
  const prevEnd = range.start - 1;
  const nextStart = range.end + 1;
  const nextEnd = range.end + 12;

  // Shared holiday cache for this render
  const renderHolidayCache = {};

  // Decree info for currently selected date in the Day Editor modal
  const modalDecreeInfo = useMemo(() => {
    if (!editDate) return null;
    const [y, m, d] = editDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    return getDecreeDayInfo(y, m, d, overrides.customHolidays);
  }, [editDate, overrides.customHolidays]);

  const modalExistingEdit = editDate ? overrides.edits[editDate] : null;
  const modalExistingClosure = editDate && overrides.closures[editDate]
    ? (typeof overrides.closures[editDate] === 'string'
        ? { note: overrides.closures[editDate] }
        : overrides.closures[editDate])
    : null;

  const proposalsList = useMemo(() => {
    return Object.values(overrides.proposals || {}).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [overrides.proposals]);

  const pendingMomRequests = useMemo(
    () => proposalsList.filter(p => p.status === 'pending' && p.direction === 'mom_to_dad'),
    [proposalsList]
  );

  const pendingDadProposals = useMemo(
    () => proposalsList.filter(p => p.status === 'pending' && p.direction !== 'mom_to_dad'),
    [proposalsList]
  );

  const pendingRequestsByDate = useMemo(() => {
    const map = {};
    for (const req of pendingMomRequests) {
      for (const c of req.changes || []) {
        if (!map[c.date]) map[c.date] = req;
      }
    }
    return map;
  }, [pendingMomRequests]);

  // Group connected edits from the same confirmed proposal into 1 clean summary item
  const groupedChanges = useMemo(() => {
    const items = [];
    const seenProposalIds = new Set();

    for (const [date, edit] of Object.entries(overrides.edits || {})) {
      if (edit.proposalId && overrides.proposals && overrides.proposals[edit.proposalId]) {
        if (seenProposalIds.has(edit.proposalId)) continue;
        seenProposalIds.add(edit.proposalId);
        const prop = overrides.proposals[edit.proposalId];
        items.push({
          id: `prop-${prop.id}`,
          type: 'SWAP',
          date: prop.changes[0] ? prop.changes[0].date : date,
          title: prop.title,
          datesLabel: prop.changes.map(c => formatKeyDate(c.date)).join(', '),
          by: edit.by || prop.proposedBy,
          at: prop.respondedAt || edit.at,
          proposal: prop,
        });
      } else {
        const match = allChanges.find(a => a.id === `edit-${date}`);
        items.push({
          id: `edit-${date}`,
          type: 'EDITED',
          date,
          title: formatFullDate(date),
          datesLabel: match ? match.detail : (edit.note || 'Edited'),
          by: edit.by || 'Parent',
          at: edit.at || '',
        });
      }
    }

    for (const item of allChanges) {
      if (item.type === 'CLOSED' || item.type === 'HOLIDAY EDITED') {
        items.push({
          id: item.id,
          type: item.type,
          date: item.date,
          title: formatFullDate(item.date),
          datesLabel: item.detail,
          by: item.by,
          at: item.at,
          holidayKey: item.holidayKey,
        });
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    return items;
  }, [overrides, allChanges]);

  function openProposalPopup(proposal) {
    setPinInput(sessionPin);
    setActiveProposalError('');
    setRespondNote('');
    setCommentText('');
    setCommentBy(proposal.direction === 'mom_to_dad' ? 'Ken (Dad)' : 'Madu (Mom)');
    setActiveProposal(proposal);
  }

  async function postProposalComment() {
    if (!activeProposal) return;
    const text = commentText.trim();
    if (!text) {
      setActiveProposalError('Please enter a comment.');
      return;
    }
    const isKen = commentBy === 'Ken (Dad)';
    const trimmedPin = pinInput.trim();
    if (isKen && !trimmedPin) {
      setActiveProposalError('Enter your Admin PIN to post a comment as Ken (Dad).');
      return;
    }
    setPostingComment(true);
    setActiveProposalError('');
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'comment',
          id: activeProposal.id,
          by: commentBy,
          text,
          pin: isKen ? trimmedPin : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not post comment.');
      if (isKen && trimmedPin) setSessionPin(trimmedPin);
      setActiveProposal(data.proposal);
      setCommentText('');
      if (data.overrides) {
        setOverrides({
          closures: data.overrides.closures || {},
          edits: data.overrides.edits || {},
          customHolidays: data.overrides.customHolidays || {},
          proposals: data.overrides.proposals || {},
        });
      }
    } catch (e) {
      setActiveProposalError(e.message || 'Could not post comment.');
    }
    setPostingComment(false);
  }

  function startCounterProposal(proposal) {
    setActiveProposal(null);
    setPropTab('new');
    setCreatedProposal(null);
    setPropTitle(`Counter-Proposal: ${proposal.title}`);
    setPropNote('Counter-proposal with exact times — tap Confirm to update calendar.');
    setPropRows(
      (proposal.changes || []).map(c => ({
        date: c.date,
        mode: c.mode || 'dad-mom',
        detail: '',
      }))
    );
    setPinInput(sessionPin);
    setPinError('');
    setPropModalOpen(true);
  }

  function handleDayCellClick(iso, info) {
    if (!info) return;
    const pendingReq = pendingRequestsByDate[iso];
    if (pendingReq) {
      openProposalPopup(pendingReq);
      return;
    }
    if (info.edit && info.edit.proposalId && overrides.proposals && overrides.proposals[info.edit.proposalId]) {
      openProposalPopup(overrides.proposals[info.edit.proposalId]);
      return;
    }
    openDayModal(iso);
  }

  return (
    <>
      <Head>
        <title>Parenting Schedule</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div style={styles.page}>
        <div style={styles.headerWrap}>
          <h1 style={styles.h1}>Parenting Schedule</h1>

          {/* Compact 1-line Legend with tap-to-expand Key */}
          <div style={styles.legendCompact}>
            <LegItem color={DAD_COLOR} label="Dad" />
            <LegItem color={MOM_COLOR} label="Mom" />
            <LegItemSplit left={DAD_COLOR} right={MOM_COLOR} label="Drop / Pickup" />
            <button
              type="button"
              onClick={() => setLegendOpen(o => !o)}
              style={styles.keyToggleBtn}
            >
              {legendOpen ? 'Hide Key ▲' : 'Key ▾'}
            </button>
          </div>

          {legendOpen && (
            <div style={styles.legendExpanded}>
              <div style={styles.legend}>
                <LegItem color={DAD_COLOR} label="Dad full day" />
                <LegItem color={MOM_COLOR} label="Mom full day" />
                <LegItemSplit left={DAD_COLOR} right={MOM_COLOR} label="Dad drops / Mom picks up" />
                <LegItemSplit left={MOM_COLOR} right={DAD_COLOR} label="Mom drops / Dad picks up" />
                <LegItemIcon color={HOL_COLOR} icon="★" label="Holiday (Decree)" />
                <LegItemIcon color={EDIT_COLOR} icon="✎" label="Edited" />
                <LegItemIcon color="#2563eb" icon="📩" label="Pending Request" />
                <LegItemIcon color={DC_COLOR} icon="✕" label="Daycare Closed" />
              </div>
              <div style={{textAlign:'center', fontSize:10, color:'#64748b', marginTop:6}}>
                Left = Drop-off · Right = Pickup · Non-daycare exchanges at Market 32, Bristol · Tap any date for details
              </div>
            </div>
          )}
        </div>

        {/* Clean 1-row Controls Bar */}
        <div style={styles.controlsBar}>
          <div style={styles.yearControl}>
            <select
              id="year-select"
              aria-label="View year"
              value={selectedView}
              onChange={e => handleViewChange(e.target.value)}
              style={styles.yearSelect}
            >
              <option value="upcoming">Upcoming</option>
              {selectedView === 'custom' && (
                <option value="custom">{formatMonthRange(range.start, range.end)}</option>
              )}
              {yearOptions.map(y => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </div>
          <div style={{display:'flex', gap:8, alignItems:'center'}}>
            <button style={styles.reqBtn} onClick={() => openDayModal('', 'request')}>
              📩 Request
            </button>
            <button style={styles.adminMenuBtn} onClick={() => setAdminMenuOpen(true)}>
              🔒 Admin ▾
            </button>
          </div>
        </div>

        {/* Compact 1-line Pending Requests from Madu — click View to read & Approve/Decline inside popup */}
        {pendingMomRequests.map(req => (
          <div
            key={req.id}
            style={styles.compactReqStrip}
            onClick={() => openProposalPopup(req)}
            role="button"
            tabIndex={0}
          >
            <div style={{flex:1, minWidth:0}}>
              <strong>📩 Pending Request from Madu:</strong>{' '}
              <span>{req.changes.map(c => formatKeyDate(c.date)).join(', ')}</span>
            </div>
            <button
              type="button"
              style={styles.viewBlueBtn}
              onClick={e => { e.stopPropagation(); openProposalPopup(req); }}
            >
              View
            </button>
          </div>
        ))}

        {/* Compact Pending Proposals from Ken Strip */}
        {pendingDadProposals.length > 0 && (
          <div style={styles.pendingBanner} onClick={() => openProposalModal('list')} role="button" tabIndex={0}>
            <span>
              🤝 {pendingDadProposals.length} Pending Swap {pendingDadProposals.length === 1 ? 'Proposal' : 'Proposals'} awaiting Madu
            </span>
            <span style={{fontSize:11, fontWeight:'bold'}}>View</span>
          </div>
        )}

        {/* Compact Auto-Collapsed Active Changes Strip (grouped by swap, tap to expand) */}
        {groupedChanges.length > 0 && (
          <div style={styles.alertBanner}>
            <div
              style={styles.alertHeader}
              onClick={() => setBannerOpen(o => !o)}
              role="button"
              tabIndex={0}
            >
              <span>
                ✎ {groupedChanges.length} Active Calendar {groupedChanges.length === 1 ? 'Change' : 'Changes'} ({allChanges.length} {allChanges.length === 1 ? 'day' : 'days'})
              </span>
              <span style={{fontSize:11}}>{bannerOpen ? '▲ Hide' : '▼ View'}</span>
            </div>
            {bannerOpen && (
              <div style={styles.alertList}>
                {groupedChanges.map(item => (
                  <div
                    key={item.id}
                    style={styles.alertRow}
                    onClick={() => {
                      ensureDateVisible(item.date);
                      if (item.proposal) {
                        openProposalPopup(item.proposal);
                      } else if (item.holidayKey) {
                        openHoliDiwaliModal(item.holidayKey.year, item.holidayKey.kind);
                      } else {
                        openDayModal(item.date, 'admin');
                      }
                    }}
                  >
                    <span
                      style={{
                        ...styles.alertPill,
                        background: item.type === 'CLOSED' ? DC_COLOR : EDIT_COLOR,
                      }}
                    >
                      {item.type}
                    </span>
                    <div style={{flex:1, minWidth:0}}>
                      <div style={{fontWeight:'bold', color:'#222'}}>{item.title}</div>
                      <div style={{fontSize:10, color:'#555', marginTop:1}}>{item.datesLabel}</div>
                    </div>
                    <button
                      type="button"
                      style={styles.resetSmallBtn}
                      onClick={e => {
                        e.stopPropagation();
                        ensureDateVisible(item.date);
                        if (item.proposal) openProposalPopup(item.proposal);
                        else if (item.holidayKey) openHoliDiwaliModal(item.holidayKey.year, item.holidayKey.kind);
                        else openDayModal(item.date, 'admin');
                      }}
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Earlier months button */}
        {hasEarlier && (
          <div style={{maxWidth:700, margin:'0 auto 12px', textAlign:'center'}}>
            <button style={styles.rangeBtn} onClick={loadEarlier}>
              ▲ Show Earlier Months ({formatMonthRange(prevStart, prevEnd)})
            </button>
          </div>
        )}

        {/* Months */}
        {months.map(({ mo, yr }) => {
          const firstDOW = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
          const totalDays = new Date(Date.UTC(yr, mo, 0)).getUTCDate();

          const dayInfos = [];
          for (let i = 0; i < totalDays; i++) {
            const day = i + 1;
            dayInfos.push({
              day,
              iso: isoFromParts(yr, mo, day),
              info: getEffectiveDayInfo(yr, mo, day, overrides, renderHolidayCache),
            });
          }

          const monthEdits = dayInfos.filter(d => d.info && d.info.isEdited);
          const monthClosures = Object.entries(overrides.closures || {})
            .filter(([d]) => {
              const [y, m2] = d.split('-').map(Number);
              return y === yr && m2 === mo;
            })
            .sort((a, b) => a[0].localeCompare(b[0]));
          const monthHolidays = getMonthHolidayKeyItems(yr, mo, overrides.customHolidays, renderHolidayCache);
          const monthExceptions = Object.entries(EXCEPTIONS)
            .filter(([d]) => {
              const [y, m2] = d.split('-').map(Number);
              return y === yr && m2 === mo;
            })
            .sort((a, b) => a[0].localeCompare(b[0]));

          return (
            <div key={`${yr}-${mo}`} style={{maxWidth:700, margin:'0 auto 0'}}>
              <div style={styles.month}>
                <div style={styles.monthTitle}>{MONTH_NAMES[mo - 1].toUpperCase()} {yr}</div>
                <div style={styles.calGrid}>
                  {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
                    <div key={d} style={styles.dow}>{d}</div>
                  ))}
                  {Array(firstDOW).fill(null).map((_, i) => (
                    <div key={`e${i}`} style={styles.emptyCell} />
                  ))}
                  {dayInfos.map(({ day, iso, info }) => (
                    <DayCellFull
                      key={day}
                      day={day}
                      iso={iso}
                      info={info}
                      isToday={iso === todayIso}
                      pendingRequest={pendingRequestsByDate[iso] || null}
                      onSelect={() => handleDayCellClick(iso, info)}
                    />
                  ))}
                </div>
              </div>

              {/* Keys */}
              {(monthEdits.length > 0 || monthClosures.length > 0 || monthHolidays.length > 0 || monthExceptions.length > 0) && (
                <div>
                  {monthEdits.length > 0 && (() => {
                    // Group connected edits from the same confirmed swap into 1 clean row per month
                    const groupedMonthRows = [];
                    const seenProp = new Set();
                    for (const { iso, info } of monthEdits) {
                      const ed = info.edit;
                      const ch = info.holiday && info.holiday.customHoliday;
                      if (ed && ed.proposalId && overrides.proposals && overrides.proposals[ed.proposalId]) {
                        if (seenProp.has(ed.proposalId)) continue;
                        seenProp.add(ed.proposalId);
                        const prop = overrides.proposals[ed.proposalId];
                        const monthDates = monthEdits
                          .filter(m => m.info.edit && m.info.edit.proposalId === ed.proposalId)
                          .map(m => formatKeyDate(m.iso));
                        groupedMonthRows.push({
                          key: `prop-${ed.proposalId}`,
                          isProposal: true,
                          proposal: prop,
                          label: prop.title,
                          sub: monthDates.join(', '),
                        });
                      } else {
                        groupedMonthRows.push({
                          key: iso,
                          isProposal: false,
                          iso,
                          info,
                          ed,
                          ch,
                        });
                      }
                    }

                    return (
                      <div style={{...styles.keyBox, background:'#fff4e5', border:'1.5px solid #d97706'}}>
                        <div style={{...styles.keyTitle, color:'#9a3412'}}>✎ Edited Dates</div>
                        {groupedMonthRows.map(row => (
                          row.isProposal ? (
                            <div key={row.key} style={{...styles.keyItem, alignItems:'center'}}>
                              <div style={{...styles.keyBullet, background: EDIT_COLOR}} />
                              <div style={{flex:1}}>
                                <strong>{row.label}</strong>
                                <div style={styles.auditMeta}>{row.sub} · Confirmed swap</div>
                              </div>
                              <button
                                onClick={() => openProposalPopup(row.proposal)}
                                style={styles.resetSmallBtn}
                              >
                                View
                              </button>
                            </div>
                          ) : (
                            <div key={row.key} style={{...styles.keyItem, alignItems:'center'}}>
                              <div style={{...styles.keyBullet, background: EDIT_COLOR}} />
                              <div style={{flex:1}}>
                                <strong>{formatKeyDate(row.iso)}</strong>
                                {' — '}
                                {row.ch ? `${row.ch.label} moved` : row.info.effectiveSummary}
                              </div>
                              <button
                                onClick={() => openDayModal(row.iso, 'admin')}
                                style={styles.resetSmallBtn}
                              >
                                View
                              </button>
                            </div>
                          )
                        ))}
                      </div>
                    );
                  })()}

                  {monthClosures.length > 0 && (
                    <div style={{...styles.keyBox, background:'#fffbea', border:'1px solid #e6c84e'}}>
                      <div style={{...styles.keyTitle, color:'#9a6800'}}>🚫 Daycare Closures</div>
                      {monthClosures.map(([date, raw]) => {
                        const c = typeof raw === 'string' ? { note: raw } : raw;
                        return (
                          <div key={date} style={styles.keyItem}>
                            <div style={{...styles.keyBullet, background: DC_COLOR}} />
                            <div style={{flex:1}}>
                              <strong>{formatKeyDate(date)}</strong>
                              {' — '}{c.note || 'Daycare Closed'}
                              {(c.by || c.at) && (
                                <div style={styles.auditMeta}>
                                  Marked by <strong>{c.by || 'Parent'}</strong>
                                  {c.at ? ` · ${formatTimestamp(c.at)}` : ''}
                                </div>
                              )}
                            </div>
                            <button onClick={() => deleteClosure(date)} style={styles.delBtn} title="Remove closure">✕</button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {monthHolidays.length > 0 && (() => {
                    const mKey = `${yr}-${mo}`;
                    const isHolOpen = !!openHolidayMonths[mKey];
                    return (
                      <div style={{...styles.keyBox, background:'#f8f5ff', border:'1px solid #ddd6fe'}}>
                        <div
                          style={{display:'flex', justifyContent:'space-between', alignItems:'center', cursor:'pointer'}}
                          onClick={() => setOpenHolidayMonths(prev => ({ ...prev, [mKey]: !prev[mKey] }))}
                          role="button"
                          tabIndex={0}
                        >
                          <span style={{...styles.keyTitle, color:'#5b21b6', marginBottom:0}}>
                            ★ {monthHolidays.length} {monthHolidays.length === 1 ? 'Holiday' : 'Holidays'} in {MONTH_NAMES[mo - 1]}
                          </span>
                          <span style={{fontSize:11, fontWeight:'600', color:'#6d28d9'}}>
                            {isHolOpen ? '▲ Hide' : '▼ Details'}
                          </span>
                        </div>
                        {isHolOpen && (
                          <div style={{marginTop:8}}>
                            {monthHolidays.map(item => (
                              <div key={item.key} style={styles.keyItem}>
                                <div style={{...styles.keyBullet, background: HOL_COLOR}} />
                                <div style={{flex:1}}>
                                  <strong>{item.dateLabel} — {item.title}:</strong> {item.detail}
                                </div>
                                {(item.isTentative || item.isCustomHoliday) && (
                                  <button
                                    onClick={() => openHoliDiwaliModal(yr, item.key.includes('holi') || item.title.includes('Holi') ? 'holi' : 'diwali')}
                                    style={styles.inlineActionBtn}
                                  >
                                    Edit Date
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {monthExceptions.length > 0 && (
                    <div style={{...styles.keyBox, background:'#f5f0ff', border:'1px solid #c9b0f0'}}>
                      <div style={{...styles.keyTitle, color:'#5a00aa'}}>⚡ Exception Key</div>
                      {monthExceptions.map(([date, note]) => (
                        <div key={date} style={styles.keyItem}>
                          <div style={{...styles.keyBullet, background: EXC_COLOR}} />
                          <div>
                            <strong>{formatKeyDate(date)}</strong>
                            {' — '}{note}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div style={{height:16}} />
            </div>
          );
        })}

        {/* Load more months button */}
        <div style={{maxWidth:700, margin:'4px auto 24px', textAlign:'center'}}>
          <button style={styles.rangeBtn} onClick={loadMore}>
            ▼ Load More Months ({formatMonthRange(nextStart, nextEnd)})
          </button>
        </div>

        {/* Day Request / Admin Editor Modal */}
        {dayModalOpen && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) setDayModalOpen(false); }}>
            <div style={styles.modal}>
              <div style={{display:'flex', gap:6, marginBottom:14}}>
                <button
                  type="button"
                  onClick={() => switchDayModalMode('request')}
                  style={{
                    ...styles.editorPill,
                    background: dayModalMode === 'request' ? '#2563eb' : '#f3f3f3',
                    color: dayModalMode === 'request' ? 'white' : '#333',
                    borderColor: dayModalMode === 'request' ? '#2563eb' : '#ccc',
                  }}
                >
                  📩 Request Change
                </button>
                <button
                  type="button"
                  onClick={() => switchDayModalMode('admin')}
                  style={{
                    ...styles.editorPill,
                    background: dayModalMode === 'admin' ? '#222' : '#f3f3f3',
                    color: dayModalMode === 'admin' ? 'white' : '#333',
                    borderColor: dayModalMode === 'admin' ? '#222' : '#ccc',
                  }}
                >
                  🔒 Admin Edit / Closed
                </button>
              </div>

              {dayModalMode === 'request' ? (
                reqSubmitted ? (
                  <div>
                    <div style={styles.confirmSuccessBox}>
                      <div style={{fontWeight:'bold', fontSize:13, marginBottom:4}}>📩 Request Sent for Approval!</div>
                      <div style={{fontSize:12, lineHeight:1.4}}>
                        Your request for <strong>{editDate ? formatFullDate(editDate) : ''}</strong> has been listed separately under <strong>Pending Requests</strong>. The calendar will <strong>not</strong> change until Ken reviews and approves it.
                      </div>
                    </div>
                    <button style={{...styles.saveEditBtn, background:'#222', width:'100%'}} onClick={() => setDayModalOpen(false)}>
                      Done
                    </button>
                  </div>
                ) : (
                  <div>
                    <p style={{fontSize:11, color:'#555', margin:'0 0 10px', lineHeight:1.4}}>
                      Request a change for a specific date. This sends a separate pending request to Ken — it <strong>does not</strong> edit the calendar until approved.
                    </p>

                    <label style={styles.label}>Date</label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={e => setEditDate(e.target.value)}
                      style={styles.input}
                    />

                    {modalDecreeInfo && (
                      <div style={styles.defaultBox}>
                        <div style={{fontSize:11, fontWeight:'bold', color:'#444', marginBottom:2}}>
                          Current Schedule ({formatFullDate(editDate)}):
                        </div>
                        <div style={{fontSize:12, color:'#222'}}>
                          <strong>{modalDecreeInfo.summary}</strong>
                          {modalDecreeInfo.holiday ? ` · ${modalDecreeInfo.holiday.title}` : ''}
                        </div>
                      </div>
                    )}

                    <label style={styles.label}>Type of Request</label>
                    <select
                      value={editMode}
                      onChange={e => setEditMode(e.target.value)}
                      style={styles.input}
                    >
                      <option value="keep">Visit / Daytime only (same-day return, no overnight change)</option>
                      <option value="dad-mom">Dad drops / Mom picks up (Mom overnight)</option>
                      <option value="mom">Mom full day (Mom overnight)</option>
                      <option value="mom-dad">Mom drops / Dad picks up (Dad overnight)</option>
                      <option value="dad">Dad full day (Dad overnight)</option>
                    </select>

                    <div style={{display:'flex', gap:8}}>
                      <div style={{flex:1}}>
                        <label style={styles.label}>Pickup / Start Time *</label>
                        <input
                          type="text"
                          value={reqStartTime}
                          onChange={e => { setReqStartTime(e.target.value); setPinError(''); }}
                          placeholder="e.g. 5:00 PM or Daycare"
                          style={styles.input}
                        />
                      </div>
                      <div style={{flex:1}}>
                        <label style={styles.label}>Return / End Time *</label>
                        <input
                          type="text"
                          value={reqEndTime}
                          onChange={e => { setReqEndTime(e.target.value); setPinError(''); }}
                          placeholder="e.g. 7:30 PM or Next AM"
                          style={styles.input}
                        />
                      </div>
                    </div>

                    <label style={styles.label}>Exchange Location</label>
                    <select
                      value={reqLocation}
                      onChange={e => setReqLocation(e.target.value)}
                      style={styles.input}
                    >
                      <option value="Daycare / School">Daycare / School</option>
                      <option value="Market 32, Bristol">Market 32, Bristol</option>
                      <option value="Other (specify in note)">Other (specify in note)</option>
                    </select>

                    <label style={styles.label}>Reason / Additional Note (optional)</label>
                    <input
                      type="text"
                      value={editNote}
                      onChange={e => setEditNote(e.target.value)}
                      placeholder="e.g. Dinner visit after daycare"
                      style={styles.input}
                    />

                    {pinError && <div style={styles.pinErrorBox}>{pinError}</div>}

                    <div style={{display:'flex', gap:8, marginTop:4}}>
                      <button style={styles.cancelBtn} onClick={() => setDayModalOpen(false)}>Cancel</button>
                      <button style={{...styles.saveEditBtn, background:'#2563eb'}} onClick={submitMomRequest} disabled={saving}>
                        {saving ? 'Sending...' : '📩 Submit Request'}
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div>
                  <h3 style={{fontSize:15, margin:'0 0 10px', color:'#222'}}>🔒 Admin Edit / Mark Daycare Closed</h3>

                  <label style={styles.label}>Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={e => handleModalDateChange(e.target.value)}
                    style={styles.input}
                  />

                  {modalDecreeInfo && (
                    <div style={styles.defaultBox}>
                      <div style={{fontSize:11, fontWeight:'bold', color:'#444', marginBottom:2}}>
                        Decree Default ({formatFullDate(editDate)}):
                      </div>
                      <div style={{fontSize:12, color:'#222'}}>
                        <strong>{modalDecreeInfo.summary}</strong>
                        {modalDecreeInfo.holiday ? ` · ${modalDecreeInfo.holiday.title}` : ''}
                      </div>
                      {modalDecreeInfo.holiday && (
                        <div style={{fontSize:11, color:'#555', marginTop:2}}>{modalDecreeInfo.holiday.detail}</div>
                      )}
                    </div>
                  )}

                  {(modalExistingEdit || modalExistingClosure) && (
                    <div style={styles.existingAuditBox}>
                      {modalExistingEdit && (
                        <div>
                          ✎ Currently edited by <strong>{modalExistingEdit.by || 'Parent'}</strong>
                          {modalExistingEdit.at ? ` (${formatTimestamp(modalExistingEdit.at)})` : ''}
                        </div>
                      )}
                      {modalExistingClosure && (
                        <div>
                          🚫 Daycare marked closed by <strong>{modalExistingClosure.by || 'Parent'}</strong>
                          {modalExistingClosure.at ? ` (${formatTimestamp(modalExistingClosure.at)})` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  <label style={styles.label}>Schedule Override</label>
                  <select
                    value={editMode}
                    onChange={e => setEditMode(e.target.value)}
                    style={styles.input}
                  >
                    <option value="keep">Keep decree schedule (no parent change)</option>
                    <option value="dad">Dad full day</option>
                    <option value="mom">Mom full day</option>
                    <option value="dad-mom">Dad drops / Mom picks up</option>
                    <option value="mom-dad">Mom drops / Dad picks up</option>
                  </select>

                  <label style={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={editClosed}
                      onChange={e => setEditClosed(e.target.checked)}
                    />
                    <span>🚫 Mark Daycare / School Closed on this date</span>
                  </label>

                  {editClosed && (
                    <>
                      <label style={styles.label}>Closure Reason (optional)</label>
                      <input
                        type="text"
                        value={editClosedNote}
                        onChange={e => setEditClosedNote(e.target.value)}
                        placeholder="e.g. Staff Training Day / Holiday Closed"
                        style={styles.input}
                      />
                    </>
                  )}

                  <label style={styles.label}>Edit Note / Reason (optional)</label>
                  <input
                    type="text"
                    value={editNote}
                    onChange={e => setEditNote(e.target.value)}
                    placeholder="e.g. Agreed per OFW"
                    style={styles.input}
                  />

                  <label style={styles.label}>🔒 Admin PIN (required to save or reset)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    autoCorrect="off"
                    value={pinInput}
                    onChange={e => { setPinInput(e.target.value); setPinError(''); }}
                    placeholder="Enter PIN"
                    style={styles.input}
                  />

                  {pinError && <div style={styles.pinErrorBox}>{pinError}</div>}

                  <div style={{display:'flex', gap:8, marginTop:4}}>
                    <button style={styles.cancelBtn} onClick={() => setDayModalOpen(false)}>Cancel</button>
                    {(modalExistingEdit || modalExistingClosure) && (
                      <button
                        style={styles.resetModalBtn}
                        onClick={() => resetDayOverride(editDate, true)}
                        disabled={saving}
                      >
                        Reset Default
                      </button>
                    )}
                    <button style={styles.saveEditBtn} onClick={saveDayOverride} disabled={saving}>
                      {saving ? 'Saving...' : 'Save Change'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Holi / Diwali Editor Modal */}
        {hdModalOpen && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) setHdModalOpen(false); }}>
            <div style={styles.modal}>
              <h3 style={{fontSize:16, margin:'0 0 6px', color:'#222'}}>🪔 Set Holi / Diwali Date</h3>
              <p style={{fontSize:11, color:'#555', margin:'0 0 12px', lineHeight:1.4}}>
                Per Agreement p. 7, Mom gets 1 day each for Holi and Diwali with 30 days&apos; notice (coinciding with the school holiday if applicable). Updating a date moves it from the default and marks it <strong>EDITED</strong>.
              </p>

              <div style={{display:'flex', gap:8, marginBottom:12}}>
                <div style={{flex:1}}>
                  <label style={styles.label}>Year</label>
                  <select
                    value={hdYear}
                    onChange={e => switchHoliDiwaliSelection(Number(e.target.value), hdKind)}
                    style={{...styles.input, marginBottom:0}}
                  >
                    {yearOptions.map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div style={{flex:1}}>
                  <label style={styles.label}>Holiday</label>
                  <select
                    value={hdKind}
                    onChange={e => switchHoliDiwaliSelection(hdYear, e.target.value)}
                    style={{...styles.input, marginBottom:0}}
                  >
                    <option value="holi">Holi</option>
                    <option value="diwali">Diwali</option>
                  </select>
                </div>
              </div>

              {(() => {
                const def = DEFAULT_HOLI_DIWALI[hdYear] && DEFAULT_HOLI_DIWALI[hdYear][hdKind];
                const cust = overrides.customHolidays[`${hdYear}-${hdKind}`];
                return (
                  <div style={styles.defaultBox}>
                    <div style={{fontSize:11, color:'#444'}}>
                      Standard US default: <strong>{def ? formatFullDate(def) : 'Not pre-populated'}</strong>
                    </div>
                    {cust && (
                      <div style={{fontSize:11, color:'#9a3412', marginTop:3}}>
                        ✎ Currently set to <strong>{formatFullDate(cust.date)}</strong> by <strong>{cust.by}</strong>
                        {cust.at ? ` (${formatTimestamp(cust.at)})` : ''}
                      </div>
                    )}
                  </div>
                );
              })()}

              <label style={styles.label}>Confirmed Date ({hdYear})</label>
              <input
                type="date"
                value={hdDate}
                min={`${hdYear}-01-01`}
                max={`${hdYear}-12-31`}
                onChange={e => setHdDate(e.target.value)}
                style={styles.input}
              />

              <label style={styles.label}>Who is updating this?</label>
              <div style={{display:'flex', gap:8, marginBottom:12}}>
                {EDITORS.map(name => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setHdBy(name)}
                    style={{
                      ...styles.editorPill,
                      background: hdBy === name ? '#222' : '#f3f3f3',
                      color: hdBy === name ? 'white' : '#333',
                      borderColor: hdBy === name ? '#222' : '#ccc',
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>

              <label style={styles.label}>Note (optional)</label>
              <input
                type="text"
                value={hdNote}
                onChange={e => setHdNote(e.target.value)}
                placeholder="e.g. 30-day notice sent on OFW"
                style={styles.input}
              />

              <label style={styles.label}>🔒 PIN (required to save or reset)</label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                autoCorrect="off"
                value={pinInput}
                onChange={e => { setPinInput(e.target.value); setPinError(''); }}
                placeholder="Enter PIN"
                style={styles.input}
              />

              {pinError && <div style={styles.pinErrorBox}>{pinError}</div>}

              <div style={{display:'flex', gap:8, marginTop:4}}>
                <button style={styles.cancelBtn} onClick={() => setHdModalOpen(false)}>Cancel</button>
                {overrides.customHolidays[`${hdYear}-${hdKind}`] && (
                  <button
                    style={styles.resetModalBtn}
                    onClick={() => resetHoliDiwali(hdYear, hdKind, true)}
                    disabled={saving}
                  >
                    Reset Default
                  </button>
                )}
                <button style={styles.saveEditBtn} onClick={saveHoliDiwali} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Date'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Propose Swap / Manage Proposals Modal */}
        {propModalOpen && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) setPropModalOpen(false); }}>
            <div style={styles.modal}>
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
                <h3 style={{fontSize:16, margin:0, color:'#222'}}>🤝 Propose Swap / Confirmation Link</h3>
                <button onClick={() => setPropModalOpen(false)} style={{...styles.delBtn, color:'#555', fontSize:18}}>✕</button>
              </div>

              <div style={{display:'flex', gap:6, marginBottom:14}}>
                <button
                  type="button"
                  onClick={() => { setPropTab('new'); setCreatedProposal(null); setPinError(''); }}
                  style={{
                    ...styles.editorPill,
                    background: propTab === 'new' ? PROP_COLOR : '#f3f3f3',
                    color: propTab === 'new' ? 'white' : '#333',
                    borderColor: propTab === 'new' ? PROP_COLOR : '#ccc',
                  }}
                >
                  + New Proposal
                </button>
                <button
                  type="button"
                  onClick={() => { setPropTab('list'); setPinError(''); }}
                  style={{
                    ...styles.editorPill,
                    background: propTab === 'list' ? '#222' : '#f3f3f3',
                    color: propTab === 'list' ? 'white' : '#333',
                    borderColor: propTab === 'list' ? '#222' : '#ccc',
                  }}
                >
                  Proposals ({proposalsList.length})
                </button>
              </div>

              {propTab === 'new' && createdProposal && (
                <div>
                  <div style={styles.confirmSuccessBox}>
                    <div style={{fontWeight:'bold', fontSize:13, marginBottom:4}}>✅ Confirmation Link Created!</div>
                    <div style={{fontSize:11, lineHeight:1.4}}>
                      Send this link to Madu via OFW or text. The calendar will <strong>stay unchanged</strong> until she taps <strong>Confirm</strong>, and then all dates update automatically.
                    </div>
                  </div>

                  <div style={styles.linkBox}>{getProposalUrl(createdProposal.id)}</div>

                  <div style={{display:'flex', gap:8, marginBottom:10}}>
                    <button
                      type="button"
                      style={styles.propActionBtn}
                      onClick={() => copyText(getProposalUrl(createdProposal.id), `link-${createdProposal.id}`)}
                    >
                      {copiedKey === `link-${createdProposal.id}` ? '✓ Link Copied!' : '📋 Copy Link'}
                    </button>
                    <button
                      type="button"
                      style={{...styles.propActionBtn, background:'#222'}}
                      onClick={() => copyText(buildOfwMessage(createdProposal), `msg-${createdProposal.id}`)}
                    >
                      {copiedKey === `msg-${createdProposal.id}` ? '✓ Message Copied!' : '📋 Copy OFW Msg'}
                    </button>
                  </div>

                  <div style={{display:'flex', gap:8}}>
                    <button
                      type="button"
                      style={styles.cancelBtn}
                      onClick={() => { setPropModalOpen(false); setActiveProposal(createdProposal); }}
                    >
                      Preview Screen
                    </button>
                    <button
                      type="button"
                      style={styles.cancelBtn}
                      onClick={() => setPropModalOpen(false)}
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {propTab === 'new' && !createdProposal && (
                <div>
                  <p style={{fontSize:11, color:'#555', margin:'0 0 10px', lineHeight:1.4}}>
                    Build an all-or-nothing swap package. Nothing changes on the calendar until Madu opens your link and clicks <strong>Confirm</strong>.
                  </p>

                  <label style={styles.label}>Proposal Title</label>
                  <input
                    type="text"
                    value={propTitle}
                    onChange={e => setPropTitle(e.target.value)}
                    placeholder="e.g. Christmas / NYE 1-for-1 Swap"
                    style={styles.input}
                  />

                  <label style={styles.label}>Dates Included</label>
                  {propRows.map((row, idx) => {
                    let defSummary = '';
                    if (row.date) {
                      const [y, m, d] = row.date.split('-').map(Number);
                      if (y && m && d) {
                        const info = getDecreeDayInfo(y, m, d, overrides.customHolidays);
                        if (info) defSummary = info.summary;
                      }
                    }
                    return (
                      <div key={idx} style={styles.propRowCard}>
                        <div style={{display:'flex', gap:6, alignItems:'center', marginBottom:6}}>
                          <input
                            type="date"
                            value={row.date}
                            onChange={e => updatePropRow(idx, 'date', e.target.value)}
                            style={{...styles.input, marginBottom:0, flex:1, padding:'7px 8px', fontSize:12}}
                          />
                          <select
                            value={row.mode}
                            onChange={e => updatePropRow(idx, 'mode', e.target.value)}
                            style={{...styles.input, marginBottom:0, flex:1.3, padding:'7px 8px', fontSize:12}}
                          >
                            <option value="dad">Dad full day</option>
                            <option value="mom">Mom full day</option>
                            <option value="dad-mom">Dad drops / Mom picks up</option>
                            <option value="mom-dad">Mom drops / Dad picks up</option>
                          </select>
                          {propRows.length > 1 && (
                            <button type="button" onClick={() => removePropRow(idx)} style={styles.delBtn} title="Remove row">✕</button>
                          )}
                        </div>
                        {defSummary && (
                          <div style={{fontSize:10, color:'#666', marginBottom:5}}>
                            Current default: <strong>{defSummary}</strong>
                          </div>
                        )}
                        <input
                          type="text"
                          value={row.detail}
                          onChange={e => updatePropRow(idx, 'detail', e.target.value)}
                          placeholder="Optional time/detail (e.g. Return at 5:00 PM)"
                          style={{...styles.input, marginBottom:0, padding:'6px 8px', fontSize:11}}
                        />
                      </div>
                    );
                  })}

                  <button type="button" onClick={addPropRow} style={{...styles.rangeBtn, width:'100%', marginBottom:12, padding:'7px 10px', fontSize:11}}>
                    + Add Another Date
                  </button>

                  <label style={styles.label}>Overall Note (optional)</label>
                  <input
                    type="text"
                    value={propNote}
                    onChange={e => setPropNote(e.target.value)}
                    placeholder="e.g. All non-daycare exchanges at Market 32, Bristol"
                    style={styles.input}
                  />

                  <label style={styles.label}>🔒 PIN (required to create proposal)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    autoCorrect="off"
                    value={pinInput}
                    onChange={e => { setPinInput(e.target.value); setPinError(''); }}
                    placeholder="Enter PIN"
                    style={styles.input}
                  />

                  {pinError && <div style={styles.pinErrorBox}>{pinError}</div>}

                  <div style={{display:'flex', gap:8, marginTop:4}}>
                    <button style={styles.cancelBtn} onClick={() => setPropModalOpen(false)}>Cancel</button>
                    <button style={{...styles.saveEditBtn, background: PROP_COLOR}} onClick={createProposal} disabled={saving}>
                      {saving ? 'Creating...' : 'Create Confirmation Link'}
                    </button>
                  </div>
                </div>
              )}

              {propTab === 'list' && (
                <div>
                  {proposalsList.length === 0 ? (
                    <div style={{fontSize:12, color:'#666', textAlign:'center', padding:'20px 0'}}>
                      No swap proposals yet. Tap <strong>+ New Proposal</strong> to create a confirmation link.
                    </div>
                  ) : (
                    proposalsList.map(p => {
                      const statusStyles = {
                        pending: { bg:'#dbeafe', color:'#1e40af', label:'⏳ Pending' },
                        confirmed: { bg:'#dcfce7', color:'#166534', label:'✅ Confirmed' },
                        declined: { bg:'#fee2e2', color:'#991b1b', label:'✕ Declined' },
                        cancelled: { bg:'#e5e7eb', color:'#4b5563', label:'Cancelled' },
                      }[p.status] || { bg:'#eee', color:'#333', label: p.status };

                      return (
                        <div key={p.id} style={styles.propHistoryCard}>
                          <div style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8, marginBottom:4}}>
                            <strong style={{fontSize:13, color:'#222'}}>{p.title}</strong>
                            <span style={{background:statusStyles.bg, color:statusStyles.color, fontSize:10, fontWeight:'bold', padding:'2px 7px', borderRadius:5, flexShrink:0}}>
                              {statusStyles.label}
                            </span>
                          </div>
                          <div style={{fontSize:10, color:'#666', marginBottom:6}}>
                            Created {formatTimestamp(p.createdAt)} · {p.changes.length} {p.changes.length === 1 ? 'date' : 'dates'}
                            {p.respondedAt ? ` · ${p.status} ${formatTimestamp(p.respondedAt)}` : ''}
                          </div>
                          <div style={{fontSize:11, color:'#333', marginBottom:8}}>
                            {p.changes.map(c => (
                              <div key={c.date} style={{marginBottom:2}}>
                                <strong>{formatKeyDate(c.date)}:</strong> {c.proposedSummary}
                                {c.detail ? ` — ${c.detail}` : ''}
                              </div>
                            ))}
                          </div>
                          <div style={{display:'flex', gap:6, flexWrap:'wrap'}}>
                            <button
                              type="button"
                              style={styles.smallGrayBtn}
                              onClick={() => copyText(getProposalUrl(p.id), `hlink-${p.id}`)}
                            >
                              {copiedKey === `hlink-${p.id}` ? '✓ Copied!' : '📋 Copy Link'}
                            </button>
                            <button
                              type="button"
                              style={styles.smallGrayBtn}
                              onClick={() => copyText(buildOfwMessage(p), `hmsg-${p.id}`)}
                            >
                              {copiedKey === `hmsg-${p.id}` ? '✓ Copied!' : '📋 Copy OFW Msg'}
                            </button>
                            <button
                              type="button"
                              style={styles.smallGrayBtn}
                              onClick={() => { setPropModalOpen(false); setActiveProposal(p); }}
                            >
                              Open
                            </button>
                            {p.status === 'pending' && (
                              <button
                                type="button"
                                style={{...styles.smallGrayBtn, borderColor:'#ef4444', color:'#b91c1c'}}
                                onClick={() => cancelProposal(p)}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 1-Tap Confirmation Card Modal (opened via ?proposal=<id> link) */}
        {(activeProposal || activeProposalError) && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) closeConfirmModal(); }}>
            <div style={styles.modal}>
              {!activeProposal ? (
                <div>
                  <h3 style={{fontSize:16, margin:'0 0 8px', color:'#222'}}>Schedule Proposal</h3>
                  <div style={styles.pinErrorBox}>{activeProposalError}</div>
                  <button style={{...styles.cancelBtn, width:'100%'}} onClick={closeConfirmModal}>
                    View Calendar
                  </button>
                </div>
              ) : (
                <div>
                  <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:8}}>
                    <h3 style={{fontSize:16, margin:0, color:'#222'}}>🤝 Schedule Swap Proposal</h3>
                    <span
                      style={{
                        fontSize:10,
                        fontWeight:'bold',
                        padding:'3px 8px',
                        borderRadius:5,
                        background:
                          activeProposal.status === 'confirmed' ? '#dcfce7' :
                          activeProposal.status === 'declined' ? '#fee2e2' :
                          activeProposal.status === 'cancelled' ? '#e5e7eb' : '#dbeafe',
                        color:
                          activeProposal.status === 'confirmed' ? '#166534' :
                          activeProposal.status === 'declined' ? '#991b1b' :
                          activeProposal.status === 'cancelled' ? '#4b5563' : '#1e40af',
                      }}
                    >
                      {activeProposal.status === 'pending' ? '⏳ Awaiting Confirmation' :
                       activeProposal.status === 'confirmed' ? '✅ Confirmed' :
                       activeProposal.status === 'declined' ? '✕ Declined' : 'Cancelled'}
                    </span>
                  </div>

                  <div style={{fontSize:14, fontWeight:'bold', color:'#222', marginBottom:4}}>
                    {activeProposal.title}
                  </div>
                  <div style={{fontSize:11, color:'#666', marginBottom:10}}>
                    Proposed by <strong>{activeProposal.proposedBy}</strong> · {formatTimestamp(activeProposal.createdAt)}
                  </div>

                  {activeProposal.note && (
                    <div style={{...styles.defaultBox, fontSize:12, color:'#333'}}>
                      {activeProposal.note}
                    </div>
                  )}

                  <div style={{marginBottom:12}}>
                    {activeProposal.changes.map(c => (
                      <div key={c.date} style={styles.confirmRow}>
                        <div style={{fontWeight:'bold', fontSize:12, color:'#222', marginBottom:2}}>
                          {formatFullDate(c.date)}
                        </div>
                        <div style={{fontSize:11, color:'#444'}}>
                          <span>Current: <em>{c.originalSummary || 'Regular'}</em></span>
                          {' → '}
                          <strong style={{color:'#047857'}}>
                            {activeProposal.direction === 'mom_to_dad' ? 'Requested' : 'New'}: {c.proposedSummary}
                          </strong>
                        </div>
                        {(c.startTime || c.endTime) ? (
                          <div style={styles.timeStrip}>
                            🕒 <strong>Start:</strong> {c.startTime || '—'} · <strong>Return:</strong> {c.endTime || '—'}
                            {c.location ? ` · 📍 ${c.location}` : ''}
                          </div>
                        ) : activeProposal.direction === 'mom_to_dad' ? (
                          <div style={styles.missingTimeBadge}>
                            ⚠️ No pickup / return times specified
                          </div>
                        ) : null}
                        {c.detail && !c.startTime && (
                          <div style={{fontSize:11, color:'#555', marginTop:3}}>{c.detail}</div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Comments / Discussion Thread */}
                  <div style={styles.commentsBox}>
                    <div style={{fontSize:11, fontWeight:'bold', color:'#374151', marginBottom:6}}>
                      💬 Comments &amp; Clarifications ({(activeProposal.comments || []).length})
                    </div>
                    {(activeProposal.comments || []).length > 0 ? (
                      <div style={{marginBottom:8}}>
                        {activeProposal.comments.map((cm, idx) => (
                          <div key={cm.id || idx} style={styles.commentItem}>
                            <div style={{fontSize:10, color:'#555', marginBottom:2}}>
                              <strong>{cm.by}</strong> · {formatTimestamp(cm.at)}
                            </div>
                            <div style={{fontSize:12, color:'#111'}}>{cm.text}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{fontSize:11, color:'#777', marginBottom:8}}>
                        No comments yet. Use this to ask for exact times or discuss a counter.
                      </div>
                    )}

                    <div style={{display:'flex', gap:6, marginBottom:6}}>
                      {EDITORS.map(name => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setCommentBy(name)}
                          style={{
                            ...styles.smallGrayBtn,
                            flex:1,
                            background: commentBy === name ? '#222' : 'white',
                            color: commentBy === name ? 'white' : '#333',
                            borderColor: commentBy === name ? '#222' : '#ccc',
                          }}
                        >
                          {name === 'Ken (Dad)' ? '🔒 Ken (Dad)' : 'Madu (Mom)'}
                        </button>
                      ))}
                    </div>

                    {commentBy === 'Ken (Dad)' && activeProposal.status !== 'pending' && (
                      <input
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        autoCorrect="off"
                        value={pinInput}
                        onChange={e => { setPinInput(e.target.value); setActiveProposalError(''); }}
                        placeholder="Admin PIN (for Ken)"
                        style={{...styles.input, marginBottom:6, padding:'7px 8px', fontSize:12}}
                      />
                    )}

                    <div style={{display:'flex', gap:6}}>
                      <input
                        type="text"
                        value={commentText}
                        onChange={e => setCommentText(e.target.value)}
                        placeholder="e.g. What pickup & return times are you asking for?"
                        style={{...styles.input, marginBottom:0, flex:1, padding:'7px 8px', fontSize:12}}
                      />
                      <button
                        type="button"
                        onClick={postProposalComment}
                        disabled={postingComment}
                        style={{...styles.viewBlueBtn, padding:'7px 12px'}}
                      >
                        {postingComment ? '...' : 'Send'}
                      </button>
                    </div>
                  </div>

                  {activeProposalError && <div style={styles.pinErrorBox}>{activeProposalError}</div>}

                  {activeProposal.status === 'pending' ? (
                    <div>
                      {(activeProposal.direction === 'mom_to_dad' || commentBy === 'Ken (Dad)') && (
                        <>
                          <label style={styles.label}>🔒 Admin PIN (Ken only — required to approve/decline or comment as Ken)</label>
                          <input
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="off"
                            autoCorrect="off"
                            value={pinInput}
                            onChange={e => { setPinInput(e.target.value); setActiveProposalError(''); }}
                            placeholder="Enter PIN"
                            style={styles.input}
                          />
                        </>
                      )}
                      <label style={styles.label}>
                        {activeProposal.direction === 'mom_to_dad'
                          ? 'Optional Response Note'
                          : 'Optional Note (saved on receipt only — use "Request Change" for separate dates)'}
                      </label>
                      <input
                        type="text"
                        value={respondNote}
                        onChange={e => setRespondNote(e.target.value)}
                        placeholder="e.g. Confirmed, works for me"
                        style={styles.input}
                      />
                      <div style={{display:'flex', gap:8, marginBottom:8}}>
                        <button
                          type="button"
                          style={styles.declineBtn}
                          onClick={() => respondToProposal('decline')}
                          disabled={responding}
                        >
                          {activeProposal.direction === 'mom_to_dad' ? '🔒 Decline' : '✕ Decline'}
                        </button>
                        <button
                          type="button"
                          style={styles.confirmBigBtn}
                          onClick={() => respondToProposal('confirm')}
                          disabled={responding}
                        >
                          {responding
                            ? 'Updating...'
                            : activeProposal.direction === 'mom_to_dad'
                              ? '🔒 Approve & Apply'
                              : '✅ Confirm & Update Calendar'}
                        </button>
                      </div>
                      {activeProposal.direction === 'mom_to_dad' && (
                        <button
                          type="button"
                          style={{...styles.rangeBtn, width:'100%', marginBottom:8, padding:'9px 10px', borderColor:PROP_COLOR, color:'#065f46'}}
                          onClick={() => startCounterProposal(activeProposal)}
                        >
                          🔄 Counter-Propose (Send Exact Times Link)
                        </button>
                      )}
                      <button type="button" style={{...styles.cancelBtn, width:'100%', fontSize:12}} onClick={closeConfirmModal}>
                        Close / View Calendar Without Responding
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div
                        style={{
                          ...styles.confirmSuccessBox,
                          background: activeProposal.status === 'confirmed' ? '#ecfdf5' : '#f3f4f6',
                          borderColor: activeProposal.status === 'confirmed' ? '#10b981' : '#d1d5db',
                          color: activeProposal.status === 'confirmed' ? '#065f46' : '#374151',
                        }}
                      >
                        {activeProposal.status === 'confirmed' ? (
                          <>
                            <strong>✅ Confirmed by {activeProposal.respondedBy}</strong>
                            {activeProposal.respondedAt ? ` on ${formatTimestamp(activeProposal.respondedAt)}` : ''}.
                            <div style={{marginTop:3}}>
                              The shared calendar has been updated automatically and all changed dates are marked <strong>EDITED</strong>.
                            </div>
                          </>
                        ) : activeProposal.status === 'declined' ? (
                          <>
                            <strong>✕ Declined by {activeProposal.respondedBy}</strong>
                            {activeProposal.respondedAt ? ` on ${formatTimestamp(activeProposal.respondedAt)}` : ''}. The calendar was not changed.
                          </>
                        ) : (
                          <>This proposal was cancelled by Ken (Dad) and can no longer be applied.</>
                        )}
                        {activeProposal.responseNote && (
                          <div style={{marginTop:4}}>Note: &ldquo;{activeProposal.responseNote}&rdquo;</div>
                        )}
                      </div>
                      <button type="button" style={{...styles.saveEditBtn, background:'#222', width:'100%'}} onClick={closeConfirmModal}>
                        View Calendar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sleek Admin Menu Bottom Sheet */}
        {adminMenuOpen && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) setAdminMenuOpen(false); }}>
            <div style={styles.modal}>
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14}}>
                <h3 style={{fontSize:16, margin:0, color:'#0f172a'}}>🔒 Admin Tools</h3>
                <button onClick={() => setAdminMenuOpen(false)} style={{...styles.delBtn, color:'#64748b', fontSize:18}}>✕</button>
              </div>
              <div style={{display:'flex', flexDirection:'column', gap:8}}>
                <button
                  type="button"
                  style={styles.menuRowBtn}
                  onClick={() => { setAdminMenuOpen(false); openProposalModal('new'); }}
                >
                  <span style={{fontSize:18}}>🤝</span>
                  <div style={{textAlign:'left'}}>
                    <div style={{fontWeight:'700', fontSize:13, color:'#0f172a'}}>Propose Swap</div>
                    <div style={{fontSize:11, color:'#64748b'}}>Create a 1-tap confirmation link for Madu</div>
                  </div>
                </button>
                <button
                  type="button"
                  style={styles.menuRowBtn}
                  onClick={() => { setAdminMenuOpen(false); openDayModal('', 'admin'); }}
                >
                  <span style={{fontSize:18}}>✏️</span>
                  <div style={{textAlign:'left'}}>
                    <div style={{fontWeight:'700', fontSize:13, color:'#0f172a'}}>Edit Date / Daycare Closed</div>
                    <div style={{fontSize:11, color:'#64748b'}}>Directly override a date or mark daycare closed</div>
                  </div>
                </button>
                <button
                  type="button"
                  style={styles.menuRowBtn}
                  onClick={() => { setAdminMenuOpen(false); openHoliDiwaliModal(Math.max(2027, currentYM.yr), 'holi'); }}
                >
                  <span style={{fontSize:18}}>🪔</span>
                  <div style={{textAlign:'left'}}>
                    <div style={{fontWeight:'700', fontSize:13, color:'#0f172a'}}>Set Holi / Diwali Dates</div>
                    <div style={{fontSize:11, color:'#64748b'}}>Adjust Mom&apos;s confirmed holiday dates for any year</div>
                  </div>
                </button>
                <button
                  type="button"
                  style={styles.menuRowBtn}
                  onClick={() => { setAdminMenuOpen(false); openProposalModal('list'); }}
                >
                  <span style={{fontSize:18}}>📋</span>
                  <div style={{textAlign:'left'}}>
                    <div style={{fontWeight:'700', fontSize:13, color:'#0f172a'}}>Proposals &amp; Requests History ({proposalsList.length})</div>
                    <div style={{fontSize:11, color:'#64748b'}}>View all pending, confirmed, and declined items</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick PIN Prompt Modal for inline Reset / Remove buttons */}
        {pinPrompt && (
          <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) setPinPrompt(null); }}>
            <div style={styles.modal}>
              <h3 style={{fontSize:16, margin:'0 0 8px', color:'#222'}}>🔒 Enter PIN</h3>
              <p style={{fontSize:12, color:'#555', margin:'0 0 12px'}}>{pinPrompt.title}</p>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                autoCorrect="off"
                autoFocus
                value={pinInput}
                onChange={e => { setPinInput(e.target.value); setPinError(''); }}
                onKeyDown={e => { if (e.key === 'Enter') submitPinPrompt(); }}
                placeholder="Enter PIN"
                style={styles.input}
              />
              {pinError && <div style={styles.pinErrorBox}>{pinError}</div>}
              <div style={{display:'flex', gap:8, marginTop:4}}>
                <button style={styles.cancelBtn} onClick={() => setPinPrompt(null)}>Cancel</button>
                <button style={styles.saveEditBtn} onClick={submitPinPrompt} disabled={saving}>
                  {saving ? 'Checking...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function DayCellFull({ day, iso, info, isToday, pendingRequest, onSelect }) {
  if (!info) return <div style={styles.cell} />;

  const isClosed = !!info.closure;
  const isEdited = !!info.isEdited;
  const isExc = !!info.exception;
  const hasPendingReq = !!pendingRequest;
  const holBadge = info.holiday ? info.holiday.badge : (info.postHolidayNote ? info.postHolidayNote.badge : null);

  let cellBg = '#fff';
  let cellShadow = 'none';
  if (hasPendingReq) {
    cellBg = '#eff6ff';
    cellShadow = 'inset 0 0 0 2px #2563eb';
  } else if (isEdited) {
    cellBg = '#fff4e5';
    cellShadow = `inset 0 0 0 2px ${EDIT_COLOR}`;
  } else if (isClosed) {
    cellBg = '#fffbea';
  } else if (holBadge) {
    cellBg = '#faf6ff';
  }

  let baseShape;
  if (isExc) {
    baseShape = (
      <div style={{...styles.shapeFill, background: EXC_COLOR, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18}}>
        ⚡
      </div>
    );
  } else if (!info.dropper) {
    const color = info.owner === 'a' ? DAD_COLOR : MOM_COLOR;
    baseShape = <div style={{...styles.shapeFill, background: color}} />;
  } else {
    const lc = info.dropper === 'a' ? DAD_COLOR : MOM_COLOR;
    const rc = info.owner === 'a' ? DAD_COLOR : MOM_COLOR;
    baseShape = (
      <div style={{display:'flex', width:'100%', height:'100%'}}>
        <div style={{flex:1, background: lc, borderRadius:'4px 0 0 4px'}} />
        <div style={{flex:1, background: rc, borderRadius:'0 4px 4px 0'}} />
      </div>
    );
  }

  const badges = [];
  if (isClosed) {
    badges.push({ text: 'CLOSED', bg: 'white', color: '#333' });
  }
  if (hasPendingReq) {
    badges.push({ text: 'REQ', bg: '#2563eb', color: 'white' });
  }
  if (holBadge && !isExc && (!isEdited || info.isCustomHoliday) && !hasPendingReq) {
    badges.push({ text: holBadge, bg: 'rgba(106, 0, 170, 0.92)', color: 'white' });
  }
  if (isEdited) {
    badges.push({ text: 'EDITED', bg: EDIT_COLOR, color: 'white' });
  }

  const shapeContent = badges.length > 0 ? (
    <div style={{position:'relative', width:'100%', height:'100%'}}>
      {baseShape}
      <div style={styles.badgeOverlay}>
        {badges.map(b => (
          <div
            key={b.text}
            style={{
              ...styles.cellBadge,
              background: b.bg,
              color: b.color,
            }}
          >
            {b.text}
          </div>
        ))}
      </div>
    </div>
  ) : baseShape;

  let labelContent;
  if (isExc) {
    labelContent = <span style={{...styles.labelCenter, color:'#6a00aa'}}>Exception</span>;
  } else if (!info.dropper) {
    labelContent = (
      <span style={{...styles.labelCenter, color: info.owner === 'a' ? '#1a4f8a' : '#c0392b'}}>
        {info.owner === 'a' ? 'Dad' : 'Mom'}
      </span>
    );
  } else {
    labelContent = (
      <>
        <span style={{color: info.dropper === 'a' ? '#1a4f8a' : '#c0392b', fontWeight:'bold', fontSize:8}}>
          {info.dropper === 'a' ? 'Dad' : 'Mom'}
        </span>
        <span style={{color: info.owner === 'a' ? '#1a4f8a' : '#c0392b', fontWeight:'bold', fontSize:8}}>
          {info.owner === 'a' ? 'Dad' : 'Mom'}
        </span>
      </>
    );
  }

  return (
    <div
      style={{...styles.cell, background: cellBg, boxShadow: cellShadow, cursor:'pointer'}}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      title={`${iso} — ${info.effectiveSummary}${hasPendingReq ? ' (Pending Request — click to view)' : ''}${isEdited ? ' (EDITED)' : ''}${isClosed ? ' (Daycare Closed)' : ''}`}
    >
      <div style={styles.dayTopRow}>
        <span style={isToday ? styles.todayNum : styles.dayNum}>{day}</span>
        {hasPendingReq ? (
          <span style={{fontSize:9, color:'#2563eb', fontWeight:'bold', lineHeight:1}}>📩</span>
        ) : isEdited ? (
          <span style={{fontSize:9, color: EDIT_COLOR, fontWeight:'bold', lineHeight:1}}>✎</span>
        ) : holBadge ? (
          <span style={{fontSize:8, color: HOL_COLOR, fontWeight:'bold', lineHeight:1}}>★</span>
        ) : null}
      </div>
      <div style={styles.shape}>{shapeContent}</div>
      <div style={{
        ...styles.labelRow,
        justifyContent: !info.dropper || isExc ? 'center' : 'space-between',
      }}>
        {labelContent}
      </div>
    </div>
  );
}

function LegItem({ color, label }) {
  return (
    <div style={styles.legItem}>
      <div style={{width:18, height:18, borderRadius:3, background:color, flexShrink:0}} />
      <span style={{fontSize:10}}>{label}</span>
    </div>
  );
}

function LegItemSplit({ left, right, label }) {
  return (
    <div style={styles.legItem}>
      <div style={{width:18, height:18, borderRadius:3, overflow:'hidden', display:'flex', flexShrink:0}}>
        <div style={{flex:1, background:left}} />
        <div style={{flex:1, background:right}} />
      </div>
      <span style={{fontSize:10}}>{label}</span>
    </div>
  );
}

function LegItemIcon({ color, icon, label }) {
  return (
    <div style={styles.legItem}>
      <div style={{width:18, height:18, borderRadius:3, background:color, color:'white', display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:'bold', flexShrink:0}}>
        {icon}
      </div>
      <span style={{fontSize:10}}>{label}</span>
    </div>
  );
}

const styles = {
  page: { fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif', background:'#f8fafc', minHeight:'100vh', padding:'14px 10px 28px', boxSizing:'border-box', color:'#0f172a' },
  headerWrap: { maxWidth:700, margin:'0 auto 10px' },
  h1: { textAlign:'center', fontSize:20, fontWeight:'800', margin:'0 0 6px', color:'#0f172a', letterSpacing:'-0.3px' },
  subtitle: { textAlign:'center', fontSize:11, color:'#64748b', marginBottom:10, lineHeight:1.4 },
  legendCompact: { display:'flex', justifyContent:'center', alignItems:'center', gap:12, flexWrap:'wrap', marginBottom:4 },
  keyToggleBtn: { background:'#e2e8f0', color:'#334155', border:'none', borderRadius:999, padding:'3px 9px', fontSize:10, fontWeight:'700', cursor:'pointer' },
  legendExpanded: { background:'white', border:'1px solid #e2e8f0', borderRadius:10, padding:'10px 12px', marginTop:8, boxShadow:'0 1px 4px rgba(15,23,42,0.05)' },
  legend: { display:'flex', justifyContent:'center', gap:10, flexWrap:'wrap', alignItems:'center' },
  legItem: { display:'flex', alignItems:'center', gap:5 },
  controlsBar: { display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, maxWidth:700, margin:'0 auto 12px', padding:'0 2px' },
  yearControl: { display:'flex', alignItems:'center', gap:6 },
  yearLabel: { fontSize:12, fontWeight:'700', color:'#475569' },
  yearSelect: { background:'white', color:'#0f172a', border:'1px solid #cbd5e1', borderRadius:9, padding:'8px 12px', fontSize:13, fontWeight:'700', cursor:'pointer', boxShadow:'0 1px 2px rgba(15,23,42,0.04)' },
  rangeBtn: { background:'white', color:'#0f172a', border:'1px solid #cbd5e1', borderRadius:10, padding:'10px 18px', fontSize:12, fontWeight:'700', cursor:'pointer', boxShadow:'0 1px 3px rgba(15,23,42,0.06)' },
  reqBtn: { background:'#eff6ff', color:'#1d4ed8', border:'1.5px solid #bfdbfe', borderRadius:9, padding:'8px 12px', fontSize:12, fontWeight:'700', cursor:'pointer' },
  adminMenuBtn: { background:'#0f172a', color:'white', border:'none', borderRadius:9, padding:'8px 13px', fontSize:12, fontWeight:'700', cursor:'pointer', boxShadow:'0 1px 3px rgba(15,23,42,0.18)' },
  menuRowBtn: { display:'flex', alignItems:'center', gap:12, width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'12px 14px', cursor:'pointer', boxSizing:'border-box' },
  propBtn: { background:PROP_COLOR, color:'white', border:'none', borderRadius:8, padding:'9px 12px', fontSize:12, fontWeight:'bold', cursor:'pointer' },
  hdBtn: { background:HOL_COLOR, color:'white', border:'none', borderRadius:8, padding:'9px 12px', fontSize:12, fontWeight:'bold', cursor:'pointer' },
  dcBtn: { background:DC_COLOR, color:'white', border:'none', borderRadius:8, padding:'9px 12px', fontSize:12, fontWeight:'bold', cursor:'pointer' },
  compactReqStrip: { maxWidth:700, margin:'0 auto 8px', background:'#eff6ff', border:'1.5px solid #3b82f6', borderRadius:10, padding:'8px 12px', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, fontSize:12, color:'#1e3a8a', cursor:'pointer', boxShadow:'0 1px 3px rgba(59,130,246,0.12)' },
  viewBlueBtn: { background:'#2563eb', color:'white', border:'none', borderRadius:7, padding:'5px 12px', fontSize:11, fontWeight:'700', cursor:'pointer', flexShrink:0 },
  momReqBanner: { maxWidth:700, margin:'0 auto 12px', background:'#eff6ff', border:'1.5px solid #2563eb', borderRadius:10, overflow:'hidden', boxShadow:'0 1px 3px rgba(37,99,235,0.18)' },
  momReqHeader: { padding:'8px 12px', background:'#dbeafe', color:'#1e3a8a', fontSize:12, fontWeight:'bold' },
  momReqCard: { background:'white', border:'1px solid #bfdbfe', borderRadius:8, padding:'9px 10px', marginBottom:6 },
  pendingBanner: { maxWidth:700, margin:'0 auto 8px', background:'#ecfdf5', border:'1.5px solid #10b981', borderRadius:10, padding:'8px 12px', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, fontSize:12, fontWeight:'700', color:'#065f46', cursor:'pointer' },
  propRowCard: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px', marginBottom:8 },
  propHistoryCard: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'10px 12px', marginBottom:10 },
  smallGrayBtn: { background:'white', border:'1px solid #cbd5e1', color:'#334155', borderRadius:6, padding:'4px 9px', fontSize:11, fontWeight:'700', cursor:'pointer' },
  linkBox: { background:'#f1f5f9', border:'1px solid #cbd5e1', borderRadius:8, padding:'8px 10px', fontSize:11, fontFamily:'monospace', wordBreak:'break-all', color:'#0f172a', marginBottom:10 },
  propActionBtn: { flex:1, padding:'10px', background:PROP_COLOR, color:'white', border:'none', borderRadius:8, fontSize:12, fontWeight:'700', cursor:'pointer' },
  confirmSuccessBox: { background:'#ecfdf5', border:'1.5px solid #10b981', borderRadius:10, padding:'10px 12px', fontSize:12, color:'#065f46', marginBottom:12, lineHeight:1.4 },
  confirmRow: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 10px', marginBottom:6 },
  timeStrip: { background:'#eff6ff', border:'1px solid #bfdbfe', color:'#1e3a8a', borderRadius:6, padding:'4px 8px', fontSize:11, marginTop:4 },
  missingTimeBadge: { display:'inline-block', background:'#fef3c7', border:'1px solid #f59e0b', color:'#92400e', borderRadius:6, padding:'3px 7px', fontSize:10, fontWeight:'700', marginTop:4 },
  commentsBox: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'10px', marginBottom:12 },
  commentItem: { background:'white', border:'1px solid #e2e8f0', borderRadius:8, padding:'7px 9px', marginBottom:6 },
  confirmBigBtn: { flex:2, padding:'12px 10px', background:PROP_COLOR, color:'white', border:'none', borderRadius:8, fontSize:13, fontWeight:'700', cursor:'pointer' },
  declineBtn: { flex:1, padding:'12px 10px', background:'#fee2e2', color:'#b91c1c', border:'none', borderRadius:8, fontSize:13, fontWeight:'700', cursor:'pointer' },
  alertBanner: { maxWidth:700, margin:'0 auto 12px', background:'#fff7ed', border:'1px solid #fdba74', borderRadius:10, overflow:'hidden' },
  alertHeader: { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 12px', background:'#ffedd5', color:'#9a3412', fontSize:12, fontWeight:'700', cursor:'pointer' },
  alertList: { padding:'6px 10px' },
  alertRow: { display:'flex', alignItems:'center', gap:8, padding:'7px 4px', borderBottom:'1px solid #fed7aa', fontSize:11, color:'#334155', cursor:'pointer' },
  alertPill: { color:'white', fontSize:9, fontWeight:'700', padding:'2px 6px', borderRadius:5, flexShrink:0, letterSpacing:0.3 },
  month: { background:'white', borderRadius:14, overflow:'hidden', border:'1px solid #e2e8f0', boxShadow:'0 2px 10px rgba(15,23,42,0.06)' },
  monthTitle: { background:'#0f172a', color:'white', textAlign:'center', fontSize:13, fontWeight:'700', padding:'9px 10px', letterSpacing:'1.2px' },
  calGrid: { display:'grid', gridTemplateColumns:'repeat(7, 1fr)' },
  dow: { textAlign:'center', fontSize:10, fontWeight:'700', padding:'6px 1px', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', color:'#64748b' },
  cell: { borderRight:'1px solid #f1f5f9', borderBottom:'1px solid #f1f5f9', height:78, padding:'4px 3px 3px', display:'flex', flexDirection:'column', alignItems:'center', overflow:'hidden', boxSizing:'border-box' },
  emptyCell: { borderRight:'1px solid #f1f5f9', borderBottom:'1px solid #f1f5f9', height:78, background:'#f8fafc', boxSizing:'border-box' },
  dayTopRow: { display:'flex', justifyContent:'space-between', alignItems:'center', width:'100%', padding:'0 2px', marginBottom:3, boxSizing:'border-box' },
  dayNum: { fontSize:11, fontWeight:'700', color:'#334155', lineHeight:1 },
  todayNum: { fontSize:10, fontWeight:'800', color:'white', background:'#0f172a', borderRadius:999, padding:'2px 5px', lineHeight:1 },
  shape: { width:'92%', flex:1, borderRadius:6, overflow:'hidden', display:'flex', marginBottom:3 },
  shapeFill: { width:'100%', height:'100%' },
  badgeOverlay: { position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:2, pointerEvents:'none' },
  cellBadge: { borderRadius:4, padding:'1px 4px', fontSize:7, fontWeight:'800', boxShadow:'0 1px 2px rgba(0,0,0,0.35)', letterSpacing:0.2, lineHeight:1.2, maxWidth:'94%', textAlign:'center', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' },
  labelRow: { display:'flex', width:'94%', lineHeight:1, padding:'0 1px' },
  labelCenter: { textAlign:'center', width:'100%', fontWeight:'700', fontSize:8.5 },
  keyBox: { borderRadius:10, padding:'9px 12px', marginTop:6 },
  keyTitle: { fontSize:11, fontWeight:'700', marginBottom:6, letterSpacing:'0.2px' },
  keyItem: { display:'flex', gap:8, alignItems:'flex-start', fontSize:11, color:'#334155', marginBottom:5, lineHeight:1.4 },
  keyBullet: { width:12, height:12, borderRadius:3, flexShrink:0, marginTop:2 },
  auditMeta: { fontSize:10, color:'#64748b', marginTop:1 },
  delBtn: { background:'none', border:'none', color:'#dc2626', fontSize:14, cursor:'pointer', padding:'0 4px', flexShrink:0 },
  resetSmallBtn: { background:'white', border:'1px solid #f59e0b', color:'#9a3412', borderRadius:6, fontSize:10, fontWeight:'700', padding:'3px 9px', cursor:'pointer', flexShrink:0 },
  inlineActionBtn: { background:'white', border:'1px solid #7c3aed', color:'#5b21b6', borderRadius:6, fontSize:10, fontWeight:'700', padding:'3px 9px', cursor:'pointer', flexShrink:0 },
  overlay: { position:'fixed', inset:0, background:'rgba(15,23,42,0.55)', zIndex:100, display:'flex', alignItems:'flex-end', justifyContent:'center' },
  modal: { background:'white', borderRadius:'20px 20px 0 0', padding:'20px 20px 32px', width:'100%', maxWidth:500, maxHeight:'90vh', overflowY:'auto', boxSizing:'border-box', boxShadow:'0 -4px 24px rgba(15,23,42,0.18)' },
  defaultBox: { background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'8px 10px', marginBottom:12 },
  existingAuditBox: { background:'#fff7ed', border:'1px solid #fb923c', borderRadius:8, padding:'7px 10px', marginBottom:12, fontSize:11, color:'#9a3412', lineHeight:1.4 },
  editorPill: { flex:1, padding:'9px 10px', border:'1.5px solid #cbd5e1', borderRadius:8, fontSize:12, fontWeight:'700', cursor:'pointer' },
  checkboxRow: { display:'flex', alignItems:'center', gap:8, fontSize:12, fontWeight:'700', color:'#334155', marginBottom:12, cursor:'pointer' },
  label: { display:'block', fontSize:12, fontWeight:'700', color:'#334155', marginBottom:5 },
  input: { width:'100%', padding:'9px 10px', border:'1px solid #cbd5e1', borderRadius:8, fontSize:13, marginBottom:12, boxSizing:'border-box' },
  pinErrorBox: { background:'#fee2e2', border:'1px solid #ef4444', color:'#b91c1c', borderRadius:8, padding:'7px 10px', fontSize:12, fontWeight:'700', marginBottom:10 },
  cancelBtn: { flex:1, padding:10, background:'#f1f5f9', color:'#334155', border:'none', borderRadius:8, fontSize:13, fontWeight:'600', cursor:'pointer' },
  resetModalBtn: { flex:1, padding:10, background:'#fee2e2', color:'#b91c1c', border:'none', borderRadius:8, fontSize:12, fontWeight:'700', cursor:'pointer' },
  saveEditBtn: { flex:1.3, padding:10, background:EDIT_COLOR, color:'white', border:'none', borderRadius:8, fontSize:13, fontWeight:'700', cursor:'pointer' },
};
