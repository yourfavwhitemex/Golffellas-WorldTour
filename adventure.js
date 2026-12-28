'use strict';
/* GOLFFELLAS · World Tour: the side games in Golf Adventure. Rules and points only: game.js plays the shots and draws the screens. */
window.ADV = (() => {
  const GAMES = {
    bbb: { name: 'Bingo Bango Bongo', line: 'Three points on every hole', min: 2, max: 4, def: 4, holes: [3, 9, 18], dh: 3, col: '#ffd23f',
      rules: ['Bingo: first ball on the green.', 'Bango: closest to the pin once everyone is on.', 'Bongo: first one in the hole.', 'Farthest from the hole always plays first. Everyone gets on the green before anyone putts. Most points wins.'] },
    wolf: { name: 'Wolf', line: 'Pick a partner or go it alone', min: 4, max: 4, def: 4, holes: [4, 8, 16], dh: 4, col: '#c9a8ff',
      rules: ['The tee order turns every hole. Whoever tees off last is the Wolf.', 'The Wolf watches three drives, then picks a partner or plays as the Lone Wolf.', 'Best score on each side counts. Winners get 2 points each.', 'Lone Wolf: win and it is 4 points. Lose and the other three get 2 each. A tie is worth nothing.'] },
    three: { name: 'Three-Club Challenge', line: 'Three clubs for the whole round', min: 1, max: 4, def: 2, holes: [3, 9, 18], dh: 3, col: '#7dff6a',
      rules: ['Pick three clubs. That is your bag until the last putt.', 'Use less power, or the LOW shot, to hit the distances in between.', 'No putter? You putt with another club, and it is harder to control.', 'Fewest strokes wins.'] },
    worst: { name: 'Worst Ball', line: 'Two balls, always the bad one', min: 1, max: 4, def: 1, holes: [1, 3, 9], dh: 3, col: '#ff8a5a',
      rules: ['Hit two balls. Play the next two from wherever the worse one ended up.', 'The hole is only over when both balls go in from the same spot.', 'Play solo, head to head, or in teams of two with one ball each.', 'Each pair of shots counts as one stroke. 12 is the limit.'] },
    kill: { name: 'Tee-Box Croquet', line: 'Also known as Kill', min: 2, max: 6, def: 4, holes: [1], dh: 1, col: '#ff5a5a',
      rules: ['Putt with the club you would tee off with.', 'Hit the far tee marker, then come back and hit the first one.', 'Now you are poison. Touch another ball and that golfer is out.', 'Watch out: run into a poison ball yourself and you are the one who is out. Last one left wins.'] }
  };
  const ORDER = ['bbb', 'wolf', 'three', 'worst', 'kill'];
  /* Bingo Bango Bongo. rows: { i, on, holed, picked, d } for each golfer */
  const allOn = rows => rows.every(r => r.on || r.holed || r.picked);
  function bango(rows) { const L = rows.filter(r => !r.picked); if (!L.length) return -1; return L.reduce((a, b) => (b.holed ? 0 : b.d) < (a.holed ? 0 : a.d) ? b : a).i; }
  /* Wolf */
  const wolfOrder = (hole, n = 4) => { const w = hole % n; return [1, 2, 3, 4].slice(0, n).map(k => (w + k) % n); }; // the Wolf is last
  function wolfPick(tee, me, cand) { // cand: { i, e } expected score from where each drive lies. Alone only when nobody is worth having
    const best = cand.slice().sort((a, b) => a.e - b.e)[0]; return best.e > me + .25 ? -1 : best.i; }
  function wolfScore(scores, wolf, mate) { // mate -1: Lone Wolf. returns points per golfer and who won
    const a = [wolf].concat(mate >= 0 ? [mate] : []), b = scores.map((_, i) => i).filter(i => !a.includes(i)), lo = L => Math.min(...L.map(i => scores[i])), pts = scores.map(() => 0), A = lo(a), Z = lo(b);
    if (A === Z) return { pts, win: null, a, b }; const w = A < Z ? a : b; w.forEach(i => { pts[i] = mate < 0 && w === a ? 4 : 2; }); return { pts, win: w === a ? 'wolf' : 'pack', a, b }; }
  /* Worst Ball. r: { holed, cost, e } where e is the expected strokes left */
  function worse(p, q) { if (p.holed && q.holed) return p.cost >= q.cost ? 0 : 1; if (p.holed) return 1; if (q.holed) return 0; return p.cost + p.e >= q.cost + q.e ? 0 : 1; }
  /* Tee-Box Croquet. st: { stage 0 far marker, 1 first marker, 2 poison; out } */
  const alive = st => st.map((s, i) => s.out ? -1 : i).filter(i => i >= 0);
  function nextUp(st, cur) { for (let k = 1; k <= st.length; k++) { const i = (cur + k) % st.length; if (!st[i].out) return i; } return cur; }
  function post(st, i, which) { const s = st[i]; if (s.stage === 0 && which === 1) { s.stage = 1; return 'half'; } if (s.stage === 1 && which === 0) { s.stage = 2; return 'poison'; } return null; }
  function touch(st, a, b) { // a's ball ran into b's: returns who is out, or -1
    if (st[a].out || st[b].out) return -1; if (st[a].stage === 2) { st[b].out = true; return b; } if (st[b].stage === 2) { st[a].out = true; return a; } return -1; }
  function leaders(tot, low) { const m = low ? Math.min(...tot) : Math.max(...tot); return tot.map((t, i) => t === m ? i : -1).filter(i => i >= 0); }
  return { GAMES, ORDER, allOn, bango, wolfOrder, wolfPick, wolfScore, worse, alive, nextUp, post, touch, leaders };
})();
