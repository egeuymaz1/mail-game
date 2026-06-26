import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ALP_PENALTY,
  buildDatabase,
  buildMenuDatabase,
  caseMeta,
  CONTACTS,
  DAY_END_MIN,
  DAY_START_MIN,
  fmtClock,
  FRESH_CONVO,
  getFolders,
  handleIncomingEmail,
  makeOutgoing,
  makeReplyEmail,
  makeNextCaseMail,
  npcByEmail,
  searchIndex,
  SEARCH_COST,
  SEND_COST,
  ui,
  type CaseId,
  type ConvoState,
  type EmailDef,
  type Folder,
  type Lang,
  type NpcKey,
} from './engine';
import { Ic, type IconKey } from './icons';
import { sfx, setMuted } from './sound';
import { cn } from '../lib/utils';

/* ── Types ─────────────────────────────────────────────────── */
type ComposeState = {
  open: boolean; minimized: boolean; expanded: boolean;
  to: string; cc: string; bcc: string; showCc: boolean; showBcc: boolean;
  subject: string; body: string; replyTo: EmailDef | null;
};
type Phase = 'menu' | 'play' | 'won' | 'lost';
type Density = 'comfortable' | 'cozy' | 'compact';
type FontSize = 'small' | 'medium' | 'large' | 'huge';

type State = {
  phase: Phase;
  lang: Lang;
  caseId: CaseId;
  db: EmailDef[];
  folder: Folder;
  openId: string | null;
  query: string;
  read: Record<string, boolean>;
  starred: Record<string, boolean>;
  trashed: Record<string, boolean>;
  minute: number;
  convo: ConvoState;
  pendingNpc: NpcKey | null;
  searchedQueries: string[];
  toasts: { id: number; text: string }[];
};

let toastC = 0;

function init(lang: Lang = 'tr'): State {
  return {
    phase: 'menu', lang, caseId: 'mirror',
    db: buildMenuDatabase(lang),
    folder: 'inbox', openId: null, query: '',
    read: {}, starred: {}, trashed: {},
    minute: DAY_START_MIN,
    convo: { ...FRESH_CONVO },
    pendingNpc: null, searchedQueries: [], toasts: [],
  };
}

function toast(s: State, text: string): State['toasts'] {
  return [...s.toasts, { id: ++toastC, text }].slice(-3);
}

function systemEmail(lang: Lang, subject: string, body: string): EmailDef {
  return {
    id: 'sys-' + Date.now() + '-' + Math.random().toString(16).slice(2),
    folder: 'inbox', from: ui(lang).product, fromEmail: 'system@mail.local',
    subject, preview: body.slice(0, 70), body, time: ui(lang).now,
  };
}

type GA =
  | { type: 'start'; caseId?: CaseId }
  | { type: 'restart' }
  | { type: 'setLang'; lang: Lang }
  | { type: 'folder'; folder: Folder }
  | { type: 'query'; q: string }
  | { type: 'spendSearch'; q: string }
  | { type: 'open'; id: string }
  | { type: 'back' }
  | { type: 'star'; id: string }
  | { type: 'trash'; id: string }
  | { type: 'markRead'; id: string }
  | { type: 'markUnread'; id: string }
  | { type: 'expireToast'; id: number }
  | { type: 'bulkTrash'; ids: string[] }
  | { type: 'bulkMarkRead'; ids: string[]; read: boolean }
  | { type: 'bulkStar'; ids: string[]; star: boolean };

function advance(min: number, add: number): number { return min + add; }

function lockout(s: State): State {
  const copy = ui(s.lang);
  const mail = systemEmail(s.lang, copy.lostTitle, copy.lockout);
  return { ...s, phase: 'lost', db: [mail, ...s.db], pendingNpc: null, toasts: toast(s, copy.lostTitle) };
}

function reducer(state: State, ga: GA): State {
  const copy = ui(state.lang);
  switch (ga.type) {
    case 'start': {
      const caseId = ga.caseId ?? state.caseId;
      return { ...init(state.lang), phase: 'play', caseId, folder: 'inbox', db: buildDatabase(state.lang, caseId), toasts: toast(state, state.lang === 'tr' ? 'Yeni postalar geldi' : 'New mail arrived') };
    }
    case 'restart': return init(state.lang);
    case 'setLang': {
      const nextDb = state.phase === 'menu' ? buildMenuDatabase(ga.lang) : buildDatabase(ga.lang, state.caseId);
      return { ...state, lang: ga.lang, db: nextDb, openId: null, query: '', read: {}, starred: {}, trashed: {}, toasts: toast({ ...state, lang: ga.lang }, ga.lang === 'tr' ? 'Dil Türkçe oldu' : 'Language set to English') };
    }
    case 'folder': return { ...state, folder: ga.folder, openId: null, query: '' };
    case 'query': return { ...state, query: ga.q };
    case 'spendSearch': {
      if (state.phase !== 'play') return state;
      const q = ga.q.trim().toLowerCase();
      if (!q || state.searchedQueries.includes(q)) return state;
      const minute = advance(state.minute, SEARCH_COST);
      const base = { ...state, searchedQueries: [...state.searchedQueries, q], minute };
      if (minute >= DAY_END_MIN) return lockout(base);
      return base;
    }
    case 'open': return { ...state, openId: ga.id, read: { ...state.read, [ga.id]: true } };
    case 'back': return { ...state, openId: null };
    case 'star': return { ...state, starred: { ...state.starred, [ga.id]: !state.starred[ga.id] } };
    case 'trash': return { ...state, trashed: { ...state.trashed, [ga.id]: true }, openId: null, toasts: toast(state, copy.movedTrash) };
    case 'markRead': return { ...state, read: { ...state.read, [ga.id]: true } };
    case 'markUnread': {
      const r = { ...state.read };
      delete r[ga.id];
      return { ...state, read: r };
    }
    case 'bulkTrash': {
      const nextTrashed = { ...state.trashed };
      ga.ids.forEach(id => { nextTrashed[id] = true; });
      return { ...state, trashed: nextTrashed, openId: null, toasts: toast(state, copy.movedTrash) };
    }
    case 'bulkMarkRead': {
      const nextRead = { ...state.read };
      ga.ids.forEach(id => {
        if (ga.read) nextRead[id] = true;
        else delete nextRead[id];
      });
      return { ...state, read: nextRead };
    }
    case 'bulkStar': {
      const nextStarred = { ...state.starred };
      ga.ids.forEach(id => {
        nextStarred[id] = ga.star;
      });
      return { ...state, starred: nextStarred };
    }
    default: return state;
  }
}

function coreReducer(state: State, ga:
  GA |
  { type: 'sendMail'; sent: EmailDef } |
  { type: 'startTyping'; npc: NpcKey } |
  { type: 'deliverReply'; email: EmailDef; patch: Partial<ConvoState>; win?: boolean; accelerate?: boolean } |
  { type: 'toast'; text: string }
): State {
  const copy = ui(state.lang);
  switch (ga.type) {
    case 'sendMail': {
      const minute = advance(state.minute, SEND_COST);
      const base = { ...state, db: [ga.sent, ...state.db], minute, toasts: toast(state, copy.sent) };
      if (minute >= DAY_END_MIN) return lockout(base);
      return base;
    }
    case 'startTyping':
      return { ...state, pendingNpc: ga.npc, toasts: toast(state, CONTACTS[ga.npc].name + ' ' + copy.typing + '...') };
    case 'deliverReply': {
      const convo = { ...state.convo, ...ga.patch };
      let minute = state.minute;
      let toasts = toast(state, ga.email.from);
      if (ga.accelerate) {
        minute = advance(minute, ALP_PENALTY);
        toasts = toast({ ...state, toasts }, state.lang === 'tr' ? 'Oturum kilidi hızlandı' : 'Session lock accelerated');
      }
      let db = [ga.email, ...state.db];
      let phase: Phase = state.phase;
      if (ga.win) {
        phase = 'won';
        const nextMail = makeNextCaseMail(state.lang, state.caseId);
        db = [systemEmail(state.lang, copy.wonTitle, copy.wonBody), ...(nextMail ? [nextMail] : []), ...db];
      }
      const next: State = { ...state, db, convo, pendingNpc: null, minute, toasts, phase };
      if (minute >= DAY_END_MIN && !ga.win) return lockout(next);
      return next;
    }
    case 'toast': return { ...state, toasts: toast(state, ga.text) };
    case 'expireToast': return { ...state, toasts: state.toasts.filter((t) => t.id !== ga.id) };
    default: return reducer(state, ga as GA);
  }
}

