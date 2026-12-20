'use strict';

// =========================================================
// EXPORTACIÓN A EXCEL (RESULTADOS + NIVELACIÓN)
// =========================================================
const EXCELJS_URL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
let excelLibPromise = null;

function loadExcelLib() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (!excelLibPromise) {
        excelLibPromise = new Promise((resolve, reject) => {
            const sc = document.createElement('script');
            sc.src = EXCELJS_URL;
            sc.async = true;
            sc.onload = () => window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error('ExcelJS no disponible'));
            sc.onerror = () => { excelLibPromise = null; sc.remove(); reject(new Error('No se pudo cargar ExcelJS')); };
            document.head.appendChild(sc);
        });
    }
    return excelLibPromise;
}

function isCurrentTournamentFinished() {
    if (state.activeMode === 'doubles') return state.dbl.started && isAllZoneMatchesDone() && isFinalDone();
    return state.ind.started && state.ind.matches.length > 0 && state.ind.matches.every(m => m.status === 'DONE');
}

function getTodayIsoDate() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function openExportModal() {
    const modeState = state.activeMode === 'doubles' ? state.dbl : state.ind;
    document.getElementById('export-title-input').value = modeState.title || modeState.exportTitle || '';
    document.getElementById('export-date-input').value = getTodayIsoDate();
    document.getElementById('export-unfinished-note').classList.toggle('hidden', isCurrentTournamentFinished());
    document.getElementById('export-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('export-title-input').focus(), 50);
    loadExcelLib().catch(() => {});
}

function closeExportModal() {
    document.getElementById('export-modal').classList.add('hidden');
}

function splitPairName(name) {
    const str = (name || '').trim();
    const parts = str.split(/\s*\/\s*|\s+-\s+|\s+y\s+|\s*&\s*/i).map(x => x.trim()).filter(Boolean);
    if (parts.length === 2) return parts;
    return [str, ''];
}

function formatSetsForExport(sets) {
    const parts = [];
    (sets || []).forEach(s => {
        const ev = evaluateSingleSet(s);
        if (!ev.hasScore) return;
        let txt = `${ev.a}-${ev.b}`;
        if (ev.needsTb && ev.tbA !== undefined && ev.tbB !== undefined) txt += ` (${ev.tbA}-${ev.tbB})`;
        parts.push(txt);
    });
    return parts.join(' / ');
}

function formatDateEs(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

const XL_COLORS = { dark: 'FF0F2942', accent: 'FFA3E635', gold: 'FFFDE68A', silver: 'FFE2E8F0', bronze: 'FFFED7AA', zebra: 'FFF1F5F9', fillIn: 'FFFFFBEB', border: 'FFCBD5E1' };

function xlAddTitleBlock(ws, title, subtitle, colCount) {
    ws.mergeCells(1, 1, 1, colCount);
    const t = ws.getCell(1, 1);
    t.value = title;
    t.font = { bold: true, size: 16, color: { argb: XL_COLORS.dark } };
    t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL_COLORS.accent } };
    t.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(1).height = 28;

    ws.mergeCells(2, 1, 2, colCount);
    const st = ws.getCell(2, 1);
    st.value = subtitle;
    st.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
    st.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(2).height = 18;
}

function xlAddTable(ws, startRow, headers, rows, opts = {}) {
    const headerRow = ws.getRow(startRow);
    headers.forEach((h, i) => {
        const c = headerRow.getCell(i + 1);
        c.value = h;
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL_COLORS.dark } };
        c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        c.border = { bottom: { style: 'thin', color: { argb: XL_COLORS.border } } };
    });
    headerRow.height = 22;

    rows.forEach((vals, rIdx) => {
        const row = ws.getRow(startRow + 1 + rIdx);
        vals.forEach((v, cIdx) => {
            const c = row.getCell(cIdx + 1);
            c.value = v;
            c.border = {
                top: { style: 'hair', color: { argb: XL_COLORS.border } },
                bottom: { style: 'hair', color: { argb: XL_COLORS.border } },
                left: { style: 'hair', color: { argb: XL_COLORS.border } },
                right: { style: 'hair', color: { argb: XL_COLORS.border } }
            };
            const align = (opts.leftCols || []).includes(cIdx) ? 'left' : 'center';
            c.alignment = { vertical: 'middle', horizontal: align };
            let fill = rIdx % 2 === 1 ? XL_COLORS.zebra : null;
            if (opts.rowFill) fill = opts.rowFill(rIdx) || fill;
            if ((opts.fillInCols || []).includes(cIdx)) fill = XL_COLORS.fillIn;
            if (fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
            if ((opts.boldCols || []).includes(cIdx)) c.font = { bold: true };
            if ((opts.signedCols || []).includes(cIdx) && typeof v === 'number') c.numFmt = '+0;-0;0';
        });
    });
    return startRow + 1 + rows.length;
}

