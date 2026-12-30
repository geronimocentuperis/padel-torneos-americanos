'use strict';

// =========================================================
// MÓDULO 1: TORNEO INDIVIDUAL (AMERICANO CONFIGURABLE)
// =========================================================
const IND_POINTS_PRESETS = [16, 20, 21, 24, 32, 0];

function getIndMaxCourts(n) {
    return window.PadelLogic.getIndMaxCourts(n);
}

function getIndPointsTarget() {
    return window.PadelLogic.parseIntOrDefault(state.ind.pointsTarget, 20);
}

function getIndActiveCourtLimit() {
    return Math.max(1, Math.min(state.ind.courtCount || 2, getIndMaxCourts(state.ind.players.length)));
}

function setIndPlayerCount(newCount) {
    if (![6, 8, 10, 12].includes(newCount)) return;
    const current = [];
    for (let i = 0; i < state.ind.playerCount; i++) {
        const el = document.getElementById(`ind-player-input-${i}`);
        current[i] = el ? el.value : (state.ind.players[i] || '');
    }
    const nextPlayers = Array(newCount).fill('');
    for (let i = 0; i < newCount; i++) {
        nextPlayers[i] = current[i] !== undefined ? current[i] : (state.ind.players[i] || '');
    }
    state.ind.playerCount = newCount;
    state.ind.players = nextPlayers;
    const maxC = getIndMaxCourts(newCount);
    if (state.ind.courtCount > maxC) state.ind.courtCount = maxC;
    document.getElementById('ind-setup-error').classList.add('hidden');
    updateIndConfigUI();
    renderIndPlayerInputs();
}

function setIndCourtCount(newCourts) {
    const maxC = getIndMaxCourts(state.ind.playerCount);
    if (newCourts < 1 || newCourts > maxC) return;
    state.ind.courtCount = newCourts;
    updateIndConfigUI();
}

function setIndPointsTarget(target) {
    const val = window.PadelLogic.parseIntOrDefault(target, 20);
    if (!IND_POINTS_PRESETS.includes(val)) return;
    state.ind.pointsTarget = val;
    updateIndConfigUI();
}

function setInd10PlayerFormat(matchesPerPlayer) {
    if (matchesPerPlayer !== 8 && matchesPerPlayer !== 10) return;
    state.ind.matchesPerPlayer10 = matchesPerPlayer;
    updateIndConfigUI();
}

function updateIndConfigUI() {
    const count = state.ind.playerCount;
    const maxC = getIndMaxCourts(count);
    if (state.ind.courtCount > maxC) state.ind.courtCount = maxC;
    const courts = state.ind.courtCount;
    const pts = getIndPointsTarget();

    [6, 8, 10, 12].forEach(c => {
        const btn = document.getElementById(`ind-btn-count-${c}`);
        if (!btn) return;
        btn.className = c === count
            ? 'py-2.5 rounded-xl font-extrabold text-sm border transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-md'
            : 'py-2.5 rounded-xl font-extrabold text-sm border transition cursor-pointer bg-padel-card text-slate-300 border-slate-700';
    });

    [1, 2, 3].forEach(c => {
        const btn = document.getElementById(`ind-btn-courts-${c}`);
        if (!btn) return;
        if (c > maxC) {
            btn.disabled = true;
            btn.className = 'py-2.5 rounded-xl font-extrabold text-xs sm:text-sm border bg-padel-dark/40 text-slate-600 border-slate-800 cursor-not-allowed opacity-50';
        } else if (c === courts) {
            btn.disabled = false;
            btn.className = 'py-2.5 rounded-xl font-extrabold text-xs sm:text-sm border transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-md';
        } else {
            btn.disabled = false;
            btn.className = 'py-2.5 rounded-xl font-extrabold text-xs sm:text-sm border transition cursor-pointer bg-padel-card text-slate-300 border-slate-700';
        }
    });

    IND_POINTS_PRESETS.forEach(p => {
        const btn = document.getElementById(`ind-btn-pts-${p}`);
        if (!btn) return;
        btn.className = p === pts
            ? 'py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-md'
            : 'py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-card text-slate-300 border-slate-700';
    });

    const perPlayer10 = state.ind.matchesPerPlayer10 === 10 ? 10 : 8;
    const box10 = document.getElementById('ind-10p-format-box');
    if (box10) {
        box10.classList.toggle('hidden', count !== 10);
    }
    [8, 10].forEach(opt => {
        const btn = document.getElementById(`ind-btn-10p-${opt}`);
        if (!btn) return;
        btn.className = opt === perPlayer10
            ? 'px-3 py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent shadow-md text-left'
            : 'px-3 py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-card text-slate-300 border-slate-700 text-left';
    });

    const matchTotals = { 6: 15, 8: 14, 10: perPlayer10 === 10 ? 25 : 20, 12: 33 };
    const perPlayer = { 6: '10 partidos', 8: '7 partidos', 10: `${perPlayer10} partidos`, 12: '11 partidos' };
    const note10 = count === 10
        ? (perPlayer10 === 10 ? ' (todos juegan con todos + 1 pareja repetida c/u)' : ' (todos juegan igual cantidad, sin repetir pareja)')
        : '';
    const ptsDesc = pts > 0 ? `a ${pts} puntos` : 'con puntaje libre';

    document.getElementById('ind-setup-title').textContent = `Inscripción de los ${count} Jugadores`;
    document.getElementById('ind-setup-subtitle').textContent = `${perPlayer[count]} exactos por jugador ${ptsDesc} en ${courts} ${courts === 1 ? 'cancha' : 'canchas'}${note10}.`;
    document.getElementById('ind-format-summary').textContent = `${perPlayer[count]} por jugador • ${matchTotals[count]} partidos totales`;
    document.getElementById('ind-courts-summary').textContent = maxC === 1 ? 'Máximo 1 cancha con 6 jugadores' : `Hasta ${maxC} canchas simultáneas`;

    const ptsSummaryEl = document.getElementById('ind-points-summary');
    if (ptsSummaryEl) {
        ptsSummaryEl.textContent = pts > 0
            ? `Autocompleta el rival sumando ${pts} puntos`
            : 'Sin autocompletado (cargás ambos puntajes)';
    }
    const titleInput = document.getElementById('ind-title-input');
    if (titleInput && !state.ind.started) {
        titleInput.value = state.ind.title || '';
    }
    const footerHintEl = document.getElementById('ind-setup-footer-hint');
    if (footerHintEl) {
        footerHintEl.textContent = pts > 0
            ? `Autocompletado a ${pts} puntos con confirmación explícita y tabla ocultable.`
            : 'Carga de puntaje libre con confirmación explícita y tabla ocultable.';
    }
}

