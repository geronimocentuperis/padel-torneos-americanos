'use strict';

// =========================================================
// ESTADO DE TEMPORIZADOR DE RONDA Y MODO TV
// =========================================================
const timerState = {
    open: false,
    durationSeconds: 15 * 60,
    remainingSeconds: 15 * 60,
    endTimestamp: null,
    running: false,
    intervalId: null
};
let sharedAudioCtx = null;
let tvModeActive = false;
let deferredInstallPrompt = null;

document.addEventListener('wheel', (e) => {
    if (document.activeElement && document.activeElement.type === 'number') {
        e.preventDefault();
    }
}, { passive: false });

window.addEventListener('beforeunload', (e) => {
    const isIndActive = state.ind.started && state.ind.matches.some(m => m.status !== 'DONE');
    const isDblActive = state.dbl.started && (!isAllZoneMatchesDone() || !isFinalDone());
    if (isIndActive || isDblActive) {
        e.preventDefault();
        e.returnValue = '';
    }
});

const SCROLL_LOCK_MODAL_IDS = [
    'tv-mode-overlay',
    'ind-player-detail-modal',
    'ind-players-modal',
    'backup-modal',
    'history-modal',
    'cloud-account-modal',
    'live-share-modal',
    'reset-modal',
    'export-modal',
    'ios-install-modal'
];

function syncBodyScrollLock() {
    const anyOpen = SCROLL_LOCK_MODAL_IDS.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
    });
    document.documentElement.classList.toggle('overflow-hidden', anyOpen);
    document.body.classList.toggle('overflow-hidden', anyOpen);
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (tvModeActive) exitTvMode();
        if (typeof closeIndPlayerDetailModal === 'function') closeIndPlayerDetailModal();
        closeHeaderMoreMenu();
    }
});

document.addEventListener('click', (e) => {
    const wrap = document.getElementById('header-more-wrapper');
    if (wrap && !wrap.contains(e.target)) {
        closeHeaderMoreMenu();
    }
});

function toggleHeaderMoreMenu(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('header-more-menu');
    if (menu) menu.classList.toggle('hidden');
}

function closeHeaderMoreMenu() {
    const menu = document.getElementById('header-more-menu');
    if (menu) menu.classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', async () => {
    loadState();
    selectTournamentMode(state.activeMode || 'individual', false);
    updateIndConfigUI();
    renderIndPlayerInputs();
    updateDblConfigUI();
    renderDblPairsInputs();
    updateTimerPresetHighlight(15);
    updateTimerDisplay();
    initConnectivityAndPwa();

    if (typeof initCloud === 'function') {
        const isViewer = await initCloud();
        if (isViewer) return;
        if (typeof shouldShowLoginGate === 'function' && shouldShowLoginGate()) return;
    }

    if (state.activeMode === 'doubles' && state.dbl.started) {
        showDoublesView();
    } else if (state.activeMode === 'individual' && state.ind.started) {
        fillIndFreeCourts();
        showIndividualView();
    } else {
        showSetupView();
    }
});

function isAppInstalledStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIosSafariBrowser() {
    const ua = navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opr/i.test(ua);
    return isIos && isSafari;
}

function updateInstallPwaUI() {
    const btn = document.getElementById('btn-install-pwa');
    if (!btn) return;
    const canInstall = !isAppInstalledStandalone() && (!!deferredInstallPrompt || isIosSafariBrowser());
    btn.classList.toggle('hidden', !canInstall);
}

async function triggerInstallPwa() {
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        try {
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
                deferredInstallPrompt = null;
                updateInstallPwaUI();
            }
        } catch (e) {}
        return;
    }
    if (isIosSafariBrowser()) {
        document.getElementById('ios-install-modal').classList.remove('hidden');
        return;
    }
    showToast('Desde el menú del navegador elegí "Instalar app" o "Agregar a pantalla de inicio".');
}

function closeIosInstallModal() {
    document.getElementById('ios-install-modal').classList.add('hidden');
}

function initConnectivityAndPwa() {
    const updateOnlineBadge = () => {
        const el = document.getElementById('offline-badge');
        if (el) el.classList.toggle('hidden', navigator.onLine);
    };
    window.addEventListener('online', updateOnlineBadge);
    window.addEventListener('offline', updateOnlineBadge);
    updateOnlineBadge();

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        updateInstallPwaUI();
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        updateInstallPwaUI();
        showToast('¡Pádel Pro instalada en tu dispositivo!');
    });

    updateInstallPwaUI();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
}