function xlSetWidths(ws, widths) {
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

function buildDoublesWorkbook(ExcelJS, title, dateIso) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Pádel Pro';
    wb.created = new Date();
    const dateStr = formatDateEs(dateIso);
    const finished = isCurrentTournamentFinished();
    const baseSub = `Torneo de ${state.dbl.pairsCount} duplas • ${state.dbl.zonesCount} zonas • ${getMatchFormatSummaryString(state.dbl)}${dateStr ? ' • ' + dateStr : ''}${finished ? '' : ' • (torneo en curso)'}`;

    // --- Hoja 1: Posiciones finales y nivelación ---
    const ranking = window.PadelLogic.getDoublesFinalRanking(state.dbl);
    const ws = wb.addWorksheet('Posiciones y nivelación', { views: [{ state: 'frozen', ySplit: 4 }] });
    const headers = ['Pos.', 'Dupla', 'Jugador 1', 'Jugador 2', 'Instancia alcanzada', 'Zona', 'Pos. zona', 'PJ', 'PG', 'PP', 'Dif. sets', 'Dif. games', 'Pts', 'Cat. J1', 'Cat. J2', 'Suma', 'Nivelación / Observaciones'];
    xlAddTitleBlock(ws, title, baseSub, headers.length);
    const firstDataRow = 5;
    const data = ranking.map((r, idx) => {
        const [j1, j2] = splitPairName(r.name);
        const rowNum = firstDataRow + idx;
        return [
            r.pos, r.name, j1, j2, r.instance, r.zoneName, r.zonePos === 99 ? '' : r.zonePos,
            r.pj, r.pg, r.pp, r.sdif, r.gdif, r.pts,
            null, null,
            { formula: `IF(AND(ISNUMBER(N${rowNum}),ISNUMBER(O${rowNum})),N${rowNum}+O${rowNum},"")` },
            null
        ];
    });
    xlAddTable(ws, 4, headers, data, {
        leftCols: [1, 2, 3, 4, 16],
        boldCols: [0, 1, 4],
        fillInCols: [13, 14, 16],
        signedCols: [10, 11],
        rowFill: (i) => ranking[i].level === 4 ? XL_COLORS.gold : ranking[i].level === 3 ? XL_COLORS.silver : ranking[i].level === 2 ? XL_COLORS.bronze : null
    });
    xlSetWidths(ws, [6, 28, 16, 16, 18, 10, 9, 5, 5, 5, 9, 10, 6, 8, 8, 7, 32]);
    const noteRow = firstDataRow + ranking.length + 1;
    ws.mergeCells(noteRow, 1, noteRow, headers.length);
    const note = ws.getCell(noteRow, 1);
    note.value = 'Completá las columnas amarillas (Cat. J1 / Cat. J2) con la categoría de cada jugador: la columna "Suma" se calcula sola. Usá "Nivelación / Observaciones" para anotar ascensos o descensos de categoría.';
    note.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };
    note.alignment = { wrapText: true, vertical: 'top' };
    ws.getRow(noteRow).height = 30;

    // --- Hoja 2: Tablas de zonas ---
    const wz = wb.addWorksheet('Zonas');
    const zHeaders = ['Pos.', 'Dupla', 'PJ', 'PG', 'PE', 'PP', 'Sets G', 'Sets P', 'Dif. sets', 'Games F', 'Games C', 'Dif. games', 'Pts'];
    xlAddTitleBlock(wz, `${title} — Zonas`, `Puntos: ganado ${state.dbl.ptsWin} • empate ${state.dbl.ptsDraw} • perdido ${state.dbl.ptsLoss}`, zHeaders.length);
    let r = 4;
    state.dbl.zones.forEach(z => {
        wz.mergeCells(r, 1, r, zHeaders.length);
        const zc = wz.getCell(r, 1);
        zc.value = z.name;
        zc.font = { bold: true, size: 12, color: { argb: XL_COLORS.dark } };
        zc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9F99D' } };
        r++;
        const rows = calculateZoneStandings(z).map((row, idx) => [idx + 1, row.name, row.pj, row.pg, row.pe, row.pp, row.sg, row.sp, row.sdif, row.gf, row.gc, row.gdif, row.pts]);
        r = xlAddTable(wz, r, zHeaders, rows, { leftCols: [1], boldCols: [1, 12], signedCols: [8, 11] }) + 1;
    });
    xlSetWidths(wz, [6, 28, 5, 5, 5, 5, 7, 7, 9, 9, 9, 10, 6]);

    // --- Hoja 3: Todos los partidos ---
    const wp = wb.addWorksheet('Partidos', { views: [{ state: 'frozen', ySplit: 4 }] });
    const pHeaders = ['Fase', 'Partido', 'Dupla A', 'Dupla B', 'Resultado', 'Sets A', 'Sets B', 'Games A', 'Games B', 'Ganador', 'Estado'];
    xlAddTitleBlock(wp, `${title} — Partidos`, baseSub, pHeaders.length);
    const pRows = [];
    const pushMatch = (fase, label, m) => {
        const hasA = m.pairA !== null && m.pairA !== undefined;
        const hasB = m.pairB !== null && m.pairB !== undefined;
        const ev = evaluateMatchSets(m.sets);
        const nameA = hasA ? state.dbl.pairs[m.pairA] : 'Por definir';
        const nameB = hasB ? state.dbl.pairs[m.pairB] : 'Por definir';
        let winner = '';
        if (m.done && ev.hasAnyScore) winner = ev.winnerSide === 'A' ? nameA : ev.winnerSide === 'B' ? nameB : 'Empate';
        pRows.push([
            fase, label, nameA, nameB, formatSetsForExport(m.sets),
            ev.hasAnyScore ? ev.setsA : '', ev.hasAnyScore ? ev.setsB : '',
            ev.hasAnyScore ? ev.gamesA : '', ev.hasAnyScore ? ev.gamesB : '',
            winner, m.done ? 'Confirmado' : 'Pendiente'
        ]);
    };
    state.dbl.zones.forEach(z => z.matches.forEach((m, idx) => pushMatch(z.name, `${idx + 1}`, m)));
    const ko = state.dbl.knockout || {};
    if (state.dbl.qualRule !== 'TOP2_EACH2_SEMI') (ko.qf || []).forEach(m => pushMatch('Cuartos de final', `CF ${m.matchNumber}`, m));
    (ko.sf || []).forEach(m => pushMatch('Semifinal', `SF ${m.matchNumber}`, m));
    (ko.f || []).forEach(m => pushMatch('Final', 'Final', m));
    xlAddTable(wp, 4, pHeaders, pRows, { leftCols: [0, 2, 3, 9], boldCols: [9] });
    xlSetWidths(wp, [16, 9, 26, 26, 22, 7, 7, 8, 8, 26, 12]);

    return wb;
}

