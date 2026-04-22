/* ── Utilities ───────────────────────────────────────────────── */

const fmt = (n, dec = 0) =>
  new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  }).format(n);

const fmtEur = (n, dec = 0) => fmt(n, dec) + ' €';
const fmtPct = (n, dec = 2) => fmt(n, dec) + ' %';

function animateNumber(el, target, duration = 350, formatter = fmtEur) {
  const start = parseFloat(el.dataset.raw || '0') || 0;
  el.dataset.raw = target;
  if (Math.abs(target - start) < 1) { el.textContent = formatter(target); return; }
  const startTime = performance.now();
  const step = (now) => {
    const p = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatter(start + (target - start) * eased);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setSliderFill(slider) {
  const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
  slider.style.setProperty('--fill', pct + '%');
}

function bindSlider(slId, inId, labelId, formatter, onUpdate) {
  const slider = document.getElementById(slId);
  const input = document.getElementById(inId);
  const label = document.getElementById(labelId);
  if (!slider || !input) return;

  const update = (val) => {
    const v = parseFloat(val);
    slider.value = v;
    input.value = v;
    if (label) label.textContent = formatter(v);
    setSliderFill(slider);
    onUpdate();
  };

  slider.addEventListener('input', () => update(slider.value));
  input.addEventListener('input', () => update(input.value));
  input.addEventListener('change', () => update(input.value));

  setSliderFill(slider);
}

/* ── Credit calculations ─────────────────────────────────────── */

function mensualiteCredit(capital, tauxAnnuel, dureeAns) {
  const n = dureeAns * 12;
  const tm = tauxAnnuel / 100 / 12;
  if (tm === 0) return capital / n;
  return (capital * tm) / (1 - Math.pow(1 + tm, -n));
}

function amortissementAnnuel(capital, tauxAnnuel, dureeAns, tauxAssurance) {
  const n = dureeAns * 12;
  const tm = tauxAnnuel / 100 / 12;
  const tmA = tauxAssurance / 100 / 12;
  const mens = mensualiteCredit(capital, tauxAnnuel, dureeAns);
  const assuranceMens = capital * tmA;

  let solde = capital;
  const rows = [];

  for (let an = 1; an <= dureeAns; an++) {
    let intAn = 0, capAn = 0;
    for (let m = 1; m <= 12; m++) {
      if (solde <= 0) break;
      const int = solde * tm;
      const cap = Math.min(mens - int, solde);
      intAn += int;
      capAn += cap;
      solde -= cap;
    }
    rows.push({
      an,
      mensualite: mens + assuranceMens,
      capital: capAn,
      interets: intAn,
      assurance: assuranceMens * 12,
      solde: Math.max(0, solde),
    });
  }
  return rows;
}

/* ── Remboursement anticipé ──────────────────────────────────── */

function simulerRemboursementAnticipe(capital, tauxAnnuel, dureeAns, extra) {
  const tm = tauxAnnuel / 100 / 12;
  const mensBase = mensualiteCredit(capital, tauxAnnuel, dureeAns);
  const mensTotale = mensBase + extra;

  let solde = capital;
  let mois = 0;

  while (solde > 0.01 && mois < dureeAns * 12) {
    const int = solde * tm;
    const cap = Math.min(mensTotale - int, solde);
    if (cap <= 0.001) break;
    solde -= cap;
    mois++;
  }

  const moisOriginal = dureeAns * 12;
  const intOriginal = Math.max(0, mensBase * moisOriginal - capital);
  const intNouveau = Math.max(0, mensBase * mois + extra * mois - capital);

  return {
    moisNouveau: mois,
    moisEco: moisOriginal - mois,
    intEco: intOriginal - intNouveau,
    coutExtra: extra * mois,
  };
}

/* ── Simulateur page ─────────────────────────────────────────── */

let donutChart = null;
let capitalChart = null;
let typeBien = 'ancien';
let foyer = 'seul';

function initSimulateur() {
  const ctx = document.getElementById('chartDonut')?.getContext('2d');
  if (!ctx) return;

  // Capital restant chart
  const ctxCap = document.getElementById('chartCapital')?.getContext('2d');
  if (ctxCap) {
    capitalChart = new Chart(ctxCap, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Capital restant',
            data: [],
            borderColor: '#3b82f6',
            backgroundColor: 'rgba(59,130,246,0.1)',
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 2,
          },
          {
            label: 'Intérêts cumulés',
            data: [],
            borderColor: '#14b8a6',
            backgroundColor: 'transparent',
            fill: false,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e293b',
            borderColor: '#234878',
            borderWidth: 1,
            titleColor: '#94a3b8',
            bodyColor: '#e2eaff',
            padding: 10,
            titleFont: { family: "'DM Mono', monospace", size: 11 },
            bodyFont: { family: "'DM Mono', monospace", size: 13 },
            callbacks: { label: (c) => ` ${c.dataset.label} : ${fmtEur(c.raw)}` },
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(30,58,95,0.4)' },
            ticks: { color: '#3d5978', font: { family: "'DM Mono', monospace", size: 10 } },
          },
          y: {
            grid: { color: 'rgba(30,58,95,0.4)' },
            ticks: {
              color: '#3d5978',
              font: { family: "'DM Mono', monospace", size: 10 },
              callback: (v) => fmtEur(v),
            },
          },
        },
      },
    });
  }

  // Type bien toggle (ancien/neuf)
  document.getElementById('type-bien-toggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    typeBien = btn.dataset.type;
    document.querySelectorAll('#type-bien-toggle .type-btn').forEach(b => b.classList.toggle('active', b === btn));
    recalcCredit();
  });

  // Foyer toggle (seul/couple)
  document.getElementById('foyer-toggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    foyer = btn.dataset.foyer;
    document.querySelectorAll('#foyer-toggle .type-btn').forEach(b => b.classList.toggle('active', b === btn));
    document.getElementById('co-salaire-group').style.display = foyer === 'couple' ? '' : 'none';
    recalcCredit();
  });

  // Remboursement anticipé toggle
  const rembToggle = document.getElementById('remb-toggle');
  const rembBody = document.getElementById('remb-body');
  rembToggle?.addEventListener('click', () => {
    rembToggle.classList.toggle('open');
    rembBody.classList.toggle('open');
  });

  bindSlider('sl-extra', 'in-extra', 'lbl-extra', (v) => fmtEur(v), recalcCredit);

  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Capital', 'Intérêts', 'Assurance'],
      datasets: [{
        data: [1, 1, 1],
        backgroundColor: ['#3b82f6', '#14b8a6', '#f59e0b'],
        borderColor: '#0d1828',
        borderWidth: 3,
        hoverOffset: 6,
      }],
    },
    options: {
      cutout: '72%',
      plugins: { legend: { display: false }, tooltip: {
        callbacks: {
          label: (ctx) => ' ' + fmtEur(ctx.raw),
        },
        backgroundColor: '#1e293b',
        borderColor: '#234878',
        borderWidth: 1,
        titleColor: '#94a3b8',
        bodyColor: '#e2eaff',
        padding: 10,
        titleFont: { family: "'DM Mono', monospace", size: 11 },
        bodyFont: { family: "'DM Mono', monospace", size: 13 },
      }},
      animation: { duration: 500 },
    },
  });

  bindSlider('sl-prix', 'in-prix', 'lbl-prix', (v) => fmtEur(v), recalcCredit);
  bindSlider('sl-apport', 'in-apport', 'lbl-apport', (v) => fmtEur(v), recalcCredit);
  bindSlider('sl-taux', 'in-taux', 'lbl-taux', (v) => fmtPct(v), recalcCredit);
  bindSlider('sl-duree', 'in-duree', 'lbl-duree', (v) => v + ' ans', recalcCredit);
  bindSlider('sl-assurance', 'in-assurance', 'lbl-assurance', (v) => fmtPct(v), recalcCredit);
  bindSlider('sl-salaire', 'in-salaire', 'lbl-salaire', (v) => fmtEur(v), recalcCredit);
  bindSlider('sl-charges', 'in-charges', 'lbl-charges', (v) => fmtEur(v), recalcCredit);
  bindSlider('sl-salaire2', 'in-salaire2', 'lbl-salaire2', (v) => fmtEur(v), recalcCredit);

  // Toggle amortissement
  const toggle = document.getElementById('amort-toggle');
  const body = document.getElementById('amort-body');
  toggle?.addEventListener('click', () => {
    toggle.classList.toggle('open');
    body.classList.toggle('open');
  });

  recalcCredit();
}