/* ── Main Component ─────────────────────────────────────────── */
export default function InboxLost() {
  const [state, baseDispatch] = useReducer(coreReducer, undefined, () => init('tr'));
  const [compose, setCompose] = useState<ComposeState>({
    open: false, minimized: false, expanded: false,
    to: '', cc: '', bcc: '', showCc: false, showBcc: false,
    subject: '', body: '', replyTo: null,
  });
  const [mobileNav, setMobileNav] = useState(false);
  const [muted, setMutedUi] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [density, setDensity] = useState<Density>('comfortable');
  const [fontSize, setFontSize] = useState<FontSize>('medium');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'primary' | 'social' | 'promotions'>('primary');
  const [enabledTabs, setEnabledTabs] = useState<{ social: boolean; promotions: boolean }>({ social: true, promotions: true });
  const [themeOverride, setThemeOverride] = useState<'light' | 'dark' | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const timers = useRef<number[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);
  const copy = ui(state.lang);
  const theme = themeOverride || caseMeta(state.caseId).theme;

  const dispatch = baseDispatch;

  // Font size CSS var
  const fontSizeMap: Record<FontSize, string> = {
    small: '12px', medium: '14px', large: '16px', huge: '18px',
  };

  // Density padding map
  const densityRowPy: Record<Density, string> = {
    comfortable: 'py-3', cozy: 'py-2', compact: 'py-1',
  };

  useEffect(() => {
    document.documentElement.classList.add('gm-lock');
    return () => {
      document.documentElement.classList.remove('gm-lock');
      timers.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '/' || e.key === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'c' && stateRef.current.phase === 'play') {
        e.preventDefault();
        openCompose(null);
      }
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        if (accountOpen) setAccountOpen(false);
        if (compose.open) setCompose(c => ({ ...c, open: false }));
        if (stateRef.current.openId) dispatch({ type: 'back' });
      }
      if (e.key === 'r' && stateRef.current.openId && stateRef.current.phase === 'play') {
        const e2 = stateRef.current.db.find(x => x.id === stateRef.current.openId);
        if (e2) openCompose(e2);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [settingsOpen, accountOpen, compose.open]);

  const openCompose = (replyTo: EmailDef | null) => {
    if (stateRef.current.phase !== 'play') return;
    sfx.click();
    if (replyTo) {
      const npc = replyTo.npc ? CONTACTS[replyTo.npc] : null;
      setCompose(c => ({
        ...c, open: true, minimized: false, replyTo,
        to: npc ? npc.email : replyTo.fromEmail,
        subject: replyTo.subject.startsWith('RE:') ? replyTo.subject : 'RE: ' + replyTo.subject,
        body: '', cc: '', bcc: '', showCc: false, showBcc: false,
      }));
    } else {
      setCompose(c => ({ ...c, open: true, minimized: false, replyTo: null, to: '', subject: '', body: '', cc: '', bcc: '', showCc: false, showBcc: false }));
    }
  };

  const doSend = () => {
    const c = compose;
    const live = stateRef.current;
    const localCopy = ui(live.lang);
    if (!c.to.trim() && !c.replyTo) { dispatch({ type: 'toast', text: localCopy.recipientRequired }); return; }
    sfx.send();
    const sent = makeOutgoing(c.replyTo?.from ?? c.to, c.to, c.subject, c.body, live.lang);
    dispatch({ type: 'sendMail', sent });
    setCompose(prev => ({ ...prev, open: false }));

    const npc: NpcKey | null = c.replyTo?.npc ?? npcByEmail(c.to);
    if (npc) {
      const res = handleIncomingEmail(npc, c.subject, c.body, live.convo, live.lang, live.caseId);
      dispatch({ type: 'startTyping', npc });
      const t = window.setTimeout(() => {
        const reply = makeReplyEmail(npc, res.subject, res.reply, stateRef.current.lang);
        sfx.bell();
        dispatch({ type: 'deliverReply', email: reply, patch: res.patch, win: res.win, accelerate: res.alpAccelerate });
      }, res.delayMs);
      timers.current.push(t);
    }
  };

  const toggleMute = () => { const m = !muted; setMuted(m); setMutedUi(m); if (!m) sfx.click(); };
  const setLanguage = useCallback((lang: Lang) => { sfx.click(); dispatch({ type: 'setLang', lang }); }, [dispatch]);
  const startGame = useCallback((caseId?: CaseId) => { sfx.boot(); dispatch({ type: 'start', caseId }); }, [dispatch]);

  useEffect(() => {
    const q = state.query.trim();
    if (q.length < 3) return;
    const t = window.setTimeout(() => dispatch({ type: 'spendSearch', q }), 700);
    return () => clearTimeout(t);
  }, [state.query, dispatch]);

  const scale = fontSize === 'small' ? 0.85 : fontSize === 'medium' ? 1.0 : fontSize === 'large' ? 1.15 : 1.3;
  const rootStyle = {
    '--gm-font-size': `${Math.round(14 * scale)}px`,
    fontSize: `${Math.round(14 * scale)}px`,
    '--fs-10': `${Math.round(10 * scale)}px`,
    '--fs-11': `${Math.round(11 * scale)}px`,
    '--fs-12': `${Math.round(12 * scale)}px`,
    '--fs-13': `${Math.round(13 * scale)}px`,
    '--fs-14': `${Math.round(14 * scale)}px`,
    '--fs-15': `${Math.round(15 * scale)}px`,
    '--fs-16': `${Math.round(16 * scale)}px`,
    '--fs-18': `${Math.round(18 * scale)}px`,
    '--fs-20': `${Math.round(20 * scale)}px`,
    '--fs-22': `${Math.round(22 * scale)}px`,
    '--fs-28': `${Math.round(28 * scale)}px`,
  } as React.CSSProperties;

  return (
    <div
      className={cn('gm-root gm-screen w-full', theme === 'dark' && 'gm-dark-mail')}
      style={rootStyle}
      onClick={() => { if (settingsOpen) setSettingsOpen(false); if (accountOpen) setAccountOpen(false); setContextMenu(null); }}
    >
      <div className="flex h-full w-full flex-col">
        <Header
          state={state} query={state.query} searchRef={searchRef}
          clock={fmtClock(Math.min(state.minute, DAY_END_MIN))}
          onQuery={(q) => { sfx.key(); dispatch({ type: 'query', q }); }}
          onMenu={() => setMobileNav((v) => !v)}
          muted={muted} onMute={toggleMute}
          onSettings={(e) => { e.stopPropagation(); setSettingsOpen(v => !v); setAccountOpen(false); }}
          onAccount={(e) => { e.stopPropagation(); setAccountOpen(v => !v); setSettingsOpen(false); }}
        />
        <div className="relative flex min-h-0 flex-1">
          <Sidebar
            state={state} mobileOpen={mobileNav}
            onClose={() => setMobileNav(false)}
            onFolder={(f) => { sfx.click(); dispatch({ type: 'folder', folder: f }); setMobileNav(false); }}
            onCompose={() => { openCompose(null); setMobileNav(false); }}
            onDevCase={(target) => { startGame(target); setMobileNav(false); }}
          />
          <main className="relative flex min-h-0 flex-1 flex-col" style={{ background: 'var(--gm-surface)' }}>
            {!state.openId && state.folder !== 'settings' && (
              <Tabs
                state={state}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                enabledTabs={enabledTabs}
              />
            )}
            <div className="relative min-h-0 flex-1">
              {state.folder === 'settings' && !state.openId ? (
                <FullSettings
                  density={density} setDensity={setDensity}
                  fontSize={fontSize} setFontSize={setFontSize}
                  lang={state.lang} setLanguage={setLanguage}
                  muted={muted} onMute={toggleMute}
                  enabledTabs={enabledTabs} setEnabledTabs={setEnabledTabs}
                  themeOverride={themeOverride} setThemeOverride={setThemeOverride}
                  onRestart={() => dispatch({ type: 'restart' })}
                />
              ) : state.openId ? (
                <Thread state={state} dispatch={dispatch} onReply={openCompose} onStart={startGame} onLang={setLanguage} density={density} />
              ) : (
                <List
                  state={state} dispatch={dispatch} density={density}
                  selected={selected} setSelected={setSelected}
                  activeTab={activeTab} enabledTabs={enabledTabs}
                  setContextMenu={setContextMenu}
                />
              )}
            </div>
          </main>

          {/* Quick Settings Panel */}
          {settingsOpen && (
            <QuickSettings
              density={density} setDensity={setDensity}
              fontSize={fontSize} setFontSize={setFontSize}
              lang={state.lang}
              onClose={() => setSettingsOpen(false)}
              onSeeAllSettings={() => {
                setSettingsOpen(false);
                dispatch({ type: 'folder', folder: 'settings' });
              }}
            />
          )}

          {/* Account Panel */}
          {accountOpen && (
            <AccountPanel
              lang={state.lang} caseId={state.caseId}
              onClose={() => setAccountOpen(false)}
              onRestart={() => { dispatch({ type: 'restart' }); setAccountOpen(false); }}
            />
          )}
        </div>
      </div>

      {compose.open && !compose.minimized && (
        <Composer
          lang={state.lang} compose={compose} setCompose={setCompose}
          onSend={doSend}
          onClose={() => { sfx.click(); setCompose(c => ({ ...c, open: false })); }}
          onMinimize={() => setCompose(c => ({ ...c, minimized: true }))}
          onExpand={() => setCompose(c => ({ ...c, expanded: !c.expanded }))}
        />
      )}

      {/* Minimized compose bar */}
      {compose.open && compose.minimized && (
        <button
          type="button"
          onClick={() => setCompose(c => ({ ...c, minimized: false }))}
          className="absolute bottom-0 right-6 z-40 flex items-center gap-2 rounded-t-lg px-4 py-2 text-[13px] font-medium text-white shadow-lg"
          style={{ background: '#404347', minWidth: 220 }}
        >
          <span className="flex-1 truncate text-left">{compose.subject || (state.lang === 'tr' ? 'Yeni ileti' : 'New Message')}</span>
          <span className="text-[16px]"><Ic.expand /></span>
        </button>
      )}

      <ToastStack toasts={state.toasts} onExpire={(id) => dispatch({ type: 'expireToast', id })} />

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="gm-drop absolute z-50 rounded-lg shadow-lg border py-1 w-44"
          style={{
            top: contextMenu.y,
            left: Math.min(contextMenu.x, window.innerWidth - 180),
            background: 'var(--gm-surface)',
            borderColor: 'var(--gm-line)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontSize: 'var(--fs-13)',
          }}
          onClick={(ev) => ev.stopPropagation()}
        >
          <button type="button"
            onClick={() => {
              dispatch({ type: state.read[contextMenu.id] ? 'markUnread' : 'markRead', id: contextMenu.id });
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--gm-hover)] cursor-pointer"
            style={{ color: 'var(--gm-ink)' }}
          >
            <span className="text-[15px]">{state.read[contextMenu.id] ? <Ic.markUnread /> : <Ic.markRead />}</span>
            <span>{state.read[contextMenu.id] ? (state.lang === 'tr' ? 'Okunmadı Yap' : 'Mark Unread') : (state.lang === 'tr' ? 'Okundu Yap' : 'Mark Read')}</span>
          </button>
          <button type="button"
            onClick={() => {
              dispatch({ type: 'star', id: contextMenu.id });
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--gm-hover)] cursor-pointer"
            style={{ color: 'var(--gm-ink)' }}
          >
            <span className="text-[15px]" style={{ color: (state.starred[contextMenu.id] ?? state.db.find(x => x.id === contextMenu.id)?.starred) ? 'var(--gm-amber)' : 'inherit' }}><Ic.star /></span>
            <span>{(state.starred[contextMenu.id] ?? state.db.find(x => x.id === contextMenu.id)?.starred) ? (state.lang === 'tr' ? 'Yıldızı Kaldır' : 'Remove Star') : (state.lang === 'tr' ? 'Yıldızla' : 'Add Star')}</span>
          </button>
          <button type="button"
            onClick={() => {
              const emailObj = state.db.find(x => x.id === contextMenu.id);
              if (emailObj) openCompose(emailObj);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--gm-hover)] cursor-pointer"
            style={{ color: 'var(--gm-ink)' }}
          >
            <span className="text-[15px]"><Ic.forward /></span>
            <span>{state.lang === 'tr' ? 'Yanıtla' : 'Reply'}</span>
          </button>
          <hr className="my-1" style={{ borderColor: 'var(--gm-line)' }} />
          <button type="button"
            onClick={() => {
              dispatch({ type: 'trash', id: contextMenu.id });
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--gm-hover)] cursor-pointer"
            style={{ color: 'var(--gm-red)' }}
          >
            <span className="text-[15px]"><Ic.trash /></span>
            <span>{state.lang === 'tr' ? 'Sil (Çöp)' : 'Delete'}</span>
          </button>
        </div>
      )}

      {/* Keyboard shortcut hint */}
      <div className="absolute bottom-2 left-2 hidden items-center gap-1 text-[11px] lg:flex" style={{ color: 'var(--gm-ink-dim)' }}>
        <kbd style={{ padding: '1px 4px', borderRadius: 3, border: '1px solid var(--gm-line-2)', background: 'var(--gm-surface-2)', fontSize: 10 }}>C</kbd>
        <span>{state.lang === 'tr' ? 'yaz' : 'compose'}</span>
        <span style={{ margin: '0 4px' }}>·</span>
        <kbd style={{ padding: '1px 4px', borderRadius: 3, border: '1px solid var(--gm-line-2)', background: 'var(--gm-surface-2)', fontSize: 10 }}>/</kbd>
        <span>{state.lang === 'tr' ? 'ara' : 'search'}</span>
        <span style={{ margin: '0 4px' }}>·</span>
        <kbd style={{ padding: '1px 4px', borderRadius: 3, border: '1px solid var(--gm-line-2)', background: 'var(--gm-surface-2)', fontSize: 10 }}>R</kbd>
        <span>{state.lang === 'tr' ? 'yanıtla' : 'reply'}</span>
      </div>
    </div>
  );
}