function renderIndPlayerInputs() {
    const grid = document.getElementById('ind-players-grid');
    grid.innerHTML = '';
    for (let i = 0; i < state.ind.playerCount; i++) {
        const div = document.createElement('div');
        div.className = 'relative flex items-center';
        div.innerHTML = `
            <span class="absolute left-3 w-6 h-6 rounded-lg bg-padel-dark text-padel-accent font-bold text-xs flex items-center justify-center border border-slate-700">${i + 1}</span>
            <input type="text" id="ind-player-input-${i}" maxlength="22" placeholder="Jugador ${i + 1}" value="${escapeHtml(state.ind.players[i] || '')}"
                class="w-full pl-11 pr-3 py-2.5 rounded-xl bg-padel-dark/90 border border-slate-700 focus:border-padel-accent text-sm text-white placeholder-slate-500 outline-none transition" required />
        `;
        grid.appendChild(div);
    }
}

function fillIndSampleNames() {
    const sample = ['Martín', 'Lucas', 'Santi', 'Mateo', 'Nico', 'Fede', 'Tomi', 'Juanma', 'Agus', 'Fran', 'Leo', 'Gonza'];
    for (let i = 0; i < state.ind.playerCount; i++) {
        const el = document.getElementById(`ind-player-input-${i}`);
        if (el) el.value = sample[i];
    }
}

function clearIndNames() {
    for (let i = 0; i < state.ind.playerCount; i++) {
        const el = document.getElementById(`ind-player-input-${i}`);
        if (el) el.value = '';
    }
}

function handleStartIndividualTournament(e) {
    e.preventDefault();
    const errBox = document.getElementById('ind-setup-error');
    const errText = document.getElementById('ind-setup-error-text');
    errBox.classList.add('hidden');

    const count = state.ind.playerCount;
    const names = [];
    for (let i = 0; i < count; i++) {
        const val = document.getElementById(`ind-player-input-${i}`).value.trim();
        if (!val) {
            errText.textContent = `Falta el nombre del Jugador ${i + 1}.`;
            errBox.classList.remove('hidden');
            return;
        }
        names.push(val);
    }
    if (new Set(names.map(n => n.toLowerCase())).size !== count) {
        errText.textContent = 'No puede haber nombres repetidos.';
        errBox.classList.remove('hidden');
        return;
    }

    const matchesPerPlayer10 = state.ind.matchesPerPlayer10 === 10 ? 10 : 8;
    const rawTitle = (document.getElementById('ind-title-input')?.value || '').trim();
    state.activeMode = 'individual';
    state.ind = {
        started: true,
        title: rawTitle,
        exportTitle: rawTitle,
        playerCount: count,
        courtCount: Math.min(state.ind.courtCount, getIndMaxCourts(count)),
        pointsTarget: getIndPointsTarget(),
        matchesPerPlayer10,
        players: window.PadelLogic.shuffleArray(names),
        matches: window.PadelLogic.buildBalancedMatchPool(count, { matchesPerPlayer10 }),
        playerFilter: 'ALL',
        mobileTab: 'matches',
        standingsHidden: false
    };
    indEditingMatchId = null;
    indScoreDrafts = {};
    fillIndFreeCourts();
    saveState();
    showIndividualView();
    showToast('¡Americano individual iniciado!');
}

function getIndMetrics() {
    return window.PadelLogic.getIndPlayerMetrics(state.ind.players, state.ind.matches);
}

function fillIndFreeCourts() {
    window.PadelLogic.assignIndFreeCourts(
        state.ind.players,
        state.ind.matches,
        getIndActiveCourtLimit()
    );
}

function changeActiveIndCourtCount(newCourts) {
    const maxC = getIndMaxCourts(state.ind.players.length);
    if (newCourts < 1 || newCourts > maxC || newCourts === state.ind.courtCount) return;

    if (newCourts < state.ind.courtCount) {
        const toDeactivate = state.ind.matches.filter(m => m.status === 'PLAYING' && m.court > newCourts);
        for (const m of toDeactivate) {
            const draft = indScoreDrafts[m.id];
            const hasDraft = draft && ((draft.a ?? '') !== '' || (draft.b ?? '') !== '');
            if (hasDraft) {
                showToast(`Confirmá o limpiá el puntaje de Cancha ${m.court} antes de quitarla.`);
                return;
            }
        }
        for (const m of toDeactivate) {
            delete indScoreDrafts[m.id];
            m.status = 'PENDING';
            m.court = null;
        }
    }

    state.ind.courtCount = newCourts;
    fillIndFreeCourts();
    saveState();
    updateIndHeaderAndBadges();
    renderIndUI();
    showToast(`Canchas activas: ${newCourts}`);
}

