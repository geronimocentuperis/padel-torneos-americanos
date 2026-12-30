(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.PadelLogic = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function parseIntOrDefault(raw, fallback) {
        if (raw === '' || raw === null || raw === undefined) return fallback;
        const n = parseInt(raw, 10);
        return Number.isNaN(n) ? fallback : n;
    }

    function shuffleArray(arr) {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    // =========================================================
    // LÓGICA: TORNEO INDIVIDUAL (AMERICANO)
    // =========================================================
    function getIndMaxCourts(n) {
        return Math.min(3, Math.floor(n / 4));
    }

    function findBestRoundPairing(pairs, opponentCount) {
        let bestScore = Infinity;
        let bestResult = null;
        function backtrack(rem, cur) {
            if (rem.length === 0) {
                let s = 0;
                for (const [pA, pB] of cur) {
                    for (const a of pA) {
                        for (const b of pB) {
                            s += opponentCount[a][b] ** 2;
                        }
                    }
                }
                if (s < bestScore) {
                    bestScore = s;
                    bestResult = [...cur];
                }
                return;
            }
            const first = rem[0];
            for (let i = 1; i < rem.length; i++) {
                backtrack(
                    rem.filter((_, idx) => idx !== 0 && idx !== i),
                    [...cur, [first, rem[i]]]
                );
            }
        }
        backtrack(pairs, []);
        return bestResult;
    }

    function pairDisjointPairs(pairPool, opponentCount, maxOpp = Infinity, maxSteps = 50000) {
        const totalTarget = pairPool.length / 2;
        let steps = 0;

        function solve(rem, acc) {
            if (++steps > maxSteps) return null;
            if (rem.length === 0) return acc;
            let minOpts = Infinity;
            let pivotIdx = 0;
            for (let i = 0; i < rem.length; i++) {
                const [a, b] = rem[i];
                let opts = 0;
                for (let j = 0; j < rem.length; j++) {
                    if (i === j) continue;
                    const [c, d] = rem[j];
                    if (c !== a && c !== b && d !== a && d !== b &&
                        opponentCount[a][c] < maxOpp && opponentCount[a][d] < maxOpp &&
                        opponentCount[b][c] < maxOpp && opponentCount[b][d] < maxOpp) {
                        opts++;
                    }
                }
                if (opts < minOpts) {
                    minOpts = opts;
                    pivotIdx = i;
                }
            }
            if (minOpts === 0) return null;
            const pivot = rem[pivotIdx];
            const cands = [];
            for (let j = 0; j < rem.length; j++) {
                if (j === pivotIdx) continue;
                const cand = rem[j];
                if (!cand.includes(pivot[0]) && !cand.includes(pivot[1])) {
                    if (opponentCount[pivot[0]][cand[0]] >= maxOpp || opponentCount[pivot[0]][cand[1]] >= maxOpp ||
                        opponentCount[pivot[1]][cand[0]] >= maxOpp || opponentCount[pivot[1]][cand[1]] >= maxOpp) {
                        continue;
                    }
                    let pen = 0;
                    for (const p1 of pivot) {
                        for (const p2 of cand) {
                            const o = opponentCount[p1][p2];
                            pen += o * o * 100 + o;
                        }
                    }
                    cands.push({ idx: j, cand, pen });
                }
            }
            cands.sort((x, y) => x.pen - y.pen);
            for (const item of cands) {
                const nextRem = rem.filter((_, idx) => idx !== pivotIdx && idx !== item.idx);
                for (const p1 of pivot) {
                    for (const p2 of item.cand) {
                        opponentCount[p1][p2]++;
                        opponentCount[p2][p1]++;
                    }
                }
                acc.push({ teamA: pivot, teamB: item.cand });
                const res = solve(nextRem, acc);
                if (res && res.length === totalTarget) return res;
                acc.pop();
                for (const p1 of pivot) {
                    for (const p2 of item.cand) {
                        opponentCount[p1][p2]--;
                        opponentCount[p2][p1]--;
                    }
                }
            }
            return null;
        }

        const res = solve(pairPool, []);
        if (res) {
            for (const m of res) {
                for (const p1 of m.teamA) {
                    for (const p2 of m.teamB) {
                        opponentCount[p1][p2]--;
                        opponentCount[p2][p1]--;
                    }
                }
            }
            return res;
        }
        return [];
    }

    function getMaxOpponentCap(numPlayers, totalMatches) {
        if (numPlayers === 6) return 4;
        if (numPlayers === 10 && totalMatches >= 25) return 3;
        return 2;
    }

    function optimizePoolOpponents(n, matches, targetCap) {
        const opp = Array.from({ length: n }, () => Array(n).fill(0));
        for (const m of matches) {
            for (const a of m.teamA) {
                for (const b of m.teamB) {
                    opp[a][b]++;
                    opp[b][a]++;
                }
            }
        }

        const trySwap = (m1, side1, m2, side2, allowEqual = false) => {
            const a1 = side1 === 'B' ? m1.teamA : m1.teamB;
            const b1 = side1 === 'B' ? m1.teamB : m1.teamA;
            const a2 = side2 === 'B' ? m2.teamA : m2.teamB;
            const b2 = side2 === 'B' ? m2.teamB : m2.teamA;
            if (a1.some(p => b2.includes(p)) || a2.some(p => b1.includes(p))) return false;
            const pairs = new Set();
            const add = (t1, t2) => {
                for (const x of t1) for (const y of t2) pairs.add(x < y ? x * 32 + y : y * 32 + x);
            };
            add(a1, b1); add(a2, b2); add(a1, b2); add(a2, b1);
            let before = 0;
            for (const k of pairs) {
                const x = k >> 5, y = k & 31;
                before += opp[x][y] ** 6;
            }
            for (const x of a1) for (const y of b1) { opp[x][y]--; opp[y][x]--; }
            for (const x of a2) for (const y of b2) { opp[x][y]--; opp[y][x]--; }
            for (const x of a1) for (const y of b2) { opp[x][y]++; opp[y][x]++; }
            for (const x of a2) for (const y of b1) { opp[x][y]++; opp[y][x]++; }
            let after = 0;
            for (const k of pairs) {
                const x = k >> 5, y = k & 31;
                after += opp[x][y] ** 6;
            }
            if (after < before || (allowEqual && after === before)) {
                if (side1 === 'B') m1.teamB = b2; else m1.teamA = b2;
                if (side2 === 'B') m2.teamB = b1; else m2.teamA = b1;
                return true;
            }
            for (const x of a1) for (const y of b2) { opp[x][y]--; opp[y][x]--; }
            for (const x of a2) for (const y of b1) { opp[x][y]--; opp[y][x]--; }
            for (const x of a1) for (const y of b1) { opp[x][y]++; opp[y][x]++; }
            for (const x of a2) for (const y of b2) { opp[x][y]++; opp[y][x]++; }
            return false;
        };

        const getMaxO = () => {
            let mx = 0;
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    if (opp[i][j] > mx) mx = opp[i][j];
                }
            }
            return mx;
        };

        for (let restart = 0; restart < 12; restart++) {
            for (let pass = 0; pass < 35; pass++) {
                let improved = false;
                for (let i = 0; i < matches.length; i++) {
                    for (let j = i + 1; j < matches.length; j++) {
                        for (const s1 of ['B', 'A']) {
                            for (const s2 of ['B', 'A']) {
                                if (trySwap(matches[i], s1, matches[j], s2, false)) improved = true;
                            }
                        }
                    }
                }
                if (!improved) break;
            }
            if (getMaxO() <= targetCap) break;
            const hotIndices = [];
            for (let i = 0; i < matches.length; i++) {
                const m = matches[i];
                if (m.teamA.some(a => m.teamB.some(b => opp[a][b] > targetCap))) hotIndices.push(i);
            }
            for (let k = 0; k < 6; k++) {
                const i = hotIndices.length ? hotIndices[k % hotIndices.length] : Math.floor(Math.random() * matches.length);
                const j = Math.floor(Math.random() * matches.length);
                if (i !== j) trySwap(matches[i], 'B', matches[j], Math.random() < 0.5 ? 'B' : 'A', true);
            }
        }
    }

    function buildBalancedMatchPool(numPlayers, options = {}) {
        const n = numPlayers;
        const mod = (x, m) => ((x % m) + m) % m;
        const allMatches = [];
        const opponentCount = Array.from({ length: n }, () => Array(n).fill(0));
        const registerMatch = (teamA, teamB) => {
            allMatches.push({
                id: `im_${allMatches.length + 1}`,
                matchNumber: allMatches.length + 1,
                teamA,
                teamB,
                scoreA: null,
                scoreB: null,
                court: null,
                status: 'PENDING',
                completedOrder: null
            });
            for (const a of teamA) {
                for (const b of teamB) {
                    opponentCount[a][b]++;
                    opponentCount[b][a]++;
                }
            }
        };

        // Whist(12) cíclico exacto: cada pareja juega 1 vez junta y se enfrenta exactamente 2 veces en contra.
        if (n === 12) {
            const baseRound = [
                [[11, 0], [7, 10]],
                [[1, 2], [4, 6]],
                [[3, 8], [5, 9]]
            ];
            for (let r = 0; r < 11; r++) {
                for (const [a, b] of baseRound) {
                    registerMatch(
                        a.map(x => (x === 11 ? 11 : mod(x + r, 11))),
                        b.map(x => (x === 11 ? 11 : mod(x + r, 11)))
                    );
                }
            }
            return allMatches;
        }

        const roundsOfPairs = [];
        for (let r = 0; r < n - 1; r++) {
            const pairs = [[n - 1, r]];
            for (let k = 1; k < n / 2; k++) {
                pairs.push([mod(r + k, n - 1), mod(r - k, n - 1)]);
            }
            roundsOfPairs.push(pairs);
        }

        let pairPool;
        if (n === 6) {
            const base = roundsOfPairs.flat();
            pairPool = [...base, ...base];
        } else if (n === 10) {
            const perPlayer10 = options.matchesPerPlayer10 === 10 ? 10 : 8;
            pairPool = perPlayer10 === 10
                ? [...roundsOfPairs.flat(), ...roundsOfPairs[0]]
                : roundsOfPairs.slice(0, 8).flat();
        } else {
            pairPool = roundsOfPairs.flat();
        }

        const cap = getMaxOpponentCap(n, pairPool.length / 2);
        let paired = pairDisjointPairs(pairPool, opponentCount, cap, 25000);
        if (paired.length === 0) {
            paired = pairDisjointPairs(pairPool, opponentCount, cap + 1, 25000);
        }
        if (paired.length === 0 && (n / 2) % 2 === 0) {
            for (let r = 0; r < roundsOfPairs.length; r++) {
                const best = findBestRoundPairing(roundsOfPairs[r], opponentCount);
                for (const [pA, pB] of best) registerMatch(pA, pB);
            }
            optimizePoolOpponents(n, allMatches, cap);
            return allMatches;
        }

        paired.forEach(m => registerMatch(m.teamA, m.teamB));
        optimizePoolOpponents(n, allMatches, cap);
        return allMatches;
    }

    function getIndPlayerMetrics(players, matches) {
        const n = players.length;
        const inCourt = Array(n).fill(false);
        const gamesPlayed = Array(n).fill(0);
        const projectedPJ = Array(n).fill(0);
        const remPending = Array(n).fill(0);
        const lastFinishedSeq = Array(n).fill(0);
        const consecCount = Array(n).fill(0);
        const opponentCount = Array.from({ length: n }, () => Array(n).fill(0));

        const doneMatches = matches
            .filter(m => m.status === 'DONE')
            .sort((a, b) => (a.completedOrder || 0) - (b.completedOrder || 0));
        const lastPlayedOrder = Array(n).fill(0);

        for (const m of doneMatches) {
            const ps = [...m.teamA, ...m.teamB];
            const ord = m.completedOrder || 0;
            for (const a of m.teamA) {
                for (const b of m.teamB) {
                    opponentCount[a][b]++;
                    opponentCount[b][a]++;
                }
            }
            for (const p of ps) {
                gamesPlayed[p]++;
                projectedPJ[p]++;
                if (ord > lastFinishedSeq[p]) lastFinishedSeq[p] = ord;
                if (lastPlayedOrder[p] > 0 && ord - lastPlayedOrder[p] <= 2) {
                    consecCount[p]++;
                } else {
                    consecCount[p] = 1;
                }
                lastPlayedOrder[p] = ord;
            }
        }

        for (const m of matches) {
            const ps = [...m.teamA, ...m.teamB];
            if (m.status === 'PLAYING') {
                for (const a of m.teamA) {
                    for (const b of m.teamB) {
                        opponentCount[a][b]++;
                        opponentCount[b][a]++;
                    }
                }
                for (const p of ps) {
                    inCourt[p] = true;
                    projectedPJ[p]++;
                }
            } else if (m.status === 'PENDING') {
                for (const p of ps) remPending[p]++;
            }
        }

        return {
            inCourt,
            gamesPlayed,
            projectedPJ,
            remPending,
            lastFinishedSeq,
            consecCount,
            opponentCount
        };
    }

    function scoreIndCandidate(match, metrics, seq) {
        const ps = [...match.teamA, ...match.teamB];
        if (ps.some(p => metrics.inCourt[p])) return -Infinity;

        const proj = metrics.projectedPJ || metrics.gamesPlayed;
        const rem = metrics.remPending || Array(proj.length).fill(1);
        let minProj = Infinity;
        for (let i = 0; i < proj.length; i++) {
            if (rem[i] > 0 && proj[i] < minProj) minProj = proj[i];
        }
        if (minProj === Infinity) minProj = 0;

        let s = 0;
        for (const p of ps) {
            const excess = Math.max(0, proj[p] - minProj);
            // 1. Equilibrio estricto de PJ (penalización cuadrática por adelantarse al mínimo)
            s -= (excess * excess) * 1500 + excess * 800;
            // 2. Priorizar jugadores con más partidos pendientes para evitar cuellos de botella
            s += (rem[p] || 0) * 60;
            // 3. Descanso y evitar partidos consecutivos seguidos
            if (metrics.lastFinishedSeq[p] === 0) {
                s += 240;
            } else {
                const gap = seq - metrics.lastFinishedSeq[p];
                if (gap <= 1) s -= 420;
                else s += Math.min(gap, 5) * 85;
            }
            if (metrics.consecCount && metrics.consecCount[p] >= 2) {
                s -= metrics.consecCount[p] * 160;
            }
        }
        // 4. Penalización cuadrática fuerte por repetir rivales
        if (metrics.opponentCount) {
            for (const a of match.teamA) {
                for (const b of match.teamB) {
                    const o = metrics.opponentCount[a][b] || 0;
                    s -= o * o * 400 + o * 100;
                }
            }
        }
        return s;
    }

    function getMatchPairKey(teamA, teamB) {
        const normA = [...teamA].sort((x, y) => x - y).join('-');
        const normB = [...teamB].sort((x, y) => x - y).join('-');
        return normA < normB ? `${normA}|${normB}` : `${normB}|${normA}`;
    }

    function assignIndFreeCourts(players, matches, maxCourts, options = {}) {
        const { targetCourts = null, excludeKey = null } = options;
        const n = players.length;
        const freeCourts = [];
        const courtsToCheck = Array.isArray(targetCourts)
            ? targetCourts
            : Array.from({ length: maxCourts }, (_, idx) => idx + 1);

        for (const c of courtsToCheck) {
            if (!matches.some(m => m.status === 'PLAYING' && m.court === c)) {
                freeCourts.push(c);
            }
        }
        if (freeCourts.length === 0) return [];

        const assigned = [];
        const doneCount = matches.filter(m => m.status === 'DONE').length;
        const cap = getMaxOpponentCap(n, matches.length);

        const exceedsCap = (oppMatrix, tA, tB, limit) => {
            for (const a of tA) {
                for (const b of tB) {
                    if ((oppMatrix[a][b] || 0) >= limit) return true;
                }
            }
            return false;
        };

        for (const court of freeCourts) {
            const pendingMatches = matches.filter(m => m.status === 'PENDING');
            if (pendingMatches.length === 0) break;

            const metrics = getIndPlayerMetrics(players, matches);
            const totalOpp = Array.from({ length: n }, () => Array(n).fill(0));
            for (const m of matches) {
                for (const a of m.teamA) {
                    for (const b of m.teamB) {
                        totalOpp[a][b]++;
                        totalOpp[b][a]++;
                    }
                }
            }

            // 1. Evaluar partidos PENDING directos que respeten el tope de rivales
            let bestDirect = null;
            let bestDirectSc = -Infinity;
            let bestAnyDirect = null;
            let bestAnyDirectSc = -Infinity;
            for (const m of pendingMatches) {
                if (excludeKey && getMatchPairKey(m.teamA, m.teamB) === excludeKey) continue;
                const sc = scoreIndCandidate(m, metrics, doneCount + 1);
                if (sc > bestAnyDirectSc) {
                    bestAnyDirectSc = sc;
                    bestAnyDirect = m;
                }
                if (!exceedsCap(metrics.opponentCount, m.teamA, m.teamB, cap) && sc > bestDirectSc) {
                    bestDirectSc = sc;
                    bestDirect = m;
                }
            }

            // 2. Evaluar un swap 2-opt entre partidos PENDING manteniendo totalOpp <= cap en todo el torneo
            let bestSwap = null;
            let bestSwapSc = bestDirectSc;
            for (let i = 0; i < pendingMatches.length; i++) {
                for (let j = i + 1; j < pendingMatches.length; j++) {
                    const m1 = pendingMatches[i];
                    const m2 = pendingMatches[j];
                    for (const [s1, s2] of [['B', 'B'], ['B', 'A'], ['A', 'B'], ['A', 'A']]) {
                        const a1 = s1 === 'B' ? m1.teamA : m1.teamB;
                        const b1 = s1 === 'B' ? m1.teamB : m1.teamA;
                        const a2 = s2 === 'B' ? m2.teamA : m2.teamB;
                        const b2 = s2 === 'B' ? m2.teamB : m2.teamA;
                        if (a1.some(p => b2.includes(p)) || a2.some(p => b1.includes(p))) continue;

                        let violates = false;
                        for (const x of a1) for (const y of b2) if (totalOpp[x][y] + 1 > cap) violates = true;
                        for (const x of a2) for (const y of b1) if (totalOpp[x][y] + 1 > cap) violates = true;
                        if (violates) continue;

                        const sc1 = (excludeKey && getMatchPairKey(a1, b2) === excludeKey) ? -Infinity : scoreIndCandidate({ teamA: a1, teamB: b2 }, metrics, doneCount + 1);
                        const sc2 = (excludeKey && getMatchPairKey(a2, b1) === excludeKey) ? -Infinity : scoreIndCandidate({ teamA: a2, teamB: b1 }, metrics, doneCount + 1);
                        const topSc = Math.max(sc1, sc2);
                        if (topSc > bestSwapSc) {
                            bestSwapSc = topSc;
                            bestSwap = { m1, m2, s1, s2, b2, b1, pickFirst: sc1 >= sc2 };
                        }
                    }
                }
            }

            if (bestSwap) {
                const { m1, m2, s1, s2, b2, b1, pickFirst } = bestSwap;
                if (s1 === 'B') m1.teamB = b2; else m1.teamA = b2;
                if (s2 === 'B') m2.teamB = b1; else m2.teamA = b1;
                const chosen = pickFirst ? m1 : m2;
                chosen.status = 'PLAYING';
                chosen.court = court;
                assigned.push(chosen);
                continue;
            }

            if (bestDirect) {
                bestDirect.status = 'PLAYING';
                bestDirect.court = court;
                assigned.push(bestDirect);
                continue;
            }

            // 3. Re-emparejamiento estricto bajo cap si ningún partido directo/swap quedó libre
            const pairPool = [];
            for (const m of pendingMatches) pairPool.push(m.teamA, m.teamB);

            const cands = [];
            for (let i = 0; i < pairPool.length; i++) {
                const pA = pairPool[i];
                if (metrics.inCourt[pA[0]] || metrics.inCourt[pA[1]]) continue;
                for (let j = i + 1; j < pairPool.length; j++) {
                    const pB = pairPool[j];
                    if (metrics.inCourt[pB[0]] || metrics.inCourt[pB[1]]) continue;
                    if (pB[0] === pA[0] || pB[0] === pA[1] || pB[1] === pA[0] || pB[1] === pA[1]) continue;
                    if (excludeKey && getMatchPairKey(pA, pB) === excludeKey) continue;
                    if (exceedsCap(metrics.opponentCount, pA, pB, cap)) continue;
                    const sc = scoreIndCandidate({ teamA: pA, teamB: pB }, metrics, doneCount + 1);
                    cands.push({ i, j, teamA: pA, teamB: pB, sc });
                }
            }
            cands.sort((a, b) => b.sc - a.sc);

            let chosen = null;
            let remainingPaired = null;
            const oppBase = metrics.opponentCount.map(r => [...r]);

            for (let idx = 0; idx < Math.min(cands.length, 16); idx++) {
                const c = cands[idx];
                const restPool = pairPool.filter((_, k) => k !== c.i && k !== c.j);
                if (restPool.length === 0) {
                    chosen = c;
                    remainingPaired = [];
                    break;
                }
                const oppCopy = oppBase.map(r => [...r]);
                for (const a of c.teamA) {
                    for (const b of c.teamB) {
                        oppCopy[a][b]++;
                        oppCopy[b][a]++;
                    }
                }
                const solved = pairDisjointPairs(restPool, oppCopy, cap, 500);
                if (solved && solved.length === restPool.length / 2) {
                    chosen = c;
                    remainingPaired = solved;
                    break;
                }
            }

            if (chosen) {
                const firstSlot = pendingMatches[0];
                firstSlot.teamA = chosen.teamA;
                firstSlot.teamB = chosen.teamB;
                firstSlot.status = 'PLAYING';
                firstSlot.court = court;
                assigned.push(firstSlot);

                for (let k = 0; k < remainingPaired.length; k++) {
                    pendingMatches[k + 1].teamA = remainingPaired[k].teamA;
                    pendingMatches[k + 1].teamB = remainingPaired[k].teamB;
                }
                continue;
            }

            // 4. Solo si NO hay ninguna otra cancha jugando, evitar bloqueo total usando el mejor partido disponible
            const anyPlaying = matches.some(m => m.status === 'PLAYING');
            if (!anyPlaying && bestAnyDirect) {
                bestAnyDirect.status = 'PLAYING';
                bestAnyDirect.court = court;
                assigned.push(bestAnyDirect);
            }
        }

        return assigned;
    }

    function calculateIndStandings(players, matches) {
        const rows = players.map((name, idx) => ({ idx, name, pj: 0, pf: 0, pc: 0, dif: 0 }));
        matches.forEach(m => {
            if (m.status === 'DONE' && m.scoreA !== null && m.scoreB !== null) {
                m.teamA.forEach(i => { rows[i].pj++; rows[i].pf += m.scoreA; rows[i].pc += m.scoreB; });
                m.teamB.forEach(i => { rows[i].pj++; rows[i].pf += m.scoreB; rows[i].pc += m.scoreA; });
            }
        });
        rows.forEach(r => { r.dif = r.pf - r.pc; });
        return rows.sort((a, b) => b.dif - a.dif || b.pf - a.pf || a.name.localeCompare(b.name));
    }

    function getIndAutoComplementScore(rawValue, pointsTarget = 20) {
        const clean = String(rawValue ?? '').replace(/[^0-9]/g, '');
        if (clean === '') return { empty: true, val: '', comp: null };
        const parsed = parseInt(clean, 10) || 0;
        const target = parseIntOrDefault(pointsTarget, 20);
        if (target > 0) {
            const val = Math.max(0, Math.min(target, parsed));
            return { empty: false, val: String(val), comp: String(target - val) };
        }
        const val = Math.max(0, Math.min(99, parsed));
        return { empty: false, val: String(val), comp: null };
    }

    function formatDurationSeconds(totalSeconds) {
        const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }

    // =========================================================
    // LÓGICA: TORNEO DE DUPLAS (ZONAS + LLAVES)
    // =========================================================
    function getZoneOptionsForPairs(pairsCount) {
        if (pairsCount === 8 || pairsCount === 10) return [2];
        if (pairsCount === 12) return [3, 4];
        return [4, 2];
    }

    function getQualOptionsForZoneConfig(pairsCount, zonesCount) {
        if ((pairsCount === 8 || pairsCount === 10) && zonesCount === 2) {
            return [{ value: 'TOP2_EACH2_SEMI', label: '1° y 2° de cada zona a Semifinales (4)' }];
        }
        if (pairsCount === 12 && zonesCount === 3) {
            return [{ value: 'TOP2_PLUS_2BEST3_QF', label: '1° y 2° de cada zona (6) + 2 mejores 3° a Cuartos (8)' }];
        }
        if (zonesCount === 4) {
            return [{ value: 'TOP2_EACH4_QF', label: '1° y 2° de cada zona a Cuartos (8)' }];
        }
        return [{ value: 'TOP4_EACH2_QF', label: '1° a 4° de cada zona a Cuartos (8)' }];
    }

    function getTbOptionsForGamesTarget(gamesTarget) {
        if (Number(gamesTarget) === 4) {
            return [
                { value: '3-3', label: 'En 3-3' },
                { value: '4-4', label: 'En 4-4' }
            ];
        }
        return [
            { value: '5-5', label: 'En 5-5' },
            { value: '6-6', label: 'En 6-6' }
        ];
    }

    function parseTbThreshold(tbAt) {
        const match = String(tbAt || '6-6').match(/^(\d+)-(\d+)$/);
        if (!match) return 6;
        return parseInt(match[1], 10);
    }

    function isTiebreakThreshold(a, b, tbAt = '6-6') {
        if (a === null || a === undefined || a === '' || b === null || b === undefined || b === '') return false;
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        if (Number.isNaN(numA) || Number.isNaN(numB)) return false;
        const th = parseTbThreshold(tbAt);
        // Soporta tanto igualdad exacta (6-6 / 4-4) como el marcador cerrado tras el TB (7-6 / 5-4)
        return (numA === th && numB === th)
            || (numA === th + 1 && numB === th)
            || (numA === th && numB === th + 1);
    }

    function evaluateSingleSet(s, tbAt = '6-6') {
        const hasA = s && s.a !== null && s.a !== undefined && s.a !== '';
        const hasB = s && s.b !== null && s.b !== undefined && s.b !== '';
        if (!hasA || !hasB) {
            return { hasScore: false, a: 0, b: 0, winner: null, needsTb: false };
        }
        const a = Math.max(0, parseInt(s.a, 10) || 0);
        const b = Math.max(0, parseInt(s.b, 10) || 0);
        const needsTb = isTiebreakThreshold(a, b, tbAt);

        if (needsTb) {
            const hasTbA = s.tbA !== null && s.tbA !== undefined && s.tbA !== '';
            const hasTbB = s.tbB !== null && s.tbB !== undefined && s.tbB !== '';
            if (hasTbA && hasTbB) {
                const tbA = Math.max(0, parseInt(s.tbA, 10) || 0);
                const tbB = Math.max(0, parseInt(s.tbB, 10) || 0);
                if (tbA !== tbB) {
                    return {
                        hasScore: true,
                        a,
                        b,
                        winner: tbA > tbB ? 'A' : 'B',
                        needsTb: true,
                        tbA,
                        tbB
                    };
                }
                return {
                    hasScore: true,
                    a,
                    b,
                    winner: 'DRAW',
                    needsTb: true,
                    tbA,
                    tbB
                };
            }
            if (a !== b) {
                return {
                    hasScore: true,
                    a,
                    b,
                    winner: a > b ? 'A' : 'B',
                    needsTb: true
                };
            }
            return {
                hasScore: true,
                a,
                b,
                winner: 'DRAW',
                needsTb: true
            };
        }

        return {
            hasScore: true,
            a,
            b,
            winner: a > b ? 'A' : (b > a ? 'B' : 'DRAW'),
            needsTb: false
        };
    }

    function evaluateMatchSets(sets, tbAt = '6-6') {
        if (!Array.isArray(sets) || sets.length === 0) {
            return { hasAnyScore: false, setsA: 0, setsB: 0, gamesA: 0, gamesB: 0, winnerSide: null };
        }
        let setsA = 0;
        let setsB = 0;
        let gamesA = 0;
        let gamesB = 0;
        let setsWithScore = 0;

        for (const s of sets) {
            const evSet = evaluateSingleSet(s, tbAt);
            if (evSet.hasScore) {
                setsWithScore++;
                gamesA += evSet.a;
                gamesB += evSet.b;
                if (evSet.winner === 'A') setsA++;
                else if (evSet.winner === 'B') setsB++;
            }
        }

        if (setsWithScore === 0) {
            return { hasAnyScore: false, setsA: 0, setsB: 0, gamesA: 0, gamesB: 0, winnerSide: null };
        }

        let winnerSide = 'DRAW';
        if (setsA > setsB) winnerSide = 'A';
        else if (setsB > setsA) winnerSide = 'B';

        return {
            hasAnyScore: true,
            setsA,
            setsB,
            gamesA,
            gamesB,
            winnerSide
        };
    }

    function isValidTiebreakScore(tbA, tbB, tbRule) {
        if (tbA === tbB) return false;
        const max = Math.max(tbA, tbB);
        const min = Math.min(tbA, tbB);
        if (tbRule === 'SUDDEN_7') {
            return max >= 7;
        }
        return max >= 7 && (max - min) >= 2;
    }

    function validateMatchForConfirmation(sets, setsMode, tbAt = '6-6', tbRule = 'SUDDEN_7', requireWinner = false) {
        const list = Array.isArray(sets) ? sets : [];
        let scoredSets = 0;

        for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const hasA = s && s.a !== null && s.a !== undefined && s.a !== '';
            const hasB = s && s.b !== null && s.b !== undefined && s.b !== '';
            if (hasA !== hasB) {
                return { valid: false, reason: `Completá ambos puntajes en el Set ${i + 1}.` };
            }
            if (!hasA && !hasB) continue;

            scoredSets++;
            const evS = evaluateSingleSet(s, tbAt);
            if (evS.needsTb) {
                const hasTbA = s.tbA !== null && s.tbA !== undefined && s.tbA !== '';
                const hasTbB = s.tbB !== null && s.tbB !== undefined && s.tbB !== '';
                if (hasTbA !== hasTbB) {
                    return { valid: false, reason: `Completá ambos puntajes del tiebreak en el Set ${i + 1}.` };
                }
                if (evS.a === evS.b && (!hasTbA || !hasTbB)) {
                    return { valid: false, reason: `Cargá el tiebreak del Set ${i + 1} (${evS.a}-${evS.b}).` };
                }
                if (hasTbA && hasTbB) {
                    if (evS.tbA === evS.tbB) {
                        return { valid: false, reason: `El tiebreak del Set ${i + 1} no puede terminar empatado.` };
                    }
                    if (!isValidTiebreakScore(evS.tbA, evS.tbB, tbRule)) {
                        const ruleMsg = tbRule === 'SUDDEN_7'
                            ? 'el ganador debe llegar al menos a 7 puntos'
                            : 'el ganador debe llegar al menos a 7 con diferencia de 2';
                        return { valid: false, reason: `Tiebreak inválido en Set ${i + 1}: ${ruleMsg}.` };
                    }
                    if (evS.a !== evS.b && ((evS.a > evS.b && evS.tbA < evS.tbB) || (evS.b > evS.a && evS.tbB < evS.tbA))) {
                        return { valid: false, reason: `El ganador del tiebreak no coincide con los games del Set ${i + 1}.` };
                    }
                }
            }
        }

        if (scoredSets === 0) {
            return { valid: false, reason: 'Cargá al menos un resultado antes de confirmar.' };
        }

        const ev = evaluateMatchSets(list, tbAt);
        if (requireWinner && ev.winnerSide !== 'A' && ev.winnerSide !== 'B') {
            return { valid: false, reason: 'En llaves eliminatorias debe haber un ganador (no puede terminar empatado).' };
        }
        if (requireWinner && setsMode === 'BO3' && ev.setsA < 2 && ev.setsB < 2) {
            return { valid: false, reason: 'En partidos al mejor de 3 sets una dupla debe ganar 2 sets para definir un ganador.' };
        }

        return { valid: true };
    }

    function isPlainObject(v) {
        return !!v && typeof v === 'object' && !Array.isArray(v);
    }

    function validateBackupState(parsed) {
        if (!isPlainObject(parsed)) {
            return { valid: false, reason: 'El respaldo no tiene un formato JSON válido.' };
        }
        if (!isPlainObject(parsed.ind) && !isPlainObject(parsed.dbl)) {
            return { valid: false, reason: 'El respaldo no contiene datos de torneo.' };
        }
        if (parsed.activeMode !== undefined && parsed.activeMode !== 'individual' && parsed.activeMode !== 'doubles') {
            return { valid: false, reason: 'Modalidad de torneo no válida en el respaldo.' };
        }
        if (parsed.ind !== undefined) {
            if (!isPlainObject(parsed.ind)) {
                return { valid: false, reason: 'Datos de Americano inválidos en el respaldo.' };
            }
            if (parsed.ind.players !== undefined && (!Array.isArray(parsed.ind.players) || !parsed.ind.players.every(p => typeof p === 'string'))) {
                return { valid: false, reason: 'Lista de jugadores inválida en el respaldo.' };
            }
            if (parsed.ind.matches !== undefined) {
                if (!Array.isArray(parsed.ind.matches)) {
                    return { valid: false, reason: 'Lista de partidos de Americano inválida en el respaldo.' };
                }
                const pLen = Array.isArray(parsed.ind.players) ? parsed.ind.players.length : 0;
                for (const m of parsed.ind.matches) {
                    if (!isPlainObject(m) || !Array.isArray(m.teamA) || !Array.isArray(m.teamB) || m.teamA.length !== 2 || m.teamB.length !== 2) {
                        return { valid: false, reason: 'Un partido del Americano tiene estructura inválida.' };
                    }
                    if (parsed.ind.started) {
                        const indices = [...m.teamA, ...m.teamB];
                        if (indices.some(idx => !Number.isInteger(idx) || idx < 0 || idx >= pLen)) {
                            return { valid: false, reason: 'Un partido del Americano referencia jugadores fuera de rango.' };
                        }
                    }
                }
            }
        }
        if (parsed.dbl !== undefined) {
            if (!isPlainObject(parsed.dbl)) {
                return { valid: false, reason: 'Datos de Duplas inválidos en el respaldo.' };
            }
            if (parsed.dbl.pairs !== undefined && (!Array.isArray(parsed.dbl.pairs) || !parsed.dbl.pairs.every(p => typeof p === 'string'))) {
                return { valid: false, reason: 'Lista de duplas inválida en el respaldo.' };
            }
            if (parsed.dbl.zones !== undefined) {
                if (!Array.isArray(parsed.dbl.zones)) {
                    return { valid: false, reason: 'Lista de zonas inválida en el respaldo.' };
                }
                for (const z of parsed.dbl.zones) {
                    if (!isPlainObject(z) || !Array.isArray(z.pairIds) || !Array.isArray(z.matches)) {
                        return { valid: false, reason: 'Una zona del respaldo tiene estructura inválida.' };
                    }
                }
            }
            if (parsed.dbl.knockout !== undefined) {
                if (!isPlainObject(parsed.dbl.knockout)) {
                    return { valid: false, reason: 'Estructura de llaves inválida en el respaldo.' };
                }
                for (const key of ['qf', 'sf', 'f']) {
                    if (parsed.dbl.knockout[key] !== undefined && !Array.isArray(parsed.dbl.knockout[key])) {
                        return { valid: false, reason: `Ronda ${key} inválida en el respaldo.` };
                    }
                }
            }
        }
        return { valid: true };
    }

    function createEmptySetsForMode(setsMode) {
        const totalSets = setsMode === 'BO3' ? 3 : 1;
        return Array.from({ length: totalSets }, () => ({ a: null, b: null, tbA: null, tbB: null }));
    }

    function buildBalancedZoneMatches(zoneId, pairIndices, setsMode = '1_SET') {
        const remaining = [];
        for (let i = 0; i < pairIndices.length; i++) {
            for (let j = i + 1; j < pairIndices.length; j++) {
                remaining.push({ pairA: pairIndices[i], pairB: pairIndices[j] });
            }
        }

        const counts = {};
        const lastPlayedIdx = {};
        pairIndices.forEach(p => {
            counts[p] = 0;
            lastPlayedIdx[p] = -99;
        });

        const ordered = [];
        let step = 0;

        while (remaining.length > 0) {
            remaining.sort((m1, m2) => {
                const sumC1 = counts[m1.pairA] + counts[m1.pairB];
                const sumC2 = counts[m2.pairA] + counts[m2.pairB];
                if (sumC1 !== sumC2) return sumC1 - sumC2;

                const maxC1 = Math.max(counts[m1.pairA], counts[m1.pairB]);
                const maxC2 = Math.max(counts[m2.pairA], counts[m2.pairB]);
                if (maxC1 !== maxC2) return maxC1 - maxC2;

                const rest1 = Math.min(step - lastPlayedIdx[m1.pairA], step - lastPlayedIdx[m1.pairB]);
                const rest2 = Math.min(step - lastPlayedIdx[m2.pairA], step - lastPlayedIdx[m2.pairB]);
                if (rest1 !== rest2) return rest2 - rest1;

                return 0;
            });

            const picked = remaining.shift();
            ordered.push({
                id: `zm_${zoneId}_${step + 1}`,
                pairA: picked.pairA,
                pairB: picked.pairB,
                sets: createEmptySetsForMode(setsMode),
                done: false
            });
            counts[picked.pairA]++;
            counts[picked.pairB]++;
            lastPlayedIdx[picked.pairA] = step;
            lastPlayedIdx[picked.pairB] = step;
            step++;
        }

        return ordered;
    }

    function calculateZoneStandings(zone, pairs, ptsConfig = { ptsWin: 3, ptsDraw: 1, ptsLoss: 0 }, tbAt = '6-6') {
        const { ptsWin, ptsDraw, ptsLoss } = ptsConfig;
        const table = zone.pairIds.map(pairId => ({
            pairId,
            name: pairs[pairId] || '',
            pj: 0, pg: 0, pe: 0, pp: 0,
            sg: 0, sp: 0, sdif: 0,
            gf: 0, gc: 0, gdif: 0,
            pts: 0
        }));
        const byId = Object.fromEntries(table.map(r => [r.pairId, r]));
        const h2h = {};

        zone.matches.forEach(m => {
            const ev = evaluateMatchSets(m.sets, tbAt);
            if (m.done && ev.hasAnyScore) {
                const a = byId[m.pairA];
                const b = byId[m.pairB];
                if (!a || !b) return;
                a.pj++; b.pj++;
                a.sg += ev.setsA; a.sp += ev.setsB;
                b.sg += ev.setsB; b.sp += ev.setsA;
                a.gf += ev.gamesA; a.gc += ev.gamesB;
                b.gf += ev.gamesB; b.gc += ev.gamesA;

                if (ev.winnerSide === 'A') {
                    a.pg++; b.pp++;
                    a.pts += ptsWin; b.pts += ptsLoss;
                    h2h[`${m.pairA}_${m.pairB}`] = 1;
                    h2h[`${m.pairB}_${m.pairA}`] = -1;
                } else if (ev.winnerSide === 'B') {
                    b.pg++; a.pp++;
                    b.pts += ptsWin; a.pts += ptsLoss;
                    h2h[`${m.pairA}_${m.pairB}`] = -1;
                    h2h[`${m.pairB}_${m.pairA}`] = 1;
                } else {
                    a.pe++; b.pe++;
                    a.pts += ptsDraw; b.pts += ptsDraw;
                }
            }
        });

        table.forEach(r => {
            r.sdif = r.sg - r.sp;
            r.gdif = r.gf - r.gc;
        });

        table.sort((a, b) => {
            const primary = (b.pts - a.pts)
                || (b.sdif - a.sdif)
                || (b.gdif - a.gdif)
                || (b.gf - a.gf);
            if (primary !== 0) return primary;
            const direct = h2h[`${b.pairId}_${a.pairId}`] || 0;
            if (direct !== 0) return direct;
            return a.name.localeCompare(b.name);
        });

        return table;
    }

    function compareStandingRows(a, b) {
        return (b.pts - a.pts)
            || (b.sdif - a.sdif)
            || (b.gdif - a.gdif)
            || (b.gf - a.gf);
    }

    function getKnockoutPairingsFromZones(zones, pairs, qualRule, ptsConfig, tbAt = '6-6') {
        const zoneTables = zones.map(z => ({ zone: z, rows: calculateZoneStandings(z, pairs, ptsConfig, tbAt) }));
        const getSeed = (zIdx, posIdx) => (zoneTables[zIdx] && zoneTables[zIdx].rows[posIdx]) ? zoneTables[zIdx].rows[posIdx].pairId : null;

        if (qualRule === 'TOP2_EACH2_SEMI') {
            return {
                startsAtSemi: true,
                qf: [],
                sf: [
                    [getSeed(0, 0), getSeed(1, 1)],
                    [getSeed(1, 0), getSeed(0, 1)]
                ]
            };
        }

        if (qualRule === 'TOP2_EACH4_QF') {
            return {
                startsAtSemi: false,
                qf: [
                    [getSeed(0, 0), getSeed(1, 1)],
                    [getSeed(2, 0), getSeed(3, 1)],
                    [getSeed(1, 0), getSeed(0, 1)],
                    [getSeed(3, 0), getSeed(2, 1)]
                ],
                sf: []
            };
        }

        if (qualRule === 'TOP4_EACH2_QF') {
            return {
                startsAtSemi: false,
                qf: [
                    [getSeed(0, 0), getSeed(1, 3)],
                    [getSeed(0, 1), getSeed(1, 2)],
                    [getSeed(1, 0), getSeed(0, 3)],
                    [getSeed(1, 1), getSeed(0, 2)]
                ],
                sf: []
            };
        }

        // 3 zonas (12 parejas): ordenar 1°s y 2°s por rendimiento y elegir los 2 mejores 3°s
        const firstRows = zoneTables.map(zt => zt.rows[0]).filter(Boolean).sort(compareStandingRows);
        const secondRows = zoneTables.map(zt => zt.rows[1]).filter(Boolean).sort(compareStandingRows);
        const thirdRows = zoneTables.map(zt => zt.rows[2]).filter(Boolean).sort(compareStandingRows).slice(0, 2);

        const ordered8 = [
            firstRows[0]?.pairId ?? null,
            firstRows[1]?.pairId ?? null,
            firstRows[2]?.pairId ?? null,
            secondRows[0]?.pairId ?? null,
            secondRows[1]?.pairId ?? null,
            secondRows[2]?.pairId ?? null,
            thirdRows[0]?.pairId ?? null,
            thirdRows[1]?.pairId ?? null
        ];
        return {
            startsAtSemi: false,
            qf: [
                [ordered8[0], ordered8[7]],
                [ordered8[1], ordered8[6]],
                [ordered8[2], ordered8[5]],
                [ordered8[3], ordered8[4]]
            ],
            sf: []
        };
    }

    function getKnockoutWinnerId(m, tbAt = '6-6') {
        if (!m || !m.done) return null;
        const ev = evaluateMatchSets(m.sets, tbAt);
        if (!ev.hasAnyScore) return null;
        if (ev.winnerSide === 'A') return m.pairA;
        if (ev.winnerSide === 'B') return m.pairB;
        return null;
    }

    function getDoublesFinalRanking(dbl) {
        const startsAtSemi = dbl.qualRule === 'TOP2_EACH2_SEMI';
        const ko = dbl.knockout || {};
        const ptsConfig = { ptsWin: dbl.ptsWin, ptsDraw: dbl.ptsDraw, ptsLoss: dbl.ptsLoss };
        const zoneInfo = {};
        dbl.zones.forEach(z => {
            calculateZoneStandings(z, dbl.pairs, ptsConfig, dbl.tbAt).forEach((r, idx) => {
                zoneInfo[r.pairId] = { ...r, zoneName: z.name, zonePos: idx + 1 };
            });
        });

        const stage = {};
        const mark = (matches, level) => (matches || []).forEach(m => {
            [m.pairA, m.pairB].forEach(p => {
                if (p !== null && p !== undefined) stage[p] = Math.max(stage[p] || 0, level);
            });
        });
        if (!startsAtSemi) mark(ko.qf, 1);
        mark(ko.sf, 2);
        mark(ko.f, 3);
        const fin = (ko.f || [])[0];
        const champId = getKnockoutWinnerId(fin, dbl.tbAt);
        if (champId !== null && champId !== undefined) stage[champId] = 4;

        const allZonesDone = Array.isArray(dbl.zones) && dbl.zones.length > 0 && dbl.zones.every(z => z.matches.every(m => m.done));
        const labelFor = (lvl) => {
            if (lvl === 4) return 'Campeón';
            if (lvl === 3) return fin && fin.done ? 'Subcampeón' : 'Finalista';
            if (lvl === 2) return 'Semifinalista';
            if (lvl === 1) return 'Cuartos de final';
            return allZonesDone ? 'Fase de zonas' : 'Zonas (en curso)';
        };

        const rows = dbl.pairs.map((name, pairId) => {
            const zi = zoneInfo[pairId] || { pj: 0, pg: 0, pe: 0, pp: 0, sg: 0, sp: 0, sdif: 0, gf: 0, gc: 0, gdif: 0, pts: 0, zoneName: '', zonePos: 99 };
            const lvl = stage[pairId] || 0;
            return { pairId, name, level: lvl, instance: labelFor(lvl), ...zi };
        });

        rows.sort((a, b) =>
            b.level - a.level ||
            a.zonePos - b.zonePos ||
            b.pts - a.pts ||
            b.sdif - a.sdif ||
            b.gdif - a.gdif ||
            b.gf - a.gf ||
            a.name.localeCompare(b.name)
        );

        rows.forEach((r, idx) => {
            if (r.level > 0) {
                r.pos = rows.filter(x => x.level > r.level).length + 1;
            } else {
                r.pos = idx + 1;
            }
        });
        return rows;
    }

    return {
        parseIntOrDefault,
        shuffleArray,
        getIndMaxCourts,
        getMaxOpponentCap,
        findBestRoundPairing,
        pairDisjointPairs,
        buildBalancedMatchPool,
        getIndPlayerMetrics,
        scoreIndCandidate,
        getMatchPairKey,
        assignIndFreeCourts,
        calculateIndStandings,
        getIndAutoComplementScore,
        formatDurationSeconds,
        getZoneOptionsForPairs,
        getQualOptionsForZoneConfig,
        getTbOptionsForGamesTarget,
        parseTbThreshold,
        isTiebreakThreshold,
        evaluateSingleSet,
        evaluateMatchSets,
        isValidTiebreakScore,
        validateMatchForConfirmation,
        validateBackupState,
        createEmptySetsForMode,
        buildBalancedZoneMatches,
        calculateZoneStandings,
        getKnockoutPairingsFromZones,
        getKnockoutWinnerId,
        getDoublesFinalRanking
    };
}));
