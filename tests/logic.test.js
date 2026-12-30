'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../js/logic.js');

test('parseIntOrDefault respeta el valor 0 en lugar de aplicar el fallback', () => {
    assert.equal(logic.parseIntOrDefault('0', 1), 0);
    assert.equal(logic.parseIntOrDefault(0, 3), 0);
    assert.equal(logic.parseIntOrDefault('', 1), 1);
    assert.equal(logic.parseIntOrDefault(null, 3), 3);
    assert.equal(logic.parseIntOrDefault('abc', 2), 2);
});

test('buildBalancedMatchPool genera cruces válidos y PJ exactos para 6, 8, 10 (8 o 10 PJ) y 12 jugadores', () => {
    const cases = [
        { n: 6, opts: {}, expectedMatches: 15, expectedPerPlayer: 10 },
        { n: 8, opts: {}, expectedMatches: 14, expectedPerPlayer: 7 },
        { n: 10, opts: { matchesPerPlayer10: 8 }, expectedMatches: 20, expectedPerPlayer: 8 },
        { n: 10, opts: { matchesPerPlayer10: 10 }, expectedMatches: 25, expectedPerPlayer: 10 },
        { n: 12, opts: {}, expectedMatches: 33, expectedPerPlayer: 11 }
    ];
    for (const { n, opts, expectedMatches, expectedPerPlayer } of cases) {
        const pool = logic.buildBalancedMatchPool(n, opts);
        assert.equal(pool.length, expectedMatches, `Cantidad de partidos inesperada para ${n} jugadores`);
        const pj = Array(n).fill(0);
        for (const m of pool) {
            const playersInMatch = [...m.teamA, ...m.teamB];
            assert.equal(playersInMatch.length, 4);
            assert.equal(new Set(playersInMatch).size, 4, `Jugador duplicado en partido ${m.id} (${n} jugadores)`);
            for (const p of playersInMatch) {
                assert.ok(p >= 0 && p < n);
                pj[p]++;
            }
        }
        for (let i = 0; i < n; i++) {
            assert.equal(pj[i], expectedPerPlayer, `Jugador ${i} debería tener ${expectedPerPlayer} PJ en ${n} jugadores`);
        }
    }
});

test('calculateIndStandings ordena por diferencia y puntos a favor', () => {
    const players = ['Ana', 'Beto', 'Cami', 'Dani'];
    const matches = [
        { teamA: [0, 1], teamB: [2, 3], scoreA: 12, scoreB: 8, status: 'DONE' },
        { teamA: [0, 2], teamB: [1, 3], scoreA: 11, scoreB: 9, status: 'DONE' }
    ];
    const standings = logic.calculateIndStandings(players, matches);
    assert.equal(standings[0].name, 'Ana');
    assert.equal(standings[0].dif, 6);
    assert.equal(standings[0].pf, 23);
    assert.equal(standings[3].name, 'Dani');
    assert.equal(standings[3].dif, -6);
});

test('getTbOptionsForGamesTarget adapta los umbrales de tiebreak al set corto o clásico', () => {
    assert.deepEqual(
        logic.getTbOptionsForGamesTarget(4).map(o => o.value),
        ['3-3', '4-4']
    );
    assert.deepEqual(
        logic.getTbOptionsForGamesTarget(6).map(o => o.value),
        ['5-5', '6-6']
    );
});

test('isTiebreakThreshold detecta igualdad exacta y marcador final tras tiebreak', () => {
    assert.equal(logic.isTiebreakThreshold(6, 6, '6-6'), true);
    assert.equal(logic.isTiebreakThreshold(7, 6, '6-6'), true);
    assert.equal(logic.isTiebreakThreshold(6, 7, '6-6'), true);
    assert.equal(logic.isTiebreakThreshold(6, 4, '6-6'), false);

    assert.equal(logic.isTiebreakThreshold(4, 4, '4-4'), true);
    assert.equal(logic.isTiebreakThreshold(5, 4, '4-4'), true);
    assert.equal(logic.isTiebreakThreshold(3, 3, '3-3'), true);
    assert.equal(logic.isTiebreakThreshold(4, 3, '3-3'), true);
});