function selectTournamentMode(mode, shouldSave = true) {
    state.activeMode = mode;
    if (shouldSave) saveState();

    const btnInd = document.getElementById('mode-btn-individual');
    const btnDbl = document.getElementById('mode-btn-doubles');
    const descInd = document.getElementById('mode-desc-individual');
    const descDbl = document.getElementById('mode-desc-doubles');
    const badgeInd = document.getElementById('mode-badge-individual');
    const badgeDbl = document.getElementById('mode-badge-doubles');
    const indPanel = document.getElementById('individual-setup-panel');
    const dblPanel = document.getElementById('doubles-setup-panel');

    if (mode === 'individual') {
        btnInd.className = 'p-4 rounded-2xl border text-left transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-lg';
        btnDbl.className = 'p-4 rounded-2xl border text-left transition cursor-pointer bg-padel-dark/80 text-slate-200 border-slate-700 hover:border-slate-500';
        descInd.className = 'text-xs mt-1.5 font-medium opacity-90';
        descDbl.className = 'text-xs mt-1.5 text-slate-400';
        if (badgeInd) badgeInd.className = 'text-[11px] font-black uppercase px-2 py-0.5 rounded-md bg-padel-dark/20 text-padel-dark shrink-0';
        if (badgeDbl) badgeDbl.className = 'text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 shrink-0';
        indPanel.classList.remove('hidden');
        dblPanel.classList.add('hidden');
    } else {
        btnDbl.className = 'p-4 rounded-2xl border text-left transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-lg';
        btnInd.className = 'p-4 rounded-2xl border text-left transition cursor-pointer bg-padel-dark/80 text-slate-200 border-slate-700 hover:border-slate-500';
        descDbl.className = 'text-xs mt-1.5 font-medium opacity-90';
        descInd.className = 'text-xs mt-1.5 text-slate-400';
        if (badgeDbl) badgeDbl.className = 'text-[11px] font-black uppercase px-2 py-0.5 rounded-md bg-padel-dark/20 text-padel-dark shrink-0';
        if (badgeInd) badgeInd.className = 'text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-padel-accent/15 text-padel-accent shrink-0';
        dblPanel.classList.remove('hidden');
        indPanel.classList.add('hidden');
        updateDblConfigUI();
        renderDblPairsInputs();
    }
}

function showSetupView() {
    exitTvMode();
    closeAndResetTimer();
    closeHeaderMoreMenu();
    document.getElementById('setup-view').classList.remove('hidden');
    document.getElementById('individual-view').classList.add('hidden');
    document.getElementById('doubles-view').classList.add('hidden');
    document.getElementById('header-actions').classList.add('hidden');
    const saveBadge = document.getElementById('save-indicator');
    if (saveBadge && !state.ind.started && !state.dbl.started) {
        saveBadge.classList.add('hidden');
    }
    document.getElementById('header-title').innerHTML = 'PÁDEL <span class="text-padel-accent">PRO</span>';
    document.getElementById('header-subtitle').textContent = 'Americano Individual y Torneo de Duplas con Zonas y Llaves';
    window.scrollTo({ top: 0, behavior: 'auto' });
}

// =========================================================
// TEMPORIZADOR DE RONDA (100% OFFLINE CON WEB AUDIO)
// =========================================================
function toggleTimerBar() {
    timerState.open = !timerState.open;
    document.getElementById('round-timer-bar').classList.toggle('hidden', !timerState.open);
    const btn = document.getElementById('btn-toggle-timer');
    if (btn) {
        btn.classList.toggle('border-padel-accent', timerState.open);
        btn.classList.toggle('text-padel-accent', timerState.open);
    }
    updateTimerDisplay();
}

function setTimerMinutes(minutes) {
    const mins = Math.max(1, Math.min(120, parseInt(minutes, 10) || 15));
    stopTimerInterval();
    timerState.durationSeconds = mins * 60;
    timerState.remainingSeconds = mins * 60;
    const customInput = document.getElementById('timer-custom-minutes');
    if (customInput) customInput.value = String(mins);
    updateTimerPresetHighlight(mins);
    updateTimerDisplay();
}

function updateTimerPresetHighlight(activeMins) {
    [10, 15, 20, 25].forEach(m => {
        const btn = document.getElementById(`timer-preset-${m}`);
        if (!btn) return;
        btn.className = m === activeMins
            ? 'px-2 py-1 rounded-lg text-xs font-extrabold bg-padel-accent text-padel-dark cursor-pointer'
            : 'px-2 py-1 rounded-lg text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer';
    });
}

function closeAndResetTimer() {
    stopTimerInterval();
    timerState.open = false;
    timerState.remainingSeconds = timerState.durationSeconds;
    const bar = document.getElementById('round-timer-bar');
    if (bar) bar.classList.add('hidden');
    const btn = document.getElementById('btn-toggle-timer');
    if (btn) {
        btn.classList.remove('border-padel-accent', 'text-padel-accent');
    }
    updateTimerDisplay();
}

function setCustomTimerMinutes() {
    const el = document.getElementById('timer-custom-minutes');
    if (!el) return;
    setTimerMinutes(el.value);
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden && timerState.running) {
        syncTimerTick();
    }
});

function getOrCreateAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
}