function swapIndCourt(courtNum) {
    const cur = state.ind.matches.find(m => m.status === 'PLAYING' && m.court === courtNum);
    if (!cur) return;
    const prevKey = window.PadelLogic.getMatchPairKey(cur.teamA, cur.teamB);
    delete indScoreDrafts[cur.id];
    cur.status = 'PENDING';
    cur.court = null;

    const assigned = window.PadelLogic.assignIndFreeCourts(
        state.ind.players,
        state.ind.matches,
        getIndActiveCourtLimit(),
        { targetCourts: [courtNum], excludeKey: prevKey }
    );
    if (assigned.length > 0) {
        saveState();
        renderIndUI();
        showToast(`Cancha ${courtNum} actualizada.`);
    } else {
        cur.status = 'PLAYING';
        cur.court = courtNum;
        showToast('No hay otro cruce disponible con jugadores libres.');
    }
}

function forceIndMatch(matchId) {
    const target = state.ind.matches.find(m => m.id === matchId && m.status === 'PENDING');
    if (!target) return;
    const metrics = getIndMetrics();
    if ([...target.teamA, ...target.teamB].some(p => metrics.inCourt[p])) {
        showToast('Algún jugador de ese cruce está en cancha.');
        return;
    }
    const maxC = getIndActiveCourtLimit();
    let freeC = null;
    for (let c = 1; c <= maxC; c++) {
        if (!state.ind.matches.some(m => m.status === 'PLAYING' && m.court === c)) {
            freeC = c;
            break;
        }
    }
    if (!freeC) {
        for (let c = 1; c <= maxC; c++) {
            const active = state.ind.matches.find(m => m.status === 'PLAYING' && m.court === c);
            const draft = active ? indScoreDrafts[active.id] : null;
            const hasDraft = draft && ((draft.a ?? '') !== '' || (draft.b ?? '') !== '');
            if (active && active.scoreA === null && active.scoreB === null && !hasDraft) {
                delete indScoreDrafts[active.id];
                active.status = 'PENDING';
                active.court = null;
                freeC = c;
                break;
            }
        }
        if (!freeC) {
            showToast('Terminá primero un partido en cancha.');
            return;
        }
    }
    target.status = 'PLAYING';
    target.court = freeC;
    saveState();
    renderIndUI();
}

function updateIndHeaderAndBadges() {
    const courts = getIndActiveCourtLimit();
    const pts = getIndPointsTarget();
    const ptsSub = pts > 0 ? `Suma ${pts} con confirmación` : 'Puntaje libre con confirmación';
    const customTitle = (state.ind.title || state.ind.exportTitle || '').trim();
    if (customTitle) {
        document.getElementById('header-title').textContent = customTitle;
        document.getElementById('header-subtitle').textContent = `Americano ${state.ind.players.length} • ${courts} ${courts === 1 ? 'Cancha' : 'Canchas'} • ${ptsSub}`;
    } else {
        document.getElementById('header-title').innerHTML = `AMERICANO <span class="text-padel-accent">${state.ind.players.length}</span>`;
        document.getElementById('header-subtitle').textContent = `${courts} ${courts === 1 ? 'Cancha' : 'Canchas'} • ${ptsSub}`;
    }

    const badgeEl = document.getElementById('ind-courts-score-badge');
    if (badgeEl) {
        badgeEl.textContent = pts > 0
            ? `Autocompleta a ${pts} • Confirmá para rotar`
            : 'Puntaje libre • Confirmá para rotar';
    }

    const maxC = getIndMaxCourts(state.ind.players.length);
    const liveSelector = document.getElementById('ind-live-courts-selector');
    if (liveSelector) {
        liveSelector.innerHTML = [1, 2, 3].filter(c => c <= maxC).map(c => `
            <button type="button" onclick="changeActiveIndCourtCount(${c})" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${c === courts ? 'bg-padel-accent text-padel-dark' : 'text-slate-300 hover:text-white'}">
                ${c} ${c === 1 ? 'Cancha' : 'Canchas'}
            </button>
        `).join('');
    }
}

function refreshIndPlayerFilterOptions() {
    const sel = document.getElementById('ind-player-filter');
    if (!sel) return;
    sel.innerHTML = `<option value="ALL">Todos los jugadores</option>` + state.ind.players.map((n, i) => `<option value="${i}">${escapeHtml(n)}</option>`).join('');
    sel.value = state.ind.playerFilter || 'ALL';
}

function showIndividualView() {
    document.getElementById('setup-view').classList.add('hidden');
    document.getElementById('doubles-view').classList.add('hidden');
    document.getElementById('individual-view').classList.remove('hidden');
    document.getElementById('header-actions').classList.remove('hidden');

    updateIndHeaderAndBadges();
    refreshIndPlayerFilterOptions();
    applyIndStandingsVisibility();
    applyIndMobileTab();
    renderIndUI();
    window.scrollTo({ top: 0, behavior: 'auto' });
}

function openIndPlayersModal() {
    const listEl = document.getElementById('ind-edit-players-list');
    const errBox = document.getElementById('ind-edit-players-error');
    if (errBox) errBox.classList.add('hidden');
    listEl.innerHTML = state.ind.players.map((name, i) => `
        <div class="relative flex items-center">
            <span class="absolute left-3 w-6 h-6 rounded-lg bg-padel-dark text-padel-accent font-bold text-xs flex items-center justify-center border border-slate-700">${i + 1}</span>
            <input type="text" id="ind-live-player-input-${i}" maxlength="22" value="${escapeHtml(name)}" placeholder="Jugador ${i + 1}"
                class="w-full pl-11 pr-3 py-2 rounded-xl bg-padel-dark border border-slate-600 focus:border-padel-accent text-sm text-white outline-none" />
        </div>
    `).join('');
    document.getElementById('ind-players-modal').classList.remove('hidden');
}