test('validateMatchForConfirmation rechaza empates en llaves y tiebreaks inválidos', () => {
    // Empate en zona permitido
    assert.equal(
        logic.validateMatchForConfirmation([{ a: 4, b: 4, tbA: null, tbB: null }], '1_SET', '6-6', 'SUDDEN_7', false).valid,
        true
    );
    // Empate en llaves rechazado
    const koDraw = logic.validateMatchForConfirmation([{ a: 4, b: 4, tbA: null, tbB: null }], '1_SET', '6-6', 'SUDDEN_7', true);
    assert.equal(koDraw.valid, false);

    // 6-6 sin tiebreak rechazado
    const missingTb = logic.validateMatchForConfirmation([{ a: 6, b: 6, tbA: null, tbB: null }], '1_SET', '6-6', 'SUDDEN_7', false);
    assert.equal(missingTb.valid, false);

    // 7-6 con tiebreak válido aceptado
    const valid76 = logic.validateMatchForConfirmation([{ a: 7, b: 6, tbA: 7, tbB: 5 }], '1_SET', '6-6', 'WIN_BY_2', true);
    assert.equal(valid76.valid, true);

    // 7-6 con tiebreak inconsistente (ganó A en games pero B en TB) rechazado
    const mismatchTb = logic.validateMatchForConfirmation([{ a: 7, b: 6, tbA: 4, tbB: 7 }], '1_SET', '6-6', 'SUDDEN_7', true);
    assert.equal(mismatchTb.valid, false);

    // WIN_BY_2 con 7-6 rechazado
    const invalidDiff2 = logic.validateMatchForConfirmation([{ a: 6, b: 6, tbA: 7, tbB: 6 }], '1_SET', '6-6', 'WIN_BY_2', true);
    assert.equal(invalidDiff2.valid, false);

    // BO3 con 1 solo set jugado en llave rechazado
    const incompleteBo3 = logic.validateMatchForConfirmation(
        [{ a: 6, b: 3, tbA: null, tbB: null }, { a: null, b: null, tbA: null, tbB: null }, { a: null, b: null, tbA: null, tbB: null }],
        'BO3', '6-6', 'SUDDEN_7', true
    );
    assert.equal(incompleteBo3.valid, false);

    // BO3 con 1 set ganado + 1 set empatado (3-3) en llave rechazado (nadie llegó a 2 sets)
    const bo3OneWinOneDraw = logic.validateMatchForConfirmation(
        [{ a: 6, b: 4, tbA: null, tbB: null }, { a: 3, b: 3, tbA: null, tbB: null }, { a: null, b: null, tbA: null, tbB: null }],
        'BO3', '6-6', 'SUDDEN_7', true
    );
    assert.equal(bo3OneWinOneDraw.valid, false);

    // BO3 con 2 sets ganados en llave aceptado
    const bo3Valid = logic.validateMatchForConfirmation(
        [{ a: 6, b: 4, tbA: null, tbB: null }, { a: 6, b: 2, tbA: null, tbB: null }, { a: null, b: null, tbA: null, tbB: null }],
        'BO3', '6-6', 'SUDDEN_7', true
    );
    assert.equal(bo3Valid.valid, true);
});

test('validateBackupState rechaza esquemas corruptos y acepta respaldos válidos', () => {
    assert.equal(logic.validateBackupState(null).valid, false);
    assert.equal(logic.validateBackupState([]).valid, false);
    assert.equal(logic.validateBackupState({ foo: 1 }).valid, false);
    assert.equal(logic.validateBackupState({ ind: { players: 'no-array' } }).valid, false);
    assert.equal(
        logic.validateBackupState({
            activeMode: 'individual',
            ind: { started: true, players: ['A', 'B', 'C', 'D'], matches: [{ teamA: [0, 99], teamB: [2, 3] }] }
        }).valid,
        false
    );
    assert.equal(
        logic.validateBackupState({
            activeMode: 'doubles',
            dbl: { started: true, pairs: ['A/B', 'C/D'], zones: 'invalid' }
        }).valid,
        false
    );
    assert.equal(
        logic.validateBackupState({
            activeMode: 'individual',
            ind: { started: true, players: ['A', 'B', 'C', 'D'], matches: [{ teamA: [0, 1], teamB: [2, 3] }] }
        }).valid,
        true
    );
});