/* ── Header ─────────────────────────────────────────────────── */
function Header({
  state, query, clock, searchRef, onQuery, onMenu, muted, onMute, onSettings, onAccount,
}: {
  state: State; query: string; clock: string;
  searchRef: React.RefObject<HTMLInputElement | null>;
  onQuery: (q: string) => void; onMenu: () => void;
  muted: boolean; onMute: () => void;
  onSettings: (e: React.MouseEvent) => void;
  onAccount: (e: React.MouseEvent) => void;
}) {
  const copy = ui(state.lang);
  return (
    <header
      className="gm-boot flex shrink-0 items-center gap-1 border-b px-2 py-1"
      style={{ borderColor: 'var(--gm-line)', background: 'var(--gm-surface)', paddingTop: 'max(0.375rem, env(safe-area-inset-top))', minHeight: 64 }}
    >
      {/* Hamburger */}
      <button type="button" onClick={onMenu} aria-label="Menu"
        className="gm-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[22px] hover:bg-[var(--gm-hover)]"
        style={{ color: 'var(--gm-ink-dim)' }}
      ><Ic.menu /></button>

      {/* Logo */}
      <div className="flex shrink-0 items-center gap-1 px-1">
        <span className="text-[22px] leading-none" aria-hidden><Ic.inbox /></span>
        <span className="hidden text-[18px] font-medium sm:inline" style={{ color: 'var(--gm-ink-dim)' }}>{copy.product}</span>
      </div>

      {/* Search bar */}
      <div className="mx-2 flex min-w-0 flex-1 items-center gap-2 rounded-full px-4 py-2.5"
        style={{ background: 'var(--gm-surface-2)', maxWidth: 680 }}
      >
        <span className="shrink-0 text-[18px]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.search /></span>
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={copy.search}
          aria-label={copy.search}
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent outline-none"
          style={{ color: 'var(--gm-ink)', fontSize: 'inherit' }}
        />
        {query && (
          <button type="button" onClick={() => onQuery('')} aria-label="Clear"
            className="gm-press shrink-0 cursor-pointer text-[18px]"
            style={{ color: 'var(--gm-ink-dim)' }}
          ><Ic.close /></button>
        )}
      </div>

      {/* Right icons */}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {/* Clock */}
        <div className="hidden items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold sm:flex gm-mono"
          style={{ background: 'var(--gm-surface-2)', color: 'var(--gm-ink-dim)' }}
        >{clock}</div>

        {/* Sound toggle */}
        <button type="button" onClick={onMute} aria-label="Sound"
          className="gm-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[11px] font-bold hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        >{muted ? 'OFF' : 'SFX'}</button>

        {/* Bell */}
        <button type="button" aria-label="Notifications"
          className="gm-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[20px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.bell /></button>

        {/* Settings gear */}
        <button type="button" onClick={onSettings} aria-label="Settings"
          className="gm-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[20px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.gear /></button>

        {/* Apps waffle */}
        <button type="button" aria-label="Google apps"
          className="gm-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[20px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.waffle /></button>

        {/* Avatar */}
        <button type="button" onClick={onAccount} aria-label="Account"
          className="gm-press ml-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[13px] font-bold text-white"
          style={{ background: 'var(--gm-blue)' }}
        >M</button>
      </div>
    </header>
  );
}

/* ── Sidebar ────────────────────────────────────────────────── */
function Sidebar({ state, mobileOpen, onClose, onFolder, onCompose, onDevCase }: {
  state: State; mobileOpen: boolean; onClose: () => void;
  onFolder: (f: Folder) => void; onCompose: () => void;
  onDevCase: (caseId: CaseId) => void;
}) {
  const folders = getFolders(state.lang).filter((f) => state.phase === 'menu' || f.key !== 'start');
  const copy = ui(state.lang);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of folders)
      m[f.key] = state.db.filter((e) => effFolder(e, state) === f.key && !state.read[e.id] && !e.hidden && !e.outgoing).length;
    return m;
  }, [state.db, state.read, state.trashed, state.lang]);

  const content = (
    <nav className="flex h-full w-[230px] shrink-0 flex-col overflow-y-auto gm-scroll pt-2 pb-4" style={{ background: 'var(--gm-bg)' }}>
      {/* Compose button */}
      {state.phase === 'play' && (
        <div className="px-3 pb-2">
          <button type="button" onClick={onCompose}
            className="gm-press inline-flex w-fit cursor-pointer items-center gap-3 rounded-2xl px-5 py-4 text-[14px] font-medium shadow-sm"
            style={{ background: 'var(--gm-surface)', border: '1px solid var(--gm-line)' }}
            aria-label={copy.compose}
          >
            <span className="text-[20px]" style={{ color: 'var(--gm-red)' }}><Ic.plus /></span>
            <span>{copy.compose}</span>
          </button>
        </div>
      )}

      {/* Folders */}
      {folders.map((f) => {
        const active = state.folder === f.key;
        const Icon = Ic[f.icon as IconKey];
        const c = counts[f.key] ?? 0;
        return (
          <button key={f.key} type="button" onClick={() => onFolder(f.key)} aria-current={active}
            className={cn('gm-press flex items-center gap-3 rounded-r-full py-1.5 pl-6 pr-3 text-left text-[14px] hover:bg-[var(--gm-hover)]', active && 'font-bold')}
            style={{ background: active ? 'var(--gm-sel)' : 'transparent', color: active ? 'var(--gm-red)' : 'var(--gm-ink)' }}
          >
            <span className="text-[18px]"><Icon /></span>
            <span className="flex-1 truncate">{f.label}</span>
            {c > 0 && <span className="gm-mono text-[12px] font-bold">{c}</span>}
          </button>
        );
      })}

      {/* Dev tools section */}
      <div className="mt-2 border-t pt-2" style={{ borderColor: 'var(--gm-line)' }}>
        <div className="flex items-center gap-3 py-1 pl-6 pr-3 text-left text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--gm-ink-dim)' }}>
          <span className="text-[16px]"><Ic.gear /></span>
          <span>Dev Tools</span>
        </div>
        <button type="button" onClick={() => onDevCase('ash')}
          className="gm-press flex w-full items-center gap-3 rounded-r-full py-1.5 pl-6 pr-3 text-left text-[13px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink)' }}
        ><span className="text-[17px]"><Ic.shield /></span><span className="flex-1 truncate">Kül Apartmanı</span></button>
        <button type="button" onClick={() => onDevCase('nocturne')}
          className="gm-press flex w-full items-center gap-3 rounded-r-full py-1.5 pl-6 pr-3 text-left text-[13px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink)' }}
        ><span className="text-[17px]"><Ic.search /></span><span className="flex-1 truncate">Nocturne Atlası</span></button>
      </div>
    </nav>
  );

  return (
    <>
      <div className="hidden lg:block">{content}</div>
      {mobileOpen && (
        <div className="absolute inset-0 z-30 lg:hidden" onClick={onClose} style={{ background: 'rgba(0,0,0,0.35)' }}>
          <div className="gm-slide h-full" onClick={(e) => e.stopPropagation()} style={{ width: 230 }}>
            {content}
          </div>
        </div>
      )}
    </>
  );
}

