'use strict';

// =========================================================
// MÓDULO 2: TORNEO DE DUPLAS (ORDEN EQUILIBRADO + SIN SALTO)
// =========================================================
function getZoneOptionsForPairs(pairsCount) {
    return window.PadelLogic.getZoneOptionsForPairs(pairsCount);
}

function getQualOptionsForZoneConfig(pairsCount, zonesCount) {
    return window.PadelLogic.getQualOptionsForZoneConfig(pairsCount, zonesCount);
}

function setDblPairsCount(count) {
    if (![8, 10, 12, 16].includes(count)) return;
    const cur = [];
    for (let i = 0; i < state.dbl.pairsCount; i++) {
        const el = document.getElementById(`dbl-pair-input-${i}`);
        cur[i] = el ? el.value : (state.dbl.pairs[i] || '');
    }
    const next = Array(count).fill('');
    for (let i = 0; i < count; i++) {
        next[i] = cur[i] !== undefined ? cur[i] : (state.dbl.pairs[i] || '');
    }

    state.dbl.pairsCount = count;
    state.dbl.pairs = next;

    const zoneOpts = getZoneOptionsForPairs(count);
    if (!zoneOpts.includes(state.dbl.zonesCount)) state.dbl.zonesCount = zoneOpts[0];

    if (count === 8 || count === 10) {
        state.dbl.gamesTarget = 4;
    }

    updateDblConfigUI();
    renderDblPairsInputs();
}

function setDblZonesCount(zCount) {
    state.dbl.zonesCount = zCount;
    updateDblConfigUI();
}

function setDblQualificationRule(ruleVal) {
    state.dbl.qualRule = ruleVal;
    updateDblConfigUI();
}

function updateDblMatchFormatFromUI() {
    state.dbl.setsMode = document.getElementById('dbl-sets-mode').value;
    state.dbl.gamesTarget = window.PadelLogic.parseIntOrDefault(document.getElementById('dbl-games-target').value, 6);
    state.dbl.tbAt = document.getElementById('dbl-tb-at').value;
    state.dbl.tbRule = document.getElementById('dbl-tb-rule').value;
    updateDblConfigUI();
}

function updateDblPointsConfig() {
    const { parseIntOrDefault } = window.PadelLogic;
    state.dbl.ptsWin = parseIntOrDefault(document.getElementById('dbl-pts-win').value, 3);
    state.dbl.ptsDraw = parseIntOrDefault(document.getElementById('dbl-pts-draw').value, 1);
    state.dbl.ptsLoss = parseIntOrDefault(document.getElementById('dbl-pts-loss').value, 0);
}

function getMatchFormatSummaryString(dbl = state.dbl) {
    const setTxt = dbl.setsMode === 'BO3' ? 'Al mejor de 3 sets' : 'A 1 set';
    const tbEndTxt = dbl.tbRule === 'SUDDEN_7' ? 'muerte a 7' : 'dif. de 2';
    return `${setTxt} (${dbl.gamesTarget} games) • TB ${dbl.tbAt} (${tbEndTxt})`;
}

function updateDblConfigUI() {
    const pCount = state.dbl.pairsCount;
    [8, 10, 12, 16].forEach(c => {
        const btn = document.getElementById(`dbl-btn-pairs-${c}`);
        if (!btn) return;
        btn.className = c === pCount
            ? 'py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-accent text-padel-dark border-padel-accent'
            : 'py-2 rounded-xl font-extrabold text-xs border transition cursor-pointer bg-padel-card text-slate-300 border-slate-700';
    });

    const zoneOpts = getZoneOptionsForPairs(pCount);
    if (!zoneOpts.includes(state.dbl.zonesCount)) state.dbl.zonesCount = zoneOpts[0];

    const zSelect = document.getElementById('dbl-zones-select');
    zSelect.innerHTML = zoneOpts.map(z => {
        const perZone = (pCount / z).toFixed(0);
        return `<option value="${z}">${z} Zonas (${perZone} parejas c/u)</option>`;
    }).join('');
    zSelect.value = state.dbl.zonesCount;

    const qualOpts = getQualOptionsForZoneConfig(pCount, state.dbl.zonesCount);
    if (!qualOpts.some(o => o.value === state.dbl.qualRule)) {
        state.dbl.qualRule = qualOpts[0].value;
    }
    const qSelect = document.getElementById('dbl-qual-select');
    qSelect.innerHTML = qualOpts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
    qSelect.value = state.dbl.qualRule;

    document.getElementById('dbl-sets-mode').value = state.dbl.setsMode;
    document.getElementById('dbl-games-target').value = String(state.dbl.gamesTarget);

    // Sincronizar opciones válidas de Tiebreak según gamesTarget (4 vs 6 games)
    const tbOpts = window.PadelLogic.getTbOptionsForGamesTarget(state.dbl.gamesTarget);
    if (!tbOpts.some(o => o.value === state.dbl.tbAt)) {
        state.dbl.tbAt = tbOpts[tbOpts.length - 1].value;
    }
    const tbSelect = document.getElementById('dbl-tb-at');
    tbSelect.innerHTML = tbOpts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
    tbSelect.value = state.dbl.tbAt;

    document.getElementById('dbl-tb-rule').value = state.dbl.tbRule;

    const perZone = pCount / state.dbl.zonesCount;
    const matchesPerZone = (perZone * (perZone - 1)) / 2;
    const totalZoneMatches = matchesPerZone * state.dbl.zonesCount;
    const knockoutMatches = state.dbl.qualRule === 'TOP2_EACH2_SEMI' ? 3 : 7;

    document.getElementById('dbl-setup-title').textContent = `Torneo de Duplas — ${pCount} Parejas`;
    document.getElementById('dbl-zones-preview-text').textContent =
        `${totalZoneMatches} partidos de zona + ${knockoutMatches} de llaves • ${getMatchFormatSummaryString()}`;

    document.getElementById('dbl-pts-win').value = state.dbl.ptsWin;
    document.getElementById('dbl-pts-draw').value = state.dbl.ptsDraw;
    document.getElementById('dbl-pts-loss').value = state.dbl.ptsLoss;
    const titleInput = document.getElementById('dbl-title-input');
    if (titleInput && !state.dbl.started) {
        titleInput.value = state.dbl.title || '';
    }
}