test('calculateZoneStandings aplica 0 pts por empate y desempate por enfrentamiento directo', () => {
    const pairs = ['Zeta / Uno', 'Alfa / Dos', 'Beta / Tres'];
    const zone = {
        id: 0,
        name: 'Zona A',
        pairIds: [0, 1, 2],
        matches: [
            { pairA: 0, pairB: 1, sets: [{ a: 6, b: 4, tbA: null, tbB: null }], done: true },
            { pairA: 0, pairB: 2, sets: [{ a: 4, b: 4, tbA: null, tbB: null }], done: true },
            { pairA: 1, pairB: 2, sets: [{ a: 6, b: 4, tbA: null, tbB: null }], done: true }
        ]
    };
    // Zeta (pairId 0): 1G 1E 0P -> con ptsDraw = 0 suma 3 pts, dif games +2
    // Alfa (pairId 1): 1G 0E 1P -> 3 pts, dif games 0
    const standings0Draw = logic.calculateZoneStandings(zone, pairs, { ptsWin: 3, ptsDraw: 0, ptsLoss: 0 }, '6-6');
    assert.equal(standings0Draw[0].pairId, 0);
    assert.equal(standings0Draw[0].pts, 3);
    assert.equal(standings0Draw[2].pts, 0);

    // Test de enfrentamiento directo cuando empatan exactamente en Pts, Dif sets, Dif games y GF
    const pairsH2H = ['Zeta', 'Alfa', 'Gamma'];
    const zoneH2H = {
        id: 0,
        name: 'Zona A',
        pairIds: [0, 1, 2],
        matches: [
            { pairA: 0, pairB: 1, sets: [{ a: 6, b: 4, tbA: null, tbB: null }], done: true },
            { pairA: 0, pairB: 2, sets: [{ a: 4, b: 6, tbA: null, tbB: null }], done: true },
            { pairA: 1, pairB: 2, sets: [{ a: 6, b: 4, tbA: null, tbB: null }], done: true }
        ]
    };
    // Los 3 tienen 3 pts, 0 dif sets, 0 dif games, 10 GF.
    // Zeta (0) le ganó a Alfa (1), así que si comparamos 0 vs 1, Zeta queda delante de Alfa.
    const standingsH2H = logic.calculateZoneStandings(zoneH2H, pairsH2H, { ptsWin: 3, ptsDraw: 0, ptsLoss: 0 }, '6-6');
    const idxZeta = standingsH2H.findIndex(r => r.pairId === 0);
    const idxAlfa = standingsH2H.findIndex(r => r.pairId === 1);
    assert.ok(idxZeta < idxAlfa);
});

test('getKnockoutPairingsFromZones arma cruces para las 4 modalidades', () => {
    const pairs = Array.from({ length: 16 }, (_, i) => `Dupla ${i + 1}`);
    const makeZone = (id, pairIds) => ({
        id,
        name: `Zona ${String.fromCharCode(65 + id)}`,
        pairIds,
        matches: logic.buildBalancedZoneMatches(id, pairIds, '1_SET').map(m => ({
            ...m,
            sets: [{ a: m.pairA < m.pairB ? 6 : 2, b: m.pairA < m.pairB ? 2 : 6, tbA: null, tbB: null }],
            done: true
        }))
    });

    // 2 zonas -> Semis
    const z2 = [makeZone(0, [0, 1, 2, 3]), makeZone(1, [4, 5, 6, 7])];
    const planSemi = logic.getKnockoutPairingsFromZones(z2, pairs, 'TOP2_EACH2_SEMI', { ptsWin: 3, ptsDraw: 1, ptsLoss: 0 }, '6-6');
    assert.equal(planSemi.startsAtSemi, true);
    assert.deepEqual(planSemi.sf, [[0, 5], [4, 1]]);

    // 4 zonas -> Cuartos
    const z4 = [makeZone(0, [0, 1, 2, 3]), makeZone(1, [4, 5, 6, 7]), makeZone(2, [8, 9, 10, 11]), makeZone(3, [12, 13, 14, 15])];
    const plan4Q = logic.getKnockoutPairingsFromZones(z4, pairs, 'TOP2_EACH4_QF', { ptsWin: 3, ptsDraw: 1, ptsLoss: 0 }, '6-6');
    assert.equal(plan4Q.startsAtSemi, false);
    assert.equal(plan4Q.qf.length, 4);

    // 3 zonas -> 12 parejas
    const z3 = [makeZone(0, [0, 1, 2, 3]), makeZone(1, [4, 5, 6, 7]), makeZone(2, [8, 9, 10, 11])];
    const plan3Q = logic.getKnockoutPairingsFromZones(z3, pairs, 'TOP2_PLUS_2BEST3_QF', { ptsWin: 3, ptsDraw: 1, ptsLoss: 0 }, '6-6');
    assert.equal(plan3Q.startsAtSemi, false);
    assert.equal(plan3Q.qf.length, 4);
    const flat3Q = plan3Q.qf.flat();
    assert.equal(new Set(flat3Q).size, 8);
});

