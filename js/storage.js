'use strict';

const STORAGE_KEY = 'padel_unified_ind_dbl_v4';
const HISTORY_KEY = 'padel_tournaments_history_v1';
const MAX_HISTORY_ITEMS = 20;

let indEditingMatchId = null;
let indScoreDrafts = {};

function createInitialState() {
    return {
        activeMode: 'individual',
        ind: {
            started: false,
            title: '',
            exportTitle: '',
            playerCount: 12,
            courtCount: 2,
            pointsTarget: 20,
            matchesPerPlayer10: 8,
            players: Array(12).fill(''),
            matches: [],
            playerFilter: 'ALL',
            mobileTab: 'matches',
            standingsHidden: false
        },
        dbl: {
            started: false,
            title: '',
            exportTitle: '',
            pairsCount: 16,
            zonesCount: 4,
            qualRule: 'TOP2_EACH4_QF',
            setsMode: '1_SET',
            gamesTarget: 6,
            tbAt: '6-6',
            tbRule: 'SUDDEN_7',
            ptsWin: 3,
            ptsDraw: 1,
            ptsLoss: 0,
            pairs: Array(16).fill(''),
            zones: [],
            knockout: {
                qf: [],
                sf: [],
                f: []
            },
            activeTab: 'zones'
        }
    };
}

let state = createInitialState();

function applyParsedState(parsed) {
    const base = createInitialState();
    state = {
        ...base,
        ...parsed,
        ind: {
            ...base.ind,
            ...(parsed.ind || {}),
            pointsTarget: (parsed.ind && parsed.ind.pointsTarget !== undefined) ? parsed.ind.pointsTarget : 20,
            matchesPerPlayer10: (parsed.ind && parsed.ind.matchesPerPlayer10 === 10) ? 10 : 8
        },
        dbl: {
            ...base.dbl,
            ...(parsed.dbl || {}),
            knockout: { ...base.dbl.knockout, ...((parsed.dbl && parsed.dbl.knockout) || {}) }
        }
    };
}

function saveState() {
    const serialized = JSON.stringify(state);
    try { localStorage.setItem(STORAGE_KEY, serialized); } catch (e) {}
    try { sessionStorage.setItem(STORAGE_KEY, serialized); } catch (e) {}
    try { window.name = 'PADEL_UNIFIED:' + serialized; } catch (e) {}
    const badge = document.getElementById('save-indicator');
    const hasStarted = !!(state.ind.started || state.dbl.started);
    if (badge) badge.classList.toggle('hidden', !hasStarted);
    if (typeof isTvModeActive === 'function' && isTvModeActive() && typeof renderTvModeContent === 'function' && !(typeof isCloudViewerMode === 'function' && isCloudViewerMode())) {
        renderTvModeContent();
    }
    if (typeof scheduleCloudSync === 'function') scheduleCloudSync();
}

function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (!raw) {
        try { raw = sessionStorage.getItem(STORAGE_KEY); } catch (e) {}
    }
    if (!raw && typeof window.name === 'string' && window.name.startsWith('PADEL_UNIFIED:')) {
        raw = window.name.replace('PADEL_UNIFIED:', '');
    }
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && (!window.PadelLogic || window.PadelLogic.validateBackupState(parsed).valid)) {
                applyParsedState(parsed);
            }
        } catch (e) {}
    }
}

function loadTournamentHistory() {
    try {
        const raw = localStorage.getItem(HISTORY_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function saveTournamentHistory(items) {
    try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
        return true;
    } catch (e) {
        return false;
    }
}

function createHistoryEntryFromState(sourceState = state) {
    const mode = sourceState.activeMode === 'doubles' ? 'doubles' : 'individual';
    const now = new Date().toISOString();

    if (mode === 'doubles') {
        const dbl = sourceState.dbl || {};
        const zones = dbl.zones || [];
        const totalMatches = zones.reduce((s, z) => s + (z.matches ? z.matches.length : 0), 0);
        const doneMatches = zones.reduce((s, z) => s + (z.matches ? z.matches.filter(m => m.done).length : 0), 0);
        const fin = dbl.knockout && dbl.knockout.f && dbl.knockout.f[0];
        const champId = window.PadelLogic.getKnockoutWinnerId(fin, dbl.tbAt);
        const champName = (champId !== null && champId !== undefined && dbl.pairs) ? dbl.pairs[champId] : null;
        const customTitle = (dbl.title || dbl.exportTitle || '').trim();
        const title = customTitle || `Duplas (${dbl.pairsCount} parejas • ${dbl.zonesCount} zonas)`;
        const detail = champName
            ? `Campeón: ${champName}`
            : `Zonas: ${doneMatches}/${totalMatches} partidos`;

        return {
            id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            savedAt: now,
            mode: 'doubles',
            title,
            detail,
            finished: !!(fin && fin.done && champName),
            snapshot: JSON.parse(JSON.stringify(sourceState))
        };
    }

    const ind = sourceState.ind || {};
    const matches = ind.matches || [];
    const done = matches.filter(m => m.status === 'DONE').length;
    const total = matches.length;
    const standings = ind.players && ind.players.length
        ? window.PadelLogic.calculateIndStandings(ind.players, matches)
        : [];
    const leader = standings[0] && done > 0 ? standings[0].name : null;
    const customTitle = (ind.title || ind.exportTitle || '').trim();
    const ptsLabel = (ind.pointsTarget || 0) > 0 ? `a ${ind.pointsTarget} pts` : 'puntaje libre';
    const title = customTitle || `Americano (${(ind.players || []).length} jugadores • ${ptsLabel})`;
    const detail = (done === total && total > 0 && leader)
        ? `Ganador: ${leader} (${done}/${total})`
        : `${done}/${total} partidos${leader ? ` • Líder: ${leader}` : ''}`;

    return {
        id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        savedAt: now,
        mode: 'individual',
        title,
        detail,
        finished: total > 0 && done === total,
        snapshot: JSON.parse(JSON.stringify(sourceState))
    };
}

function archiveCurrentTournamentToHistory(onlyIfHasProgress = false) {
    const mode = state.activeMode === 'doubles' ? 'doubles' : 'individual';
    if (mode === 'doubles') {
        if (!state.dbl.started) return null;
        if (onlyIfHasProgress) {
            const hasDone = state.dbl.zones.some(z => z.matches.some(m => m.done));
            if (!hasDone) return null;
        }
    } else {
        if (!state.ind.started) return null;
        if (onlyIfHasProgress) {
            const hasDone = state.ind.matches.some(m => m.status === 'DONE');
            if (!hasDone) return null;
        }
    }

    const entry = createHistoryEntryFromState(state);
    const list = loadTournamentHistory();
    list.unshift(entry);
    saveTournamentHistory(list);
    return entry;
}

function deleteTournamentHistoryEntry(entryId) {
    const list = loadTournamentHistory().filter(item => item.id !== entryId);
    saveTournamentHistory(list);
    return list;
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {}
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(ta);
    return ok;
}