function closeIndPlayersModal() {
    document.getElementById('ind-players-modal').classList.add('hidden');
}

function saveIndPlayersNames(e) {
    e.preventDefault();
    const errBox = document.getElementById('ind-edit-players-error');
    const errText = document.getElementById('ind-edit-players-error-text');
    errBox.classList.add('hidden');

    const nextNames = [];
    for (let i = 0; i < state.ind.players.length; i++) {
        const val = (document.getElementById(`ind-live-player-input-${i}`)?.value || '').trim();
        if (!val) {
            errText.textContent = `Falta el nombre del Jugador ${i + 1}.`;
            errBox.classList.remove('hidden');
            return;
        }
        nextNames.push(val);
    }
    if (new Set(nextNames.map(n => n.toLowerCase())).size !== nextNames.length) {
        errText.textContent = 'No puede haber nombres repetidos.';
        errBox.classList.remove('hidden');
        return;
    }

    state.ind.players = nextNames;
    saveState();
    closeIndPlayersModal();
    refreshIndPlayerFilterOptions();
    renderIndUI();
    showToast('Nombres actualizados sin reiniciar los partidos.');
}

function toggleIndStandingsVisibility() {
    state.ind.standingsHidden = !state.ind.standingsHidden;
    saveState();
    applyIndStandingsVisibility();
    if (typeof isTvModeActive === 'function' && isTvModeActive()) renderTvModeContent();
}

function applyIndStandingsVisibility() {
    const hidden = !!state.ind.standingsHidden;
    document.getElementById('ind-standings-visible-card').classList.toggle('hidden', hidden);
    document.getElementById('ind-standings-hidden-card').classList.toggle('hidden', !hidden);
    document.getElementById('ind-toggle-standings-icon').className = hidden ? 'fa-solid fa-eye text-padel-accent' : 'fa-solid fa-eye-slash text-amber-300';
    document.getElementById('ind-toggle-standings-text').textContent = hidden ? 'Mostrar Tabla' : 'Ocultar Tabla';
}

function setIndMobileTab(tab) {
    state.ind.mobileTab = tab;
    saveState();
    applyIndMobileTab();
}

function applyIndMobileTab() {
    const isM = state.ind.mobileTab === 'matches';
    const matchesCol = document.getElementById('ind-matches-column');
    const standingsCol = document.getElementById('ind-standings-column');
    const toggleBtn = document.getElementById('ind-toggle-standings-btn');
    matchesCol.classList.toggle('hidden', !isM);
    matchesCol.classList.toggle('lg:block', true);
    standingsCol.classList.toggle('hidden', isM);
    standingsCol.classList.toggle('lg:block', true);
    if (toggleBtn) {
        toggleBtn.classList.toggle('hidden', isM);
        toggleBtn.classList.toggle('lg:flex', true);
    }
    document.getElementById('ind-mobile-tab-matches').className = isM ? 'py-1.5 px-2.5 rounded-lg text-xs font-bold bg-padel-accent text-padel-dark' : 'py-1.5 px-2.5 rounded-lg text-xs font-bold text-slate-300';
    document.getElementById('ind-mobile-tab-standings').className = !isM ? 'py-1.5 px-2.5 rounded-lg text-xs font-bold bg-padel-accent text-padel-dark' : 'py-1.5 px-2.5 rounded-lg text-xs font-bold text-slate-300';
}

function setIndPlayerFilter(val) {
    state.ind.playerFilter = val;
    saveState();
    renderIndPending();
    renderIndCompleted();
}

function renderIndUI() {
    renderIndCourtsAndWaiting();
    renderIndPending();
    renderIndCompleted();
    renderIndStandings();
    updateIndProgress();
    if (typeof isTvModeActive === 'function' && isTvModeActive()) {
        renderTvModeContent();
    }
}