function recalcCredit() {
  const prix = parseFloat(document.getElementById('sl-prix').value);
  const apport = Math.min(parseFloat(document.getElementById('sl-apport').value), prix);
  const taux = parseFloat(document.getElementById('sl-taux').value);
  const duree = parseInt(document.getElementById('sl-duree').value);
  const assurance = parseFloat(document.getElementById('sl-assurance').value);
  const salaire = parseFloat(document.getElementById('sl-salaire')?.value || '0');
  const charges = parseFloat(document.getElementById('sl-charges')?.value || '0');

  const salaire2 = parseFloat(document.getElementById('sl-salaire2')?.value || '0');
  const extra = parseFloat(document.getElementById('sl-extra')?.value || '0');

  const capital = prix - apport;
  const n = duree * 12;
  const tm = taux / 100 / 12;
  const tmA = assurance / 100 / 12;
  const salaireCombine = salaire + (foyer === 'couple' ? salaire2 : 0);

  // Frais de notaire
  const tauxNotaire = typeBien === 'ancien' ? 0.075 : 0.025;
  const fraisNotaire = prix * tauxNotaire;
  const el_frais = document.getElementById('res-frais-notaire');
  if (el_frais) el_frais.textContent = fmtEur(fraisNotaire);

  const mens = mensualiteCredit(capital, taux, duree);
  const assuranceMens = capital * tmA;
  const mensTotale = mens + assuranceMens;
  const coutTotal = mensTotale * n;
  const interets = mens * n - capital;
  const assuranceTotal = assuranceMens * n;
  const coutCredit = interets + assuranceTotal;
  const coutOp = prix + coutCredit + fraisNotaire;
  const apportPct = prix > 0 ? (apport / prix) * 100 : 0;
  const interetsPct = (capital > 0) ? (interets / (capital + interets + assuranceTotal)) * 100 : 0;

  // Hero
  animateNumber(document.getElementById('res-mensualite'), mensTotale, 300, fmtEur);
  document.getElementById('res-mensualite-sub').textContent =
    `dont ${fmtEur(mens, 0)} crédit + ${fmtEur(assuranceMens, 0)} assurance / mois`;

  // Stats
  animateNumber(document.getElementById('res-capital'), capital, 300, fmtEur);
  document.getElementById('res-apport-pct').textContent = `apport ${fmtPct(apportPct, 1)} du prix`;

  animateNumber(document.getElementById('res-cout-credit'), coutCredit, 300, fmtEur);
  animateNumber(document.getElementById('res-interets'), interets, 300, fmtEur);
  document.getElementById('res-interets-sub').textContent = `+ ${fmtEur(assuranceTotal)} assurance`;

  animateNumber(document.getElementById('res-total'), coutOp, 300, fmtEur);
  document.getElementById('res-total-sub').textContent = `prix + ${fmtEur(coutCredit)} crédit + ${fmtEur(fraisNotaire)} notaire`;

  // Donut
  document.getElementById('donut-pct').textContent = fmtPct(interetsPct, 0);
  animateNumber(document.getElementById('leg-capital'), capital, 300, fmtEur);
  animateNumber(document.getElementById('leg-interets'), interets, 300, fmtEur);
  animateNumber(document.getElementById('leg-assurance'), assuranceTotal, 300, fmtEur);

  if (donutChart) {
    donutChart.data.datasets[0].data = [capital, Math.max(0, interets), Math.max(0, assuranceTotal)];
    donutChart.update('none');
  }

  // ── Taux d'endettement ──
  const tauxEndet = salaireCombine > 0 ? ((mensTotale + charges) / salaireCombine) * 100 : 0;
  const resteAVivre = salaireCombine - mensTotale - charges;

  // Capacité max à 35%: mensualité_max = salaire*0.35 - charges
  // capital_max = mensualité_max / (tm/(1-(1+tm)^-n) + tmA)
  const mensMxTotale = Math.max(0, salaireCombine * 0.35 - charges);
  const diviseur = tm > 0
    ? (tm / (1 - Math.pow(1 + tm, -n))) + tmA
    : (1 / n) + tmA;
  const capitalMax = diviseur > 0 ? mensMxTotale / diviseur : 0;
  const salaireNecessaire = mensTotale + charges > 0 ? (mensTotale + charges) / 0.35 : 0;
  const salaireLabel = foyer === 'couple' ? 'salaires cumulés nécessaires' : 'salaire nécessaire';
  const salNecEl = document.querySelector('#res-sal-nec')?.closest('.stat-card')?.querySelector('.stat-sub');
  if (salNecEl) salNecEl.textContent = `pour passer à ≤ 35 % (${salaireLabel})`;

  // Couleur selon seuil
  const niveau = tauxEndet <= 30 ? 'ok' : tauxEndet <= 35 ? 'warn' : 'danger';
  const couleurDot = nivel => ({ ok: 'var(--green)', warn: 'var(--amber)', danger: 'var(--red)' }[nivel]);

  const barEl = document.getElementById('endet-bar');
  const badgeEl = document.getElementById('endet-badge');
  const dotEl = document.getElementById('endet-dot');

  if (barEl) {
    barEl.style.width = Math.min(tauxEndet, 100) + '%';
    barEl.className = 'endet-bar-fill' + (niveau !== 'ok' ? ' ' + niveau : '');
  }
  if (badgeEl) {
    badgeEl.textContent = fmtPct(tauxEndet, 1);
    badgeEl.className = 'endet-badge ' + niveau;
  }
  if (dotEl) dotEl.style.background = couleurDot(niveau);

  animateNumber(document.getElementById('res-rav'), resteAVivre, 300, fmtEur);
  animateNumber(document.getElementById('res-cap-max'), capitalMax, 300, fmtEur);
  animateNumber(document.getElementById('res-mens-max'), mensMxTotale, 300, fmtEur);
  const diffSal = salaireNecessaire - salaire;
  const subSal = salaire > 0
    ? (diffSal > 0 ? `+ ${fmtEur(diffSal)} / mois manquant` : `✓ OK — marge ${fmtEur(-diffSal)}`)
    : '—';
  animateNumber(document.getElementById('res-sal-nec'), salaireNecessaire, 300, fmtEur);
  const subNecEl = document.getElementById('res-mens-max-sub');
  if (subNecEl) subNecEl.textContent = niveau === 'ok' ? '✓ Dans les clous' : '⚠ Dépasse 35 %';

  // ── Capital restant chart ──
  const rows = amortissementAnnuel(capital, taux, duree, assurance);

  if (capitalChart) {
    let intCum = 0;
    capitalChart.data.labels = rows.map(r => `An ${r.an}`);
    capitalChart.data.datasets[0].data = rows.map(r => Math.round(r.solde));
    capitalChart.data.datasets[1].data = rows.map(r => { intCum += r.interets; return Math.round(intCum); });
    capitalChart.update('none');
  }

  // ── Remboursement anticipé ──
  if (extra > 0 && capital > 0) {
    const ra = simulerRemboursementAnticipe(capital, taux, duree, extra);
    const ansN = Math.floor(ra.moisNouveau / 12);
    const moisN = ra.moisNouveau % 12;
    const ansE = Math.floor(ra.moisEco / 12);
    const moisE = ra.moisEco % 12;
    const dureeTxt = (ansN > 0 ? ansN + ' an' + (ansN > 1 ? 's' : '') : '') + (moisN > 0 ? ' ' + moisN + ' mois' : '');
    const econTxt = (ansE > 0 ? ansE + ' an' + (ansE > 1 ? 's' : '') : '') + (moisE > 0 ? ' ' + moisE + ' mois' : '') || '< 1 mois';
    const roi = ra.intEco > 0 ? ((ra.intEco / ra.coutExtra) * 100).toFixed(0) : 0;

    const rEl = (id) => document.getElementById(id);
    if (rEl('remb-duree')) { rEl('remb-duree').textContent = dureeTxt; }
    if (rEl('remb-duree-sub')) { rEl('remb-duree-sub').textContent = `au lieu de ${duree} ans`; }
    if (rEl('remb-tps')) { rEl('remb-tps').textContent = econTxt; }
    animateNumber(rEl('remb-int'), Math.max(0, ra.intEco), 300, fmtEur);
    animateNumber(rEl('remb-cout-extra'), ra.coutExtra, 300, fmtEur);
    if (rEl('remb-roi')) { rEl('remb-roi').textContent = `ROI : ${roi} % (intérêts éco / effort total)`; }
  } else {
    ['remb-duree', 'remb-tps', 'remb-int', 'remb-cout-extra'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '—';
    });
  }

  // Amortissement table
  const tbody = document.getElementById('amort-tbody');
  if (tbody) {
    tbody.innerHTML = rows.map(r => `
      <tr>
        <td>An ${r.an}</td>
        <td>${fmtEur(r.mensualite)}</td>
        <td>${fmtEur(r.capital)}</td>
        <td>${fmtEur(r.interets)}</td>
        <td>${fmtEur(r.assurance)}</td>
        <td>${fmtEur(r.solde)}</td>
      </tr>
    `).join('');
  }
}