function renderDblPairsInputs() {
    const grid = document.getElementById('dbl-pairs-grid');
    grid.innerHTML = '';
    for (let i = 0; i < state.dbl.pairsCount; i++) {
        const div = document.createElement('div');
        div.className = 'relative flex items-center';
        div.innerHTML = `
            <span class="absolute left-2.5 w-9 h-6 rounded-lg bg-padel-dark text-sky-400 font-extrabold text-[11px] flex items-center justify-center border border-slate-700">P${i + 1}</span>
            <input type="text" id="dbl-pair-input-${i}" maxlength="36" placeholder="Dupla ${i + 1} (Ej: Juan / Pedro)" value="${escapeHtml(state.dbl.pairs[i] || '')}"
                class="w-full pl-14 pr-3 py-2.5 rounded-xl bg-padel-dark/90 border border-slate-700 focus:border-padel-accent text-sm text-white placeholder-slate-500 outline-none transition" required />
        `;
        grid.appendChild(div);
    }
}

function fillDblSamplePairs() {
    const sample = [
        'Martín / Lucas', 'Santi / Mateo', 'Nico / Fede', 'Tomi / Juanma',
        'Agus / Fran', 'Leo / Gonza', 'Ramiro / Enzo', 'Facu / Valen',
        'Bauti / Nacho', 'Thiago / Joaco', 'Uriel / Lucho', 'Gabi / Ale',
        'Damián / Maxi', 'Pato / Ciro', 'Bruno / Seba', 'Tobi / Manu'
    ];
    for (let i = 0; i < state.dbl.pairsCount; i++) {
        const el = document.getElementById(`dbl-pair-input-${i}`);
        if (el) el.value = sample[i];
    }
}

function clearDblPairs() {
    for (let i = 0; i < state.dbl.pairsCount; i++) {
        const el = document.getElementById(`dbl-pair-input-${i}`);
        if (el) el.value = '';
    }
}

function createEmptySetsForMode(setsMode) {
    return window.PadelLogic.createEmptySetsForMode(setsMode);
}

function createEmptyKnockoutRound(prefix, count, setsMode) {
    return Array.from({ length: count }, (_, i) => ({
        id: `${prefix}_${i + 1}`,
        matchNumber: i + 1,
        pairA: null,
        pairB: null,
        sets: createEmptySetsForMode(setsMode),
        done: false
    }));
}

function handleStartDoublesTournament(e) {
    e.preventDefault();
    updateDblPointsConfig();
    updateDblMatchFormatFromUI();

    const errBox = document.getElementById('dbl-setup-error');
    const errText = document.getElementById('dbl-setup-error-text');
    errBox.classList.add('hidden');

    const count = state.dbl.pairsCount;
    const pairs = [];
    for (let i = 0; i < count; i++) {
        const val = document.getElementById(`dbl-pair-input-${i}`).value.trim();
        if (!val) {
            errText.textContent = `Falta completar el nombre de la Dupla ${i + 1}.`;
            errBox.classList.remove('hidden');
            return;
        }
        pairs.push(val);
    }
    if (new Set(pairs.map(p => p.toLowerCase())).size !== count) {
        errText.textContent = 'Hay nombres de duplas repetidos.';
        errBox.classList.remove('hidden');
        return;
    }

    const indices = window.PadelLogic.shuffleArray(Array.from({ length: count }, (_, i) => i));
    const zCount = state.dbl.zonesCount;
    const zones = Array.from({ length: zCount }, (_, z) => ({
        id: z,
        name: `Zona ${String.fromCharCode(65 + z)}`,
        pairIds: [],
        matches: []
    }));

    indices.forEach((pId, idx) => {
        const cycle = Math.floor(idx / zCount);
        const pos = idx % zCount;
        const zIdx = cycle % 2 === 0 ? pos : (zCount - 1 - pos);
        zones[zIdx].pairIds.push(pId);
    });

    zones.forEach(z => {
        z.matches = window.PadelLogic.buildBalancedZoneMatches(z.id, z.pairIds, state.dbl.setsMode);
    });

    const rawTitle = (document.getElementById('dbl-title-input')?.value || '').trim();
    state.activeMode = 'doubles';
    state.dbl = {
        ...state.dbl,
        started: true,
        title: rawTitle,
        exportTitle: rawTitle,
        pairs,
        zones,
        knockout: {
            qf: createEmptyKnockoutRound('qf', 4, state.dbl.setsMode),
            sf: createEmptyKnockoutRound('sf', 2, state.dbl.setsMode),
            f: createEmptyKnockoutRound('f', 1, state.dbl.setsMode)
        },
        activeTab: 'zones'
    };

    saveState();
    showDoublesView();
    showToast(`¡Torneo de ${count} duplas creado en ${zCount} zonas!`);
}