function renderIndCourtsAndWaiting() {
    const container = document.getElementById('ind-active-courts-container');
    const maxC = getIndActiveCourtLimit();
    container.className = maxC === 1 ? 'grid grid-cols-1 gap-3.5' : 'grid grid-cols-1 md:grid-cols-2 gap-3.5';
    const html = [];
    const hasPending = state.ind.matches.some(x => x.status === 'PENDING');
    const otherPlaying = state.ind.matches.some(x => x.status === 'PLAYING');
    for (let c = 1; c <= maxC; c++) {
        const m = state.ind.matches.find(x => x.status === 'PLAYING' && x.court === c);
        if (!m) {
            if (hasPending && otherPlaying) {
                html.push(`
                    <div class="rounded-xl bg-padel-dark/70 border border-dashed border-slate-700 p-4 flex flex-col items-center justify-center text-center gap-1.5">
                        <span class="text-xs font-bold text-slate-300"><i class="fa-regular fa-clock mr-1.5 text-amber-400"></i>Cancha ${c} Libre</span>
                        <span class="text-[11px] text-slate-400">Esperando cierre de la otra cancha para rotar sin repetir rivales</span>
                    </div>
                `);
            } else {
                html.push(`<div class="rounded-xl bg-padel-dark/70 border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">Cancha ${c} Libre</div>`);
            }
            continue;
        }
        const draft = indScoreDrafts[m.id] || {
            a: m.scoreA !== null && m.scoreA !== undefined ? String(m.scoreA) : '',
            b: m.scoreB !== null && m.scoreB !== undefined ? String(m.scoreB) : ''
        };
        html.push(`
            <div class="rounded-xl bg-padel-dark border border-slate-600 p-3.5 shadow-md space-y-2.5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold uppercase px-2.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 border border-sky-500/40">Cancha ${c} • #${m.matchNumber}</span>
                    <button type="button" onclick="swapIndCourt(${c})" class="text-[11px] text-slate-400 hover:text-padel-accent font-semibold cursor-pointer"><i class="fa-solid fa-shuffle"></i> Cambiar</button>
                </div>
                <div class="grid grid-cols-11 items-center gap-1.5">
                    <div class="col-span-4 text-xs sm:text-sm font-bold text-white truncate"><div>${escapeHtml(state.ind.players[m.teamA[0]])}</div><div>${escapeHtml(state.ind.players[m.teamA[1]])}</div></div>
                    <div class="col-span-3 flex items-center justify-center gap-1">
                        <input type="text" id="ind-court-a-${m.id}" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="-" value="${escapeHtml(draft.a)}"
                            oninput="handleIndDraftScore('${m.id}','a',this)"
                            onkeydown="if(event.key==='Enter'){event.preventDefault();confirmIndScore('${m.id}');}"
                            class="w-11 h-11 text-center font-black text-lg rounded-xl bg-padel-card border border-slate-500 focus:border-padel-accent text-white outline-none" />
                        <span class="text-slate-500 font-bold">:</span>
                        <input type="text" id="ind-court-b-${m.id}" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="-" value="${escapeHtml(draft.b)}"
                            oninput="handleIndDraftScore('${m.id}','b',this)"
                            onkeydown="if(event.key==='Enter'){event.preventDefault();confirmIndScore('${m.id}');}"
                            class="w-11 h-11 text-center font-black text-lg rounded-xl bg-padel-card border border-slate-500 focus:border-padel-accent text-white outline-none" />
                    </div>
                    <div class="col-span-4 text-right text-xs sm:text-sm font-bold text-white truncate"><div>${escapeHtml(state.ind.players[m.teamB[0]])}</div><div>${escapeHtml(state.ind.players[m.teamB[1]])}</div></div>
                </div>
                <button type="button" onclick="confirmIndScore('${m.id}')" class="w-full py-2 rounded-xl bg-padel-accent hover:bg-padel-accentHover text-padel-dark font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm">
                    <i class="fa-solid fa-check"></i> Confirmar resultado
                </button>
            </div>
        `);
    }
    container.innerHTML = html.join('');

    const metrics = getIndMetrics();
    const doneCount = state.ind.matches.filter(x => x.status === 'DONE').length;
    const waiting = state.ind.players.map((name, idx) => ({ idx, name, pj: metrics.gamesPlayed[idx], seq: metrics.lastFinishedSeq[idx] }))
        .filter(p => !metrics.inCourt[p.idx]).sort((a, b) => a.pj - b.pj || a.seq - b.seq);
    const box = document.getElementById('ind-waiting-players-box');
    const list = document.getElementById('ind-waiting-players-list');
    box.classList.toggle('hidden', waiting.length === 0);
    list.innerHTML = waiting.map((p, idx) => {
        const rested = p.seq > 0 && (doneCount - p.seq) >= 2;
        return `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${idx < 4 ? 'bg-amber-400/15 text-amber-200 border border-amber-400/30' : 'bg-slate-800 text-slate-300 border border-slate-700'}">
            <span class="text-[10px] font-black">${idx + 1}°</span> ${escapeHtml(p.name)} <span class="text-[10px] text-slate-400">(${p.pj} PJ)</span>${rested ? '<span class="text-[10px] font-bold text-emerald-300">• Descansó</span>' : ''}
        </span>
    `;
    }).join('');
}

function handleIndDraftScore(matchId, side, inputEl) {
    const target = getIndPointsTarget();
    const res = window.PadelLogic.getIndAutoComplementScore(inputEl.value, target);
    if (!indScoreDrafts[matchId]) indScoreDrafts[matchId] = { a: '', b: '' };
    const otherSide = side === 'a' ? 'b' : 'a';
    const otherEl = document.getElementById(`ind-court-${otherSide}-${matchId}`);

    if (res.empty) {
        inputEl.value = '';
        indScoreDrafts[matchId][side] = '';
        if (target > 0) {
            indScoreDrafts[matchId][otherSide] = '';
            if (otherEl) otherEl.value = '';
        }
        return;
    }

    inputEl.value = res.val;
    indScoreDrafts[matchId][side] = res.val;
    if (res.comp !== null) {
        indScoreDrafts[matchId][otherSide] = res.comp;
        if (otherEl) otherEl.value = res.comp;
    }
}

function confirmIndScore(matchId) {
    const m = state.ind.matches.find(x => x.id === matchId);
    if (!m) return;
    const elA = document.getElementById(`ind-court-a-${matchId}`);
    const elB = document.getElementById(`ind-court-b-${matchId}`);
    const draft = indScoreDrafts[matchId] || {
        a: elA ? elA.value : '',
        b: elB ? elB.value : ''
    };

    if (draft.a === '' || draft.b === '') {
        showToast('Completá ambos puntajes antes de confirmar.');
        return;
    }
    const scoreA = parseInt(draft.a, 10);
    const scoreB = parseInt(draft.b, 10);
    if (Number.isNaN(scoreA) || Number.isNaN(scoreB) || scoreA < 0 || scoreB < 0) {
        showToast('Ingresá puntajes válidos.');
        return;
    }

    delete indScoreDrafts[matchId];
    m.scoreA = scoreA;
    m.scoreB = scoreB;
    const maxOrd = state.ind.matches.reduce((mx, x) => Math.max(mx, x.completedOrder || 0), 0);
    m.status = 'DONE';
    m.completedOrder = maxOrd + 1;
    fillIndFreeCourts();
    saveState();
    renderIndUI();
    showToast(`Resultado confirmado: ${scoreA} a ${scoreB}`);
}