/* ── Savings calculations ────────────────────────────────────── */

function projectionEpargne(initial, mensuelBase, tauxAnnuel, cible, ansMax = 30, augmentAnnuel = 0, bonusMontant = 0, bonusAnnee = 0) {
  const tm = tauxAnnuel / 100 / 12;
  let epargne = initial;
  let brute = initial;
  const data = [];
  let moisCible = null;

  for (let mois = 0; mois <= ansMax * 12; mois++) {
    if (mois > 0) {
      const anneeActuelle = Math.floor((mois - 1) / 12);
      const mensuel = mensuelBase * Math.pow(1 + augmentAnnuel / 100, anneeActuelle);
      epargne = epargne * (1 + tm) + mensuel;
      brute += mensuel;
      // Versement exceptionnel au début de l'année cible
      if (bonusMontant > 0 && bonusAnnee > 0 && mois === bonusAnnee * 12) {
        epargne += bonusMontant;
        brute += bonusMontant;
      }
    }
    if (moisCible === null && epargne >= cible && cible > 0) {
      moisCible = mois;
    }
    if (mois % 12 === 0) {
      data.push({ annee: mois / 12, epargne, brute });
    }
  }

  return { data, moisCible };
}

/* ── Épargne page ────────────────────────────────────────────── */

let lineChart = null;