/* ── Tabs ───────────────────────────────────────────────────── */
function getEmailCategory(e: EmailDef, enabledTabs: { social: boolean; promotions: boolean }): 'primary' | 'social' | 'promotions' {
  if (e.fromEmail.includes('spotify.com')) return enabledTabs.social ? 'social' : 'primary';
  if (e.fromEmail.includes('getir.com') || e.fromEmail.includes('ik@nebula.city') || e.fromEmail.includes('hr@nebula.city')) {
    return enabledTabs.promotions ? 'promotions' : 'primary';
  }
  return 'primary';
}

function Tabs({
  state, activeTab, setActiveTab, enabledTabs
}: {
  state: State;
  activeTab: 'primary' | 'social' | 'promotions';
  setActiveTab: (t: 'primary' | 'social' | 'promotions') => void;
  enabledTabs: { social: boolean; promotions: boolean };
}) {
  const copy = ui(state.lang);
  if (state.query.trim()) {
    return (
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2 text-[12px]"
        style={{ borderColor: 'var(--gm-line)', color: 'var(--gm-ink-dim)' }}
      >
        <span className="gm-mono">{copy.search}:</span>
        <span className="gm-pill px-2 py-0.5 text-[12px]" style={{ background: 'var(--gm-surface-2)' }}>{state.query}</span>
      </div>
    );
  }

  const tabsList = [
    { key: 'primary', label: copy.primary },
    ...(enabledTabs.social ? [{ key: 'social', label: copy.social }] : []),
    ...(enabledTabs.promotions ? [{ key: 'promotions', label: copy.promotions }] : []),
  ] as const;

  return (
    <div className="flex shrink-0 items-stretch border-b px-1 text-[13px]" style={{ borderColor: 'var(--gm-line)' }}>
      {tabsList.map((t) => {
        const active = activeTab === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className="flex items-center gap-1.5 px-4 py-2.5 cursor-pointer font-medium border-b-2"
            style={{
              color: active ? 'var(--gm-red)' : 'var(--gm-ink-dim)',
              borderColor: active ? 'var(--gm-red)' : 'transparent',
            }}
          >
            {t.label}
          </button>
        );
      })}
      {state.pendingNpc && (
        <div className="ml-auto flex items-center gap-1.5 px-3 py-2.5 text-[12px] gm-flash" style={{ color: 'var(--gm-ink-dim)' }}>
          {CONTACTS[state.pendingNpc].name + ' ' + copy.typing + '...'}
        </div>
      )}
    </div>
  );
}

/* ── Email list ─────────────────────────────────────────────── */
function effFolder(e: EmailDef, state: State): Folder {
  return state.trashed[e.id] ? 'trash' : e.folder;
}