function showDoublesView() {
    document.getElementById('setup-view').classList.add('hidden');
    document.getElementById('individual-view').classList.add('hidden');
    document.getElementById('doubles-view').classList.remove('hidden');
    document.getElementById('header-actions').classList.remove('hidden');
    const customTitle = (state.dbl.title || state.dbl.exportTitle || '').trim();
    if (customTitle) {
        document.getElementById('header-title').textContent = customTitle;
        document.getElementById('header-subtitle').textContent = `Duplas ${state.dbl.pairsCount} • ${state.dbl.zonesCount} Zonas • ${getMatchFormatSummaryString(state.dbl)}`;
    } else {
        document.getElementById('header-title').innerHTML = `DUPLAS <span class="text-padel-accent">${state.dbl.pairsCount}</span>`;
        document.getElementById('header-subtitle').textContent = `${state.dbl.zonesCount} Zonas • ${getMatchFormatSummaryString(state.dbl)}`;
    }

    const startsAtSemi = state.dbl.qualRule === 'TOP2_EACH2_SEMI';
    document.getElementById('dbl-knockout-tab-label').textContent = startsAtSemi ? 'Semis y Final' : 'Cuartos, Semis y Final';
    document.getElementById('dbl-qf-card').classList.toggle('hidden', startsAtSemi);
    document.getElementById('dbl-bracket-grid').className = startsAtSemi
        ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start'
        : 'grid grid-cols-1 lg:grid-cols-3 gap-6 items-start';

    syncKnockoutBracketFromZones();
    setDoublesActiveTab(state.dbl.activeTab || 'zones', false);
    renderDoublesUI();
    window.scrollTo({ top: 0, behavior: 'auto' });
}

function setDoublesActiveTab(tab, shouldSave = true) {
    state.dbl.activeTab = tab;
    if (shouldSave) saveState();
    const isZones = tab === 'zones';
    document.getElementById('dbl-zones-panel').classList.toggle('hidden', !isZones);
    document.getElementById('dbl-knockout-panel').classList.toggle('hidden', isZones);
    const completeBanner = document.getElementById('dbl-zones-complete-banner');
    if (completeBanner) {
        completeBanner.classList.toggle('hidden', !(isAllZoneMatchesDone() && isZones));
    }
    document.getElementById('dbl-tab-zones').className = isZones
        ? 'px-4 py-2 rounded-lg text-xs font-extrabold bg-padel-accent text-padel-dark transition cursor-pointer flex items-center gap-1.5'
        : 'px-4 py-2 rounded-lg text-xs font-extrabold text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1.5';
    document.getElementById('dbl-tab-knockout').className = !isZones
        ? 'px-4 py-2 rounded-lg text-xs font-extrabold bg-padel-accent text-padel-dark transition cursor-pointer flex items-center gap-1.5'
        : 'px-4 py-2 rounded-lg text-xs font-extrabold text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1.5';
    if (!isZones) renderKnockoutBracket();
}

function isTiebreakThreshold(a, b) {
    return window.PadelLogic.isTiebreakThreshold(a, b, state.dbl.tbAt);
}

function evaluateSingleSet(s) {
    return window.PadelLogic.evaluateSingleSet(s, state.dbl.tbAt);
}

function evaluateMatchSets(sets) {
    return window.PadelLogic.evaluateMatchSets(sets, state.dbl.tbAt);
}

function calculateZoneStandings(zone) {
    return window.PadelLogic.calculateZoneStandings(
        zone,
        state.dbl.pairs,
        { ptsWin: state.dbl.ptsWin, ptsDraw: state.dbl.ptsDraw, ptsLoss: state.dbl.ptsLoss },
        state.dbl.tbAt
    );
}

function isAllZoneMatchesDone() {
    return Array.isArray(state.dbl.zones) && state.dbl.zones.length > 0 && state.dbl.zones.every(z => z.matches.every(m => m.done));
}

function isFinalDone() {
    const f = state.dbl.knockout && state.dbl.knockout.f && state.dbl.knockout.f[0];
    return !!(f && f.done);
}

function syncKnockoutBracketFromZones() {
    const allDone = isAllZoneMatchesDone();
    if (!state.dbl.knockout.qf || state.dbl.knockout.qf.length !== 4) state.dbl.knockout.qf = createEmptyKnockoutRound('qf', 4, state.dbl.setsMode);
    if (!state.dbl.knockout.sf || state.dbl.knockout.sf.length !== 2) state.dbl.knockout.sf = createEmptyKnockoutRound('sf', 2, state.dbl.setsMode);
    if (!state.dbl.knockout.f || state.dbl.knockout.f.length !== 1) state.dbl.knockout.f = createEmptyKnockoutRound('f', 1, state.dbl.setsMode);

    const plan = window.PadelLogic.getKnockoutPairingsFromZones(
        state.dbl.zones,
        state.dbl.pairs,
        state.dbl.qualRule,
        { ptsWin: state.dbl.ptsWin, ptsDraw: state.dbl.ptsDraw, ptsLoss: state.dbl.ptsLoss },
        state.dbl.tbAt
    );
    const qf = state.dbl.knockout.qf;
    const sf = state.dbl.knockout.sf;
    const fin = state.dbl.knockout.f[0];

    if (plan.startsAtSemi) {
        qf.forEach(m => { m.pairA = null; m.pairB = null; m.done = false; });
        if (allDone) {
            sf.forEach((m, idx) => {
                const [a, b] = plan.sf[idx] || [null, null];
                if (m.pairA !== a || m.pairB !== b) {
                    m.pairA = a; m.pairB = b;
                    m.sets = createEmptySetsForMode(state.dbl.setsMode);
                    m.done = false;
                }
            });
        }
    } else {
        if (allDone) {
            qf.forEach((m, idx) => {
                const [a, b] = plan.qf[idx] || [null, null];
                if (m.pairA !== a || m.pairB !== b) {
                    m.pairA = a; m.pairB = b;
                    m.sets = createEmptySetsForMode(state.dbl.setsMode);
                    m.done = false;
                }
            });
        }
        const winQF = (idx) => window.PadelLogic.getKnockoutWinnerId(qf[idx], state.dbl.tbAt);
        const sfPairings = [[winQF(0), winQF(1)], [winQF(2), winQF(3)]];
        sf.forEach((m, idx) => {
            const [a, b] = sfPairings[idx];
            if (m.pairA !== a || m.pairB !== b) {
                m.pairA = a; m.pairB = b;
                m.sets = createEmptySetsForMode(state.dbl.setsMode);
                m.done = false;
            }
        });
    }

    const winSF = (idx) => window.PadelLogic.getKnockoutWinnerId(sf[idx], state.dbl.tbAt);
    const fA = winSF(0);
    const fB = winSF(1);
    if (fin.pairA !== fA || fin.pairB !== fB) {
        fin.pairA = fA; fin.pairB = fB;
        fin.sets = createEmptySetsForMode(state.dbl.setsMode);
        fin.done = false;
    }
}