function initEpargne() {
  const ctx = document.getElementById('chartLine')?.getContext('2d');
  if (!ctx) return;

  lineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Avec rendement',
          data: [],
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59,130,246,0.08)',
          borderWidth: 2.5,
          pointRadius: 3,
          pointBackgroundColor: '#3b82f6',
          pointBorderColor: '#07101e',
          pointBorderWidth: 2,
          tension: 0.4,
          fill: true,
        },
        {
          label: 'Sans rendement',
          data: [],
          borderColor: '#475569',
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          tension: 0.3,
          fill: false,
        },
        {
          label: 'Apport cible',
          data: [],
          borderColor: '#f59e0b',
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          pointRadius: 0,
          borderDash: [3, 3],
          tension: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          borderColor: '#234878',
          borderWidth: 1,
          titleColor: '#94a3b8',
          bodyColor: '#e2eaff',
          padding: 12,
          titleFont: { family: "'DM Mono', monospace", size: 11 },
          bodyFont: { family: "'DM Mono', monospace", size: 13 },
          callbacks: {
            label: (ctx) => {
              if (ctx.dataset.label === 'Apport cible') return null;
              return ` ${ctx.dataset.label} : ${fmtEur(ctx.raw)}`;
            },
          },
          filter: (item) => item.dataset.label !== 'Apport cible',
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(30,58,95,0.4)', drawBorder: false },
          ticks: {
            color: '#3d5978',
            font: { family: "'DM Mono', monospace", size: 11 },
            callback: (val, i) => i + ' an' + (i > 1 ? 's' : ''),
          },
        },
        y: {
          grid: { color: 'rgba(30,58,95,0.4)', drawBorder: false },
          ticks: {
            color: '#3d5978',
            font: { family: "'DM Mono', monospace", size: 11 },
            callback: (val) => fmtEur(val),
          },
        },
      },
    },
  });

  bindSlider('sl-initial', 'in-initial', 'lbl-initial', (v) => fmtEur(v), recalcEpargne);
  bindSlider('sl-mensuel', 'in-mensuel', 'lbl-mensuel', (v) => fmtEur(v), recalcEpargne);
  bindSlider('sl-augment', 'in-augment', 'lbl-augment', (v) => fmtPct(v), recalcEpargne);
  bindSlider('sl-rendement', 'in-rendement', 'lbl-rendement', (v) => fmtPct(v), recalcEpargne);
  bindSlider('sl-cible', 'in-cible', 'lbl-cible', (v) => fmtEur(v), recalcEpargne);
  bindSlider('sl-bonus', 'in-bonus', 'lbl-bonus', (v) => fmtEur(v), recalcEpargne);
  document.getElementById('in-bonus-annee')?.addEventListener('change', recalcEpargne);

  recalcEpargne();
}