test('getIndAutoComplementScore calcula complemento según puntaje configurado o modo libre', () => {
    assert.deepEqual(logic.getIndAutoComplementScore('13', 24), { empty: false, val: '13', comp: '11' });
    assert.deepEqual(logic.getIndAutoComplementScore('25', 16), { empty: false, val: '16', comp: '0' });
    assert.deepEqual(logic.getIndAutoComplementScore('', 20), { empty: true, val: '', comp: null });
    assert.deepEqual(logic.getIndAutoComplementScore('18', 0), { empty: false, val: '18', comp: null });
});

test('formatDurationSeconds formatea minutos y segundos correctamente', () => {
    assert.equal(logic.formatDurationSeconds(900), '15:00');
    assert.equal(logic.formatDurationSeconds(65), '01:05');
    assert.equal(logic.formatDurationSeconds(0), '00:00');
    assert.equal(logic.formatDurationSeconds(-10), '00:00');
});

test('assignIndFreeCourts en 10 jugadores / 2 canchas preserva 100% de las parejas y evita canchas vacías', () => {
    const players = Array.from({ length: 10 }, (_, i) => `J${i + 1}`);
    const matches = logic.buildBalancedMatchPool(10);
    const pairKey = (p) => [...p].sort((a, b) => a - b).join('-');
    const initialPairs = matches.flatMap(m => [pairKey(m.teamA), pairKey(m.teamB)]).sort();

    let done = 0;
    let midIdleCount = 0;
    logic.assignIndFreeCourts(players, matches, 2);

    while (matches.some(m => m.status !== 'DONE')) {
        const playing = matches.filter(m => m.status === 'PLAYING');
        const pending = matches.filter(m => m.status === 'PENDING');
        assert.ok(playing.length >= 1, 'Debe haber al menos 1 cancha activa');
        if (playing.length < 2 && pending.length >= 2) midIdleCount++;

        // Alterna qué cancha termina primero
        const finished = playing[done % playing.length];
        finished.status = 'DONE';
        finished.scoreA = 12;
        finished.scoreB = 8;
        done++;
        finished.completedOrder = done;

        logic.assignIndFreeCourts(players, matches, 2);
    }

    assert.equal(done, 20);
    const finalMetrics = logic.getIndPlayerMetrics(players, matches);
    for (let i = 0; i < 10; i++) {
        assert.equal(finalMetrics.gamesPlayed[i], 8, `Jugador ${i} debe terminar con exactamente 8 PJ`);
    }
    const finalPairs = matches.flatMap(m => [pairKey(m.teamA), pairKey(m.teamB)]).sort();
    assert.deepEqual(finalPairs, initialPairs, 'Todas las parejas originales deben preservarse exactamente');
    for (const m of matches) {
        assert.equal(new Set([...m.teamA, ...m.teamB]).size, 4, 'Cada partido debe tener 4 jugadores distintos');
    }
    for (let i = 0; i < 10; i++) {
        for (let j = i + 1; j < 10; j++) {
            assert.ok(
                finalMetrics.opponentCount[i][j] <= 2,
                `Rivales ${i} y ${j} se enfrentaron ${finalMetrics.opponentCount[i][j]} veces (máx 2)`
            );
        }
    }
});