function renderDoublesUI() {
    syncKnockoutBracketFromZones();
    const allZonesDone = isAllZoneMatchesDone();

    const totalZoneMatches = state.dbl.zones.reduce((sum, z) => sum + z.matches.length, 0);
    const doneZoneMatches = state.dbl.zones.reduce((sum, z) => sum + z.matches.filter(m => m.done).length, 0);
    const pct = totalZoneMatches ? Math.round((doneZoneMatches / totalZoneMatches) * 100) : 0;

    document.getElementById('dbl-phase-badge').textContent = allZonesDone ? 'Zonas Completas • Llaves Habilitadas' : 'Fase de Zonas';
    document.getElementById('dbl-format-pill').textContent = getMatchFormatSummaryString(state.dbl);
    document.getElementById('dbl-progress-label').textContent = `${doneZoneMatches} / ${totalZoneMatches} Finalizados (${pct}%)`;
    document.getElementById('dbl-progress-bar').style.width = `${pct}%`;
    document.getElementById('dbl-zones-complete-banner').classList.toggle('hidden', !(allZonesDone && state.dbl.activeTab !== 'knockout'));

    renderDoublesZonesGrid();
    if (!document.getElementById('dbl-knockout-panel').classList.contains('hidden')) {
        renderKnockoutBracket();
    }
    if (typeof isTvModeActive === 'function' && isTvModeActive()) {
        renderTvModeContent();
    }
}

function applySetScoreUpdate(matchObj, setIndex, field, raw, baseId, isKnockout) {
    if (!matchObj || !matchObj.sets[setIndex]) return false;
    const set = matchObj.sets[setIndex];

    if (raw === '' || raw === null || raw === undefined) {
        set[field] = null;
    } else {
        const maxVal = (field === 'tbA' || field === 'tbB') ? 30 : 20;
        set[field] = Math.max(0, Math.min(maxVal, parseInt(raw, 10) || 0));
    }

    const inputEl = document.getElementById(`${baseId}-${field}`);
    if (inputEl && String(inputEl.value) !== (set[field] === null ? '' : String(set[field]))) {
        inputEl.value = set[field] === null ? '' : String(set[field]);
    }

    const counterpart = { a: 'b', b: 'a', tbA: 'tbB', tbB: 'tbA' }[field];
    if (set[field] !== null && (set[counterpart] === null || set[counterpart] === '')) {
        set[counterpart] = 0;
        const otherEl = document.getElementById(`${baseId}-${counterpart}`);
        if (otherEl) otherEl.value = '0';
    }

    const showTb = isTiebreakThreshold(set.a, set.b);
    if (!showTb) {
        set.tbA = null;
        set.tbB = null;
    }

    matchObj.done = false;
    saveState();

    const boxEl = document.getElementById(`${baseId}-box`);
    if (boxEl && !isKnockout) {
        boxEl.className = `flex flex-col items-center bg-padel-card/90 px-2 py-1.5 rounded-lg border ${showTb ? 'border-amber-400/70' : 'border-slate-700'}`;
    }
    const tbWrapEl = document.getElementById(`${baseId}-tb-wrap`);
    if (tbWrapEl) {
        tbWrapEl.classList.toggle('hidden', !showTb);
        if (!showTb) {
            const tbAEl = document.getElementById(`${baseId}-tbA`);
            const tbBEl = document.getElementById(`${baseId}-tbB`);
            if (tbAEl) tbAEl.value = '';
            if (tbBEl) tbBEl.value = '';
        }
    }
    return true;
}

function stepZoneSetScore(zoneId, matchId, setIndex, field, delta) {
    const zone = state.dbl.zones.find(z => z.id === zoneId);
    if (!zone) return;
    const m = zone.matches.find(x => x.id === matchId);
    if (!m || !m.sets[setIndex]) return;

    const current = m.sets[setIndex][field];
    const base = (current === null || current === undefined || current === '') ? 0 : (parseInt(current, 10) || 0);
    const maxVal = (field === 'tbA' || field === 'tbB') ? 30 : 20;
    const next = Math.max(0, Math.min(maxVal, base + delta));

    const baseId = `z-${zoneId}-${matchId}-s${setIndex}`;
    applySetScoreUpdate(m, setIndex, field, next, baseId, false);
    refreshZoneMatchStatusUI(zoneId, m);
}