function recalcEpargne() {
  const initial = parseFloat(document.getElementById('sl-initial').value);
  const mensuel = parseFloat(document.getElementById('sl-mensuel').value);
  const augment = parseFloat(document.getElementById('sl-augment')?.value || '0');
  const rendement = parseFloat(document.getElementById('sl-rendement').value);
  const cible = parseFloat(document.getElementById('sl-cible').value);
  const bonus = parseFloat(document.getElementById('sl-bonus')?.value || '0');
  const bonusAnnee = parseInt(document.getElementById('in-bonus-annee')?.value || '0');

  const ANS_MAX = 30;
  const { data, moisCible } = projectionEpargne(initial, mensuel, rendement, cible, ANS_MAX, augment, bonus, bonusAnnee);

  // Chart data
  const labels = data.map(d => d.annee);
  const avecRendement = data.map(d => Math.round(d.epargne));
  const sansRendement = data.map(d => Math.round(d.brute));
  const ligne_cible = data.map(() => cible);

  if (lineChart) {
    lineChart.data.labels = labels;
    lineChart.data.datasets[0].data = avecRendement;
    lineChart.data.datasets[1].data = sansRendement;
    lineChart.data.datasets[2].data = ligne_cible;
    lineChart.update('none');
  }

  // Jalons
  const at = (ans) => {
    const pt = data.find(d => d.annee === ans);
    return pt || { epargne: data[data.length - 1].epargne, brute: data[data.length - 1].brute };
  };

  for (const [id, ans] of [['m-5ans', 5], ['m-10ans', 10], ['m-20ans', 20]]) {
    const pt = at(ans);
    const el = document.getElementById(id);
    const elBrut = document.getElementById(id + '-brut');
    if (el) animateNumber(el, pt.epargne, 300, fmtEur);
    if (elBrut) elBrut.textContent = 'brut ' + fmtEur(pt.brute);
  }

  // Target badge
  const badge = document.getElementById('target-badge');
  const badgeLabel = document.getElementById('badge-label');
  const badgeVal = document.getElementById('badge-value');

  if (moisCible !== null) {
    const ans = Math.floor(moisCible / 12);
    const mois = moisCible % 12;
    let txt = '';
    if (ans > 0) txt += ans + ' an' + (ans > 1 ? 's' : '');
    if (mois > 0) txt += (ans > 0 ? ' ' : '') + mois + ' mois';
    if (moisCible === 0) txt = 'déjà atteint !';

    badge?.classList.remove('unreachable');
    if (badgeLabel) badgeLabel.textContent = 'Apport atteint dans';
    if (badgeVal) badgeVal.textContent = txt;
  } else {
    badge?.classList.add('unreachable');
    const last = data[data.length - 1];
    if (badgeLabel) badgeLabel.textContent = 'Apport non atteint en 30 ans';
    if (badgeVal) badgeVal.textContent = `Max atteint : ${fmtEur(last.epargne)} — cible : ${fmtEur(cible)}`;
  }
}

/* ── Init ────────────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;
  if (page === 'simulateur') initSimulateur();
  if (page === 'epargne') initEpargne();
});