function unlockTimerAudio() {
    try {
        const ctx = getOrCreateAudioContext();
        if (ctx && ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
    } catch (e) {}
}

function syncTimerTick() {
    if (!timerState.running || !timerState.endTimestamp) return;
    const nextSecs = Math.max(0, Math.ceil((timerState.endTimestamp - Date.now()) / 1000));
    if (nextSecs !== timerState.remainingSeconds) {
        timerState.remainingSeconds = nextSecs;
        updateTimerDisplay();
    }
    if (nextSecs === 0) {
        stopTimerInterval();
        timerState.remainingSeconds = 0;
        updateTimerDisplay();
        playTimerAlarm();
        showToast('¡Tiempo de ronda cumplido!');
    }
}

function toggleTimerRunning() {
    if (timerState.running) {
        stopTimerInterval();
        updateTimerDisplay();
        return;
    }
    unlockTimerAudio();
    if (timerState.remainingSeconds <= 0) {
        timerState.remainingSeconds = timerState.durationSeconds;
    }
    timerState.running = true;
    timerState.endTimestamp = Date.now() + timerState.remainingSeconds * 1000;
    timerState.intervalId = setInterval(syncTimerTick, 500);
    updateTimerDisplay();
}

function resetTimer() {
    stopTimerInterval();
    timerState.remainingSeconds = timerState.durationSeconds;
    updateTimerDisplay();
}

function stopTimerInterval() {
    if (timerState.running && timerState.endTimestamp) {
        timerState.remainingSeconds = Math.max(0, Math.ceil((timerState.endTimestamp - Date.now()) / 1000));
    }
    timerState.running = false;
    timerState.endTimestamp = null;
    if (timerState.intervalId) {
        clearInterval(timerState.intervalId);
        timerState.intervalId = null;
    }
}

function updateTimerDisplay() {
    const formatted = window.PadelLogic.formatDurationSeconds(timerState.remainingSeconds);
    const displayEl = document.getElementById('timer-display');
    const toggleBtn = document.getElementById('timer-start-pause-btn');
    const tvTimerEl = document.getElementById('tv-timer-pill');

    if (displayEl) {
        displayEl.textContent = formatted;
        displayEl.className = timerState.remainingSeconds === 0
            ? 'font-mono font-black text-2xl sm:text-3xl tracking-tight text-rose-400 animate-pulse'
            : (timerState.remainingSeconds <= 60
                ? 'font-mono font-black text-2xl sm:text-3xl tracking-tight text-amber-300'
                : 'font-mono font-black text-2xl sm:text-3xl tracking-tight text-padel-accent');
    }
    if (toggleBtn) {
        toggleBtn.innerHTML = timerState.running
            ? '<i class="fa-solid fa-pause"></i> Pausar'
            : '<i class="fa-solid fa-play"></i> Iniciar';
    }
    if (tvTimerEl) {
        const showTvTimer = timerState.running || timerState.remainingSeconds !== timerState.durationSeconds;
        tvTimerEl.classList.toggle('hidden', !showTvTimer);
        tvTimerEl.textContent = `⏱ ${formatted}`;
    }
}

function playTimerAlarm() {
    try {
        const ctx = getOrCreateAudioContext();
        if (!ctx) return;
        const scheduleBeeps = () => {
            const baseTime = ctx.currentTime;
            [0, 0.25, 0.5].forEach(delay => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, baseTime + delay);
                gain.gain.setValueAtTime(0.18, baseTime + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, baseTime + delay + 0.18);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(baseTime + delay);
                osc.stop(baseTime + delay + 0.2);
            });
        };
        if (ctx.state === 'suspended') {
            ctx.resume().then(scheduleBeeps).catch(() => {});
        } else {
            scheduleBeeps();
        }
    } catch (e) {}
}

// =========================================================
// MODO TV / PROYECTOR (SOLO LECTURA EN PANTALLA COMPLETA)
// =========================================================
function isTvModeActive() {
    return tvModeActive;
}

function enterTvMode() {
    const isDbl = state.activeMode === 'doubles' && state.dbl.started;
    const isInd = state.activeMode === 'individual' && state.ind.started;
    if (!isDbl && !isInd) return;

    tvModeActive = true;
    document.getElementById('tv-mode-overlay').classList.remove('hidden');
    syncBodyScrollLock();
    renderTvModeContent();
}

function exitTvMode() {
    if (!tvModeActive) return;
    tvModeActive = false;
    document.getElementById('tv-mode-overlay').classList.add('hidden');
    syncBodyScrollLock();
}