function handleZoneSetChange(zoneId, matchId, setIndex, field, raw) {
    const zone = state.dbl.zones.find(z => z.id === zoneId);
    if (!zone) return;
    const m = zone.matches.find(x => x.id === matchId);
    if (!m || !m.sets[setIndex]) return;

    const baseId = `z-${zoneId}-${matchId}-s${setIndex}`;
    applySetScoreUpdate(m, setIndex, field, raw, baseId, false);
    refreshZoneMatchStatusUI(zoneId, m);
}

function refreshZoneMatchStatusUI(zoneId, m) {
    const ev = evaluateMatchSets(m.sets);
    const cardEl = document.getElementById(`z-card-${zoneId}-${m.id}`);
    const badgeEl = document.getElementById(`z-badge-${zoneId}-${m.id}`);
    const btnEl = document.getElementById(`z-btn-${zoneId}-${m.id}`);
    if (cardEl) {
        cardEl.className = 'rounded-xl bg-padel-dark/90 border border-slate-700/80 px-3 py-2 space-y-2 text-xs';
    }
    if (badgeEl) {
        badgeEl.className = ev.hasAnyScore
            ? 'text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30'
            : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400';
        badgeEl.textContent = ev.hasAnyScore ? 'Por confirmar' : 'Pendiente';
    }
    if (btnEl) {
        btnEl.className = 'px-3 py-1 rounded-lg bg-padel-accent hover:bg-padel-accentHover text-padel-dark font-extrabold text-[11px] transition cursor-pointer flex items-center gap-1';
        btnEl.innerHTML = `<i class="fa-solid fa-check"></i> Confirmar resultado`;
    }
}

function stepKnockoutSetScore(roundKey, matchId, setIndex, field, delta) {
    const round = state.dbl.knockout[roundKey];
    if (!round) return;
    const m = round.find(x => x.id === matchId);
    if (!m || !m.sets[setIndex]) return;
    if (m.pairA === null || m.pairA === undefined || m.pairB === null || m.pairB === undefined) return;

    const current = m.sets[setIndex][field];
    const base = (current === null || current === undefined || current === '') ? 0 : (parseInt(current, 10) || 0);
    const maxVal = (field === 'tbA' || field === 'tbB') ? 30 : 20;
    const next = Math.max(0, Math.min(maxVal, base + delta));

    const baseId = `ko-${roundKey}-${matchId}-s${setIndex}`;
    applySetScoreUpdate(m, setIndex, field, next, baseId, true);
    refreshKnockoutMatchStatusUI(roundKey, m);
}

function handleKnockoutSetChange(roundKey, matchId, setIndex, field, raw) {
    const round = state.dbl.knockout[roundKey];
    if (!round) return;
    const m = round.find(x => x.id === matchId);
    if (!m || !m.sets[setIndex]) return;

    const baseId = `ko-${roundKey}-${matchId}-s${setIndex}`;
    applySetScoreUpdate(m, setIndex, field, raw, baseId, true);
    refreshKnockoutMatchStatusUI(roundKey, m);
}

function refreshKnockoutMatchStatusUI(roundKey, m) {
    const ev = evaluateMatchSets(m.sets);
    const badgeEl = document.getElementById(`ko-badge-${roundKey}-${m.id}`);
    const btnEl = document.getElementById(`ko-btn-${roundKey}-${m.id}`);
    if (badgeEl) {
        badgeEl.innerHTML = ev.hasAnyScore
            ? '<span class="text-amber-300">Por confirmar</span>'
            : '<span class="text-padel-accent">Pendiente</span>';
    }
    if (btnEl) {
        btnEl.className = 'w-full py-1.5 rounded-lg bg-padel-accent hover:bg-padel-accentHover text-padel-dark font-extrabold text-[11px] transition cursor-pointer flex items-center justify-center gap-1';
        btnEl.innerHTML = `<i class="fa-solid fa-check"></i> Confirmar resultado`;
    }
}

function renderStepperCellHtml({ id, val, placeholder, min, max, disabled, onStepUp, onStepDown, onInput, isTb = false }) {
    const boxClass = isTb
        ? 'w-7 h-5 text-center font-extrabold text-[11px] rounded bg-amber-500/15 border border-amber-400/60 text-amber-200 outline-none disabled:opacity-40'
        : 'w-7 h-6 text-center font-black text-xs rounded bg-padel-dark border border-slate-600 focus:border-padel-accent text-white outline-none disabled:opacity-40';
    const btnClass = isTb
        ? 'w-7 h-3.5 flex items-center justify-center rounded bg-amber-500/20 hover:bg-amber-400 hover:text-padel-dark text-amber-200 text-[8px] leading-none transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none'
        : 'w-7 h-3.5 flex items-center justify-center rounded bg-slate-800 hover:bg-padel-accent hover:text-padel-dark text-slate-300 text-[8px] leading-none transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none';

    return `
        <div class="flex flex-col items-center gap-0.5">
            <button type="button" ${disabled ? 'disabled' : ''} onclick="${onStepUp}" class="${btnClass}" aria-label="Sumar">▲</button>
            <input type="number" id="${id}" inputmode="numeric" min="${min}" max="${max}" placeholder="${placeholder}" ${disabled ? 'disabled' : ''}
                value="${val ?? ''}"
                oninput="${onInput}"
                class="${boxClass}" />
            <button type="button" ${disabled ? 'disabled' : ''} onclick="${onStepDown}" class="${btnClass}" aria-label="Restar">▼</button>
        </div>
    `;
}