function renderIndPending() {
    const container = document.getElementById('ind-pending-queue');
    const metrics = getIndMetrics();
    const doneCount = state.ind.matches.filter(m => m.status === 'DONE').length;
    let list = state.ind.matches
        .filter(m => m.status === 'PENDING')
        .map(m => ({ match: m, score: window.PadelLogic.scoreIndCandidate(m, metrics, doneCount + 1) }))
        .sort((a, b) => b.score - a.score);
    if (state.ind.playerFilter !== 'ALL') {
        const pIdx = parseInt(state.ind.playerFilter, 10);
        list = list.filter(x => x.match.teamA.includes(pIdx) || x.match.teamB.includes(pIdx));
    }
    container.innerHTML = list.length ? list.map(({ match, score }) => {
        const ready = score > -Infinity;
        return `
            <div class="rounded-xl bg-padel-dark/80 border ${ready ? 'border-emerald-700/40' : 'border-slate-800'} px-3 py-2 flex items-center justify-between gap-2">
                <div class="min-w-0 text-xs sm:text-sm font-bold text-white truncate">
                    <span class="text-[10px] text-slate-500 mr-1">#${match.matchNumber}</span>
                    ${escapeHtml(state.ind.players[match.teamA[0]])}/${escapeHtml(state.ind.players[match.teamA[1]])}
                    <span class="text-padel-accent mx-1">vs</span>
                    ${escapeHtml(state.ind.players[match.teamB[0]])}/${escapeHtml(state.ind.players[match.teamB[1]])}
                </div>
                ${ready ? `<button type="button" onclick="forceIndMatch('${match.id}')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-padel-accent hover:text-padel-dark text-[11px] font-bold transition cursor-pointer shrink-0">Subir</button>` : ''}
            </div>
        `;
    }).join('') : `<p class="text-xs text-slate-400 text-center py-3">Sin partidos pendientes.</p>`;
}

function renderIndCompleted() {
    const container = document.getElementById('ind-completed-matches');
    let done = state.ind.matches.filter(m => m.status === 'DONE').sort((a, b) => (b.completedOrder || 0) - (a.completedOrder || 0));
    if (state.ind.playerFilter !== 'ALL') {
        const pIdx = parseInt(state.ind.playerFilter, 10);
        done = done.filter(m => m.teamA.includes(pIdx) || m.teamB.includes(pIdx));
    }
    container.innerHTML = done.length ? done.map(m => {
        if (indEditingMatchId === m.id) {
            return `
                <div class="rounded-xl bg-padel-dark border-2 border-sky-400/70 p-3 space-y-2">
                    <div class="flex items-center justify-between text-[10px] font-extrabold text-sky-300 uppercase">
                        <span>Editando #${m.matchNumber}</span>
                        <button type="button" onclick="indEditingMatchId=null;renderIndCompleted()" class="text-slate-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div class="grid grid-cols-11 items-center gap-1 text-xs">
                        <div class="col-span-4 font-bold truncate">${escapeHtml(state.ind.players[m.teamA[0]])} / ${escapeHtml(state.ind.players[m.teamA[1]])}</div>
                        <div class="col-span-3 flex items-center justify-center gap-1">
                            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" id="ind-edit-a-${m.id}" value="${m.scoreA}" oninput="syncIndEditScore('${m.id}','A',this)" class="w-10 h-8 text-center font-black rounded-lg bg-padel-card border border-sky-400 text-white outline-none" />
                            <span>:</span>
                            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" id="ind-edit-b-${m.id}" value="${m.scoreB}" oninput="syncIndEditScore('${m.id}','B',this)" class="w-10 h-8 text-center font-black rounded-lg bg-padel-card border border-sky-400 text-white outline-none" />
                        </div>
                        <div class="col-span-4 text-right font-bold truncate">${escapeHtml(state.ind.players[m.teamB[0]])} / ${escapeHtml(state.ind.players[m.teamB[1]])}</div>
                    </div>
                    <div class="flex justify-end gap-2">
                        <button type="button" onclick="indEditingMatchId=null;renderIndCompleted()" class="px-2.5 py-1 rounded-lg bg-slate-800 text-[11px] font-semibold">Cancelar</button>
                        <button type="button" onclick="saveIndDirectEdit('${m.id}')" class="px-3 py-1 rounded-lg bg-padel-accent text-padel-dark text-[11px] font-extrabold">Guardar</button>
                    </div>
                </div>
            `;
        }
        return `
            <div class="rounded-xl bg-padel-dark/90 border border-emerald-800/40 p-3 space-y-1.5">
                <div class="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Cancha ${m.court || '-'} • #${m.matchNumber}</span>
                    <button type="button" onclick="indEditingMatchId='${m.id}';renderIndCompleted()" class="text-slate-400 hover:text-sky-400 font-semibold cursor-pointer"><i class="fa-solid fa-pen-to-square"></i> Editar</button>
                </div>
                <div class="grid grid-cols-11 items-center gap-1 text-xs">
                    <div class="col-span-4 font-bold truncate ${m.scoreA > m.scoreB ? 'text-padel-accent' : 'text-slate-200'}"><div>${escapeHtml(state.ind.players[m.teamA[0]])}</div><div>${escapeHtml(state.ind.players[m.teamA[1]])}</div></div>
                    <div class="col-span-3 text-center font-black text-sm bg-padel-card py-1 rounded-lg border border-slate-700">${m.scoreA} : ${m.scoreB}</div>
                    <div class="col-span-4 text-right font-bold truncate ${m.scoreB > m.scoreA ? 'text-padel-accent' : 'text-slate-200'}"><div>${escapeHtml(state.ind.players[m.teamB[0]])}</div><div>${escapeHtml(state.ind.players[m.teamB[1]])}</div></div>
                </div>
            </div>
        `;
    }).join('') : `<p class="col-span-full text-xs text-slate-400 text-center py-3">Sin partidos finalizados.</p>`;
}