function renderTvModeContent() {
    const titleEl = document.getElementById('tv-title');
    const subEl = document.getElementById('tv-subtitle');
    const bodyEl = document.getElementById('tv-body');
    if (!titleEl || !subEl || !bodyEl) return;

    if (state.activeMode === 'doubles' && state.dbl.started) {
        const allZonesDone = isAllZoneMatchesDone();
        const fin = state.dbl.knockout?.f?.[0];
        const champId = window.PadelLogic.getKnockoutWinnerId(fin, state.dbl.tbAt);
        const customTitle = (state.dbl.title || state.dbl.exportTitle || '').trim();
        if (customTitle) {
            titleEl.textContent = customTitle;
            subEl.textContent = `Torneo de Duplas (${state.dbl.pairsCount}) • ${state.dbl.zonesCount} Zonas • ${getMatchFormatSummaryString(state.dbl)}`;
        } else {
            titleEl.innerHTML = `TORNEO DE DUPLAS <span class="text-padel-accent">${state.dbl.pairsCount}</span>`;
            subEl.textContent = `${state.dbl.zonesCount} Zonas • ${getMatchFormatSummaryString(state.dbl)}`;
        }

        const champBanner = (champId !== null && champId !== undefined)
            ? `<div class="rounded-2xl bg-gradient-to-r from-amber-500/25 via-padel-accent/20 to-amber-500/25 border-2 border-amber-400/70 p-5 text-center mb-6">
                    <div class="text-xs font-black uppercase tracking-widest text-amber-300">Campeones del Torneo</div>
                    <div class="text-3xl font-black text-white mt-1">${escapeHtml(state.dbl.pairs[champId])}</div>
               </div>`
            : '';

        if (allZonesDone) {
            const startsAtSemi = state.dbl.qualRule === 'TOP2_EACH2_SEMI';
            const renderTvRound = (label, matches) => `
                <div class="bg-padel-card border border-slate-700 rounded-2xl p-4 space-y-3">
                    <h3 class="text-sm font-black uppercase tracking-wider text-padel-accent border-b border-slate-700 pb-2">${label}</h3>
                    ${matches.map(m => {
                        const nameA = (m.pairA !== null && m.pairA !== undefined) ? escapeHtml(state.dbl.pairs[m.pairA]) : 'Por definir';
                        const nameB = (m.pairB !== null && m.pairB !== undefined) ? escapeHtml(state.dbl.pairs[m.pairB]) : 'Por definir';
                        const ev = evaluateMatchSets(m.sets);
                        const scoreTxt = formatSetsForExport(m.sets) || 'Pendiente';
                        return `
                            <div class="rounded-xl bg-padel-dark border ${m.done ? 'border-emerald-700/60' : 'border-slate-700'} p-3 space-y-1">
                                <div class="flex justify-between text-sm font-bold">
                                    <span class="${m.done && ev.winnerSide === 'A' ? 'text-padel-accent' : 'text-white'} truncate">${nameA}</span>
                                </div>
                                <div class="flex justify-between text-sm font-bold">
                                    <span class="${m.done && ev.winnerSide === 'B' ? 'text-padel-accent' : 'text-white'} truncate">${nameB}</span>
                                </div>
                                <div class="text-xs font-extrabold text-sky-300 pt-1">${escapeHtml(scoreTxt)}</div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            bodyEl.innerHTML = `${champBanner}
                <div class="grid grid-cols-1 ${startsAtSemi ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-5">
                    ${startsAtSemi ? '' : renderTvRound('Cuartos de Final', state.dbl.knockout.qf)}
                    ${renderTvRound('Semifinales', state.dbl.knockout.sf)}
                    ${renderTvRound('Gran Final', state.dbl.knockout.f)}
                </div>`;
        } else {
            bodyEl.innerHTML = `${champBanner}
                <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                    ${state.dbl.zones.map(z => {
                        const rows = calculateZoneStandings(z);
                        return `
                            <div class="bg-padel-card border border-slate-700 rounded-2xl p-4 space-y-3">
                                <div class="flex items-center justify-between gap-2">
                                    <h3 class="text-base font-black text-white">${escapeHtml(z.name)}</h3>
                                    <span class="text-[11px] font-semibold text-slate-400">Tocá una dupla para ver partidos</span>
                                </div>
                                <table class="w-full text-left text-sm">
                                    <thead>
                                        <tr class="text-xs uppercase text-slate-400 border-b border-slate-700">
                                            <th class="py-1.5">#</th>
                                            <th class="py-1.5">Dupla</th>
                                            <th class="py-1.5 text-center">PJ</th>
                                            <th class="py-1.5 text-center">Dif</th>
                                            <th class="py-1.5 text-right text-sky-300">Pts</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-slate-800">
                                        ${rows.map((r, i) => `
                                            <tr onclick="openDblPairDetailModal(${r.pairId})" class="cursor-pointer hover:bg-slate-800/70 transition" title="Ver partidos de ${escapeHtml(r.name)}">
                                                <td class="py-2 font-black text-slate-400">${i + 1}°</td>
                                                <td class="py-2 font-bold text-white flex items-center gap-1.5">
                                                    <span class="truncate">${escapeHtml(r.name)}</span>
                                                    <i class="fa-solid fa-chevron-right text-[10px] text-slate-500"></i>
                                                </td>
                                                <td class="py-2 text-center text-slate-300">${r.pj}</td>
                                                <td class="py-2 text-center font-bold ${r.gdif > 0 ? 'text-padel-accent' : r.gdif < 0 ? 'text-rose-400' : 'text-slate-400'}">${r.gdif > 0 ? '+' + r.gdif : r.gdif}</td>
                                                <td class="py-2 text-right font-black text-sky-300">${r.pts}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `;
                    }).join('')}
                </div>`;
        }
        updateTimerDisplay();
        return;
    }

    // Modo TV para Americano Individual
    const courts = getIndActiveCourtLimit();
    const pts = getIndPointsTarget();
    const done = state.ind.matches.filter(m => m.status === 'DONE').length;
    const total = state.ind.matches.length;
    const customIndTitle = (state.ind.title || state.ind.exportTitle || '').trim();
    if (customIndTitle) {
        titleEl.textContent = customIndTitle;
        subEl.textContent = `Americano ${state.ind.players.length} • ${courts} ${courts === 1 ? 'Cancha' : 'Canchas'} • ${pts > 0 ? `a ${pts} puntos` : 'Puntaje libre'} • ${done}/${total} jugados`;
    } else {
        titleEl.innerHTML = `AMERICANO <span class="text-padel-accent">${state.ind.players.length}</span>`;
        subEl.textContent = `${courts} ${courts === 1 ? 'Cancha' : 'Canchas'} • ${pts > 0 ? `a ${pts} puntos` : 'Puntaje libre'} • ${done}/${total} jugados`;
    }

    const activeMatches = [];
    for (let c = 1; c <= courts; c++) {
        const m = state.ind.matches.find(x => x.status === 'PLAYING' && x.court === c);
        if (m) activeMatches.push({ court: c, match: m });
    }

    const courtsHtml = `
        <div class="space-y-4">
            <h3 class="text-sm font-black uppercase tracking-wider text-padel-accent flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-padel-accent animate-pulse"></span> En Cancha Ahora
            </h3>
            <div class="space-y-3">
                ${activeMatches.length ? activeMatches.map(({ court, match }) => `
                    <div class="rounded-2xl bg-padel-card border-2 border-padel-accent/50 p-4 shadow-lg">
                        <div class="text-xs font-extrabold uppercase text-sky-300 mb-2">Cancha ${court} • Partido #${match.matchNumber}</div>
                        <div class="grid grid-cols-9 items-center gap-2 text-base sm:text-lg font-black text-white">
                            <div class="col-span-4 truncate">
                                <div>${escapeHtml(state.ind.players[match.teamA[0]])}</div>
                                <div>${escapeHtml(state.ind.players[match.teamA[1]])}</div>
                            </div>
                            <div class="col-span-1 text-center text-padel-accent text-sm">VS</div>
                            <div class="col-span-4 text-right truncate">
                                <div>${escapeHtml(state.ind.players[match.teamB[0]])}</div>
                                <div>${escapeHtml(state.ind.players[match.teamB[1]])}</div>
                            </div>
                        </div>
                    </div>
                `).join('') : '<div class="rounded-2xl bg-padel-card border border-slate-700 p-6 text-center text-slate-300 font-bold">Americano finalizado</div>'}
            </div>
        </div>
    `;

    const standingsHtml = state.ind.standingsHidden
        ? `<div class="rounded-2xl bg-padel-card border border-slate-700 p-8 text-center flex flex-col items-center justify-center">
                <i class="fa-solid fa-eye-slash text-3xl text-amber-300 mb-3"></i>
                <h3 class="text-lg font-black text-white">Tabla Oculta</h3>
                <p class="text-xs text-slate-400 mt-1">Se revelará al finalizar el torneo.</p>
           </div>`
        : `<div class="bg-padel-card border border-slate-700 rounded-2xl overflow-hidden">
                <div class="p-4 bg-padel-dark border-b border-slate-700 font-black text-white flex flex-wrap items-center justify-between gap-2">
                    <span>Tabla de Posiciones</span>
                    <span class="text-[11px] font-semibold text-slate-400">Tocá un jugador para ver partidos</span>
                </div>
                <table class="w-full text-left text-sm sm:text-base">
                    <thead>
                        <tr class="text-xs uppercase text-slate-400 border-b border-slate-700 bg-padel-dark/50">
                            <th class="py-2.5 pl-4">#</th>
                            <th class="py-2.5">Jugador</th>
                            <th class="py-2.5 text-center">PJ</th>
                            <th class="py-2.5 text-center">PF</th>
                            <th class="py-2.5 pr-4 text-right text-padel-accent">Dif</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800">
                        ${calculateIndStandings().map((p, idx) => `
                            <tr onclick="openIndPlayerDetailModal(${p.idx})" class="cursor-pointer hover:bg-slate-800/70 transition" title="Ver partidos de ${escapeHtml(p.name)}">
                                <td class="py-2.5 pl-4 font-black text-slate-400">${idx + 1}</td>
                                <td class="py-2.5 font-bold text-white flex items-center gap-1.5">
                                    <span class="truncate">${escapeHtml(p.name)}</span>
                                    <i class="fa-solid fa-chevron-right text-[10px] text-slate-500"></i>
                                </td>
                                <td class="py-2.5 text-center text-slate-300">${p.pj}</td>
                                <td class="py-2.5 text-center text-slate-300">${p.pf}</td>
                                <td class="py-2.5 pr-4 text-right font-black ${p.dif > 0 ? 'text-padel-accent' : p.dif < 0 ? 'text-rose-400' : 'text-slate-400'}">${p.dif > 0 ? '+' + p.dif : p.dif}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
           </div>`;

    bodyEl.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">${courtsHtml}${standingsHtml}</div>`;
    updateTimerDisplay();
}

function openDblPairDetailModal(pairId) {
    const pairName = state.dbl && state.dbl.pairs ? state.dbl.pairs[pairId] : '';
    if (!pairName) return;

    const zone = (state.dbl.zones || []).find(z => (z.pairIds || []).includes(pairId));
    const standings = zone ? calculateZoneStandings(zone) : [];
    const pos = standings.findIndex(r => r.pairId === pairId) + 1;
    const row = standings[pos - 1] || { pj: 0, pg: 0, pe: 0, pp: 0, gdif: 0, pts: 0 };

    const doneMatches = [];
    const pendingMatches = [];

    const collectMatch = (m, label) => {
        if (m.pairA !== pairId && m.pairB !== pairId) return;
        const isA = m.pairA === pairId;
        const oppId = isA ? m.pairB : m.pairA;
        const oppName = (oppId !== null && oppId !== undefined && state.dbl.pairs[oppId]) ? state.dbl.pairs[oppId] : 'Por definir';
        const ev = evaluateMatchSets(m.sets);
        const scoreStr = formatSetsForExport(m.sets) || '';
        const item = { label, oppName, scoreStr, done: !!m.done, isWin: ev.winnerSide === (isA ? 'A' : 'B'), isDraw: ev.isDraw };
        if (m.done && ev.hasAnyScore) doneMatches.push(item);
        else pendingMatches.push(item);
    };

    if (zone) {
        (zone.matches || []).forEach(m => collectMatch(m, zone.name));
    }
    const ko = state.dbl.knockout || {};
    (ko.qf || []).forEach(m => collectMatch(m, 'Cuartos'));
    (ko.sf || []).forEach(m => collectMatch(m, 'Semifinal'));
    (ko.f || []).forEach(m => collectMatch(m, 'Gran Final'));

    document.getElementById('ind-detail-player-name').textContent = pairName;
    document.getElementById('ind-detail-player-pos').textContent = zone
        ? `${zone.name} • Posición #${pos || '-'} • ${row.pts} pts`
        : 'Torneo de Duplas';

    document.getElementById('ind-detail-stats').innerHTML = `
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-slate-400">PJ</div>
            <div class="text-lg font-black text-white">${row.pj}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-emerald-400">PG</div>
            <div class="text-lg font-black text-emerald-300">${row.pg}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-rose-400">PP</div>
            <div class="text-lg font-black text-rose-300">${row.pp}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-sky-400">Dif</div>
            <div class="text-lg font-black ${row.gdif > 0 ? 'text-padel-accent' : row.gdif < 0 ? 'text-rose-400' : 'text-slate-300'}">${row.gdif > 0 ? '+' + row.gdif : row.gdif}</div>
        </div>
    `;

    document.getElementById('ind-detail-partners').innerHTML = '';

    const renderGroup = (title, items, isDone) => {
        if (!items.length) return '';
        return `
            <div class="space-y-2">
                <h4 class="text-xs font-extrabold uppercase tracking-wider ${isDone ? 'text-slate-300' : 'text-sky-300'}">${title} (${items.length})</h4>
                <div class="space-y-1.5">
                    ${items.map(it => {
                        const badge = isDone
                            ? (it.isWin
                                ? '<span class="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">GANÓ</span>'
                                : (it.isDraw
                                    ? '<span class="text-[10px] font-black px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">EMP</span>'
                                    : '<span class="text-[10px] font-black px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">PERD</span>'))
                            : '<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400">Pendiente</span>';
                        return `
                            <div class="rounded-xl bg-padel-dark border border-slate-700/80 px-3 py-2.5 flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="text-[10px] font-bold uppercase text-slate-400">${escapeHtml(it.label)}</div>
                                    <div class="text-xs sm:text-sm font-bold text-white truncate">vs ${escapeHtml(it.oppName)}</div>
                                </div>
                                <div class="text-right shrink-0 space-y-0.5">
                                    <div>${badge}</div>
                                    ${isDone && it.scoreStr ? `<div class="text-[11px] font-mono font-bold text-slate-200">${escapeHtml(it.scoreStr)}</div>` : ''}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    };

    const html = [
        renderGroup('Partidos restantes', pendingMatches, false),
        renderGroup('Resultados anteriores', doneMatches, true)
    ].filter(Boolean).join('');

    document.getElementById('ind-detail-matches').innerHTML = html || '<p class="text-xs text-slate-400 text-center py-4">Sin partidos asignados todavía.</p>';
    document.getElementById('ind-player-detail-modal').classList.remove('hidden');
    syncBodyScrollLock();
}

// =========================================================
// MODALES COMPARTIDOS: RESPALDO (.JSON / TEXTO), HISTORIAL, WHATSAPP Y REINICIO
// =========================================================
function openBackupModal() {
    document.getElementById('backup-export-text').value = JSON.stringify(state);
    document.getElementById('backup-import-text').value = '';
    const fileInput = document.getElementById('backup-import-file');
    if (fileInput) fileInput.value = '';
    document.getElementById('backup-modal').classList.remove('hidden');
}

function closeBackupModal() {
    document.getElementById('backup-modal').classList.add('hidden');
}

async function copyBackupCode() {
    const el = document.getElementById('backup-export-text');
    const ok = await copyTextToClipboard(el.value);
    showToast(ok ? 'Respaldo copiado.' : 'No se pudo copiar automáticamente; copialo manualmente.');
}

function downloadBackupJson() {
    const jsonStr = JSON.stringify(state, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const modeSlug = state.activeMode === 'doubles' ? 'duplas' : 'americano';
    const fileName = `respaldo-padel-${modeSlug}-${getTodayIsoDate()}.json`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('Archivo .json descargado.');
}

function restoreFromParsedBackup(parsed) {
    const check = window.PadelLogic.validateBackupState(parsed);
    if (!check.valid) {
        showToast(check.reason || 'El respaldo no es válido.');
        return false;
    }

    const prevSnapshot = JSON.parse(JSON.stringify(state));
    try {
        applyParsedState(parsed);
        indEditingMatchId = null;
        indScoreDrafts = {};
        if (state.activeMode === 'doubles' && state.dbl.started) {
            showDoublesView();
        } else if (state.activeMode === 'individual' && state.ind.started) {
            fillIndFreeCourts();
            showIndividualView();
        } else {
            selectTournamentMode(state.activeMode || 'individual', false);
            updateIndConfigUI();
            renderIndPlayerInputs();
            updateDblConfigUI();
            renderDblPairsInputs();
            showSetupView();
        }
        saveState();
        closeBackupModal();
        showToast('¡Torneo restaurado!');
        return true;
    } catch (e) {
        state = prevSnapshot;
        showToast('No se pudo restaurar el respaldo porque contiene datos corruptos.');
        return false;
    }
}

function importBackupCode() {
    const raw = document.getElementById('backup-import-text').value.trim();
    if (!raw) return;
    try {
        restoreFromParsedBackup(JSON.parse(raw));
    } catch (e) {
        showToast('Error al importar respaldo.');
    }
}

function handleBackupFileSelect(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            restoreFromParsedBackup(JSON.parse(String(reader.result || '')));
        } catch (e) {
            showToast('El archivo .json no es válido.');
        }
    };
    reader.readAsText(file);
}

// =========================================================
// HISTORIAL DE TORNEOS
// =========================================================
function openHistoryModal() {
    const saveBtn = document.getElementById('btn-save-history-now');
    const hasActive = (state.activeMode === 'doubles' && state.dbl.started) || (state.activeMode === 'individual' && state.ind.started);
    if (saveBtn) saveBtn.classList.toggle('hidden', !hasActive);
    renderHistoryList();
    document.getElementById('history-modal').classList.remove('hidden');
}

function closeHistoryModal() {
    document.getElementById('history-modal').classList.add('hidden');
}

function formatHistoryDate(iso) {
    try {
        const d = new Date(iso);
        return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return iso;
    }
}

function renderHistoryList() {
    const container = document.getElementById('history-list-container');
    if (!container) return;
    const items = loadTournamentHistory();
    if (!items.length) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Todavía no hay torneos guardados en el historial. Se guardan automáticamente al iniciar un nuevo torneo o desde "Guardar actual".</p>`;
        return;
    }
    container.innerHTML = items.map(item => `
        <div class="rounded-xl bg-padel-dark/90 border border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="min-w-0">
                <div class="flex items-center gap-2">
                    <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${item.mode === 'doubles' ? 'bg-sky-500/20 text-sky-300' : 'bg-padel-accent/20 text-padel-accent'}">
                        ${item.mode === 'doubles' ? 'Duplas' : 'Americano'}
                    </span>
                    <span class="text-[10px] text-slate-400">${escapeHtml(formatHistoryDate(item.savedAt))}</span>
                </div>
                <div class="font-bold text-sm text-white truncate mt-1">${escapeHtml(item.title)}</div>
                <div class="text-xs text-slate-300 truncate">${escapeHtml(item.detail)}</div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="loadHistoryEntry('${item.id}')" class="px-3 py-1.5 rounded-lg bg-padel-accent hover:bg-padel-accentHover text-padel-dark text-xs font-extrabold cursor-pointer">
                    Abrir
                </button>
                <button type="button" onclick="removeHistoryEntry('${item.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-slate-400 hover:text-rose-200 text-xs cursor-pointer" title="Eliminar del historial">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
}

function saveCurrentToHistoryNow() {
    const entry = archiveCurrentTournamentToHistory(false);
    if (!entry) {
        showToast('No hay ningún torneo iniciado para guardar.');
        return;
    }
    renderHistoryList();
    showToast('Torneo guardado en el historial.');
}

function loadHistoryEntry(entryId) {
    const item = loadTournamentHistory().find(x => x.id === entryId);
    if (!item || !item.snapshot) return;
    applyParsedState(item.snapshot);
    indScoreDrafts = {};
    saveState();
    closeHistoryModal();
    if (state.activeMode === 'doubles' && state.dbl.started) showDoublesView();
    else if (state.activeMode === 'individual' && state.ind.started) { fillIndFreeCourts(); showIndividualView(); }
    else showSetupView();
    showToast('Torneo cargado desde el historial.');
}

function removeHistoryEntry(entryId) {
    deleteTournamentHistoryEntry(entryId);
    renderHistoryList();
    showToast('Eliminado del historial.');
}

function formatKnockoutMatchForWhatsApp(m, labelPrefix) {
    const hasA = m.pairA !== null && m.pairA !== undefined;
    const hasB = m.pairB !== null && m.pairB !== undefined;
    const nameA = hasA ? state.dbl.pairs[m.pairA] : 'Por definir';
    const nameB = hasB ? state.dbl.pairs[m.pairB] : 'Por definir';
    const ev = evaluateMatchSets(m.sets);

    const setParts = [];
    (m.sets || []).forEach((s, idx) => {
        const evS = evaluateSingleSet(s);
        if (evS.hasScore) {
            let st = `${evS.a}-${evS.b}`;
            if (evS.needsTb && s.tbA !== null && s.tbA !== undefined && s.tbA !== '' && s.tbB !== null && s.tbB !== undefined && s.tbB !== '') {
                st += ` (TB ${s.tbA}-${s.tbB})`;
            }
            setParts.push(`S${idx + 1}: ${st}`);
        }
    });

    if (!m.done || !ev.hasAnyScore) {
        return `• ${labelPrefix} ${m.matchNumber}: ${nameA} vs ${nameB} _(pendiente)_\n`;
    }

    const scoreStr = setParts.join(' / ');
    const winnerName = ev.winnerSide === 'A' ? nameA : (ev.winnerSide === 'B' ? nameB : null);
    const winSuffix = winnerName ? ` — Ganó *${winnerName}*` : '';
    return `• ${labelPrefix} ${m.matchNumber}: *${nameA}* vs *${nameB}* (${scoreStr})${winSuffix}\n`;
}

async function copyWhatsAppSummary() {
    let text = '';
    if (state.activeMode === 'doubles' && state.dbl.started) {
        const customDblTitle = (state.dbl.title || state.dbl.exportTitle || '').trim();
        text = customDblTitle
            ? `🎾 *${customDblTitle.toUpperCase()}* 🎾\n_Torneo de Duplas (${state.dbl.pairsCount} parejas) • ${getMatchFormatSummaryString(state.dbl)}_\n\n`
            : `🎾 *TORNEO DE DUPLAS (${state.dbl.pairsCount} PAREJAS)* 🎾\n_${getMatchFormatSummaryString(state.dbl)}_\n\n`;
        state.dbl.zones.forEach(z => {
            const rows = calculateZoneStandings(z);
            text += `*${z.name}*\n`;
            rows.forEach((r, idx) => {
                const difStr = r.gdif > 0 ? `+${r.gdif}` : `${r.gdif}`;
                text += `${idx + 1}. *${r.name}* — Pts: *${r.pts}* (Dif games: ${difStr})\n`;
            });
            text += `\n`;
        });

        const startsAtSemi = state.dbl.qualRule === 'TOP2_EACH2_SEMI';
        const qf = state.dbl.knockout?.qf || [];
        const sf = state.dbl.knockout?.sf || [];
        const fin = state.dbl.knockout?.f || [];

        const hasAnyKnockoutActivity = (!startsAtSemi && qf.some(m => m.done || evaluateMatchSets(m.sets).hasAnyScore))
            || sf.some(m => m.done || evaluateMatchSets(m.sets).hasAnyScore)
            || fin.some(m => m.done || evaluateMatchSets(m.sets).hasAnyScore)
            || isAllZoneMatchesDone();

        if (hasAnyKnockoutActivity) {
            text += `🔥 *FASES FINALES* 🔥\n`;
            if (!startsAtSemi && qf.length > 0) {
                text += `*Cuartos de Final*\n`;
                qf.forEach(m => { text += formatKnockoutMatchForWhatsApp(m, 'CF'); });
                text += `\n`;
            }
            if (sf.length > 0) {
                text += `*Semifinales*\n`;
                sf.forEach(m => { text += formatKnockoutMatchForWhatsApp(m, 'SF'); });
                text += `\n`;
            }
            if (fin.length > 0) {
                text += `*Gran Final*\n`;
                fin.forEach(m => { text += formatKnockoutMatchForWhatsApp(m, 'Final'); });
                text += `\n`;
            }
        }

        const finalMatch = fin[0];
        const evFin = finalMatch ? evaluateMatchSets(finalMatch.sets) : { hasAnyScore: false };
        if (finalMatch && finalMatch.done && evFin.hasAnyScore && (evFin.winnerSide === 'A' || evFin.winnerSide === 'B')) {
            const champ = state.dbl.pairs[evFin.winnerSide === 'A' ? finalMatch.pairA : finalMatch.pairB];
            text += `🏆 *CAMPEONES:* ${champ}\n`;
        }
    } else {
        const rows = calculateIndStandings();
        const customIndTitle = (state.ind.title || state.ind.exportTitle || '').trim();
        text = customIndTitle
            ? `🎾 *${customIndTitle.toUpperCase()}* 🎾\n_Americano Individual (${state.ind.players.length} jugadores)_\n\n`
            : `🎾 *AMERICANO INDIVIDUAL (${state.ind.players.length} JUGADORES)* 🎾\n\n`;
        rows.forEach((p, idx) => {
            const difStr = p.dif > 0 ? `+${p.dif}` : `${p.dif}`;
            text += `${idx + 1}. *${p.name}* | Dif: *${difStr}* (PF: ${p.pf} / PC: ${p.pc})\n`;
        });
    }

    const ok = await copyTextToClipboard(text.trim());
    showToast(ok ? '¡Resumen copiado para WhatsApp!' : 'No se pudo copiar al portapapeles.');
}

function openResetModal() {
    document.getElementById('reset-confirm-input').value = '';
    checkResetConfirmInput('');
    document.getElementById('reset-modal').classList.remove('hidden');
}

function closeResetModal() {
    document.getElementById('reset-modal').classList.add('hidden');
}

function checkResetConfirmInput(val) {
    const btn = document.getElementById('btn-confirm-reset');
    if (val.trim().toUpperCase() === 'REINICIAR') {
        btn.disabled = false;
        btn.className = 'px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold transition cursor-pointer';
    } else {
        btn.disabled = true;
        btn.className = 'px-4 py-2.5 rounded-xl bg-rose-600/40 text-rose-200/50 cursor-not-allowed text-sm font-bold transition';
    }
}

function confirmResetTournament() {
    const archived = archiveCurrentTournamentToHistory(true);
    closeResetModal();
    closeAndResetTimer();
    indScoreDrafts = {};
    if (state.activeMode === 'doubles') {
        state.dbl.title = '';
        state.dbl.exportTitle = '';
        state.dbl.started = false;
        state.dbl.zones = [];
        state.dbl.knockout = {
            qf: createEmptyKnockoutRound('qf', 4, state.dbl.setsMode),
            sf: createEmptyKnockoutRound('sf', 2, state.dbl.setsMode),
            f: createEmptyKnockoutRound('f', 1, state.dbl.setsMode)
        };
    } else {
        state.ind.title = '';
        state.ind.exportTitle = '';
        state.ind.started = false;
        state.ind.matches = [];
    }
    saveState();
    if (typeof clearCloudTournamentLink === 'function') clearCloudTournamentLink();
    updateIndConfigUI();
    renderIndPlayerInputs();
    updateDblConfigUI();
    renderDblPairsInputs();
    showSetupView();
    showToast(archived ? 'Torneo guardado en el historial. Listo para armar uno nuevo.' : 'Listo para armar un nuevo torneo.');
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function showToast(msg) {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = 'toast-enter pointer-events-auto bg-slate-900 border border-padel-accent/60 text-white px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-semibold flex items-center gap-2';
    t.innerHTML = `<i class="fa-solid fa-circle-check text-padel-accent"></i><span>${escapeHtml(msg)}</span>`;
    c.appendChild(t);
    setTimeout(() => {
        t.style.opacity = '0';
        t.style.transition = 'opacity 0.3s ease';
        setTimeout(() => t.remove(), 300);
    }, 2600);
}