function List({
  state, dispatch, density, selected, setSelected, activeTab, enabledTabs, setContextMenu
}: {
  state: State; dispatch: React.Dispatch<any>;
  density: Density;
  selected: Record<string, boolean>;
  setSelected: (s: Record<string, boolean>) => void;
  activeTab: 'primary' | 'social' | 'promotions';
  enabledTabs: { social: boolean; promotions: boolean };
  setContextMenu: (m: { x: number; y: number; id: string } | null) => void;
}) {
  const copy = ui(state.lang);
  const q = state.query.trim().toLowerCase();
  const searching = q.length > 0;
  const [hoverId, setHoverId] = useState<string | null>(null);

  const list = useMemo(() => state.db.filter((e) => {
    if (searching) return searchIndex(e).includes(q);
    if (e.hidden) return false;
    if (state.folder === 'starred') return state.starred[e.id] || (e.starred && !state.trashed[e.id]);
    const currentFolder = effFolder(e, state);
    if (currentFolder !== state.folder) return false;
    
    // Categorize and filter if folder is inbox
    if (state.folder === 'inbox') {
      const cat = getEmailCategory(e, enabledTabs);
      return cat === activeTab;
    }
    return true;
  }), [state.db, state.folder, state.query, state.read, state.starred, state.trashed, activeTab, enabledTabs]);

  const pyClass = density === 'comfortable' ? 'py-3' : density === 'cozy' ? 'py-2' : 'py-1';

  const listIds = list.map(e => e.id);
  const selectedList = listIds.filter(id => selected[id]);
  const allSelected = listIds.length > 0 && selectedList.length === listIds.length;
  const hasSelection = selectedList.length > 0;

  const toggleSelectAll = () => {
    if (allSelected) {
      const nextSelected = { ...selected };
      listIds.forEach(id => { delete nextSelected[id]; });
      setSelected(nextSelected);
    } else {
      const nextSelected = { ...selected };
      listIds.forEach(id => { nextSelected[id] = true; });
      setSelected(nextSelected);
    }
  };

  const bulkDelete = () => {
    dispatch({ type: 'bulkTrash', ids: selectedList });
    setSelected({});
  };

  const bulkRead = () => {
    dispatch({ type: 'bulkMarkRead', ids: selectedList, read: true });
    setSelected({});
  };

  const bulkUnread = () => {
    dispatch({ type: 'bulkMarkRead', ids: selectedList, read: false });
    setSelected({});
  };

  const bulkStarToggle = () => {
    dispatch({ type: 'bulkStar', ids: selectedList, star: true });
    setSelected({});
  };

  const handleRefresh = () => {
    sfx.click();
    dispatch({ type: 'toast', text: state.lang === 'tr' ? 'Son postalar kontrol edildi' : 'Checked for new mail' });
  };

  const tr = state.lang === 'tr';

  return (
    <div className="absolute inset-0 flex flex-col">
      {/* List Toolbar */}
      <div className="flex shrink-0 items-center justify-between border-b px-2 py-1.5" style={{ borderColor: 'var(--gm-line)', minHeight: 46, background: 'var(--gm-surface)' }}>
        <div className="flex items-center gap-2">
          {/* Main selection checkbox button */}
          <button
            type="button"
            onClick={toggleSelectAll}
            className="gm-press flex size-5 cursor-pointer items-center justify-center rounded border hover:bg-[var(--gm-hover)]"
            style={{ borderColor: 'var(--gm-line-2)', background: allSelected ? 'var(--gm-blue)' : 'transparent', color: '#fff' }}
          >
            <span className="text-[12px]">{allSelected ? <Ic.check /> : ''}</span>
          </button>

          {/* Action buttons (only when selection is not empty) */}
          {hasSelection ? (
            <div className="flex items-center gap-0.5">
              <button type="button" onClick={bulkDelete} title={tr ? 'Çöpe Taşı' : 'Delete'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)]"
                style={{ color: 'var(--gm-ink-dim)' }}
              ><Ic.trash /></button>
              <button type="button" onClick={bulkRead} title={tr ? 'Okundu İşaretle' : 'Mark as Read'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)]"
                style={{ color: 'var(--gm-ink-dim)' }}
              ><Ic.markRead /></button>
              <button type="button" onClick={bulkUnread} title={tr ? 'Okunmadı İşaretle' : 'Mark as Unread'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)]"
                style={{ color: 'var(--gm-ink-dim)' }}
              ><Ic.markUnread /></button>
              <button type="button" onClick={bulkStarToggle} title={tr ? 'Yıldızla' : 'Star'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)]"
                style={{ color: 'var(--gm-ink-dim)' }}
              ><Ic.star /></button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5">
              {/* Refresh Button */}
              <button type="button" onClick={handleRefresh} title={tr ? 'Yenile' : 'Refresh'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)] text-[16px]"
                style={{ color: 'var(--gm-ink-dim)' }}
              >
                &#8635;
              </button>
              <button type="button" title={tr ? 'Diğer' : 'More'}
                className="gm-press flex size-8 cursor-pointer items-center justify-center rounded hover:bg-[var(--gm-hover)]"
                style={{ color: 'var(--gm-ink-dim)' }}
              ><Ic.more /></button>
            </div>
          )}
        </div>

        {/* Right side pagination display */}
        <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--gm-ink-dim)', fontFamily: 'var(--font-mono)' }}>
          <span>{list.length > 0 ? `1-${list.length} / ${list.length}` : `0-0 / 0`}</span>
          <div className="flex items-center">
            <button type="button" disabled className="px-1.5 py-1 opacity-50" style={{ cursor: 'not-allowed' }}>&lt;</button>
            <button type="button" disabled className="px-1.5 py-1 opacity-50" style={{ cursor: 'not-allowed' }}>&gt;</button>
          </div>
        </div>
      </div>

      {/* List Container */}
      <div className="flex-1 min-h-0 overflow-y-auto gm-scroll">
        {/* Result count */}
        {searching && (
          <div className="border-b px-4 py-1.5 text-[12px]" style={{ borderColor: 'var(--gm-line)', color: 'var(--gm-ink-dim)' }}>
            {list.length + ' ' + copy.results}
          </div>
        )}

        {/* Empty state */}
        {list.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="text-[40px]" style={{ color: 'var(--gm-line-2)' }}><Ic.inbox /></span>
            <span className="text-[13px]" style={{ color: 'var(--gm-ink-dim)' }}>{searching ? copy.noResults : copy.empty}</span>
          </div>
        )}

        {/* Email rows */}
        {list.map((e) => {
          const unread = !state.read[e.id];
          const star = state.starred[e.id] ?? e.starred;
          const isHover = hoverId === e.id;
          const isSel = selected[e.id];

          return (
            <div key={e.id}
              className={cn('group relative flex w-full items-center gap-2 border-b px-2 sm:px-3', pyClass)}
              style={{
                borderColor: 'var(--gm-line)',
                background: isSel ? '#e8f0fe' : unread ? 'var(--gm-unread)' : 'var(--gm-read)',
                cursor: 'pointer',
              }}
              onMouseEnter={() => setHoverId(e.id)}
              onMouseLeave={() => setHoverId(null)}
              onClick={() => { sfx.open(); dispatch({ type: 'open', id: e.id }); }}
              onContextMenu={(ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                setContextMenu({ x: ev.clientX, y: ev.clientY, id: e.id });
              }}
            >
              {/* Checkbox (visible on hover/select) */}
              <div
                className="shrink-0 flex items-center justify-center"
                style={{ width: 20, height: 20 }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelected({ ...selected, [e.id]: !selected[e.id] });
                }}
              >
                {(isHover || isSel) && (
                  <span
                    className="flex items-center justify-center rounded border text-[10px]"
                    style={{
                      width: 14, height: 14,
                      background: isSel ? 'var(--gm-blue)' : 'transparent',
                      borderColor: isSel ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                      color: '#fff',
                    }}
                  >{isSel ? <Ic.check /> : ''}</span>
                )}
              </div>

              {/* Star */}
              <span
                role="button" tabIndex={-1}
                onClick={(ev) => { ev.stopPropagation(); sfx.click(); dispatch({ type: 'star', id: e.id }); }}
                aria-label="Star"
                className="hidden shrink-0 cursor-pointer text-[18px] sm:block"
                style={{ color: star ? 'var(--gm-amber)' : (isHover ? 'var(--gm-line-2)' : 'transparent') }}
              ><Ic.star /></span>

              {/* Content */}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center justify-between gap-2">
                  <span className={cn('truncate text-[13px]', unread && 'font-bold')}>
                    {e.outgoing ? copy.to + ': ' + e.to : e.from}
                  </span>
                  <span className="gm-mono shrink-0 text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>
                    {e.attachment && <span className="mr-1 inline-block align-middle"><Ic.clip /></span>}
                    {e.time}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <span className={cn('truncate text-[13px]', unread && 'font-semibold')}>{e.subject}</span>
                  <span className="truncate text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>- {e.preview}</span>
                </span>
              </span>

              {/* Row actions on hover */}
              {isHover && (
                <div className="absolute right-2 flex shrink-0 items-center gap-0.5" style={{ background: unread ? 'var(--gm-unread)' : 'var(--gm-read)', padding: '0 4px' }} onClick={e2 => e2.stopPropagation()}>
                  <button type="button" title={state.lang === 'tr' ? 'Çöp Kutusu' : 'Trash'}
                    className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[16px] hover:bg-[var(--gm-hover)]"
                    style={{ color: 'var(--gm-ink-dim)' }}
                    onClick={() => { sfx.trash(); dispatch({ type: 'trash', id: e.id }); }}
                  ><Ic.trash /></button>
                  <button type="button" title={state.read[e.id] ? (state.lang === 'tr' ? 'Okunmadı işaretle' : 'Mark unread') : (state.lang === 'tr' ? 'Okundu işaretle' : 'Mark read')}
                    className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[16px] hover:bg-[var(--gm-hover)]"
                    style={{ color: 'var(--gm-ink-dim)' }}
                    onClick={() => dispatch({ type: state.read[e.id] ? 'markUnread' : 'markRead', id: e.id })}
                  >{state.read[e.id] ? <Ic.markUnread /> : <Ic.markRead />}</button>
                  <button type="button" title={state.lang === 'tr' ? 'Etiket' : 'Label'}
                    className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[16px] hover:bg-[var(--gm-hover)]"
                    style={{ color: 'var(--gm-ink-dim)' }}
                  ><Ic.label /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Thread / Email detail view ─────────────────────────────── */
function Thread({ state, dispatch, onReply, onStart, onLang, density }: {
  state: State; dispatch: React.Dispatch<any>; onReply: (e: EmailDef | null) => void;
  onStart: (caseId?: CaseId) => void; onLang: (lang: Lang) => void;
  density: Density;
}) {
  const e = state.db.find((x) => x.id === state.openId);
  const copy = ui(state.lang);
  if (!e) return null;
  const q = state.query.trim().toLowerCase();
  const canConverse = state.phase === 'play' && !!e.npc && !e.outgoing;

  return (
    <div className="gm-slide absolute inset-0 flex flex-col" style={{ background: 'var(--gm-surface)' }}>
      {/* Thread toolbar */}
      <div className="flex shrink-0 items-center gap-1 border-b px-1.5 py-2 sm:px-3" style={{ borderColor: 'var(--gm-line)' }}>
        <button type="button" onClick={() => { sfx.click(); dispatch({ type: 'back' }); }} aria-label="Back"
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[20px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.back /></button>
        <button type="button" onClick={() => { sfx.trash(); dispatch({ type: 'trash', id: e.id }); }} aria-label="Trash"
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.trash /></button>
        <button type="button" onClick={() => { sfx.click(); dispatch({ type: 'star', id: e.id }); }} aria-label="Star"
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
          style={{ color: (state.starred[e.id] ?? e.starred) ? 'var(--gm-amber)' : 'var(--gm-ink-dim)' }}
        ><Ic.star /></button>
        <button type="button"
          onClick={() => dispatch({ type: state.read[e.id] ? 'markUnread' : 'markRead', id: e.id })}
          title={state.read[e.id] ? (state.lang === 'tr' ? 'Okunmadı işaretle' : 'Mark unread') : (state.lang === 'tr' ? 'Okundu işaretle' : 'Mark read')}
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        >{state.read[e.id] ? <Ic.markUnread /> : <Ic.markRead />}</button>
        <button type="button" aria-label="Print"
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.print /></button>
        <button type="button" aria-label="More"
          className="gm-press flex size-9 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink-dim)' }}
        ><Ic.more /></button>
        <span className="ml-1 min-w-0 flex-1 truncate text-[15px] font-medium">{e.subject}</span>
      </div>

      {/* Email body */}
      <div className="min-h-0 flex-1 overflow-y-auto gm-scroll px-4 py-4 sm:px-6">
        {/* Sender row */}
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full text-[16px] font-bold text-white"
            style={{ background: avatar(e.from) }} aria-hidden
          >{e.from.charAt(0).toUpperCase()}</span>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[14px] font-bold">{e.from}</span>
              <div className="flex shrink-0 items-center gap-1">
                <span className="gm-mono text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>{e.time}</span>
                <button type="button" onClick={() => onReply(e)} title={copy.reply}
                  className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[16px] hover:bg-[var(--gm-hover)]"
                  style={{ color: 'var(--gm-ink-dim)' }}
                ><Ic.forward /></button>
                <button type="button" aria-label="More"
                  className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[16px] hover:bg-[var(--gm-hover)]"
                  style={{ color: 'var(--gm-ink-dim)' }}
                ><Ic.more /></button>
              </div>
            </div>
            <span className="truncate text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>{'<' + e.fromEmail + '>'}</span>
            <span className="text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>
              {e.outgoing ? copy.to + ': ' + e.to : copy.toMe}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="mt-4 whitespace-pre-wrap leading-relaxed" style={{ fontSize: 'inherit' }}>
          {q ? highlight(e.body, q) : e.body}
        </div>

        {/* Menu actions (Start / Language) */}
        <MenuActions email={e} lang={state.lang} onStart={onStart} onLang={onLang} />

        {/* Attachment */}
        <AttachmentPreview email={e} lang={state.lang} />
      </div>

      {/* Reply / Forward bar */}
      {(canConverse || state.phase === 'play') && (
        <div className="shrink-0 border-t px-4 py-3 sm:px-6" style={{ borderColor: 'var(--gm-line)', background: 'var(--gm-surface)' }}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onReply(e)}
              className="gm-press gm-pill flex-1 cursor-pointer border px-4 py-2.5 text-[13px] font-medium"
              style={{ borderColor: 'var(--gm-line-2)', color: canConverse ? 'var(--gm-blue)' : 'var(--gm-ink-dim)' }}
            >{copy.reply}</button>
            <button type="button" onClick={() => onReply(e)}
              className="gm-press gm-pill flex-1 cursor-pointer border px-4 py-2.5 text-[13px] font-medium"
              style={{ borderColor: 'var(--gm-line-2)', color: 'var(--gm-ink-dim)' }}
            >{copy.forward}</button>
          </div>
          {canConverse && (
            <p className="mt-1.5 text-center text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>{copy.liveHint}</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Menu actions (Start / Language buttons inside mails) ───── */
function MenuActions({ email, lang, onStart, onLang }: {
  email: EmailDef; lang: Lang; onStart: (caseId?: CaseId) => void; onLang: (lang: Lang) => void;
}) {
  const copy = ui(lang);
  if (!email.menuAction) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {email.menuAction === 'start' && (
        <button type="button" onClick={() => onStart(email.caseId)}
          className="gm-mail-action gm-press cursor-pointer px-4 py-2 text-[13px] font-medium"
        >{copy.start}</button>
      )}
      {email.menuAction === 'language' && (
        <>
          <button type="button" onClick={() => onLang('tr')}
            className="gm-mail-action gm-press cursor-pointer px-4 py-2 text-[13px] font-medium"
          >{copy.chooseTr}</button>
          <button type="button" onClick={() => onLang('en')}
            className="gm-mail-action gm-press cursor-pointer px-4 py-2 text-[13px] font-medium"
          >{copy.chooseEn}</button>
        </>
      )}
    </div>
  );
}

/* ── Attachment preview ─────────────────────────────────────── */
function AttachmentPreview({ email, lang }: { email: EmailDef; lang: Lang }) {
  const copy = ui(lang);
  if (!email.attachment && !email.evidence) return null;
  return (
    <div className="mt-4 inline-flex max-w-full items-center gap-3 rounded border px-3 py-2 text-[12px]"
      style={{ borderColor: 'var(--gm-line)', background: 'var(--gm-surface-2)' }}
    >
      <span className="text-[18px]"><Ic.clip /></span>
      <span className="min-w-0">
        <span className="block truncate gm-mono">{email.attachment ?? email.evidence?.title}</span>
        <span className="block truncate" style={{ color: 'var(--gm-ink-dim)' }}>
          {email.evidence?.caption ?? copy.attachmentIndexed}
        </span>
      </span>
    </div>
  );
}

/* ── Compose window ─────────────────────────────────────────── */
function Composer({ lang, compose, setCompose, onSend, onClose, onMinimize, onExpand }: {
  lang: Lang; compose: ComposeState; setCompose: (c: ComposeState) => void;
  onSend: () => void; onClose: () => void; onMinimize: () => void; onExpand: () => void;
}) {
  const copy = ui(lang);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { bodyRef.current?.focus(); }, []);

  const width = compose.expanded ? '90vw' : 460;
  const maxHeight = compose.expanded ? '90dvh' : '80dvh';

  return (
    <div
      className="absolute z-40 mx-auto"
      style={{
        bottom: 0, right: compose.expanded ? '5vw' : 12,
        left: compose.expanded ? '5vw' : 'auto',
        width, maxWidth: compose.expanded ? undefined : 460,
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div className="gm-drop flex flex-col overflow-hidden rounded-t-lg border"
        style={{ boxShadow: '0 -4px 24px rgba(0,0,0,0.22)', background: 'var(--gm-surface)', borderColor: 'var(--gm-line)', maxHeight }}
      >
        {/* Compose header */}
        <div className="flex items-center justify-between px-3 py-2" style={{ background: '#404347', color: '#fff' }}>
          <span className="text-[13px] font-medium">{compose.replyTo ? copy.reply : copy.compose}</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onMinimize} aria-label="Minimize"
              className="gm-press flex size-7 cursor-pointer items-center justify-center rounded text-[18px] hover:bg-white/10"
            ><Ic.minimize /></button>
            <button type="button" onClick={onExpand} aria-label="Expand"
              className="gm-press flex size-7 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-white/10"
            ><Ic.expand /></button>
            <button type="button" onClick={onClose} aria-label="Close"
              className="gm-press flex size-7 cursor-pointer items-center justify-center rounded text-[18px] hover:bg-white/10"
            ><Ic.close /></button>
          </div>
        </div>

        {/* Fields */}
        <div className="flex flex-col overflow-hidden">
          {/* To */}
          <div className="flex items-center border-b" style={{ borderColor: 'var(--gm-line)' }}>
            <span className="shrink-0 px-3 py-2 text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>{copy.recipient}</span>
            <input
              value={compose.to} onChange={(e) => setCompose({ ...compose, to: e.target.value })}
              aria-label={copy.recipient} spellCheck={false}
              disabled={!!compose.replyTo}
              className="min-w-0 flex-1 bg-transparent py-2 text-[13px] outline-none disabled:opacity-70"
              style={{ color: 'var(--gm-ink)' }}
            />
            <div className="flex shrink-0 items-center gap-1 px-2">
              {!compose.showCc && (
                <button type="button" onClick={() => setCompose({ ...compose, showCc: true })}
                  className="cursor-pointer text-[12px] hover:underline" style={{ color: 'var(--gm-ink-dim)' }}
                >CC</button>
              )}
              {!compose.showBcc && (
                <button type="button" onClick={() => setCompose({ ...compose, showBcc: true })}
                  className="cursor-pointer text-[12px] hover:underline" style={{ color: 'var(--gm-ink-dim)' }}
                >BCC</button>
              )}
            </div>
          </div>

          {/* CC */}
          {compose.showCc && (
            <div className="flex items-center border-b" style={{ borderColor: 'var(--gm-line)' }}>
              <span className="shrink-0 px-3 py-2 text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>CC</span>
              <input
                value={compose.cc} onChange={(e) => setCompose({ ...compose, cc: e.target.value })}
                aria-label="CC" spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-2 text-[13px] outline-none"
                style={{ color: 'var(--gm-ink)' }}
              />
            </div>
          )}

          {/* BCC */}
          {compose.showBcc && (
            <div className="flex items-center border-b" style={{ borderColor: 'var(--gm-line)' }}>
              <span className="shrink-0 px-3 py-2 text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>BCC</span>
              <input
                value={compose.bcc} onChange={(e) => setCompose({ ...compose, bcc: e.target.value })}
                aria-label="BCC" spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-2 text-[13px] outline-none"
                style={{ color: 'var(--gm-ink)' }}
              />
            </div>
          )}

          {/* Subject */}
          <input
            value={compose.subject} onChange={(e) => setCompose({ ...compose, subject: e.target.value })}
            placeholder={copy.subject} aria-label={copy.subject} spellCheck={false}
            className="border-b px-3 py-2 text-[13px] outline-none"
            style={{ borderColor: 'var(--gm-line)', background: 'transparent', color: 'var(--gm-ink)' }}
          />

          {/* Body */}
          <textarea
            ref={bodyRef}
            value={compose.body}
            onChange={(e) => { setCompose({ ...compose, body: e.target.value }); sfx.key(); }}
            placeholder={copy.write} aria-label={copy.message}
            rows={compose.expanded ? 16 : 7}
            className="resize-none px-3 py-2 text-[13px] outline-none gm-scroll"
            style={{ minHeight: compose.expanded ? 320 : 140, background: 'transparent', color: 'var(--gm-ink)' }}
            onKeyDown={(e) => { if (e.ctrlKey && e.key === 'Enter') onSend(); if (e.key === 'Escape') onClose(); }}
          />
        </div>

        {/* Formatting toolbar */}
        <div className="flex items-center gap-0.5 border-t px-2 py-1" style={{ borderColor: 'var(--gm-line)' }}>
          <button type="button" aria-label="Bold" className="gm-press flex size-8 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-[var(--gm-hover)]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.bold /></button>
          <button type="button" aria-label="Italic" className="gm-press flex size-8 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-[var(--gm-hover)]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.italic /></button>
          <button type="button" aria-label="Link" className="gm-press flex size-8 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-[var(--gm-hover)]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.link /></button>
          <button type="button" aria-label="Attach image" className="gm-press flex size-8 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-[var(--gm-hover)]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.image /></button>
          <button type="button" aria-label="Attach file" className="gm-press flex size-8 cursor-pointer items-center justify-center rounded text-[16px] hover:bg-[var(--gm-hover)]" style={{ color: 'var(--gm-ink-dim)' }}><Ic.clip /></button>
        </div>

        {/* Send bar */}
        <div className="flex items-center justify-between gap-2 border-t px-3 py-2" style={{ borderColor: 'var(--gm-line)' }}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onSend}
              className="gm-press cursor-pointer rounded-full px-6 py-2 text-[13px] font-bold text-white"
              style={{ background: 'var(--gm-blue)' }}
            >{copy.send}</button>
            <span className="text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>Ctrl+Enter</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Discard"
            className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
            style={{ color: 'var(--gm-ink-dim)' }}
          ><Ic.trash /></button>
        </div>
      </div>
    </div>
  );
}

/* ── Quick Settings Panel ───────────────────────────────────── */
function QuickSettings({
  density, setDensity, fontSize, setFontSize, lang, onClose, onSeeAllSettings
}: {
  density: Density; setDensity: (d: Density) => void;
  fontSize: FontSize; setFontSize: (s: FontSize) => void;
  lang: Lang; onClose: () => void;
  onSeeAllSettings: () => void;
}) {
  const tr = lang === 'tr';
  return (
    <div
      className="gm-drop absolute right-0 top-0 z-40 overflow-y-auto gm-scroll"
      style={{ width: 320, height: '100%', background: 'var(--gm-surface)', borderLeft: '1px solid var(--gm-line)', boxShadow: '-4px 0 16px rgba(0,0,0,0.08)' }}
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex flex-col border-b px-4 py-3 gap-2" style={{ borderColor: 'var(--gm-line)' }}>
        <div className="flex items-center justify-between">
          <span className="text-[16px] font-medium">{tr ? 'Hızlı Ayarlar' : 'Quick Settings'}</span>
          <button type="button" onClick={onClose}
            className="gm-press flex size-8 cursor-pointer items-center justify-center rounded-full text-[18px] hover:bg-[var(--gm-hover)]"
            style={{ color: 'var(--gm-ink-dim)' }}
          ><Ic.close /></button>
        </div>
        <button
          type="button"
          onClick={onSeeAllSettings}
          className="w-full text-center py-1.5 text-[12px] font-bold border rounded-full hover:bg-[var(--gm-hover)] cursor-pointer"
          style={{ borderColor: 'var(--gm-line-2)', color: 'var(--gm-blue)' }}
        >
          {tr ? 'Tüm ayarları görüntüleyin' : 'See all settings'}
        </button>
      </div>

      <div className="px-4 py-3">
        {/* Display density */}
        <div className="mb-5">
          <p className="mb-2 text-[13px] font-bold" style={{ color: 'var(--gm-ink)' }}>
            {tr ? 'Görüntüleme yoğunluğu' : 'Display density'}
          </p>
          {(['comfortable', 'cozy', 'compact'] as Density[]).map((d) => (
            <label key={d} className="flex cursor-pointer items-center gap-3 py-2">
              <div
                className="flex size-5 items-center justify-center rounded-full border-2"
                style={{ borderColor: density === d ? 'var(--gm-blue)' : 'var(--gm-line-2)' }}
              >
                {density === d && <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--gm-blue)' }} />}
              </div>
              <span className="text-[13px]" style={{ color: 'var(--gm-ink)' }}>
                {d === 'comfortable' ? (tr ? 'Rahat' : 'Comfortable')
                  : d === 'cozy' ? (tr ? 'Orta' : 'Cozy')
                  : (tr ? 'Sıkışık' : 'Compact')}
              </span>
              <input type="radio" name="density" value={d} checked={density === d}
                onChange={() => setDensity(d)} className="sr-only" />
            </label>
          ))}
        </div>

        {/* Font size */}
        <div className="mb-5">
          <p className="mb-2 text-[13px] font-bold" style={{ color: 'var(--gm-ink)' }}>
            {tr ? 'Metin boyutu' : 'Text size'}
          </p>

          {/* Visual size slider row */}
          <div className="flex items-end gap-2 py-2">
            {(['small', 'medium', 'large', 'huge'] as FontSize[]).map((s, i) => {
              const sizes = [12, 14, 16, 18];
              const labels = tr
                ? ['Küçük', 'Orta', 'Büyük', 'Çok Büyük']
                : ['Small', 'Medium', 'Large', 'Huge'];
              return (
                <button key={s} type="button" onClick={() => setFontSize(s)}
                  className="gm-press flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-center"
                  style={{ background: fontSize === s ? '#e8f0fe' : 'var(--gm-surface-2)', border: fontSize === s ? '2px solid var(--gm-blue)' : '2px solid transparent' }}
                >
                  <span style={{ fontSize: sizes[i], fontWeight: 600, color: fontSize === s ? 'var(--gm-blue)' : 'var(--gm-ink)', lineHeight: 1 }}>A</span>
                  <span style={{ fontSize: 10, color: 'var(--gm-ink-dim)' }}>{labels[i]}</span>
                </button>
              );
            })}
          </div>

          {/* Preview */}
          <div className="mt-2 rounded border p-3" style={{ borderColor: 'var(--gm-line)', background: 'var(--gm-surface-2)' }}>
            <p className="text-[13px] font-bold" style={{ color: 'var(--gm-ink-dim)', marginBottom: 4 }}>{tr ? 'Önizleme' : 'Preview'}</p>
            <p style={{ fontSize: fontSizeMap[fontSize], color: 'var(--gm-ink)', lineHeight: 1.6 }}>
              {tr ? 'Kuzguncuk iskelesinden bir mail geldi.' : 'A mail arrived from the Kuzguncuk pier.'}
            </p>
          </div>
        </div>

        {/* Language */}
        <div className="mb-5">
          <p className="mb-2 text-[13px] font-bold" style={{ color: 'var(--gm-ink)' }}>
            {tr ? 'Dil' : 'Language'}
          </p>
          <p className="text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>
            {tr ? 'Dili ayarlar sayfasından değiştirebilirsin.' : 'Change language from the full settings page.'}
          </p>
        </div>

        <div style={{ borderTop: '1px solid var(--gm-line)', paddingTop: 16 }}>
          <p className="text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>
            {tr ? 'Klavye kısayolları: C (yaz) · / (ara) · R (yanıtla) · Esc (kapat)' : 'Keyboard: C (compose) · / (search) · R (reply) · Esc (close)'}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── Full Settings Panel ────────────────────────────────────── */
function FullSettings({
  density, setDensity, fontSize, setFontSize, lang, setLanguage, muted, onMute, enabledTabs, setEnabledTabs, themeOverride, setThemeOverride, onRestart
}: {
  density: Density; setDensity: (d: Density) => void;
  fontSize: FontSize; setFontSize: (s: FontSize) => void;
  lang: Lang; setLanguage: (l: Lang) => void;
  muted: boolean; onMute: () => void;
  enabledTabs: { social: boolean; promotions: boolean };
  setEnabledTabs: (e: { social: boolean; promotions: boolean }) => void;
  themeOverride: 'light' | 'dark' | null;
  setThemeOverride: (t: 'light' | 'dark' | null) => void;
  onRestart: () => void;
}) {
  const [activeSubTab, setActiveSubTab] = useState<'general' | 'inbox' | 'theme' | 'reset'>('general');
  const tr = lang === 'tr';

  const subTabs = [
    { key: 'general', label: tr ? 'Genel' : 'General' },
    { key: 'inbox', label: tr ? 'Gelen Kutusu' : 'Inbox' },
    { key: 'theme', label: tr ? 'Temalar' : 'Themes' },
    { key: 'reset', label: tr ? 'Sıfırla' : 'Reset' },
  ] as const;

  return (
    <div className="flex h-full flex-col overflow-y-auto gm-scroll p-6" style={{ background: 'var(--gm-surface)' }}>
      {/* Title */}
      <h2 className="text-[20px] font-medium mb-4" style={{ color: 'var(--gm-ink)' }}>
        {tr ? 'Ayarlar' : 'Settings'}
      </h2>

      {/* Sub Tabs */}
      <div className="flex border-b mb-6" style={{ borderColor: 'var(--gm-line)' }}>
        {subTabs.map((t) => {
          const active = activeSubTab === t.key;
          return (
            <button key={t.key} type="button" onClick={() => setActiveSubTab(t.key)}
              className="px-4 py-2 text-[13px] font-medium cursor-pointer border-b-2"
              style={{
                color: active ? 'var(--gm-blue)' : 'var(--gm-ink-dim)',
                borderColor: active ? 'var(--gm-blue)' : 'transparent',
                marginBottom: -1,
              }}
            >{t.label}</button>
          );
        })}
      </div>

      {/* Sub Tab Content */}
      <div className="flex-1 text-[13px]" style={{ color: 'var(--gm-ink)' }}>
        {activeSubTab === 'general' && (
          <div className="flex flex-col gap-6 max-w-xl">
            {/* Language */}
            <div className="flex items-start gap-8 border-b pb-4" style={{ borderColor: 'var(--gm-line)' }}>
              <span className="w-32 shrink-0 font-bold">{tr ? 'Dil' : 'Language'}</span>
              <div className="flex gap-4">
                <button type="button" onClick={() => setLanguage('tr')}
                  className="px-4 py-1.5 border rounded cursor-pointer transition-colors"
                  style={{
                    background: lang === 'tr' ? 'var(--gm-surface-2)' : 'transparent',
                    borderColor: lang === 'tr' ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                    fontWeight: lang === 'tr' ? 'bold' : 'normal'
                  }}
                >Türkçe</button>
                <button type="button" onClick={() => setLanguage('en')}
                  className="px-4 py-1.5 border rounded cursor-pointer transition-colors"
                  style={{
                    background: lang === 'en' ? 'var(--gm-surface-2)' : 'transparent',
                    borderColor: lang === 'en' ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                    fontWeight: lang === 'en' ? 'bold' : 'normal'
                  }}
                >English</button>
              </div>
            </div>

            {/* Display Density */}
            <div className="flex items-start gap-8 border-b pb-4" style={{ borderColor: 'var(--gm-line)' }}>
              <span className="w-32 shrink-0 font-bold">{tr ? 'Görüntü Yoğunluğu' : 'Display Density'}</span>
              <div className="flex flex-col gap-2">
                {(['comfortable', 'cozy', 'compact'] as Density[]).map((d) => (
                  <label key={d} className="flex cursor-pointer items-center gap-3">
                    <input type="radio" name="full-density" value={d} checked={density === d}
                      onChange={() => setDensity(d)} className="cursor-pointer" />
                    <span>
                      {d === 'comfortable' ? (tr ? 'Rahat' : 'Comfortable')
                        : d === 'cozy' ? (tr ? 'Orta' : 'Cozy')
                        : (tr ? 'Sıkışık' : 'Compact')}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Text Size */}
            <div className="flex items-start gap-8 border-b pb-4" style={{ borderColor: 'var(--gm-line)' }}>
              <span className="w-32 shrink-0 font-bold">{tr ? 'Metin Boyutu' : 'Text Size'}</span>
              <div className="flex flex-col gap-4 flex-1">
                <div className="flex gap-2">
                  {(['small', 'medium', 'large', 'huge'] as FontSize[]).map((s) => (
                    <button key={s} type="button" onClick={() => setFontSize(s)}
                      className="px-3 py-1.5 border rounded cursor-pointer transition-colors"
                      style={{
                        background: fontSize === s ? 'var(--gm-surface-2)' : 'transparent',
                        borderColor: fontSize === s ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                        fontWeight: fontSize === s ? 'bold' : 'normal'
                      }}
                    >
                      {s === 'small' ? (tr ? 'Küçük' : 'Small')
                        : s === 'medium' ? (tr ? 'Orta' : 'Medium')
                        : s === 'large' ? (tr ? 'Büyük' : 'Large')
                        : (tr ? 'Çok Büyük' : 'Huge')}
                    </button>
                  ))}
                </div>
                <div className="rounded border p-3" style={{ borderColor: 'var(--gm-line)', background: 'var(--gm-surface-2)', maxWidth: 400 }}>
                  <p className="font-bold text-[11px] mb-1" style={{ color: 'var(--gm-ink-dim)' }}>{tr ? 'Önizleme' : 'Preview'}</p>
                  <p style={{ fontSize: 'var(--gm-font-size)', lineHeight: 1.5 }}>
                    {tr ? 'Kuzguncuk iskelesinden yeni bir posta geldi.' : 'A new mail arrived from the Kuzguncuk pier.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Sound Mute */}
            <div className="flex items-start gap-8">
              <span className="w-32 shrink-0 font-bold">{tr ? 'Ses Efektleri' : 'Sound Effects'}</span>
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" checked={!muted} onChange={onMute} className="cursor-pointer" />
                <span>{tr ? 'Ses efektlerini çal' : 'Enable sound effects'}</span>
              </label>
            </div>
          </div>
        )}

        {activeSubTab === 'inbox' && (
          <div className="flex flex-col gap-6 max-w-xl">
            <div className="flex items-start gap-8">
              <span className="w-32 shrink-0 font-bold">{tr ? 'Kategoriler' : 'Categories'}</span>
              <div className="flex flex-col gap-3">
                <p className="text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>
                  {tr ? 'Gelen kutunuzda hangi sekmelerin görüneceğini seçin. Sekmeler kapatılırsa mailler Birincil sekmesinde gösterilir.' : 'Choose which tabs are enabled in your inbox. Disabled tabs will merge into Primary.'}
                </p>
                <label className="flex items-center gap-3 opacity-60">
                  <input type="checkbox" checked disabled />
                  <span className="font-bold">{tr ? 'Birincil' : 'Primary'}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={enabledTabs.social}
                    onChange={(e) => setEnabledTabs({ ...enabledTabs, social: e.target.checked })} />
                  <span>{tr ? 'Sosyal' : 'Social'}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={enabledTabs.promotions}
                    onChange={(e) => setEnabledTabs({ ...enabledTabs, promotions: e.target.checked })} />
                  <span>{tr ? 'Tanıtımlar' : 'Promotions'}</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'theme' && (
          <div className="flex flex-col gap-6 max-w-xl">
            <div className="flex items-start gap-8">
              <span className="w-32 shrink-0 font-bold">{tr ? 'Tema Seçimi' : 'Theme Selector'}</span>
              <div className="flex gap-4">
                <button type="button" onClick={() => setThemeOverride(null)}
                  className="px-4 py-2 border rounded cursor-pointer transition-colors"
                  style={{
                    background: themeOverride === null ? 'var(--gm-surface-2)' : 'transparent',
                    borderColor: themeOverride === null ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                    fontWeight: themeOverride === null ? 'bold' : 'normal'
                  }}
                >{tr ? 'Varsayılan (Vaka)' : 'Default (Case)'}</button>
                <button type="button" onClick={() => setThemeOverride('light')}
                  className="px-4 py-2 border rounded cursor-pointer transition-colors"
                  style={{
                    background: themeOverride === 'light' ? 'var(--gm-surface-2)' : 'transparent',
                    borderColor: themeOverride === 'light' ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                    fontWeight: themeOverride === 'light' ? 'bold' : 'normal'
                  }}
                >{tr ? 'Açık Tema' : 'Light Theme'}</button>
                <button type="button" onClick={() => setThemeOverride('dark')}
                  className="px-4 py-2 border rounded cursor-pointer transition-colors"
                  style={{
                    background: themeOverride === 'dark' ? 'var(--gm-surface-2)' : 'transparent',
                    borderColor: themeOverride === 'dark' ? 'var(--gm-blue)' : 'var(--gm-line-2)',
                    fontWeight: themeOverride === 'dark' ? 'bold' : 'normal'
                  }}
                >{tr ? 'Koyu Tema' : 'Dark Theme'}</button>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'reset' && (
          <div className="flex flex-col gap-6 max-w-xl">
            <div className="flex items-start gap-8">
              <span className="w-32 shrink-0 font-bold" style={{ color: 'var(--gm-red)' }}>{tr ? 'Tehlikeli Alan' : 'Danger Zone'}</span>
              <div className="flex flex-col gap-3">
                <p className="text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>
                  {tr ? 'Oyunun tüm ilerlemesini sıfırlayarak ana menüye dönebilirsiniz.' : 'Reset all game progress and return to the main menu.'}
                </p>
                <button type="button" onClick={onRestart}
                  className="px-4 py-2 rounded text-white font-bold cursor-pointer transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  style={{ background: 'var(--gm-red)' }}
                >
                  {tr ? 'Oyunu Sıfırla ve Yeniden Başlat' : 'Reset and Restart Game'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Account Panel ──────────────────────────────────────────── */
function AccountPanel({ lang, caseId, onClose, onRestart }: {
  lang: Lang; caseId: CaseId; onClose: () => void; onRestart: () => void;
}) {
  const tr = lang === 'tr';
  return (
    <div
      className="gm-drop absolute right-2 top-14 z-50 overflow-hidden rounded-2xl"
      style={{ width: 280, background: 'var(--gm-surface)', border: '1px solid var(--gm-line)', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }}
      onClick={e => e.stopPropagation()}
    >
      <div className="flex flex-col items-center py-5 px-4">
        <div className="flex size-16 items-center justify-center rounded-full text-[28px] font-bold text-white mb-2" style={{ background: 'var(--gm-blue)' }}>M</div>
        <p className="text-[14px] font-bold" style={{ color: 'var(--gm-ink)' }}>Mahir Saye</p>
        <p className="text-[12px]" style={{ color: 'var(--gm-ink-dim)' }}>mahir.saye@nebula.city</p>
        <p className="mt-1 text-[11px]" style={{ color: 'var(--gm-ink-dim)' }}>{tr ? 'Vaka: ' : 'Case: '}<strong>{caseId}</strong></p>
      </div>
      <div style={{ borderTop: '1px solid var(--gm-line)', padding: '8px 0' }}>
        <button type="button" onClick={onRestart}
          className="gm-press flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-[13px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink)' }}
        >
          <span className="text-[18px]"><Ic.gear /></span>
          {tr ? 'Başa dön (menü)' : 'Return to menu'}
        </button>
        <button type="button" onClick={onClose}
          className="gm-press flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-[13px] hover:bg-[var(--gm-hover)]"
          style={{ color: 'var(--gm-ink)' }}
        >
          <span className="text-[18px]"><Ic.close /></span>
          {tr ? 'Kapat' : 'Close'}
        </button>
      </div>
    </div>
  );
}

/* ── Helpers ────────────────────────────────────────────────── */
function highlight(body: string, q: string) {
  const idx = body.toLowerCase().indexOf(q);
  if (idx < 0) return body;
  return <>{body.slice(0, idx)}<span className="gm-hit">{body.slice(idx, idx + q.length)}</span>{body.slice(idx + q.length)}</>;
}

function avatar(name: string) {
  const colors = ['#ea4335', '#1a73e8', '#1e8e3e', '#f9ab00', '#a142f4', '#00897b'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % colors.length;
  return colors[h];
}

const fontSizeMap: Record<FontSize, string> = {
  small: '12px', medium: '14px', large: '16px', huge: '18px',
};

function ToastStack({ toasts, onExpire }: { toasts: { id: number; text: string }[]; onExpire: (id: number) => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-50 flex flex-col items-center gap-1.5 px-4">
      {toasts.map((t) => <ToastItem key={t.id} t={t} onExpire={onExpire} />)}
    </div>
  );
}

function ToastItem({ t, onExpire }: { t: { id: number; text: string }; onExpire: (id: number) => void }) {
  useEffect(() => {
    const id = setTimeout(() => onExpire(t.id), 2400);
    return () => clearTimeout(id);
  }, [t.id, onExpire]);
  return (
    <div role="status" aria-live="polite"
      className="gm-toast max-w-[92%] rounded-lg px-3.5 py-2 text-[12px] font-medium text-white shadow-lg"
      style={{ background: '#202124' }}
    >{t.text}</div>
  );
}