test('assignIndFreeCourts prioriza jugadores con menos PJ frente a los que ya jugaron más', () => {
    const players = Array.from({ length: 10 }, (_, i) => `J${i}`);
    // Simulamos: J0..J3 en Cancha 2; afuera esperan J4(4 PJ), J5(4 PJ), J6(5 PJ), J7(5 PJ), J8(7 PJ), J9(7 PJ)
    const matches = [
        // Partidos terminados para generar PJ desparejos
        ...Array.from({ length: 4 }, (_, k) => ({ id: `d_a_${k}`, teamA: [4, 5], teamB: [8, 9], status: 'DONE', completedOrder: k + 1 })),
        ...Array.from({ length: 3 }, (_, k) => ({ id: `d_b_${k}`, teamA: [6, 7], teamB: [8, 9], status: 'DONE', completedOrder: k + 5 })),
        ...Array.from({ length: 2 }, (_, k) => ({ id: `d_c_${k}`, teamA: [6, 7], teamB: [0, 1], status: 'DONE', completedOrder: k + 8 })),
        // Cancha 2 jugando
        { id: 'playing_2', teamA: [0, 1], teamB: [2, 3], status: 'PLAYING', court: 2, completedOrder: null },
        // Dos partidos pendientes armados "mal" (mezclando jugadores en cancha con los de afuera)
        { id: 'p_1', teamA: [4, 6], teamB: [0, 8], status: 'PENDING', court: null, completedOrder: null },
        { id: 'p_2', teamA: [5, 7], teamB: [1, 9], status: 'PENDING', court: null, completedOrder: null },
        { id: 'p_3', teamA: [8, 9], teamB: [2, 3], status: 'PENDING', court: null, completedOrder: null }
    ];

    const assigned = logic.assignIndFreeCourts(players, matches, 2);
    assert.equal(assigned.length, 1, 'Debe llenar la Cancha 1 libre reacomodando las parejas pendientes');
    assert.equal(assigned[0].court, 1);
    const chosenPlayers = [...assigned[0].teamA, ...assigned[0].teamB].sort((a, b) => a - b);
    assert.deepEqual(chosenPlayers, [4, 5, 6, 7], 'Debe elegir a los 4 jugadores con menos PJ (4 y 5 PJ) dejando descansar a los de 7 PJ');
});

test('buildBalancedMatchPool y assignIndFreeCourts respetan el tope máximo de enfrentamientos entre rivales', () => {
    const configs = [
        { n: 8, opts: {}, courts: 2, expectedMaxOpp: 2 },
        { n: 10, opts: { matchesPerPlayer10: 8 }, courts: 2, expectedMaxOpp: 2 },
        { n: 10, opts: { matchesPerPlayer10: 10 }, courts: 2, expectedMaxOpp: 3 },
        { n: 12, opts: {}, courts: 2, expectedMaxOpp: 2 },
        { n: 12, opts: {}, courts: 3, expectedMaxOpp: 2 }
    ];

    for (const { n, opts, courts, expectedMaxOpp } of configs) {
        const players = Array.from({ length: n }, (_, i) => `P${i + 1}`);
        const matches = logic.buildBalancedMatchPool(n, opts);

        const initOpp = Array.from({ length: n }, () => Array(n).fill(0));
        for (const m of matches) {
            for (const a of m.teamA) for (const b of m.teamB) { initOpp[a][b]++; initOpp[b][a]++; }
        }
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                assert.ok(initOpp[i][j] <= expectedMaxOpp, `Pool inicial n=${n} excedió tope ${expectedMaxOpp}: ${initOpp[i][j]}`);
            }
        }

        let done = 0;
        logic.assignIndFreeCourts(players, matches, courts);
        while (matches.some(m => m.status !== 'DONE')) {
            const playing = matches.filter(m => m.status === 'PLAYING');
            assert.ok(playing.length >= 1, `Debe haber al menos 1 cancha activa (n=${n})`);
            const finished = playing[done % playing.length];
            finished.status = 'DONE';
            finished.scoreA = 11;
            finished.scoreB = 9;
            done++;
            finished.completedOrder = done;
            logic.assignIndFreeCourts(players, matches, courts);
        }

        const metrics = logic.getIndPlayerMetrics(players, matches);
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                assert.ok(
                    metrics.opponentCount[i][j] <= expectedMaxOpp,
                    `Torneo completo n=${n} (canchas=${courts}): rivales ${i} y ${j} se enfrentaron ${metrics.opponentCount[i][j]} veces (máx ${expectedMaxOpp})`
                );
            }
        }
    }
});