function buildIndividualWorkbook(ExcelJS, title, dateIso) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Pádel Pro';
    wb.created = new Date();
    const dateStr = formatDateEs(dateIso);
    const finished = isCurrentTournamentFinished();
    const baseSub = `Americano individual • ${state.ind.players.length} jugadores${dateStr ? ' • ' + dateStr : ''}${finished ? '' : ' • (torneo en curso)'}`;

    const wins = state.ind.players.map(() => ({ pg: 0, pe: 0, pp: 0 }));
    state.ind.matches.forEach(m => {
        if (m.status !== 'DONE' || m.scoreA === null || m.scoreB === null) return;
        const resA = m.scoreA > m.scoreB ? 'pg' : m.scoreA < m.scoreB ? 'pp' : 'pe';
        const resB = resA === 'pg' ? 'pp' : resA === 'pp' ? 'pg' : 'pe';
        m.teamA.forEach(i => wins[i][resA]++);
        m.teamB.forEach(i => wins[i][resB]++);
    });

    const standings = calculateIndStandings();
    const ws = wb.addWorksheet('Ranking y nivelación', { views: [{ state: 'frozen', ySplit: 4 }] });
    const headers = ['Pos.', 'Jugador', 'PJ', 'PG', 'PE', 'PP', 'Puntos a favor', 'Puntos en contra', 'Diferencia', 'Categoría', 'Nivelación / Observaciones'];
    xlAddTitleBlock(ws, title, baseSub, headers.length);
    const data = standings.map((p, idx) => [idx + 1, p.name, p.pj, wins[p.idx].pg, wins[p.idx].pe, wins[p.idx].pp, p.pf, p.pc, p.dif, null, null]);
    xlAddTable(ws, 4, headers, data, {
        leftCols: [1, 10],
        boldCols: [0, 1, 8],
        fillInCols: [9, 10],
        signedCols: [8],
        rowFill: (i) => i === 0 ? XL_COLORS.gold : i === 1 ? XL_COLORS.silver : i === 2 ? XL_COLORS.bronze : null
    });
    xlSetWidths(ws, [6, 24, 5, 5, 5, 5, 10, 10, 10, 10, 32]);
    const noteRow = 5 + standings.length + 1;
    ws.mergeCells(noteRow, 1, noteRow, headers.length);
    const note = ws.getCell(noteRow, 1);
    note.value = 'Completá las columnas amarillas con la categoría de cada jugador y anotá ascensos o descensos en "Nivelación / Observaciones".';
    note.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };
    note.alignment = { wrapText: true, vertical: 'top' };
    ws.getRow(noteRow).height = 24;

    const wp = wb.addWorksheet('Partidos', { views: [{ state: 'frozen', ySplit: 4 }] });
    const pHeaders = ['Partido', 'Pareja A', 'Pareja B', 'Puntos A', 'Puntos B', 'Ganadores', 'Estado'];
    xlAddTitleBlock(wp, `${title} — Partidos`, baseSub, pHeaders.length);
    const teamName = (team) => team.map(i => state.ind.players[i]).join(' / ');
    const pRows = [...state.ind.matches]
        .sort((a, b) => (a.completedOrder || 9999) - (b.completedOrder || 9999) || a.matchNumber - b.matchNumber)
        .map((m, idx) => {
            const done = m.status === 'DONE' && m.scoreA !== null && m.scoreB !== null;
            const nameA = teamName(m.teamA);
            const nameB = teamName(m.teamB);
            const winner = done ? (m.scoreA > m.scoreB ? nameA : m.scoreB > m.scoreA ? nameB : 'Empate') : '';
            return [idx + 1, nameA, nameB, done ? m.scoreA : '', done ? m.scoreB : '', winner, done ? 'Jugado' : 'Pendiente'];
        });
    xlAddTable(wp, 4, pHeaders, pRows, { leftCols: [1, 2, 5], boldCols: [5] });
    xlSetWidths(wp, [9, 28, 28, 9, 9, 28, 11]);

    return wb;
}