function renderZoneSetBlockHtml(s, sIdx, zoneId, matchId) {
    const showTb = isTiebreakThreshold(s.a, s.b);
    const tbHint = state.dbl.tbRule === 'SUDDEN_7' ? 'TB a 7' : 'TB dif.2';
    const baseId = `z-${zoneId}-${matchId}-s${sIdx}`;

    const stepA = renderStepperCellHtml({
        id: `${baseId}-a`,
        val: s.a, placeholder: '-', min: 0, max: 20, disabled: false,
        onStepUp: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'a', 1)`,
        onStepDown: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'a', -1)`,
        onInput: `handleZoneSetChange(${zoneId}, '${matchId}', ${sIdx}, 'a', this.value)`
    });
    const stepB = renderStepperCellHtml({
        id: `${baseId}-b`,
        val: s.b, placeholder: '-', min: 0, max: 20, disabled: false,
        onStepUp: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'b', 1)`,
        onStepDown: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'b', -1)`,
        onInput: `handleZoneSetChange(${zoneId}, '${matchId}', ${sIdx}, 'b', this.value)`
    });

    const tbHtml = `
        <div id="${baseId}-tb-wrap" class="${showTb ? '' : 'hidden '}mt-1 pt-1 border-t border-amber-400/30 flex items-center gap-1">
            <span class="text-[8px] font-extrabold text-amber-300 uppercase">${tbHint}</span>
            ${renderStepperCellHtml({
                id: `${baseId}-tbA`,
                val: s.tbA, placeholder: 'TB', min: 0, max: 30, disabled: false, isTb: true,
                onStepUp: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'tbA', 1)`,
                onStepDown: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'tbA', -1)`,
                onInput: `handleZoneSetChange(${zoneId}, '${matchId}', ${sIdx}, 'tbA', this.value)`
            })}
            <span class="text-amber-400 font-bold text-[10px]">:</span>
            ${renderStepperCellHtml({
                id: `${baseId}-tbB`,
                val: s.tbB, placeholder: 'TB', min: 0, max: 30, disabled: false, isTb: true,
                onStepUp: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'tbB', 1)`,
                onStepDown: `stepZoneSetScore(${zoneId}, '${matchId}', ${sIdx}, 'tbB', -1)`,
                onInput: `handleZoneSetChange(${zoneId}, '${matchId}', ${sIdx}, 'tbB', this.value)`
            })}
        </div>
    `;

    return `
        <div id="${baseId}-box" class="flex flex-col items-center bg-padel-card/90 px-2 py-1.5 rounded-lg border ${showTb ? 'border-amber-400/70' : 'border-slate-700'}">
            <div class="flex items-center gap-1">
                <span class="text-[9px] font-bold text-slate-400 mr-0.5">S${sIdx + 1}</span>
                ${stepA}
                <span class="text-slate-500 font-bold text-xs">:</span>
                ${stepB}
            </div>
            ${tbHtml}
        </div>
    `;
}

function renderDoublesZonesGrid() {
    const container = document.getElementById('dbl-zones-grid');
    const qualPerZone = state.dbl.qualRule === 'TOP4_EACH2_QF' ? 4 : 2;

    container.innerHTML = state.dbl.zones.map(zone => {
        const table = calculateZoneStandings(zone);
        const matchesHtml = zone.matches.map((m, mIdx) => {
            const nameA = escapeHtml(state.dbl.pairs[m.pairA]);
            const nameB = escapeHtml(state.dbl.pairs[m.pairB]);
            const ev = evaluateMatchSets(m.sets);
            const winA = m.done && ev.winnerSide === 'A';
            const winB = m.done && ev.winnerSide === 'B';

            const setsInputs = m.sets.map((s, sIdx) =>
                renderZoneSetBlockHtml(s, sIdx, zone.id, m.id)
            ).join('');

            const statusBadge = m.done
                ? `<span id="z-badge-${zone.id}-${m.id}" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"><i class="fa-solid fa-check mr-1"></i>Confirmado</span>`
                : (ev.hasAnyScore
                    ? `<span id="z-badge-${zone.id}-${m.id}" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">Por confirmar</span>`
                    : `<span id="z-badge-${zone.id}-${m.id}" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">Pendiente</span>`);

            return `
                <div id="z-card-${zone.id}-${m.id}" class="rounded-xl bg-padel-dark/90 border ${m.done ? 'border-emerald-700/60' : 'border-slate-700/80'} px-3 py-2 space-y-2 text-xs">
                    <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold text-slate-500">#${mIdx + 1}</span>
                        ${statusBadge}
                    </div>
                    <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                        <div class="w-full sm:flex-1 min-w-0 font-bold ${winA ? 'text-padel-accent' : 'text-white'} truncate">${nameA}</div>
                        <div class="flex items-start gap-1.5 shrink-0 mx-auto">
                            ${setsInputs}
                        </div>
                        <div class="w-full sm:flex-1 min-w-0 sm:text-right font-bold ${winB ? 'text-padel-accent' : 'text-white'} truncate">${nameB}</div>
                    </div>
                    <div class="flex justify-end pt-1 border-t border-slate-800/80">
                        <button type="button" id="z-btn-${zone.id}-${m.id}" onclick="confirmZoneMatchResult(${zone.id}, '${m.id}')" class="px-3 py-1 rounded-lg ${m.done ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-700/50' : 'bg-padel-accent hover:bg-padel-accentHover text-padel-dark'} font-extrabold text-[11px] transition cursor-pointer flex items-center gap-1">
                            <i class="fa-solid fa-check"></i> ${m.done ? 'Actualizar resultado' : 'Confirmar resultado'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        const tableRowsHtml = table.map((row, idx) => {
            const pos = idx + 1;
            const qualifies = pos <= qualPerZone;
            const difStr = row.gdif > 0 ? `+${row.gdif}` : `${row.gdif}`;
            return `
                <tr class="${qualifies ? 'bg-emerald-500/10' : ''} border-b border-slate-800/70 text-xs">
                    <td class="py-2 pl-2 pr-1 font-extrabold ${qualifies ? 'text-padel-accent' : 'text-slate-400'}">${pos}°</td>
                    <td class="py-2 px-2 font-bold text-white truncate max-w-[130px]">${escapeHtml(row.name)}</td>
                    <td class="py-2 px-1 text-center text-slate-300">${row.pj}</td>
                    <td class="py-2 px-1 text-center text-slate-400">${row.pg}/${row.pe}/${row.pp}</td>
                    <td class="py-2 px-1 text-center font-bold ${row.gdif > 0 ? 'text-padel-accent' : row.gdif < 0 ? 'text-rose-400' : 'text-slate-400'}">${difStr}</td>
                    <td class="py-2 pl-1 pr-2 text-right font-black text-sky-300">${row.pts}</td>
                </tr>
            `;
        }).join('');

        return `
            <div class="bg-padel-card border border-slate-700/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div class="flex items-center justify-between pb-2.5 border-b border-slate-700/80">
                    <h3 class="font-extrabold text-base text-white flex items-center gap-2">
                        <span class="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center text-xs font-black">${String.fromCharCode(65 + zone.id)}</span>
                        ${escapeHtml(zone.name)}
                    </h3>
                    <span class="text-[11px] text-emerald-300 font-semibold">
                        ${zone.matches.filter(x => x.done).length}/${zone.matches.length} confirmados
                    </span>
                </div>

                <div class="overflow-x-auto rounded-xl bg-padel-dark/70 border border-slate-800">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                                <th class="py-1.5 pl-2 pr-1">#</th>
                                <th class="py-1.5 px-2">Dupla</th>
                                <th class="py-1.5 px-1 text-center">PJ</th>
                                <th class="py-1.5 px-1 text-center">G/E/P</th>
                                <th class="py-1.5 px-1 text-center">Dif</th>
                                <th class="py-1.5 pl-1 pr-2 text-right text-sky-300">Pts</th>
                            </tr>
                        </thead>
                        <tbody>${tableRowsHtml}</tbody>
                    </table>
                </div>

                <div class="space-y-2">
                    <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Partidos de ${escapeHtml(zone.name)} (orden equilibrado)</div>
                    ${matchesHtml}
                </div>
            </div>
        `;
    }).join('');
}

function confirmZoneMatchResult(zoneId, matchId) {
    const zone = state.dbl.zones.find(z => z.id === zoneId);
    if (!zone) return;
    const m = zone.matches.find(x => x.id === matchId);
    if (!m) return;

    const validation = window.PadelLogic.validateMatchForConfirmation(
        m.sets,
        state.dbl.setsMode,
        state.dbl.tbAt,
        state.dbl.tbRule,
        false
    );
    if (!validation.valid) {
        showToast(validation.reason);
        return;
    }

    m.done = true;
    saveState();
    renderDoublesUI();
    showToast('Resultado confirmado en zona.');
}

function renderKnockoutBracket() {
    const allZonesDone = isAllZoneMatchesDone();
    document.getElementById('dbl-knockout-locked-box').classList.toggle('hidden', allZonesDone);
    document.getElementById('dbl-bracket-container').classList.toggle('hidden', !allZonesDone);
    if (!allZonesDone) return;

    syncKnockoutBracketFromZones();

    const renderRoundCards = (roundKey, matches, titlePrefix) => {
        return matches.map(m => {
            const hasA = m.pairA !== null && m.pairA !== undefined;
            const hasB = m.pairB !== null && m.pairB !== undefined;
            const nameA = hasA ? escapeHtml(state.dbl.pairs[m.pairA]) : 'Por definir';
            const nameB = hasB ? escapeHtml(state.dbl.pairs[m.pairB]) : 'Por definir';
            const canPlay = hasA && hasB;
            const ev = evaluateMatchSets(m.sets);
            const winA = m.done && ev.winnerSide === 'A';
            const winB = m.done && ev.winnerSide === 'B';

            const setsRowsHtml = m.sets.map((s, sIdx) => {
                const showTb = isTiebreakThreshold(s.a, s.b);
                const tbLabel = state.dbl.tbRule === 'SUDDEN_7' ? 'TB (a 7)' : 'TB (dif 2)';
                const baseId = `ko-${roundKey}-${m.id}-s${sIdx}`;
                return `
                    <div id="${baseId}-box" class="px-2.5 py-1.5 rounded-lg bg-padel-card/70 text-xs space-y-1.5">
                        <div class="flex items-center justify-center gap-3">
                            <span class="text-[10px] font-extrabold text-slate-400 w-10">Set ${sIdx + 1}</span>
                            <div class="flex items-center gap-1.5">
                                ${renderStepperCellHtml({
                                    id: `${baseId}-a`,
                                    val: s.a, placeholder: '-', min: 0, max: 20, disabled: !canPlay,
                                    onStepUp: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'a', 1)`,
                                    onStepDown: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'a', -1)`,
                                    onInput: `handleKnockoutSetChange('${roundKey}', '${m.id}', ${sIdx}, 'a', this.value)`
                                })}
                                <span class="text-slate-500 font-bold">:</span>
                                ${renderStepperCellHtml({
                                    id: `${baseId}-b`,
                                    val: s.b, placeholder: '-', min: 0, max: 20, disabled: !canPlay,
                                    onStepUp: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'b', 1)`,
                                    onStepDown: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'b', -1)`,
                                    onInput: `handleKnockoutSetChange('${roundKey}', '${m.id}', ${sIdx}, 'b', this.value)`
                                })}
                            </div>
                        </div>
                        <div id="${baseId}-tb-wrap" class="${showTb ? '' : 'hidden '}pt-1 border-t border-amber-400/30 flex items-center justify-center gap-3">
                            <span class="text-[10px] font-extrabold text-amber-300">${tbLabel}</span>
                            <div class="flex items-center gap-1.5">
                                ${renderStepperCellHtml({
                                    id: `${baseId}-tbA`,
                                    val: s.tbA, placeholder: 'A', min: 0, max: 30, disabled: !canPlay, isTb: true,
                                    onStepUp: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'tbA', 1)`,
                                    onStepDown: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'tbA', -1)`,
                                    onInput: `handleKnockoutSetChange('${roundKey}', '${m.id}', ${sIdx}, 'tbA', this.value)`
                                })}
                                <span class="text-amber-400 font-bold">:</span>
                                ${renderStepperCellHtml({
                                    id: `${baseId}-tbB`,
                                    val: s.tbB, placeholder: 'B', min: 0, max: 30, disabled: !canPlay, isTb: true,
                                    onStepUp: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'tbB', 1)`,
                                    onStepDown: `stepKnockoutSetScore('${roundKey}', '${m.id}', ${sIdx}, 'tbB', -1)`,
                                    onInput: `handleKnockoutSetChange('${roundKey}', '${m.id}', ${sIdx}, 'tbB', this.value)`
                                })}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            const badgeText = m.done
                ? '<span class="text-emerald-400"><i class="fa-solid fa-check mr-1"></i>Confirmado</span>'
                : (!canPlay ? 'Esperando' : (ev.hasAnyScore ? '<span class="text-amber-300">Por confirmar</span>' : '<span class="text-padel-accent">Pendiente</span>'));

            return `
                <div class="rounded-xl bg-padel-dark border ${m.done ? 'border-emerald-700/50' : 'border-slate-700'} p-3 space-y-2">
                    <div class="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                        <span>${titlePrefix} ${m.matchNumber}</span>
                        <span id="ko-badge-${roundKey}-${m.id}">${badgeText}</span>
                    </div>

                    <div class="space-y-1 text-xs">
                        <div class="px-2.5 py-1.5 rounded-lg font-bold truncate ${winA ? 'bg-padel-accent/15 text-padel-accent border border-padel-accent/40' : (hasA ? 'bg-padel-card/40 text-white' : 'text-slate-500')}">
                            ${nameA}
                        </div>
                        <div class="px-2.5 py-1.5 rounded-lg font-bold truncate ${winB ? 'bg-padel-accent/15 text-padel-accent border border-padel-accent/40' : (hasB ? 'bg-padel-card/40 text-white' : 'text-slate-500')}">
                            ${nameB}
                        </div>
                    </div>

                    <div class="space-y-1.5 pt-1">
                        ${setsRowsHtml}
                    </div>

                    ${canPlay ? `
                        <button type="button" id="ko-btn-${roundKey}-${m.id}" onclick="confirmKnockoutMatchResult('${roundKey}', '${m.id}')" class="w-full py-1.5 rounded-lg ${m.done ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-700/50' : 'bg-padel-accent hover:bg-padel-accentHover text-padel-dark'} font-extrabold text-[11px] transition cursor-pointer flex items-center justify-center gap-1">
                            <i class="fa-solid fa-check"></i> ${m.done ? 'Actualizar resultado' : 'Confirmar resultado'}
                        </button>
                    ` : ''}
                </div>
            `;
        }).join('');
    };

    document.getElementById('dbl-qf-container').innerHTML = renderRoundCards('qf', state.dbl.knockout.qf, 'Cuarto');
    document.getElementById('dbl-sf-container').innerHTML = renderRoundCards('sf', state.dbl.knockout.sf, 'Semi');
    document.getElementById('dbl-f-container').innerHTML = renderRoundCards('f', state.dbl.knockout.f, 'Final');

    const fin = state.dbl.knockout.f[0];
    const evFin = fin ? evaluateMatchSets(fin.sets) : { hasAnyScore: false };
    const champBanner = document.getElementById('dbl-champion-banner');
    if (fin && fin.done && evFin.hasAnyScore && (evFin.winnerSide === 'A' || evFin.winnerSide === 'B')) {
        const champId = evFin.winnerSide === 'A' ? fin.pairA : fin.pairB;
        document.getElementById('dbl-champion-name').textContent = state.dbl.pairs[champId] || '';
        champBanner.classList.remove('hidden');
    } else {
        champBanner.classList.add('hidden');
    }
    if (typeof isTvModeActive === 'function' && isTvModeActive()) {
        renderTvModeContent();
    }
}

function confirmKnockoutMatchResult(roundKey, matchId) {
    const round = state.dbl.knockout[roundKey];
    if (!round) return;
    const m = round.find(x => x.id === matchId);
    if (!m) return;

    const validation = window.PadelLogic.validateMatchForConfirmation(
        m.sets,
        state.dbl.setsMode,
        state.dbl.tbAt,
        state.dbl.tbRule,
        true
    );
    if (!validation.valid) {
        showToast(validation.reason);
        return;
    }

    m.done = true;
    syncKnockoutBracketFromZones();
    saveState();
    renderKnockoutBracket();
    showToast('Resultado confirmado en llave.');
}