function syncIndEditScore(matchId, side, inputEl) {
    const target = getIndPointsTarget();
    const res = window.PadelLogic.getIndAutoComplementScore(inputEl.value, target);
    const otherEl = document.getElementById(`ind-edit-${side === 'A' ? 'b' : 'a'}-${matchId}`);
    if (res.empty) {
        inputEl.value = '';
        if (target > 0 && otherEl) otherEl.value = '';
        return;
    }
    inputEl.value = res.val;
    if (res.comp !== null && otherEl) otherEl.value = res.comp;
}

function saveIndDirectEdit(matchId) {
    const m = state.ind.matches.find(x => x.id === matchId);
    const a = document.getElementById(`ind-edit-a-${matchId}`);
    const b = document.getElementById(`ind-edit-b-${matchId}`);
    if (!m || !a || !b || a.value === '' || b.value === '') {
        showToast('Completá ambos puntajes.');
        return;
    }
    const target = getIndPointsTarget();
    const maxScore = target > 0 ? target : 99;
    m.scoreA = Math.max(0, Math.min(maxScore, parseInt(a.value, 10) || 0));
    m.scoreB = Math.max(0, Math.min(maxScore, parseInt(b.value, 10) || 0));
    m.status = 'DONE';
    indEditingMatchId = null;
    saveState();
    renderIndCompleted();
    renderIndStandings();
    if (typeof isTvModeActive === 'function' && isTvModeActive()) renderTvModeContent();
    showToast('Resultado editado.');
}

function calculateIndStandings() {
    return window.PadelLogic.calculateIndStandings(state.ind.players, state.ind.matches);
}

function renderIndStandings() {
    const tbody = document.getElementById('ind-standings-tbody');
    tbody.innerHTML = calculateIndStandings().map((p, i) => {
        const difStr = p.dif > 0 ? `+${p.dif}` : `${p.dif}`;
        const posBadgeClass = i === 0
            ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 font-black text-xs'
            : i === 1
                ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-700 text-slate-200 border border-slate-500 font-black text-xs'
                : i === 2
                    ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-black text-xs'
                    : 'font-bold text-xs text-slate-400';
        return `
            <tr onclick="openIndPlayerDetailModal(${p.idx})" class="hover:bg-slate-800/60 transition cursor-pointer ${i === 0 ? 'bg-slate-800/30' : ''}" title="Ver detalle de ${escapeHtml(p.name)}">
                <td class="py-2.5 pl-3 pr-1 text-center"><span class="${posBadgeClass}">${i + 1}</span></td>
                <td class="py-2.5 px-2 font-bold text-white truncate max-w-[120px]">
                    <span class="inline-flex items-center gap-1.5">
                        <span class="truncate">${escapeHtml(p.name)}</span>
                        <i class="fa-solid fa-chevron-right text-[9px] text-slate-500"></i>
                    </span>
                </td>
                <td class="py-2.5 px-1 text-center text-slate-300">${p.pj}</td>
                <td class="py-2.5 px-1 text-center text-slate-300">${p.pf}</td>
                <td class="py-2.5 px-1 text-center text-slate-400">${p.pc}</td>
                <td class="py-2.5 pl-1 pr-3 text-right font-black ${p.dif > 0 ? 'text-padel-accent' : p.dif < 0 ? 'text-rose-400' : 'text-slate-400'}">${difStr}</td>
            </tr>
        `;
    }).join('');
}