function sanitizeFileName(str) {
    return (str || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

async function downloadResultsExcel() {
    const isDbl = state.activeMode === 'doubles';
    if ((isDbl && !state.dbl.started) || (!isDbl && !state.ind.started)) { showToast('No hay un torneo en curso.'); return; }

    const rawTitle = document.getElementById('export-title-input').value.trim();
    const dateIso = document.getElementById('export-date-input').value;
    const defaultTitle = isDbl ? `Torneo de Duplas (${state.dbl.pairsCount} parejas)` : `Americano Individual (${state.ind.players.length} jugadores)`;
    const title = rawTitle || defaultTitle;

    if (isDbl) {
        state.dbl.exportTitle = rawTitle;
        if (rawTitle) state.dbl.title = rawTitle;
    } else {
        state.ind.exportTitle = rawTitle;
        if (rawTitle) state.ind.title = rawTitle;
    }
    saveState();

    const btn = document.getElementById('btn-export-download');
    const btnLabel = btn.querySelector('span');
    btn.disabled = true;
    btnLabel.textContent = 'Generando...';
    try {
        const ExcelJS = await loadExcelLib();
        const wb = isDbl ? buildDoublesWorkbook(ExcelJS, title, dateIso) : buildIndividualWorkbook(ExcelJS, title, dateIso);
        const buffer = await wb.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `${sanitizeFileName(title) || 'Resultados'}${dateIso ? ' - ' + dateIso : ''}.xlsx`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        closeExportModal();
        showToast('¡Excel descargado!');
    } catch (e) {
        showToast('No se pudo generar el Excel. Revisá tu conexión e intentá de nuevo.');
    } finally {
        btn.disabled = false;
        btnLabel.textContent = 'Descargar Excel';
    }
}
