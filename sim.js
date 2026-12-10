/* Simulatiekern: rekent een spelsituatie stap voor stap uit volgens regels.json.
   Geen 3D hier, zodat de regels los te testen zijn. */
(function (root) {
  'use strict';
  const GX = 20, GH = 1.5, D2R = Math.PI / 180, DT = 1 / 60;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dGoal = (x, z) => Math.hypot(GX - x, z - clamp(z, -GH, GH));
  const hoek = (x, z) => Math.atan2(z, GX - x) / D2R;
  function opLijn(h, r) {
    const c = Math.cos(h * D2R), s = Math.sin(h * D2R);
    let lo = 0, hi = 40;
    for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (dGoal(GX - m * c, m * s) < r) lo = m; else hi = m; }
    return { x: GX - lo * c, z: lo * s };
  }
  function segDist(p, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
    const f = L ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L, 0, 1) : 0;
    return Math.hypot(a.x + dx * f - p.x, a.z + dz * f - p.z);
  }
  // Rol van een aanvaller (hoek, opbouw of cirkel) uit id of startplek
  function rolVan(a) {
    const id = (a.id || '').toUpperCase();
    if (/H$/.test(id) && id.length === 2) return 'hoek';
    if (id === 'CL' || /cirkel/i.test(a.naam || '')) return 'cirkel';
    if (/opbouw/i.test(a.naam || '') || /O$/.test(id)) return 'opbouw';
    const d = dGoal(a.start[0], a.start[1]);
    return Math.abs(a.start[1]) > 7.5 ? 'hoek' : d < 7.8 ? 'cirkel' : 'opbouw';
  }
  // Basisplek van een aanvaller: zijn startplek, iets meegeschoven naar de bal. Hoeken blijven breed.
  function basisPlek(a, b, TZ) {
    const s = a.s;
    if (a.rol === 'hoek') return { x: s.x, z: s.z };
    if (a.rol === 'cirkel') {
      const z = clamp(s.z + (b.z - s.z) * (TZ.cirkel_mee_naar_bal != null ? TZ.cirkel_mee_naar_bal : 0.35), -4, 4);
      const x = s.x, d = dGoal(x, z);
      return d < 6.3 ? opLijn(hoek(x, z), 6.3) : { x, z };
    }
    const f = TZ.opbouw_mee_naar_bal != null ? TZ.opbouw_mee_naar_bal : 0.15;
    let z = clamp(s.z + (b.z - s.z) * f, -9.3, 9.3), x = s.x;
    const want = Math.max(dGoal(s.x, s.z), TZ.opbouw_diepte_m || 9.5);
    const q = opLijn(hoek(x, z), want);
    return { x: q.x, z: q.z };
  }
  // Leg de echte (ook vrij bewegende) looplijn van een speler vast als tijdpunten tot tijd t
  function bak(run, id, t) {
    const k = [], st = Math.max(1, Math.round(0.05 / DT)), n = Math.min(run.frames.length - 1, Math.round(t / DT));
    for (let i = 0; i <= n; i += st) { const f = run.frames[i]; k.push({ t: f.t, x: f.P[id].x, z: f.P[id].z }); }
    const f = run.frames[n]; if (!k.length || k[k.length - 1].t < f.t) k.push({ t: f.t, x: f.P[id].x, z: f.P[id].z });
    return k;
  }

  // looplijn -> tijdpunten
  function compile(a) {
    const k = [{ t: 0, x: a.start[0], z: a.start[1] }];
    let t = a.vertrek_s || 0, p = { x: a.start[0], z: a.start[1] };
    if (t > 0) k.push({ t, x: p.x, z: p.z });
    for (const q of a.pad || []) {
      t += Math.hypot(q[0] - p.x, q[1] - p.z) / (a.snelheid_ms || 4);
      p = { x: q[0], z: q[1] }; k.push({ t, x: p.x, z: p.z });
      if (q[2]) { t += q[2]; k.push({ t, x: p.x, z: p.z }); }
    }
    return k;
  }
  function kfPos(k, t) {
    if (t <= k[0].t) return { x: k[0].x, z: k[0].z };
    for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
      const a = k[i - 1], b = k[i], f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
    }
    const e = k[k.length - 1]; return { x: e.x, z: e.z };
  }
  const truncate = (k, t) => { const o = k.filter(p => p.t < t); const p = kfPos(k, t); o.push({ t, x: p.x, z: p.z }); return o; };
  function extend(k, pts, v) {
    let l = k[k.length - 1];
    for (const q of pts) { l = { t: l.t + Math.hypot(q[0] - l.x, q[1] - l.z) / v, x: q[0], z: q[1] }; k.push(l); }
    return k;
  }

  // Schietkans: open hoek naar het doel x afstand x druk
  function schotKans(p, defs, R) {
    const An = R.analyse;
    const a1 = Math.atan2(-GH - p.z, GX - p.x), a2 = Math.atan2(GH - p.z, GX - p.x);
    const dp = dGoal(p.x, p.z); let near = 99, open = [[a1, a2]];
    for (const d of defs) {
      const dx = d.x - p.x, dz = d.z - p.z, dist = Math.hypot(dx, dz);
      near = Math.min(near, dist);
      if (dGoal(d.x, d.z) >= dp) continue;
      const f = clamp((An.blokkeer_bereik_m - dist) / (An.blokkeer_bereik_m - 1), 0, 1);
      if (f <= 0) continue;
      const ad = Math.atan2(dz, dx), hw = Math.atan2(An.blokkeer_breedte_m * f, dist), b0 = ad - hw, b1 = ad + hw;
      open = open.flatMap(([s, e]) => {
        if (b1 <= s || b0 >= e) return [[s, e]];
        const r = []; if (b0 > s) r.push([s, b0]); if (b1 < e) r.push([b1, e]); return r;
      });
    }
    const tot = a2 - a1, op = open.reduce((s, [x, y]) => s + y - x, 0);
    const frac = tot > 0 ? op / tot : 0;
    const fd = clamp(1 - (dp - 8) / 5 * 0.8, 0.2, 1);
    const fp = clamp(0.35 + (near - 0.8) / 1.7 * 0.65, 0.35, 1);
    return { q: frac * fd * fp, frac, fd, fp, dist: dp, near, open, a1, a2 };
  }
  function passLijn(a, b, defs, R) {
    // Een verdediger vlak bij de passer sluit de lijn niet: je speelt om hem heen.
    const L = Math.hypot(b.x - a.x, b.z - a.z), f = L > 1.2 ? 1 / L : 0, a2 = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
    let m = 99; for (const d of defs) m = Math.min(m, segDist(d, a2, b));
    return { open: m > R.analyse.passlijn_dicht_m, min: m };
  }

  // Toewijzing verdedigers <-> aanvallers met de kleinste totale afstand (hoek + diepte); niet gekoppeld kost extra.
  function wijs(defs, atts, W) {
    const SD = 25, SA = 60, n = defs.length, m = atts.length, used = new Array(m).fill(false), cur = new Array(n).fill(-1);
    let best = Infinity, bestK = cur.slice();
    const kost = (a, b) => Math.abs(a.h - b.h) + W * Math.abs(a.d - b.d);
    (function rec(i, c, vrij) {
      if (c + Math.max(0, vrij - (n - i)) * SA >= best) return;
      if (i === n) { const tot = c + vrij * SA; if (tot < best) { best = tot; bestK = cur.slice(); } return; }
      for (let k = 0; k < m; k++) if (!used[k]) { used[k] = true; cur[i] = k; rec(i + 1, c + kost(defs[i], atts[k]), vrij - 1); used[k] = false; }
      cur[i] = -1; rec(i + 1, c + SD, vrij);
    })(0, 0, m);
    return bestK;
  }

  function simulate(sc, R, reactieId, o = {}) {
    const A = R.algemeen, An = R.analyse, T = o.duur || sc.duur_s;
    const att = sc.aanvallers.map(a => ({ id: a.id, k: (o.kf && o.kf[a.id]) || compile(a), rol: rolVan(a), s: { x: a.start[0], z: a.start[1] } }));
    for (const a of att) { a.kEnd = a.k[a.k.length - 1].t; a.pos = null; }
    const TZ = R.aanval || {};
    const byId = Object.fromEntries(att.map(a => [a.id, a]));
    const V = R.verdedigers;
    const reac = R.reacties.find(r => r.id === reactieId) || R.reacties[0];
    const std = R.reacties.find(r => r.id === R.standaard) || R.reacties.find(r => r.goed) || R.reacties[0];
    const spers = sc.aanvallers.filter(a => a.sper);
    const diep = v => v.diepte || A.basis_afstand_m;
    const D = V.map(v => opLijn(v.hoek, diep(v)));
    let K = { x: GX - 0.7, z: 0 };
    const passes = (o.passes || []).map(p => ({ ...p }));
    const schot = o.schot ? { ...o.schot } : null;
    let ball = { mode: 'hold', holder: sc.bal_start, since: 0 };
    const frames = [], vangst = {}, vangsten = []; let uitkomst = null;
    const n = Math.round(T / DT);
    for (let i = 0; i <= n; i++) {
      const t = i * DT, P = {};
      const vb = frames.length ? frames[frames.length - 1].ball : { x: att[0].s.x, z: 0 };
      for (const a of att) {
        if (t <= a.kEnd + 1e-9 || !a.pos) { a.pos = kfPos(a.k, t); if (t > a.kEnd) a.pos = { ...a.pos }; }
        else {
          // Terugzakken: wie de bal niet heeft (en niet net een pass krijgt) loopt terug naar zijn basisplek.
          const heeft = ball.mode === 'hold' && ball.holder === a.id, krijgt = ball.mode === 'pass' && ball.naar === a.id;
          if (!heeft && !krijgt) {
            const d = basisPlek(a, vb, TZ), dx = d.x - a.pos.x, dz = d.z - a.pos.z, L = Math.hypot(dx, dz);
            const m = Math.min(L, (TZ.terug_snelheid_ms || 3.5) * DT);
            if (L > 1e-6) a.pos = { x: a.pos.x + dx / L * m, z: a.pos.z + dz / L * m };
          }
        }
        P[a.id] = { x: a.pos.x, z: a.pos.z };
      }
      // --- bal ---
      if (ball.mode === 'hold' && ball.def == null) {
        const ps = passes.find(p => !p.done && p.van === ball.holder && t >= p.t - 1e-9);
        if (ps && byId[ps.naar]) {
          ps.done = true;
          const fr = P[ps.van], rk = byId[ps.naar].k, sp = ps.snelheid || A.passnelheid_ms;
          let ft = 0.25, to;
          const ra = byId[ps.naar], waar = tt => (tt > ra.kEnd && t > ra.kEnd ? { ...P[ps.naar] } : kfPos(rk, tt));
          for (let j = 0; j < 5; j++) { to = waar(t + ft); ft = Math.max(0.12, Math.hypot(to.x - fr.x, to.z - fr.z) / sp); }
          ball = { mode: 'pass', van: ps.van, naar: ps.naar, t0: t, t1: t + ft, fr: { ...fr }, to: waar(t + ft) };
        } else if (schot && !schot.done && schot.schutter === ball.holder && t >= (schot.vanaf || 0) && t >= (schot.t != null ? schot.t : ball.since + (schot.na || 0.35))) {
          schot.done = true;
          const p = P[ball.holder], s = schotKans(p, D, R), goal = s.q >= An.doelpunt_vanaf;
          let aim;
          if (goal) {
            let b = s.open[0]; for (const iv of s.open) if (iv[1] - iv[0] > b[1] - b[0]) b = iv;
            const a = (b[0] + b[1]) / 2;
            aim = { x: GX + 0.45, y: 0.5, z: clamp(p.z + Math.tan(a) * (GX - p.x), -1.25, 1.25) };
          } else aim = { x: K.x + 0.1, y: 1.3, z: clamp(p.z * 0.12, -1, 1) };
          ball = { mode: 'schot', schutter: ball.holder, t0: t, t1: t + Math.hypot(aim.x - p.x, aim.z - p.z) / 17, fr: { ...p }, to: aim, goal };
          uitkomst = { type: goal ? 'doelpunt' : 'redding', q: s.q, s, schutter: ball.schutter, t };
        }
      }
      let bp, focus = null;
      if (ball.mode === 'hold') {
        if (ball.def != null) bp = { x: D[ball.def].x, y: 1.0, z: D[ball.def].z };
        else { const p = P[ball.holder]; bp = { x: p.x, y: 1.05, z: p.z }; focus = ball.holder; }
      } else if (ball.mode === 'pass') {
        const f = clamp((t - ball.t0) / (ball.t1 - ball.t0), 0, 1);
        bp = { x: ball.fr.x + (ball.to.x - ball.fr.x) * f, y: 1.1 + Math.sin(f * Math.PI) * 0.3, z: ball.fr.z + (ball.to.z - ball.fr.z) * f };
        focus = ball.naar;
        if (Math.hypot(bp.x - ball.fr.x, bp.z - ball.fr.z) > 1.0 && f < 0.92) for (let j = 0; j < D.length; j++) {
          if (Math.hypot(D[j].x - bp.x, D[j].z - bp.z) < An.onderschep_m) {
            ball = { mode: 'hold', def: j, since: t }; focus = null;
            uitkomst = { type: 'onderschept', def: j, t }; break;
          }
        }
        if (ball.mode === 'pass' && f >= 1) {
          ball = { mode: 'hold', holder: ball.naar, since: t };
          if (vangst[ball.holder] == null) vangst[ball.holder] = t;
          vangsten.push({ id: ball.holder, t });
          focus = ball.holder;
        }
      } else {
        const f = clamp((t - ball.t0) / (ball.t1 - ball.t0), 0, 1);
        const y0 = 1.9;
        bp = { x: ball.fr.x + (ball.to.x - ball.fr.x) * f, y: y0 + (ball.to.y - y0) * f, z: ball.fr.z + (ball.to.z - ball.fr.z) * f };
        if (f >= 1) ball.klaar = true;
      }
      // --- waarneming (met reactietijd) ---
      const cfg = t < sc.reactie_vanaf_s ? std : reac;
      const lag = Math.round((cfg.reactietijd_s != null ? cfg.reactietijd_s : A.reactietijd_s) / DT);
      const pf = frames[Math.max(0, i - lag)] || { P, ball: { x: bp.x, z: bp.z, focus } };
      const bh = hoek(pf.ball.x, pf.ball.z), tg = [], doel = [];
      // Toewijzing: wie meeloopt houdt zijn eigen man; de rest verdeelt de aanvallers op volgorde van links naar rechts (zone).
      const volg = V.map(v => (cfg.man_volgen || []).includes(v.nr) && pf.P[v.man] ? v.man : null);
      const bezet = new Set(volg.filter(Boolean));
      // Dubbelen: deze verdedigers gaan ook op de balbezitter af als hij dichtbij is.
      const dub = V.map((v, j) => { const fq = pf.ball.focus && pf.P[pf.ball.focus]; return (cfg.dubbelen || []).includes(v.nr) && fq && !volg[j] && Math.hypot(D[j].x - fq.x, D[j].z - fq.z) < (A.dubbel_afstand_m || 4) ? pf.ball.focus : null; });
      const vrijV = V.map((v, j) => j).filter(j => !volg[j] && !dub[j]);
      const vrijA = att.map(a => a.id).filter(id => !bezet.has(id) && dGoal(pf.P[id].x, pf.P[id].z) <= A.dreiging_afstand_m)
        .map(id => ({ id, h: hoek(pf.P[id].x, pf.P[id].z), d: Math.min(11, dGoal(pf.P[id].x, pf.P[id].z)) }));
      const kop = wijs(vrijV.map(j => ({ h: V[j].hoek, d: diep(V[j]) })), vrijA, A.diepte_gewicht != null ? A.diepte_gewicht : 8);
      const toeg = volg.map((x, j) => x || dub[j]); kop.forEach((k, i) => { if (k >= 0) toeg[vrijV[i]] = vrijA[k].id; });
      for (let j = 0; j < V.length; j++) {
        const v = V[j], g = toeg[j];
        let h, r = diep(v);
        if (g) {
          const q = pf.P[g], th = hoek(q.x, q.z);
          if (dub[j]) { h = th + Math.sign(v.hoek - th || 1) * 7; r = clamp(dGoal(q.x, q.z) - A.uitstap_afstand_m, A.basis_afstand_m, A.max_uitstap_m); }
          else if (g === pf.ball.focus && (A.terugzakken_direct === false || g === focus || focus == null)) { h = th; if (cfg.uitstappen) r = clamp(dGoal(q.x, q.z) - A.uitstap_afstand_m, A.basis_afstand_m, Math.max(A.max_uitstap_m, diep(v) + 0.6)); }
          else if (g === pf.ball.focus) {
            // Zijn man speelt de bal af: de uitstapper ziet dat meteen en zakt terug, schuin richting de bal.
            const nb = hoek(bp.x, bp.z); h = th + (nb - th) * (A.terugzakken_naar_bal != null ? A.terugzakken_naar_bal : 0.3);
          }
          else {
            h = th + (bh - th) * ((cfg.helpen ? A.helpen_naar_bal : 0) + (A.meeschuiven_naar_bal || 0));
            // Helpzijde: ver van de bal zakt een verdediger terug en draait in naar het midden.
            if (Math.abs(th - bh) > (A.helpzijde_vanaf_graden || 35)) { r = Math.max(A.basis_afstand_m, r - (A.helpzijde_zakken_m || 0)); h += (bh - h) * (A.helpzijde_indraaien || 0); }
          }
        } else {
          h = v.hoek + (bh - v.hoek) * A.verschuiven_naar_bal;
          if (Math.abs(v.hoek - bh) > (A.helpzijde_vanaf_graden || 35)) r = Math.max(A.basis_afstand_m, r - (A.helpzijde_zakken_m || 0));
        }
        if (!volg[j] && !dub[j]) h = clamp(h, v.hoek - A.zone_rand_graden, v.hoek + A.zone_rand_graden);
        tg.push(g); doel.push(opLijn(h, r));
      }
      // Verdedigers kunnen niet door elkaar heen: wie een medespeler moet passeren, loopt er voorlangs omheen.
      for (let j = 0; j < D.length; j++) {
        const hc = hoek(D[j].x, D[j].z), ht = hoek(doel[j].x, doel[j].z);
        for (let k = 0; k < D.length; k++) {
          if (k === j) continue;
          const hq = hoek(D[k].x, D[k].z);
          if ((hq - hc) * (hq - ht) < 0 && Math.abs(hq - hc) > 0.5 && Math.abs(dGoal(D[j].x, D[j].z) - dGoal(D[k].x, D[k].z)) < A.kruis_afstand_m) {
            doel[j] = opLijn(hq, dGoal(D[k].x, D[k].z) + A.botsing_afstand_m); break;
          }
        }
      }
      const step = A.snelheid_verdediger_ms * DT, bots = [], geblokt = [];
      const old = D.map(d => ({ ...d }));
      for (let j = 0; j < D.length; j++) {
        let f = 1;
        for (let k = 0; k < D.length; k++) if (k !== j && Math.hypot(old[j].x - old[k].x, old[j].z - old[k].z) < A.botsing_afstand_m) f = A.botsing_vertraging;
        const dx = doel[j].x - D[j].x, dz = doel[j].z - D[j].z, L = Math.hypot(dx, dz);
        let blok = null;
        for (const a of spers) {
          if (t < a.sper.van || t > a.sper.tot) continue;
          const sp = P[a.id], ds = Math.hypot(sp.x - D[j].x, sp.z - D[j].z);
          if (ds < (A.sper_bereik_m || 0.9) && L > 0.02 && (dx * (sp.x - D[j].x) + dz * (sp.z - D[j].z)) / (L * ds) > 0.25) { blok = a.id; f = Math.min(f, cfg.achterlangs ? (A.sper_achterlangs_snelheid || 0.6) : (A.sper_vertraging || 0.12)); }
        }
        geblokt.push(blok);
        if (L > 1e-6) { const m = Math.min(L, step * f); D[j] = { x: D[j].x + dx / L * m, z: D[j].z + dz / L * m }; }
        bots.push(f < 1 && L > 0.05);
      }
      const kz = ball.mode === 'schot' && !ball.goal ? ball.to.z : clamp(bp.z * 0.22, -1.1, 1.1);
      K = { x: GX - 0.7, z: K.z + (kz - K.z) * (ball.mode === 'schot' ? 0.3 : 0.12) };
      frames.push({
        t, P, D: D.map(d => ({ ...d })), K: { ...K }, tg, bots, geblokt, cfg: cfg.id,
        ball: { x: bp.x, y: bp.y, z: bp.z, focus, mode: ball.mode, holder: ball.mode === 'hold' ? (ball.def != null ? 'V' + ball.def : ball.holder) : null, goal: ball.goal }
      });
    }
    return { frames, dt: DT, vangst, vangsten, uitkomst, T };
  }

  // Keuzes van de balbezitter op het beslismoment
  function opties(fr, R, sc) {
    const h = fr.ball.holder; if (!h || !fr.P[h]) return [];
    const p = fr.P[h], D = fr.D, out = [];
    out.push({ id: 'schot', score: 0, s: schotKans(p, D, R) }); out[0].score = out[0].s.q;
    const h0 = hoek(p.x, p.z); let best = null;
    for (let dh = -24; dh <= 24; dh += 3) {
      const P = opLijn(h0 + dh, 6.8); let clear = 99;
      for (const d of D) clear = Math.min(clear, segDist(d, p, P));
      if (!best || clear > best.clear) best = { P, clear };
    }
    const ds = schotKans(best.P, D, R), ok = best.clear >= R.analyse.doorbraak_ruimte_m;
    out.push({ id: 'door', score: ok ? ds.q * 0.85 : Math.min(0.1, ds.q), P: best.P, clear: best.clear, ok, s: ds });
    for (const id of sc.pass_opties || []) {
      if (id === h || !fr.P[id]) continue;
      const q = fr.P[id], l = passLijn(p, q, D, R), qs = schotKans(q, D, R);
      out.push({ id: 'pass-' + id, naar: id, score: l.open ? qs.q * 0.9 : 0.04, open: l.open, min: l.min, s: qs });
    }
    return out;
  }

  // Volledige afloop: verdedigingsreactie + (gekozen of beste) actie van de aanvaller
  function speel(sc, R, reactieId, keuze) {
    const lijst = (sc.passes || (sc.pass ? [sc.pass] : [])).map(p => ({ ...p }));
    const base = simulate(sc, R, reactieId, { passes: lijst });
    const leeg = () => ({ ...base, eind: base.uitkomst ? Math.min(base.T, base.uitkomst.t + 1.3) : base.T, tdec: null, ops: [], best: null, keuze: null, reactie: reactieId });
    let tdec;
    if (sc.beslis_t != null) tdec = sc.beslis_t;
    else { const last = lijst[lijst.length - 1]; const tc = last ? base.vangst[last.naar] : null; if (tc == null) return leeg(); tdec = tc + (sc.beslis_na_vangst_s || 0.12); }
    const tc = tdec;
    const fr = base.frames[Math.min(base.frames.length - 1, Math.round(tdec / DT))];
    if (!fr.ball.holder || !fr.P[fr.ball.holder] || base.uitkomst && base.uitkomst.t <= tdec) return leeg();
    const ops = opties(fr, R, sc);
    const best = ops.reduce((a, b) => (b.score > a.score ? b : a), ops[0]);
    const kies = ops.find(o => o.id === keuze) || best;
    const kf = {}; for (const a of sc.aanvallers) kf[a.id] = compile(a);
    const h = fr.ball.holder, passes = lijst.filter(p => p.t < tdec); let schot;
    if (kies.id === 'schot') { kf[h] = bak(base, h, tdec); schot = { schutter: h, t: tdec + 0.12 }; }
    else if (kies.id === 'door') {
      kf[h] = extend(bak(base, h, tdec), [[kies.P.x, kies.P.z]], R.algemeen.snelheid_doorbraak_ms || 5.5);
      schot = { schutter: h, t: kf[h][kf[h].length - 1].t };
    } else { kf[h] = bak(base, h, tdec + 0.1); passes.push({ van: h, naar: kies.naar, t: tdec + 0.1 }); schot = { schutter: kies.naar, na: 0.35, vanaf: tdec + 0.2 }; }
    const run = simulate(sc, R, reactieId, { passes, kf, schot, duur: Math.max(sc.duur_s, tdec + 2.8) });
    const eind = run.uitkomst ? Math.min(run.T, run.uitkomst.t + 1.3) : run.T;
    return { ...run, kf, eind, tdec, tc, ops, best, keuze: kies, reactie: reactieId, beslisFrame: fr };
  }

  // Zoek de beste oplossing: de aanval speelt door tot de schietkans minstens 'drempel' is (hooguit maxPasses extra passes).
  function zoek(sc, R, reactieId, drempel, maxPasses = 4) {
    const lijst = (sc.passes || (sc.pass ? [sc.pass] : [])).map(p => ({ ...p }));
    const kf = {}; for (const a of sc.aanvallers) kf[a.id] = compile(a);
    let run = simulate(sc, R, reactieId, { passes: lijst, kf });
    let tdec;
    if (sc.beslis_t != null) tdec = sc.beslis_t;
    else { const last = lijst[lijst.length - 1], tc = last ? run.vangst[last.naar] : null; if (tc == null) return { ...run, eind: run.uitkomst ? Math.min(run.T, run.uitkomst.t + 1.3) : run.T, tdec: null, ops: [], best: null, keuze: null, stappen: [], reactie: reactieId }; tdec = tc + (sc.beslis_na_vangst_s || 0.12); }
    const t0 = tdec, alle = sc.aanvallers.map(a => a.id), passes = lijst.filter(p => p.t < tdec), stappen = [];
    let eerste = null, vorige = null, schot = null;
    for (let n = 0; n <= maxPasses + 1; n++) {
      const fr = run.frames[Math.min(run.frames.length - 1, Math.round(tdec / DT))];
      if (!fr.ball.holder || !fr.P[fr.ball.holder] || (run.uitkomst && run.uitkomst.t <= tdec)) break;
      const h = fr.ball.holder, ops = opties(fr, R, { ...sc, pass_opties: alle });
      if (!eerste) eerste = { ops, fr };
      const sch = ops.find(o => o.id === 'schot'), door = ops.find(o => o.id === 'door');
      const af = [sch, door].reduce((a, b) => (b.score > a.score ? b : a));
      let kies, reden;
      if (sch.score >= drempel) { kies = sch; reden = 'schietkans boven de drempel'; }
      else if (door.ok && door.score >= drempel) { kies = door; reden = 'doorbraak boven de drempel'; }
      else {
        const po = ops.filter(o => o.naar && o.open && o.naar !== vorige).sort((a, b) => b.score - a.score)[0];
        if (!po || n >= maxPasses) { kies = af; reden = n >= maxPasses ? 'maximaal aantal passes bereikt' : 'geen open passlijn'; }
        else { kies = po; reden = 'kans te laag, bal gaat rond'; }
      }
      stappen.push({ t: tdec, h, kies, reden, score: kies.score });
      if (kies.id === 'schot') { kf[h] = bak(run, h, tdec); schot = { schutter: h, t: tdec + 0.12 }; break; }
      if (kies.id === 'door') { kf[h] = extend(bak(run, h, tdec), [[kies.P.x, kies.P.z]], R.algemeen.snelheid_doorbraak_ms || 5.5); schot = { schutter: h, t: kf[h][kf[h].length - 1].t }; break; }
      kf[h] = bak(run, h, tdec + 0.1); passes.push({ van: h, naar: kies.naar, t: tdec + 0.1 }); vorige = h;
      run = simulate(sc, R, reactieId, { passes, kf, duur: tdec + 3 });
      const c = run.vangsten.find(v => v.t > tdec && v.id === kies.naar); if (!c) break;
      tdec = c.t + 0.15;
    }
    run = simulate(sc, R, reactieId, { passes, kf, schot, duur: Math.max(sc.duur_s, tdec + 2.8) });
    const eind = run.uitkomst ? Math.min(run.T, run.uitkomst.t + 1.3) : run.T;
    const best = eerste ? eerste.ops.reduce((a, b) => (b.score > a.score ? b : a)) : null;
    return { ...run, kf, eind, tdec: t0, tc: t0, ops: eerste ? eerste.ops : [], best, keuze: stappen[0] ? stappen[0].kies : null, stappen, reactie: reactieId, beslisFrame: eerste && eerste.fr, zoek: true };
  }

  root.HSim = { GX, GH, DT, clamp, rolVan, basisPlek, bak, dGoal, hoek, opLijn, segDist, compile, kfPos, schotKans, passLijn, simulate, opties, speel, zoek };
})(typeof window !== 'undefined' ? window : globalThis);