function openIndPlayerDetailModal(playerIdx) {
    const name = state.ind.players[playerIdx];
    if (!name) return;

    const standings = calculateIndStandings();
    const pos = standings.findIndex(r => r.idx === playerIdx) + 1;
    const row = standings[pos - 1] || { pj: 0, pf: 0, pc: 0, dif: 0 };

    let pg = 0;
    let pe = 0;
    let pp = 0;
    const doneMatches = [];
    const playingMatches = [];
    const pendingMatches = [];
    const playedPartners = [];
    const pendingPartners = [];

    state.ind.matches.forEach(m => {
        const inA = m.teamA.includes(playerIdx);
        const inB = m.teamB.includes(playerIdx);
        if (!inA && !inB) return;

        const myTeam = inA ? m.teamA : m.teamB;
        const oppTeam = inA ? m.teamB : m.teamA;
        const partnerIdx = myTeam[0] === playerIdx ? myTeam[1] : myTeam[0];
        const partnerName = state.ind.players[partnerIdx];
        const oppNames = oppTeam.map(i => state.ind.players[i]).join(' / ');
        const myScore = inA ? m.scoreA : m.scoreB;
        const oppScore = inA ? m.scoreB : m.scoreA;

        const info = {
            matchNumber: m.matchNumber,
            court: m.court,
            partnerName,
            oppNames,
            myScore,
            oppScore,
            completedOrder: m.completedOrder || 0
        };

        if (m.status === 'DONE' && myScore !== null && oppScore !== null) {
            if (myScore > oppScore) pg++;
            else if (myScore < oppScore) pp++;
            else pe++;
            doneMatches.push(info);
            playedPartners.push(partnerName);
        } else if (m.status === 'PLAYING') {
            playingMatches.push(info);
            pendingPartners.push(partnerName);
        } else {
            pendingMatches.push(info);
            pendingPartners.push(partnerName);
        }
    });

    doneMatches.sort((a, b) => b.completedOrder - a.completedOrder);

    document.getElementById('ind-detail-player-name').textContent = name;
    document.getElementById('ind-detail-player-pos').textContent = `${pos}° puesto • ${row.pj} PJ • ${pg}G / ${pe}E / ${pp}P`;

    const difStr = row.dif > 0 ? `+${row.dif}` : `${row.dif}`;
    document.getElementById('ind-detail-stats').innerHTML = `
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-slate-400">PJ</div>
            <div class="text-base font-black text-white">${row.pj}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-slate-400">G/E/P</div>
            <div class="text-base font-black text-sky-300">${pg}/${pe}/${pp}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-slate-400">PF / PC</div>
            <div class="text-base font-black text-slate-200">${row.pf}/${row.pc}</div>
        </div>
        <div class="rounded-xl bg-padel-dark border border-slate-700 p-2.5 text-center">
            <div class="text-[10px] font-bold uppercase text-slate-400">Dif</div>
            <div class="text-base font-black ${row.dif > 0 ? 'text-padel-accent' : row.dif < 0 ? 'text-rose-400' : 'text-slate-300'}">${difStr}</div>
        </div>
    `;

    document.getElementById('ind-detail-partners').innerHTML = `
        <div class="space-y-1.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Ya jugó con (${playedPartners.length})</div>
            <div class="flex flex-wrap gap-1.5">
                ${playedPartners.length
                    ? playedPartners.map(n => `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs font-semibold">${escapeHtml(n)}</span>`).join('')
                    : '<span class="text-xs text-slate-500">Ninguno todavía</span>'}
            </div>
        </div>
        <div class="space-y-1.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Le falta jugar con (${pendingPartners.length})</div>
            <div class="flex flex-wrap gap-1.5">
                ${pendingPartners.length
                    ? pendingPartners.map(n => `<span class="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs font-semibold">${escapeHtml(n)}</span>`).join('')
                    : '<span class="text-xs text-slate-500">Completó todas sus parejas</span>'}
            </div>
        </div>
    `;

    const sections = [];
    if (playingMatches.length) {
        sections.push(`
            <div class="space-y-1.5">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-padel-accent">En cancha ahora</div>
                ${playingMatches.map(m => `
                    <div class="rounded-xl bg-padel-dark border border-padel-accent/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span class="font-bold text-white truncate">Con <span class="text-padel-accent">${escapeHtml(m.partnerName)}</span> vs ${escapeHtml(m.oppNames)}</span>
                        <span class="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 font-bold shrink-0">Cancha ${m.court}</span>
                    </div>
                `).join('')}
            </div>
        `);
    }

    sections.push(`
        <div class="space-y-1.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">Partidos jugados (${doneMatches.length})</div>
            ${doneMatches.length ? doneMatches.map(m => {
                const win = m.myScore > m.oppScore;
                const draw = m.myScore === m.oppScore;
                const badgeCls = win
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : (draw ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-rose-500/15 text-rose-300 border-rose-500/30');
                return `
                    <div class="rounded-xl bg-padel-dark/90 border border-slate-700/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div class="min-w-0 truncate">
                            <span class="text-slate-500 mr-1">#${m.matchNumber}</span>
                            <span class="font-bold text-white">con ${escapeHtml(m.partnerName)}</span>
                            <span class="text-slate-400"> vs ${escapeHtml(m.oppNames)}</span>
                        </div>
                        <span class="px-2 py-0.5 rounded-lg border font-black shrink-0 ${badgeCls}">${m.myScore} : ${m.oppScore}</span>
                    </div>
                `;
            }).join('') : '<p class="text-xs text-slate-500">Sin partidos finalizados todavía.</p>'}
        </div>
    `);

    if (pendingMatches.length) {
        sections.push(`
            <div class="space-y-1.5">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Próximos partidos (${pendingMatches.length})</div>
                ${pendingMatches.map(m => `
                    <div class="rounded-xl bg-padel-dark/60 border border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <div class="min-w-0 truncate text-slate-300">
                            <span class="text-slate-500 mr-1">#${m.matchNumber}</span>
                            con <strong class="text-white">${escapeHtml(m.partnerName)}</strong> vs ${escapeHtml(m.oppNames)}
                        </div>
                    </div>
                `).join('')}
            </div>
        `);
    }

    document.getElementById('ind-detail-matches').innerHTML = sections.join('');
    document.getElementById('ind-player-detail-modal').classList.remove('hidden');
    if (typeof syncBodyScrollLock === 'function') syncBodyScrollLock();
}

function closeIndPlayerDetailModal() {
    const modal = document.getElementById('ind-player-detail-modal');
    if (modal) modal.classList.add('hidden');
    if (typeof syncBodyScrollLock === 'function') syncBodyScrollLock();
}

function updateIndProgress() {
    const total = state.ind.matches.length;
    const done = state.ind.matches.filter(m => m.status === 'DONE').length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    document.getElementById('ind-progress-label').textContent = `${done} / ${total} Partidos (${pct}%)`;
    document.getElementById('ind-progress-bar').style.width = `${pct}%`;
    document.getElementById('ind-count-pending').textContent = state.ind.matches.filter(m => m.status === 'PENDING').length;
    document.getElementById('ind-count-done').textContent = done;
    const finished = total > 0 && done === total;
    document.getElementById('ind-finished-banner').classList.toggle('hidden', !finished);
    if (finished) {
        const top = calculateIndStandings()[0];
        document.getElementById('ind-finished-winner').textContent = top ? top.name : '';
    }
}
