// Orrery wiki: a single-page app over window.WIKI (built by tools/wiki/build.py). Hash routes.
'use strict'
const W = window.WIKI
const PUB = W.meta.edition === 'public'   // the players' wiki: English, no internal docs
// Language: the dev edition is French; the players' edition is English by default with a French switch.
let LANG = PUB ? (() => { try { return localStorage.getItem('wiki.lang') || 'en' } catch (e) { return 'en' } })() : 'fr'
// T(fr, en[, frPublic]): frPublic replaces a French text that names internal docs or repository paths
const T = (fr, en, frPub) => LANG === 'fr' ? (PUB && frPub !== undefined ? frPub : fr) : en
const $ = s => document.querySelector(s)
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const fmt = n => (n == null ? '—' : Number(n).toLocaleString(LANG === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: n < 10 ? 2 : 0 }))
const enc = s => encodeURIComponent(s)
const R = W.recipes            // [[id, recipe]]
const RBYID = new Map(R.map(([id, r], i) => [id, i]))
const MODS = new Map(W.mods.map(m => [m.slug, m]))
const PLANETS = new Map(W.planets.map(p => [p.id, p]))
const DOCS = new Map(W.docs.map(d => [d.slug, d]))

// ---------------------------------------------------------------- icons
const ICON = W.meta.icon
function icon (idx, size, extra) {
  size = size || 32
  const cls = 'ic' + (size !== 32 ? ' s' + size : '') + (extra ? ' ' + extra : '')
  if (idx == null || idx < 0) return `<span class="${cls} none"></span>`
  const sheet = Math.floor(idx / W.meta.perAtlas)
  const n = idx % W.meta.perAtlas
  const k = size / ICON
  const x = (n % W.meta.cols) * size
  const y = Math.floor(n / W.meta.cols) * size
  return `<span class="${cls}" style="background-image:url(${W.meta.atlases[sheet]});background-position:-${x}px -${y}px;background-size:${W.meta.cols * ICON * k}px auto"></span>`
}
function logo (idx, size) {
  if (idx == null || idx < 0) return icon(-1, size)
  const L = W.meta.logo; const k = size / L
  const x = (idx % W.meta.cols) * size; const y = Math.floor(idx / W.meta.cols) * size
  return `<span class="ic${size !== 32 ? ' s' + size : ''} logo" style="background-image:url(${W.meta.logos[0]});background-position:-${x}px -${y}px;background-size:${W.meta.cols * L * k}px auto"></span>`
}
const itemInfo = id => W.items[id] || [id, id.split(':')[0], -1]
const picon = p => (p.icon ? itemInfo(p.icon)[2] : -1)
const itemName = id => itemInfo(id)[0]
const modName = mid => (W.modNames[mid] || mid)
const modLink = mid => {
  const slug = W.modBySlug[mid]
  return slug && MODS.has(slug) ? `<a href="#/mod/${enc(slug)}">${esc(modName(mid))}</a>` : esc(modName(mid))
}
function itemChip (id, size) {
  const [name, , ic] = itemInfo(id)
  return `<a class="chip" href="#/item/${enc(id)}" data-item="${esc(id)}">${icon(ic, size || 24)}<span>${esc(name)}</span></a>`
}

// ---------------------------------------------------------------- stacks and recipes
function unpack (s) {         // -> {kind: item|tag|fluid|alts, id, n}
  if (s == null) return null
  if (typeof s === 'string') return s[0] === '#' ? { kind: 'tag', id: s.slice(1), n: 1 } : { kind: 'item', id: s, n: 1 }
  if (Array.isArray(s)) {
    if (s.length === 2 && typeof s[1] === 'number') return { ...unpack(s[0]), n: s[1] }
    return { kind: 'alts', alts: s.map(unpack).filter(Boolean), n: 1 }
  }
  if (s.f !== undefined) return { kind: 'fluid', id: s.f, n: s.a }
  return null
}
function candidates (u) {
  if (!u) return []
  if (u.kind === 'item') return [u.id]
  if (u.kind === 'tag') return (W.tags[u.id] || [])
  if (u.kind === 'alts') return u.alts.flatMap(candidates)
  return []
}
function slot (s, cls) {
  const u = unpack(s)
  if (!u) return `<span class="slot ${cls || ''}"></span>`
  if (u.kind === 'fluid') {
    const nm = u.id.startsWith('#') ? u.id : itemName(u.id)
    return `<span class="slot fluid ${cls || ''}" title="${esc(u.id)}">💧<br>${esc(nm)}<br>${fmt(u.n)} mB</span>`
  }
  const c = candidates(u)
  const first = c[0]
  const tagAttr = u.kind === 'tag' ? ` data-tag="${esc(u.id)}"` : ''
  const cyc = c.length > 1 ? ` data-cycle="${esc(JSON.stringify(c.slice(0, 12)))}"` : ''
  const n = u.n > 1 ? `<span class="n">${u.n}</span>` : ''
  if (!first) return `<span class="slot tag ${cls || ''}" title="#${esc(u.id)} (${T('tag vide', 'empty tag')})"${tagAttr}>?</span>`
  return `<span class="slot ${u.kind === 'tag' ? 'tag' : ''} ${cls || ''}"${tagAttr}${cyc}><a href="#/item/${enc(first)}" data-item="${esc(first)}">${icon(itemInfo(first)[2], 32)}</a>${n}</span>`
}
const typeName = t => W.typeNames[t] || t
const why = w => (LANG === 'fr' && W.whyFr && W.whyFr[w]) || w
const ST_ = () => ({ removed: [T('retirée', 'removed'), 'b-removed'], modified: [T('modifiée', 'changed'), 'b-modified'], added: [T('ajoutée par le pack', 'added by the pack'), 'b-added'] })
function recipeBody (r, repl) {
  const isRep = s => repl && repl.some(([, to]) => JSON.stringify(s) === JSON.stringify(to))
  let ins
  if (r.g) {
    ins = `<div class="g3">${Array.from({ length: 9 }, (_, i) => slot(r.g[i], isRep(r.g[i]) ? 'rep' : '')).join('')}</div>`
  } else {
    ins = `<div class="ins">${(r.i || []).map(s => slot(s, isRep(s) ? 'rep' : '')).join('') || '<span class="muted small">—</span>'}</div>`
  }
  return `<div class="rb">${ins}<span class="arrow">➜</span><div class="outs">${(r.o || []).map(s => slot(s)).join('') || '<span class="muted small">?</span>'}</div></div>`
}
function recipeCard (id, r) {
  const st = r.st ? ST_()[r.st] : null
  const ns = id.split(':')[0]
  let h = `<div class="recipe ${r.st || ''}"><div class="rh"><span class="ty">${esc(typeName(r.t))}</span>` +
    `<span>· ${modLink(ns)}</span>${st ? `<span class="badge ${st[1]}">${st[0]}</span>` : ''}` +
    `<span class="muted" style="margin-left:auto" title="${T('identifiant de recette', 'recipe id')}">${esc(id)}</span></div>`
  h += recipeBody(r, r.rep)
  if (r.why) h += `<div class="why">${esc(why(r.why))}${r.src && !PUB ? ` <span class="muted">— ${esc(r.src)}</span>` : ''}</div>`
  if (r.b) h += `<details class="before"><summary class="lbl">${T('Recette d\'origine', 'Original recipe')}</summary>${recipeBody(r.b)}</details>`
  return h + '</div>'
}

// ---------------------------------------------------------------- indexes (lazy)
let producedBy = null; let usedIn = null
function indexes () {
  if (producedBy) return
  producedBy = new Map(); usedIn = new Map()
  const add = (m, k, i) => { let a = m.get(k); if (!a) m.set(k, a = []); if (a[a.length - 1] !== i) a.push(i) }
  R.forEach(([, r], i) => {
    for (const s of r.o || []) for (const it of candidates(unpack(s))) add(producedBy, it, i)
    const ins = (r.g || r.i || []).concat(r.b ? (r.b.g || r.b.i || []) : [])
    for (const s of ins) {
      const u = unpack(s)
      if (!u) continue
      if (u.kind === 'tag') add(usedIn, '#' + u.id, i)
      for (const it of candidates(u)) add(usedIn, it, i)
    }
  })
}
const tagsOf = id => Object.keys(W.tags).filter(t => W.tags[t].includes(id))

// ---------------------------------------------------------------- pages
const pages = {}
function page (title, crumbs, html) {
  document.title = title + ' · Orrery Wiki'
  return (crumbs ? `<div class="crumbs">${crumbs}</div>` : '') + html
}

pages.home = () => {
  const removed = R.filter(([, r]) => r.st === 'removed').length
  const modified = R.filter(([, r]) => r.st === 'modified').length
  const added = R.filter(([, r]) => r.st === 'added').length
  const pl = W.planets.filter(p => !p.lab && p.body.wrap)
  if (PUB) return homePublic(pl, removed, modified, added)
  return page('Accueil', '', `
  <h1>Bienvenue sur le wiki d'Orrery</h1>
  <p class="lead">Des planètes finies qui bouclent : marche assez longtemps vers l'est, et tu reviens par l'ouest.
  Ce wiki est <b>généré</b> depuis le dépôt et les jars du pack : les recettes, les mods, les planètes et le questbook
  restent à jour à chaque reconstruction.</p>
  <div class="grid">
    <a class="card" href="#/planets"><div class="stat">${pl.length}</div><h3>Planètes qui bouclent</h3><div class="muted small">périodes, orbites, ressources et stocks</div></a>
    <a class="card" href="#/mods"><div class="stat">${W.mods.length}</div><h3>Mods</h3><div class="muted small">rôle, verdicts des audits, ce qui a été coupé</div></a>
    <a class="card" href="#/retouches"><div class="stat">${removed + modified + added}</div><h3>Recettes retouchées</h3><div class="muted small">${removed} retirées · ${modified} modifiées · ${added} ajoutées</div></a>
    <a class="card" href="#/endgame"><div class="stat">7</div><h3>Pièces du grand planétaire</h3><div class="muted small">le craft de fin de jeu, arbre complet</div></a>
    <a class="card" href="#/quests"><div class="stat">${W.quests.chapters.reduce((a, c) => a + c.quests.length, 0)}</div><h3>Quêtes</h3><div class="muted small">${W.quests.chapters.length} chapitres, dont ${W.quests.chapters.filter(c => c.group === 'manuals').length} manuels de mods</div></a>
    <a class="card" href="#/interactions"><div class="stat">${fmt(R.length)}</div><h3>Recettes indexées</h3><div class="muted small">et les interactions entre mods qu'elles dessinent</div></a>
  </div>
  <h2>Les mondes</h2>
  <div class="grid">${pl.map(planetCard).join('')}</div>
  <h2>À lire</h2>
  <div class="grid">
    <a class="card" href="#/doc/mecaniques"><h3>Les mécaniques d'Orrery</h3><div class="muted small">couture, bouclage, horloge, instruments, réglages</div></a>
    <a class="card" href="#/doc/etat"><h3>État du projet</h3><div class="muted small">où en est le développement</div></a>
    <a class="card" href="#/doc/direction"><h3>Direction du modpack</h3><div class="muted small">les règles du pack : ressources finies avant tout</div></a>
  </div>
  <p class="muted small" style="margin-top:30px">Construit le ${esc(W.meta.built)} depuis <code>main@${esc(W.meta.commit)}</code> et le pack <code>${esc(W.meta.packRef)}@${esc(W.meta.packCommit)}</code>.
  Noms des items : ${W.meta.lang === 'fr_fr' ? 'français (anglais quand le mod n\'a pas de traduction)' : 'anglais'}.</p>`)
}

function homePublic (pl, removed, modified, added) {
  const nq = W.quests.chapters.reduce((a, c) => a + c.quests.length, 0)
  const nm = W.quests.chapters.filter(c => c.group === 'manuals').length
  return page(T('Accueil', 'Home'), '', `
  <h1>${T('Le wiki d\'Orrery', 'The Orrery wiki')}</h1>
  <p class="lead">${T(`Des planètes finies qui bouclent : marche assez longtemps vers l'est et tu reviens par l'ouest. Ce wiki couvre le mod
  <b>Orrery</b> et le modpack <b>Orrery: Finite Worlds</b> : les mondes, chaque mod du pack, leurs recettes avec ce que le pack a changé,
  la fin de jeu et le questbook.`, `Finite planets that loop: walk east long enough and you come back from the west. This wiki covers the
  <b>Orrery</b> mod and the <b>Orrery: Finite Worlds</b> modpack: the worlds, every mod in the pack, their recipes with
  what the pack changed, the endgame and the questbook.`)}</p>
  <div class="grid">
    <a class="card" href="#/planets"><div class="stat">${pl.length}</div><h3>${T('Mondes qui bouclent', 'Worlds that loop')}</h3><div class="muted small">${T('tailles, orbites, ressources et stocks', 'sizes, orbits, resources and stocks')}</div></a>
    <a class="card" href="#/mods"><div class="stat">${W.mods.length}</div><h3>Mods</h3><div class="muted small">${T('ce que fait chacun et ce que le pack a changé', 'what each one does and what the pack changed')}</div></a>
    <a class="card" href="#/retouches"><div class="stat">${removed + modified + added}</div><h3>${T('Recettes changées par le pack', 'Recipes changed by the pack')}</h3><div class="muted small">${T(`${removed} retirées · ${modified} modifiées · ${added} ajoutées`, `${removed} removed · ${modified} changed · ${added} added`)}</div></a>
    <a class="card" href="#/endgame"><div class="stat">7</div><h3>${T('Pièces du grand planétaire', 'Grand Orrery pieces')}</h3><div class="muted small">${T('le craft de fin de jeu, arbre complet', 'the endgame craft, full tree')}</div></a>
    <a class="card" href="#/quests"><div class="stat">${nq}</div><h3>${T('Quêtes', 'Quests')}</h3><div class="muted small">${T(`${W.quests.chapters.length} chapitres, dont ${nm} manuels de mods`, `${W.quests.chapters.length} chapters, ${nm} of them mod manuals`)}</div></a>
    <a class="card" href="#/interactions"><div class="stat">${fmt(R.length)}</div><h3>${T('Recettes', 'Recipes')}</h3><div class="muted small">${T('et les liens qu\'elles dessinent entre les mods', 'and the links they draw between mods')}</div></a>
  </div>
  <h2>${T('Les mondes', 'The worlds')}</h2>
  <div class="grid">${pl.map(planetCard).join('')}</div>
  <h2>${T('Pour commencer', 'Start here')}</h2>
  <div class="grid">
    <a class="card" href="#/doc/mechanics"><h3>${T('Comment marche Orrery', 'How Orrery works')}</h3><div class="muted small">${T('mondes qui bouclent, couture, horloge du ciel, fenêtres de lancement, réglages', 'looping worlds, the seam, the sky clock, launch windows, settings')}</div></a>
    <a class="card" href="#/doc/about"><h3>${T('À propos du mod', 'About the mod')}</h3><div class="muted small">${T('ce qu\'est Orrery, seul ou dans un pack', 'what Orrery is, alone or in a pack')}</div></a>
    <a class="card" href="#/doc/modpack"><h3>${T('À propos du modpack', 'About the modpack')}</h3><div class="muted small">${T('Orrery: Finite Worlds, où le monde s\'épuise', 'Orrery: Finite Worlds, where the world runs out')}</div></a>
  </div>
  ${credits()}
  <p class="muted small">${T('Construit le', 'Built on')} ${esc(W.meta.built)}. ${T('Bugs et questions', 'Bugs and questions')} : <a href="https://github.com/Dr1mS/Orrery-issues/issues" target="_blank" rel="noopener">Orrery-issues</a>.</p>`)
}
function credits () {
  const issues = '<a href="https://github.com/Dr1mS/Orrery-issues/issues" target="_blank" rel="noopener">Orrery-issues</a>'
  return `<div class="credits">${T(`<b>Crédits.</b> Les noms, textures et logos des items appartiennent aux auteurs de chaque mod (crédités sur
    chaque page de mod) et à Mojang pour ceux de Minecraft. Ils sont montrés ici pour documenter le pack. Si tu as fait l'un de ces mods et
    veux que ses images soient retirées, ouvre un ticket sur ${issues} : elles le seront. Produit non officiel de Minecraft, ni approuvé par
    Mojang ou Microsoft, ni associé à eux.`, `<b>Credits.</b> Item names, textures and logos belong to the authors of each mod (credited on
    every mod page) and to Mojang for Minecraft's. They are shown here to document the pack. If you made one of these mods and want its
    images taken down, open an issue on ${issues} and they will be removed. Not an official Minecraft product; not approved by or associated with Mojang or Microsoft.`)}</div>`
}

function planetCard (p) {
  const w = p.body.wrap
  return `<a class="card" href="#/planet/${enc(p.id)}"><div class="row">${icon(picon(p), 64)}<div><h3>${esc(p.name)}</h3>
    <div class="muted small">${w ? T(`${fmt(w.period_x)} blocs · ~${p.walkMin} min à pied`, `${fmt(w.period_x)} blocks · ~${p.walkMin} min on foot`) : T('ne boucle pas', 'does not loop')}</div>
    ${p.key ? `<div class="small">${T('Clé', 'Key')} : <b style="color:var(--gold)">${esc(p.key)}</b></div>` : ''}</div></div></a>`
}

pages.planets = () => {
  const bodies = W.planets.filter(p => p.body.orbit || p.id === 'orrery:sun')
  return page(T('Planètes', 'Planets'), '', `<h1>${T('Le système', 'The solar system')}</h1>
  <p class="lead">${T(`Chaque corps vient du registre <code>orrery:bodies</code> : bloc <code>wrap</code> (le monde boucle),
  <code>orbit</code> (l'horloge orbitale) et <code>sky</code> (son disque dans le ciel).`,
  'Every world and moon, where it orbits, how big it is and whether it loops. Click one for its page.',
  'Chaque monde et chaque lune, ce qu\'il orbite, sa taille et s\'il boucle. Clique sur l\'un d\'eux pour sa page.')}</p>
  ${systemSvg(bodies)}
  <h2>${T('Les mondes', 'The worlds')}</h2><div class="grid">${W.planets.filter(p => !p.lab).map(planetCard).join('')}</div>
  ${PUB ? '' : `<h2>Dimensions de labo</h2><div class="grid">${W.planets.filter(p => p.lab).map(planetCard).join('')}</div>`}`)
}

function systemSvg (bodies) {
  const S = 860; const C = S / 2
  const orb = bodies.filter(b => b.body.orbit)
  const maxR = Math.max(...orb.filter(b => b.body.orbit.parent === 'orrery:sun').map(b => b.body.orbit.radius))
  const scale = r => 30 + Math.sqrt(r / maxR) * (C - 60)
  const pos = {}
  pos['orrery:sun'] = [C, C]
  let svg = `<svg class="system" viewBox="0 0 ${S} ${S}"><circle cx="${C}" cy="${C}" r="14" fill="#f2c35b"/>`
  const sorted = orb.slice().sort((a, b) => (a.body.orbit.parent === 'orrery:sun' ? 0 : 1) - (b.body.orbit.parent === 'orrery:sun' ? 0 : 1))
  sorted.forEach((b, i) => {
    const o = b.body.orbit
    const [px, py] = pos[o.parent] || [C, C]
    const rr = o.parent === 'orrery:sun' ? scale(o.radius) : 26
    const a = (o.ascending_node_deg || 0) * Math.PI / 180 + i
    const x = px + rr * Math.cos(a); const y = py + rr * Math.sin(a)
    pos[b.id] = [x, y]
    const pr = Math.max(4, Math.min(16, (b.body.sky ? b.body.sky.radius : 3) * 1.4))
    svg += `<circle cx="${px}" cy="${py}" r="${rr}" fill="none" stroke="#33405f" stroke-dasharray="${o.parent === 'orrery:sun' ? '' : '2 3'}"/>`
    svg += `<a href="#/planet/${enc(b.id)}"><circle cx="${x}" cy="${y}" r="${pr}" fill="${PCOL[b.id] || '#9ab'}"/>` +
      `<text x="${x > S - 160 ? x - pr - 4 : x + pr + 4}" y="${y + 4}" text-anchor="${x > S - 160 ? 'end' : 'start'}">${esc(b.name)} · ${fmt(o.period_ticks / 24000)} ${T('j', 'd')}</text></a>`
  })
  return svg + `<text x="12" y="${S - 12}" fill="#96a0b8">${T('Distances en racine carrée du rayon orbital, pour tout faire tenir. j = jours Minecraft d\'une orbite.', 'Distances are the square root of the orbital radius, to fit everything in. d = Minecraft days per orbit.')}</text></svg>`
}
const PCOL = { 'stellaris:mercury': '#b7a89a', 'stellaris:venus': '#e3c27b', 'orrery:terra': '#5fa0d8', 'stellaris:moon': '#cfd2d8', 'stellaris:mars': '#d9774b', 'stellaris:jupiter': '#d8a77a' }

pages.planet = id => {
  const p = PLANETS.get(id)
  if (!p) return notFound()
  const w = p.body.wrap; const o = p.body.orbit; const s = p.body.sky
  const rows = [['Dimension', `<code>${esc(p.id)}</code>`]]
  if (w) {
    rows.push([T('Période', 'Size'), `${fmt(w.period_x)} × ${fmt(w.period_z)} ${T('blocs', 'blocks')}`], ['Chunks', fmt(p.chunks)], [T('Couture', 'Seam'), `x, z = ±${fmt(w.period_x / 2)}`],
      [T('Tour à pied', 'Lap on foot'), `~${p.walkMin} min`], [T('Terrain bouclé', 'Terrain loops'), w.wrap_terrain ? T('oui', 'yes') : T('non (position seulement)', 'no (position only)')])
  } else rows.push([T('Bouclage', 'Loops'), T('non (pas de bloc wrap)', 'no', 'non')])
  if (o) rows.push([T('Orbite autour de', 'Orbits'), PLANETS.has(o.parent) ? `<a href="#/planet/${enc(o.parent)}">${esc(PLANETS.get(o.parent).name)}</a>` : esc(o.parent)],
    [T('Année', 'Year'), T(`${fmt(o.period_ticks / 24000)} jours MC (${fmt(o.period_ticks)} ticks)`, `${fmt(o.period_ticks / 24000)} MC days (${fmt(o.period_ticks)} ticks)`)], [T('Rayon orbital', 'Orbital radius'), fmt(o.radius)],
    [T('Inclinaison', 'Inclination'), o.inclination_deg + '°'])
  if (s) rows.push([T('Disque dans le ciel', 'Disc in the sky'), `${T('rayon', 'radius')} ${s.radius}${s.luminous ? T(', lumineux', ', luminous') : ''}`])
  if (p.key) rows.push([T('Ressource clé', 'Key resource'), `${p.keyItem ? itemChip(p.keyItem, 20) : esc(p.key)}`])
  let h = `<div class="page"><aside class="infobox"><div class="ib-title">${esc(p.name)}</div><div class="ib-img">${icon(picon(p), 128)}</div>
    <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table></aside>
    <h1>${esc(p.name)}</h1>${p.blurb}`
  if (p.key) {
    h += `<div class="keyres">${icon(p.keyItem ? itemInfo(p.keyItem)[2] : -1, 64)}<div><div class="muted small">${T('Ressource clé', 'Key resource')}</div>
      <div style="font-size:19px;font-weight:650;color:var(--gold)">${p.keyItem ? `<a href="#/item/${enc(p.keyItem)}">${esc(p.key)}</a>` : esc(p.key)}</div>
      <div class="small">${p.keyNote || ''}</div></div></div>`
  }
  if (p.notes) h += p.notes
  if (p.ores.length) {
    h += PUB ? T(`<h2>Ressources naturelles</h2><p class="muted small">Mesuré sur ${fmt(p.measured.chunks)} chunks avec le modpack complet, avant les
      derniers changements du terrain (grottes) : lis ces nombres comme des ordres de grandeur. ${w ? `Stock estimé = densité × les ${fmt(p.chunks)} chunks de la planète (taille Standard).` : ''}</p>
      <table class="ores"><tr><th>Ressource</th><th>Blocs</th><th>Mod(s)</th><th>par chunk</th>${w ? '<th>stock estimé</th>' : ''}<th>Y</th></tr>`,
      `<h2>Natural resources</h2><p class="muted small">Measured on ${fmt(p.measured.chunks)} chunks with the full modpack, before the
      latest worldgen changes (caves): read the numbers as orders of magnitude. ${w ? `Estimated stock = density × the planet's ${fmt(p.chunks)} chunks (Standard size).` : ''}</p>
      <table class="ores"><tr><th>Resource</th><th>Blocks</th><th>Mod(s)</th><th>per chunk</th>${w ? '<th>estimated stock</th>' : ''}<th>Y</th></tr>`)
      : `<h2>Ressources naturelles</h2><p class="muted small">Mesuré sur ${fmt(p.measured.chunks)} chunks (${esc(p.measured.label)}), modpack complet.
      ${w ? `Stock estimé = densité × ${fmt(p.chunks)} chunks de la planète.` : ''} Source : <a href="#/doc/ressources-naturelles">inventaire des ressources naturelles</a>.</p>
      <table class="ores"><tr><th>Ressource</th><th>Blocs</th><th>Mod(s)</th><th>par chunk</th>${w ? '<th>stock estimé</th>' : ''}<th>Y</th></tr>`
    h +=
      p.ores.map(r => `<tr><td><b>${esc(r.label)}</b> <span class="badge b-dim">${esc(r.kind)}</span></td>
        <td>${r.blocks.map(b => `<a href="#/item/${enc(b)}" data-item="${esc(b)}">${icon(itemInfo(b)[2], 24)}</a>`).join('')}</td>
        <td class="small">${r.mods.map(modLink).join(', ')}</td><td class="num">${fmt(r.perChunk)}</td>
        ${w ? `<td class="num">${fmt(r.stock)}</td>` : ''}<td class="small">${r.y ? r.y.join(T(' à ', ' to ')) : ''}</td></tr>`).join('') + '</table>'
  } else if (w) h += `<h2>${T('Ressources naturelles', 'Natural resources')}</h2><p class="muted">${T('Aucune mesure pour ce monde.', 'Not measured for this world yet.')}</p>`
  if (p.keyItem) {
    indexes()
    const uses = (usedIn.get(p.keyItem) || []).map(i => R[i]).filter(([, r]) => r.st !== 'removed')
    const byMod = {}
    uses.forEach(([rid]) => { const ns = rid.split(':')[0]; (byMod[ns] = byMod[ns] || []).push(rid) })
    h += T(`<h2>Ce que ${esc(p.key.toLowerCase().split(' (')[0])} débloque</h2><p class="muted small">${uses.length} recettes l'utilisent (après retouches du pack).</p>`,
      `<h2>What ${esc(p.key.split(' (')[0])} unlocks</h2><p class="muted small">${uses.length} recipes use it (after the pack's changes).</p>`)
    h += Object.entries(byMod).sort((a, b) => b[1].length - a[1].length).map(([ns, ids]) =>
      `<h3>${modLink(ns)} <span class="muted small">(${ids.length})</span></h3><div class="recipes">${ids.slice(0, 8).map(rid => recipeCard(rid, R[RBYID.get(rid)][1])).join('')}</div>`).join('')
  }
  return page(p.name, `<a href="#/planets">${T('Planètes', 'Planets')}</a>`, h + '</div>')
}

// ---- mods
let modFilter = { q: '', cat: '', flag: '' }
pages.mods = () => {
  const cats = [...new Set(W.mods.flatMap(m => m.modlist.map(r => r.section)))].sort()
  const h = `<h1>${T('Mods du pack', 'Mods in the pack')}</h1><p class="lead">${T(`${W.mods.length} mods : la liste packwiz de la branche <code>${esc(W.meta.packRef)}</code>, plus Orrery.
    Chaque page croise la liste des mods, les audits et ce que les scripts KubeJS du pack changent.`,
    `${W.mods.length} mods. Each page shows the mod's items, how it connects to other mods, and what the pack changed in its recipes.`,
    `${W.mods.length} mods. Chaque page montre les items du mod, ses liens avec les autres mods et ce que le pack a changé à ses recettes.`)}</p>
    <div class="toolbar"><input id="mf" placeholder="${T('Filtrer…', 'Filter…')}" value="${esc(modFilter.q)}">
    ${PUB ? '<select id="mc" hidden><option value=""></option></select>' : `<select id="mc"><option value="">Toutes les catégories</option>${cats.map(c => `<option ${c === modFilter.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`}
    <select id="mx"><option value="">${T('Tous', 'All')}</option><option value="touched" ${modFilter.flag === 'touched' ? 'selected' : ''}>${T('Retouchés par le pack', 'Changed by the pack')}</option>
    ${PUB ? '' : `<option value="verdict" ${modFilter.flag === 'verdict' ? 'selected' : ''}>Verdict ≠ OK (ressources infinies)</option>`}
    <option value="removed" ${modFilter.flag === 'removed' ? 'selected' : ''}>${T('Retirés du pack', 'Removed from the pack')}</option></select>
    <span class="muted small" id="mn"></span></div><div id="ml"></div>`
  setTimeout(() => {
    const draw = () => {
      modFilter = { q: $('#mf').value.toLowerCase(), cat: $('#mc').value, flag: $('#mx').value }
      const list = W.mods.filter(m => (!modFilter.q || (m.name + ' ' + m.modids.join(' ') + ' ' + m.description).toLowerCase().includes(modFilter.q)) &&
        (!modFilter.cat || m.modlist.some(r => r.section === modFilter.cat)) &&
        (!modFilter.flag || (modFilter.flag === 'touched' && touched(m)) || (modFilter.flag === 'removed' && m.removed) ||
          (modFilter.flag === 'verdict' && m.verdict && !/^OK/.test(m.verdict.verdict))))
      $('#mn').textContent = list.length + ' mods'
      $('#ml').innerHTML = list.map(m => `<a class="modrow" href="#/mod/${enc(m.slug)}">${logo(m.logo, 32)}<div><b>${esc(m.name)}</b>
        ${m.removed ? `<span class="badge b-removed">${T('retiré', 'removed')}</span>` : ''}${touched(m) ? `<span class="badge b-modified">${T('retouché', 'changed')}</span>` : ''}
        ${m.verdict && !/^OK/.test(m.verdict.verdict) ? `<span class="badge b-info">${esc(m.verdict.verdict)}</span>` : ''}
        <div class="d">${esc((m.summary || m.description || '').slice(0, 150))}</div></div><span class="muted small">${fmt(m.itemCount)} items · ${fmt(m.recipes)} ${T('recettes', 'recipes')}</span></a>`).join('')
    }
    ;['#mf', '#mc', '#mx'].forEach(s => $(s).addEventListener('input', draw))
    draw()
  })
  return page('Mods', '', h)
}
const touched = m => m.kubejs.removed.length + m.kubejs.modified.length + m.worldgen.length > 0

pages.mod = slug => {
  const m = MODS.get(slug)
  if (!m) return notFound()
  const rows = [...(m.file ? [[T('Fichier', 'File'), `<code>${esc(m.file)}</code>`]] : []), ['Version', esc(m.version)], [T('Côté', 'Side'), esc(m.side)],
    [T('Identifiants', 'Mod ids'), m.modids.map(x => `<code>${esc(x)}</code>`).join(' ')], [T('Auteurs', 'Authors'), esc(m.authors)],
    [T('Licence', 'License'), esc(m.license) || `<span class="muted">${T('non déclarée', 'not stated')}</span>`],
    ['Source', m.link ? `<a href="${esc(m.link)}" target="_blank" rel="noopener">${esc(m.source)}</a>` : esc(m.source)],
    ['Items', fmt(m.itemCount)], [T('Recettes', 'Recipes'), fmt(m.recipes)]]
  let h = `<div class="page"><aside class="infobox"><div class="ib-title">${esc(m.name)}</div><div class="ib-img">${logo(m.logo, 128)}</div>
    <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table></aside><h1>${esc(m.name)}</h1>`
  if (m.removed) h += `<div class="keyres" style="border-color:rgba(224,108,95,.6)"><b style="color:var(--red)">${T('Retiré du pack', 'Removed from the pack')}</b><span>${PUB ? '' : esc(m.removed)}</span></div>`
  if (m.summary) h += `<p class="lead">${esc(m.summary)}</p>`
  const man = manualOf(m.modids)
  if (man) h += `<div class="keyres"><b>${T('Manuel du questbook', 'Questbook manual')}</b><span><a href="#/quests/${enc(man.key)}">${esc(qt(man, 'title'))}</a> · ${man.quests.length} ${T('quêtes', 'quests')}</span></div>`
  if (m.categories && m.categories.length) h += `<p>${m.categories.map(c => `<span class="badge b-dim" style="margin:0 4px 0 0">${esc(c)}</span>`).join('')}</p>`
  if (m.description && m.description !== m.summary) h += m.summary ? `<details><summary>${T('Description du jar', 'Description from the mod')}</summary><p>${esc(m.description)}</p></details>` : `<p class="lead">${esc(m.description)}</p>`
  if (m.modlist.length) {
    h += '<h2>Dans la liste des mods</h2>' + m.modlist.map(r => `<p class="muted small">${esc(r.section)}</p><table><tr>${r.cols.map(c => `<th>${c}</th>`).join('')}</tr>
      <tr>${r.cells.map(c => `<td>${c}</td>`).join('')}</tr></table>`).join('')
  }
  if (m.verdict) {
    h += `<h2>Audit des ressources infinies</h2><p><span class="badge ${/^OK/.test(m.verdict.verdict) ? 'b-added' : 'b-info'}" style="margin-left:0">${esc(m.verdict.verdict)}</span> ${m.verdict.found}</p>`
  }
  const kj = m.kubejs
  if (kj.removed.length || kj.modified.length || m.worldgen.length) {
    h += `<h2>${T('Ce que le pack change', 'What the pack changes')}</h2>`
    if (kj.removed.length) h += `<h3>${T('Recettes retirées', 'Removed recipes')} (${kj.removed.length})</h3><div class="recipes">${kj.removed.map(id => recipeCard(id, R[RBYID.get(id)][1])).join('')}</div>`
    if (kj.modified.length) h += `<h3>${T('Recettes modifiées', 'Changed recipes')} (${kj.modified.length})</h3><div class="recipes">${kj.modified.map(id => recipeCard(id, R[RBYID.get(id)][1])).join('')}</div>`
    if (m.worldgen.length) h += `<h3>${T('Génération et données remplacées', 'Worldgen and data replaced')}</h3><p class="muted small">${T('Fichiers de <code>modpack/kubejs/data/</code> qui écrasent ceux du mod :', 'Files of the pack that override the mod\'s own:', 'Fichiers du pack qui remplacent ceux du mod :')}</p><ul>${m.worldgen.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul>`
  }
  if (m.mentions.length) {
    h += '<h2>Dans les audits et décisions</h2>' + m.mentions.map(x => `<div class="mention"><div class="src"><a href="#/doc/${enc(docSlug(x.doc))}/${enc(x.anchor)}">${esc(x.doc)} › ${esc(x.head)}</a></div>${x.html}</div>`).join('')
  }
  if (m.uses.length || m.usedBy.length) {
    h += '<h2>Interactions</h2><div style="display:flex;gap:40px;flex-wrap:wrap">'
    h += bars(T('Ses recettes utilisent des items de…', 'Its recipes use items from…'), m.uses)
    h += bars(T('Ses items servent dans les recettes de…', 'Its items go into recipes of…'), m.usedBy)
    h += '</div>'
  }
  if (m.items.length) {
    h += `<h2>Items${m.itemCount > m.items.length ? ` <span class="muted small">(${T(`${m.items.length} premiers sur ${fmt(m.itemCount)}`, `first ${m.items.length} of ${fmt(m.itemCount)}`)})</span>` : ''}</h2>
      <div class="gallery">${m.items.map(id => `<a href="#/item/${enc(id)}" data-item="${esc(id)}">${icon(itemInfo(id)[2], 32)}</a>`).join('')}</div>`
  }
  if (PUB) h += `<p class="muted small" style="margin-top:28px">${esc(m.name)}${m.authors ? T(' par ', ' by ') + esc(m.authors) : ''}. ${T('Noms, textures et logo © leurs auteurs, montrés pour documenter le pack. Tu es l\'auteur du mod et veux les retirer ?', 'Names, textures and logo © their authors, shown to document the pack. Mod author and want them removed?')}
    <a href="https://github.com/Dr1mS/Orrery-issues/issues" target="_blank" rel="noopener">${T('Ouvre un ticket', 'Open an issue')}</a>.</p>`
  return page(m.name, '<a href="#/mods">Mods</a>', h + '</div>')
}
function bars (title, list) {
  if (!list.length) return ''
  const max = list[0][1]
  return `<div><h3>${title}</h3><div class="bars">${list.map(([mid, n]) => `<span>${modLink(mid)}</span><span class="bar" style="width:${Math.max(3, 100 * n / max)}%"></span><span class="muted">${n}</span>`).join('')}</div></div>`
}
const docSlug = file => (W.docs.find(d => d.path.endsWith('/' + file) || d.path === file) || {}).slug || ''

// ---- items
pages.item = id => {
  indexes()
  const [name, mid, ic] = itemInfo(id)
  const prod = producedBy.get(id) || []
  const used = (usedIn.get(id) || [])
  const tags = tagsOf(id)
  const planets = W.planets.filter(p => p.keyItem === id || p.ores.some(o => o.blocks.includes(id)))
  const quests = []
  W.quests.chapters.forEach(c => c.quests.forEach(q => {
    if (q.icon === id || (q.tasks || []).some(t => t.item === id) || (q.rewards || []).some(r => r.item === id)) quests.push([c, q])
  }))
  const rows = [[T('Identifiant', 'Id'), `<code>${esc(id)}</code>`], ['Mod', modLink(mid)]]
  if (planets.length) rows.push([T('Planètes', 'Planets'), planets.map(p => `<a href="#/planet/${enc(p.id)}">${esc(p.name)}</a>`).join(', ')])
  if (tags.length) rows.push(['Tags', tags.slice(0, 8).map(t => `<code>#${esc(t)}</code>`).join(' ')])
  let h = `<div class="page"><aside class="infobox"><div class="ib-title">${esc(name)}</div><div class="ib-img">${icon(ic, 128)}</div>
    <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table></aside><h1>${esc(name)}</h1>`
  const status = prod.map(i => R[i][1].st).filter(Boolean)
  if (prod.length && status.length === prod.length && status.every(s => s === 'removed')) {
    h += `<div class="keyres" style="border-color:rgba(224,108,95,.6)"><b style="color:var(--red)">${T('Non fabricable dans le pack', 'Not craftable in the pack')}</b><span>${esc(why(R[prod[0]][1].why || ''))}</span></div>`
  }
  const nr = n => `${n} ${T('recette', 'recipe')}${n > 1 ? 's' : ''}`
  h += `<h2>${T('Obtention', 'How to get it')} <span class="muted small">(${nr(prod.length)})</span></h2>`
  h += prod.length ? pagedRecipes(prod, 'p') : `<p class="muted">${T('Aucune recette ne le fabrique : il se trouve (minage, butin, mob) ou vient d\'une machine que le wiki ne lit pas.', 'No recipe makes it: it is found (mining, loot, mobs) or comes from a machine the wiki cannot read.')}</p>`
  h += `<h2>${T('Utilisation', 'Used in')} <span class="muted small">(${nr(used.length)})</span></h2>`
  h += used.length ? pagedRecipes(used, 'u') : `<p class="muted">${T('Aucune recette ne l\'utilise.', 'No recipe uses it.')}</p>`
  if (quests.length) h += '<h2>Questbook</h2><ul>' + quests.map(([c, q]) => `<li><a href="#/quests/${enc(c.key)}/${enc(q.key)}">${esc(qt(c, 'title'))} › ${esc(qt(q, 'title'))}</a></li>`).join('') + '</ul>'
  return page(name, `<a href="#/mods">Mods</a> › ${modLink(mid)}`, h + '</div>')
}
const PAGE = 24
function pagedRecipes (list, key) {
  // removed and modified first, then the rest
  const order = list.slice().sort((a, b) => rank(R[a][1]) - rank(R[b][1]))
  const id = 'pr-' + key
  setTimeout(() => {
    let at = 0
    const box = document.getElementById(id)
    if (!box) return
    const draw = () => {
      box.querySelector('.recipes').innerHTML = order.slice(at, at + PAGE).map(i => recipeCard(R[i][0], R[i][1])).join('')
      const p = box.querySelector('.pager')
      if (p) {
        p.innerHTML = `<button ${at === 0 ? 'disabled' : ''}>◀</button><span class="muted small">${at + 1}–${Math.min(at + PAGE, order.length)} ${T('sur', 'of')} ${order.length}</span><button ${at + PAGE >= order.length ? 'disabled' : ''}>▶</button>`
        const [b1, b2] = p.querySelectorAll('button')
        b1.onclick = () => { at = Math.max(0, at - PAGE); draw() }
        b2.onclick = () => { at += PAGE; draw() }
      }
    }
    draw()
  })
  return `<div id="${id}">${order.length > PAGE ? '<div class="pager"></div>' : ''}<div class="recipes"></div></div>`
}
const rank = r => ({ added: 0, modified: 1, removed: 2 }[r.st] ?? 3)

// ---- recipes changed by the pack
pages.retouches = () => {
  const by = st => R.filter(([, r]) => r.st === st)
  const k = W.kubejs
  return page(T('Retouches du pack', 'Pack changes'), '', `<h1>${T('Retouches du pack', 'What the pack changes')}</h1>
  <p class="lead">${T(`Tout ce que les scripts KubeJS et les datapacks du pack changent aux recettes des mods, lu dans
  <code>modpack/kubejs/</code> et appliqué aux recettes des jars. Le pourquoi de chaque décision est dans
  <a href="#/doc/retouches">Retouches du pack</a>.`, `Everything the pack's KubeJS scripts and datapacks change in the mods' recipes, with the reason for each
  change. Matter is finite here: most changes close an endless source of items or tie a machine to a planet.`,
  `Tout ce que les scripts KubeJS et les datapacks du pack changent aux recettes des mods, avec la raison de chaque changement. Ici la
  matière est finie : la plupart des changements ferment une source d'items sans fin ou attachent une machine à une planète.`)}</p>
  <div class="grid"><a class="card" href="#/retouches/removed"><div class="stat" style="color:var(--red)">${by('removed').length}</div><h3>${T('retirées', 'removed')}</h3></a>
  <a class="card" href="#/retouches/modified"><div class="stat">${by('modified').length}</div><h3>${T('modifiées', 'changed')}</h3></a>
  <a class="card" href="#/retouches/added"><div class="stat" style="color:var(--green)">${by('added').length}</div><h3>${T('ajoutées', 'added')}</h3></a>
  <a class="card" href="#/retouches/scripts"><div class="stat" style="color:var(--teal)">${Object.keys(k.scripts).length}</div><h3>${T('scripts KubeJS', 'KubeJS scripts')}</h3></a></div>
  <h2>${T('Butin modifié', 'Loot changes')}</h2><table><tr><th>Table</th><th>Action</th><th>${T('Quoi', 'What')}</th></tr>${k.loot.map(l => `<tr><td><code>${esc(l.table)}</code></td><td>${esc(l.action)}</td><td>${l.args.map(a => typeof a === 'string' && !a.startsWith('#') ? itemChip(a, 20) : `<code>${esc(JSON.stringify(a))}</code>`).join(' ')}</td></tr>`).join('')}</table>
  <h2>${T('Items ajoutés par le pack', 'Items added by the pack')}</h2><div>${k.items.map(i => itemChip(i.id)).join('')}</div>
  <h2>${T('Datapacks qui remplacent des fichiers de mods', 'Datapack files that replace the mods\' own')}</h2><p class="muted small">${k.overrides.length} ${T('fichiers dans', 'files in')} <code>kubejs/data/</code>.</p>
  <details><summary>${T('Voir la liste', 'Show the list')}</summary><ul>${k.overrides.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul></details>
  ${k.errors.length && !PUB ? `<h2>Erreurs à l'exécution des scripts</h2><pre>${esc(JSON.stringify(k.errors, null, 1))}</pre>` : ''}`)
}
pages.retouchesList = st => {
  if (st === 'scripts') {
    return page(T('Scripts KubeJS', 'KubeJS scripts'), `<a href="#/retouches">${T('Retouches', 'Pack changes')}</a>`, `<h1>${T('Scripts KubeJS', 'KubeJS scripts')}</h1>` +
      Object.entries(W.kubejs.scripts).map(([f, src]) => `<h2>${esc(f)}</h2><pre><code>${esc(src)}</code></pre>`).join(''))
  }
  const list = R.filter(([, r]) => r.st === st)
  const g = {}
  list.forEach(([id, r]) => { (g[r.why || '—'] = g[r.why || '—'] || []).push([id, r]) })
  const title = { removed: T('Recettes retirées', 'Removed recipes'), modified: T('Recettes modifiées', 'Changed recipes'), added: T('Recettes ajoutées', 'Added recipes') }[st]
  return page(title, `<a href="#/retouches">${T('Retouches', 'Pack changes')}</a>`, `<h1>${title} <span class="muted">(${list.length})</span></h1>` +
    Object.entries(g).map(([w, l]) => `<h2>${esc(why(w))} <span class="muted small">(${l.length})</span></h2><div class="recipes">${l.map(([id, r]) => recipeCard(id, r)).join('')}</div>`).join(''))
}

// ---- endgame tree
pages.endgame = () => {
  const pieces = ['kubejs:terra_base', 'kubejs:lunar_ring', 'kubejs:martian_ring', 'kubejs:mercurian_ring', 'kubejs:venusian_ring', 'kubejs:jovian_ring', 'kubejs:coronal_heart']
  indexes()
  const totals = {}
  const tree = (id, qty, depth, seen) => {
    const prod = (producedBy.get(id) || []).map(i => R[i]).filter(([rid, r]) => r.st === 'added' && rid.startsWith('orrery:endgame/') && !rid.endsWith('_from_block'))
    if (!prod.length || depth > 5 || seen.has(id)) {
      totals[id] = (totals[id] || 0) + qty
      return `<li><span class="q">${fmt(qty)} ×</span>${itemChip(id, 20)}</li>`
    }
    const [, r] = prod[0]
    const outN = (unpack(r.o[0]) || {}).n || 1
    const counts = {}
    for (const s of (r.g || r.i || [])) { const u = unpack(s); if (u && u.kind !== 'fluid') { const k = u.kind === 'tag' ? '#' + u.id : u.id; counts[k] = (counts[k] || 0) + (u.n || 1) } }
    const crafts = Math.ceil(qty / outN)
    return `<li><span class="q">${fmt(qty)} ×</span>${itemChip(id, 20)}<ul>${Object.entries(counts).map(([k, n]) => tree(k, n * crafts, depth + 1, new Set([...seen, id]))).join('')}</ul></li>`
  }
  const blocks = pieces.map(p => {
    for (const k in totals) delete totals[k]
    const t = tree(p, 1, 0, new Set())
    const raw = Object.entries(totals).sort((a, b) => b[1] - a[1])
    return `<h2>${itemChip(p, 32)}</h2><div style="display:flex;gap:30px;flex-wrap:wrap"><div class="tree"><ul style="border:0;padding:0">${t}</ul></div>
      <div><h3>${T('Matières premières', 'Raw materials')}</h3><table>${raw.map(([k, n]) => `<tr><td class="num">${fmt(n)}</td><td>${k.startsWith('#') ? `<code>${esc(k)}</code>` : itemChip(k, 20)}</td></tr>`).join('')}</table></div></div>
      <div class="recipes">${(producedBy.get(p) || []).map(i => recipeCard(R[i][0], R[i][1])).join('')}</div>`
  }).join('')
  return page(T('Craft de fin de jeu', 'Endgame'), '', `<h1>${T('Le grand planétaire', 'The Grand Orrery')}</h1>
    <p class="lead">${T(`Le craft de fin de jeu : sept pièces, une par monde, assemblées par le multibloc du grand planétaire
    (mod Orrery, G5/G6) qui fabrique le trophée, le <b>planétaire de poche</b>. Arbres générés depuis
    <code>orrery_endgame.js</code>. Le document de conception : <a href="#/doc/endgame">Craft de fin de jeu</a>.`,
    `The endgame craft: seven pieces, one from each world, set into the Grand Orrery, which makes the trophy, the
    <b>pocket orrery</b>. Each tree below goes down to the raw materials.`,
    `Le craft de fin de jeu : sept pièces, une par monde, posées dans le grand planétaire, qui fabrique le trophée, le
    <b>planétaire de poche</b>. Chaque arbre ci-dessous descend jusqu'aux matières premières.`)}</p>
    <h2>${T('La machine et le trophée', 'The machine and the trophy')}</h2><p>${T(`${itemChip('orrery:grand_orrery', 32)} prend une pièce par emplacement et fabrique ${itemChip('orrery:pocket_orrery', 24)}, un par joueur.`,
    `${itemChip('orrery:grand_orrery', 32)} takes one piece in each slot and makes ${itemChip('orrery:pocket_orrery', 24)}, one per player.`)}</p>
    <div class="recipes">${(producedBy.get('orrery:grand_orrery') || []).map(i => recipeCard(R[i][0], R[i][1])).join('')}</div>${blocks}`)
}

// ---- interactions
pages.interactions = () => {
  const pairs = []
  W.mods.forEach(m => m.uses.forEach(([mid, n]) => { if (mid !== 'minecraft') pairs.push([m, mid, n]) }))
  pairs.sort((a, b) => b[2] - a[2])
  indexes()
  const gates = W.planets.filter(p => p.keyItem).map(p => {
    const uses = (usedIn.get(p.keyItem) || []).map(i => R[i]).filter(([, r]) => r.st !== 'removed')
    const mods = {}
    uses.forEach(([rid, r]) => { const ns = rid.split(':')[0]; mods[ns] = (mods[ns] || 0) + 1 })
    return [p, uses.length, Object.entries(mods).sort((a, b) => b[1] - a[1])]
  })
  const repl = W.kubejs.replaces
  return page('Interactions', '', `<h1>${T('Interactions entre mods', 'How the mods connect')}</h1>
  <p class="lead">${T(`Les liens que les recettes dessinent entre les mods, comptés sur les ${fmt(R.length)} recettes du pack, et ceux que le pack
  impose exprès pour attacher des fonctions aux planètes.`, `The links recipes draw between mods, counted over the pack's ${fmt(R.length)} recipes, and the ones the pack
  adds on purpose to tie features to planets.`)}</p>
  <h2>${T('Ce que le pack attache aux planètes', 'What the pack ties to planets')}</h2>
  <p>${T('Le pack remplace un ingrédient de certaines recettes par la ressource d\'une planète : la fonction n\'existe qu\'une fois ce monde atteint.', 'The pack swaps an ingredient of some recipes for a planet\'s resource: the feature only exists once you reach that world.')}</p>
  <table><tr><th>${T('Recette', 'Recipe')}</th><th>${T('Avant', 'Before')}</th><th></th><th>${T('Après', 'After')}</th><th>${T('Pourquoi', 'Why')}</th></tr>${repl.map(o => {
    const target = o.filter.replace(/^(id|output) = /, '')
    const recId = RBYID.has(target) ? target : null
    return `<tr><td>${recId ? recipeLink(recId) : `<code>${esc(o.filter)}</code>`}</td><td>${stackLabel(o.from)}</td><td>➜</td><td>${stackLabel(o.to)}</td><td class="small">${esc(why(o.why || ''))}</td></tr>`
  }).join('')}</table>
  <h2>${T('Ressources clés des planètes, par mod qui les consomme', 'Planet key resources, by the mods that use them')}</h2>
  ${gates.map(([p, n, mods]) => `<h3><a href="#/planet/${enc(p.id)}">${esc(p.name)}</a> · ${itemChip(p.keyItem, 20)} <span class="muted small">${n} ${T('recettes', 'recipes')}</span></h3>
    <div>${mods.map(([ns, c]) => `<span class="chip">${modLink(ns)} <span class="muted">${c}</span></span>`).join('')}</div>`).join('')}
  <h2>${T('Les liens les plus forts entre mods', 'The strongest links between mods')}</h2><p class="muted small">${T('Nombre de recettes du mod de gauche qui demandent au moins un item du mod de droite (Minecraft exclu).', 'Number of recipes of the left mod that need at least one item from the right mod (Minecraft left out).')}</p>
  <table><tr><th>${T('Recettes de', 'Recipes of')}</th><th>${T('utilisent', 'use')}</th><th>${T('nombre', 'count')}</th></tr>${pairs.slice(0, 60).map(([m, mid, n]) => `<tr><td><a href="#/mod/${enc(m.slug)}">${esc(m.name)}</a></td><td>${modLink(mid)}</td><td>${n}</td></tr>`).join('')}</table>
  ${PUB ? '' : '<p>Les tests de cohabitation avec la couture sont dans <a href="#/doc/compat-7-mods">Compatibilité : 7 mods</a> et <a href="#/doc/cartes-lod">Cartes et LOD</a>.</p>'}`)
}
function recipeLink (rid) {
  const r = R[RBYID.get(rid)][1]
  const out = candidates(unpack((r.o || [])[0]))[0]
  return out ? itemChip(out, 20) : `<code>${esc(rid)}</code>`
}
function stackLabel (s) {
  const u = unpack(s)
  if (!u) return ''
  if (u.kind === 'tag') return `<code>#${esc(u.id)}</code>`
  if (u.kind === 'item') return itemChip(u.id, 20)
  return esc(JSON.stringify(s))
}

// ---- quests
let QLANG = PUB ? LANG : (() => { try { return localStorage.getItem('wiki.qlang') || 'fr' } catch (e) { return 'fr' } })()
window.setQLang = l => { if (PUB) return window.setLang(l); QLANG = l; try { localStorage.setItem('wiki.qlang', l) } catch (e) {} ; route() }
const qt = (o, f) => (QLANG === 'fr' && o && o.fr && o.fr[f] != null) ? o.fr[f] : (o || {})[f]
const QGROUPS = { main: ['Ligne principale', 'Main line'], side: ['Chapitres annexes', 'Side chapters'] }
const groupTitle = g => { const x = (W.quests.groups || {})[g]; return x ? (QLANG === 'fr' && x.fr ? x.fr : x.title) : (QGROUPS[g] ? QGROUPS[g][QLANG === 'fr' ? 0 : 1] : g) }
// manual chapter of a mod: the namespace of the chapter icon
const manualOf = modids => W.quests.chapters.find(c => c.group === 'manuals' && c.icon && modids.includes(c.icon.split(':')[0]))
pages.quests = (ch, qk) => {
  const chapters = W.quests.chapters
  const c = chapters.find(x => x.key === ch) || chapters[0]
  const chip = x => `<a class="chip" href="#/quests/${enc(x.key)}" style="${x === c ? 'border-color:var(--gold)' : ''}">${x.icon ? icon(itemInfo(x.icon)[2], 24) : ''}${esc(qt(x, 'title'))}</a>`
  const gkeys = [...new Set(chapters.map(x => x.group))]
  const nav = gkeys.map(g => `<div class="qgroup"><span class="muted small">${esc(groupTitle(g))}</span><div class="toolbar">${chapters.filter(x => x.group === g).map(chip).join('')}</div></div>`).join('')
  const lang = `<div class="toolbar" style="justify-content:flex-end"><span class="muted small">${T('Texte des quêtes :', 'Quest text:')}</span>${[['fr', 'Français'], ['en', 'English']].map(([k, l]) => `<a class="chip" href="javascript:setQLang('${k}')" style="${QLANG === k ? 'border-color:var(--gold)' : ''}">${l}</a>`).join('')}</div>`
  const U = 74; const pad = 70
  const xs = c.quests.map(q => q.x); const ys = c.quests.map(q => q.y)
  const minX = Math.min(...xs); const minY = Math.min(...ys)
  const P = q => [pad + (q.x - minX) * U, pad + (q.y - minY) * U]
  const w = pad * 2 + (Math.max(...xs) - minX) * U; const hgt = pad * 2 + (Math.max(...ys) - minY) * U
  const byKey = new Map(c.quests.map(q => [q.key, q]))
  let lines = ''
  c.quests.forEach(q => (q.deps || []).forEach(d => {
    const o = byKey.get(d)
    if (!o) return
    const [x1, y1] = P(o); const [x2, y2] = P(q)
    lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#4b5878" stroke-width="2.5"/>`
  }))
  const nodes = c.quests.map(q => {
    const [x, y] = P(q)
    const sz = Math.round(44 * (q.size || 1))
    const wip = (q.tasks || []).some(t => t.needs)
    const ic = q.icon || ((q.tasks || []).find(t => t.item) || {}).item
    return `<a class="qnode ${q.shape === 'gear' ? 'gear' : ''} ${q.optional ? 'opt' : ''} ${wip ? 'wip' : ''} ${q.key === qk ? 'sel' : ''}" href="#/quests/${enc(c.key)}/${enc(q.key)}"
      style="left:${x}px;top:${y}px;width:${sz}px;height:${sz}px" title="${esc(qt(q, 'title'))}">${ic ? icon(itemInfo(ic)[2], sz > 50 ? 32 : 24) : '<span class="muted">✓</span>'}</a>
      <span class="qlabel" style="left:${x}px;top:${y + sz / 2 + 4}px">${esc(qt(q, 'title'))}</span>`
  }).join('')
  const q = byKey.get(qk)
  let panel = `<div class="qpanel muted">${T('Clique une quête pour lire son texte, ses tâches et ses récompenses. Bordure violette : tâche qui attend un gate (WIP). Pointillés : optionnelle.', 'Click a quest to read its text, tasks and rewards. Purple border: a task not available yet. Dashed: optional.',
    'Clique une quête pour lire son texte, ses tâches et ses récompenses. Bordure violette : tâche pas encore disponible. Pointillés : optionnelle.')}</div>`
  if (q) {
    const ext = (q.deps || []).filter(d => !byKey.has(d))
    const ftask = (t, i) => (QLANG === 'fr' && q.fr && q.fr.tasks && q.fr.tasks[i] != null) ? { ...t, title: q.fr.tasks[i] } : t
    panel = `<div class="qpanel"><h2 style="margin-top:0">${esc(qt(q, 'title'))}</h2><p class="muted">${esc(qt(q, 'subtitle') || '')}</p>
      ${(qt(q, 'description') || []).map(l => l === '' ? '' : `<p>${mcText(l)}</p>`).join('')}
      <h3>${T('Tâches', 'Tasks')}</h3><ul>${(q.tasks || []).map((t, i) => `<li>${taskLabel(ftask(t, i))}${t.needs ? ` <span class="badge b-info">${PUB ? T('pas encore disponible', 'not available yet') : 'attend ' + esc(t.needs)}</span>` : ''}</li>`).join('')}</ul>
      ${(q.rewards || []).length ? `<h3>${T('Récompenses', 'Rewards')}</h3><ul>${q.rewards.map(r => `<li>${r.item ? itemChip(r.item, 20) + (r.count > 1 ? ' × ' + r.count : '') : r.table ? T(`table « ${esc(qt(W.quests.tables[r.table], 'title') || r.table)} »`, `loot table "${esc(qt(W.quests.tables[r.table], 'title') || r.table)}"`) : esc(r.type)}</li>`).join('')}</ul>` : ''}
      ${(q.deps || []).length ? `<p class="small muted">${T('Après', 'After')} : ${q.deps.map(d => byKey.has(d) ? `<a href="#/quests/${enc(c.key)}/${enc(d)}">${esc(qt(byKey.get(d), 'title'))}</a>` : esc(d)).join(', ')}${ext.length ? '' : ''}</p>` : ''}
      ${PUB ? '' : `<p class="small muted">Clé <code>${esc(c.key)}.${esc(q.key)}</code> · source <code>modpack/questbook/${esc(c.file)}</code></p>`}</div>`
  }
  return page(qt(c, 'title'), '<a href="#/quests">Questbook</a>', `${lang}<h1>${esc(qt(c, 'title'))}</h1><p class="lead">${esc(qt(c, 'subtitle') || '')}</p>${nav}
    <div class="qmap" style="height:${Math.min(hgt, 720)}px"><div style="position:relative;width:${w}px;height:${hgt}px">
    <svg class="links" width="${w}" height="${hgt}">${lines}</svg>${nodes}</div></div>${panel}
    <p class="muted small">${T('Le questbook est écrit en anglais (<code>modpack/questbook/*.toml</code>) et traduit en français dans <code>modpack/questbook/fr_fr/</code> ; une quête sans traduction s\'affiche en anglais.', 'The questbook is written in English and translated into French; a quest without a translation shows in English.',
    'Le questbook est écrit en anglais et traduit en français ; une quête sans traduction s\'affiche en anglais.')}</p>`)
}
function taskLabel (t) {
  if (t.type === 'item') return itemChip(t.item, 20) + (t.count > 1 ? ' × ' + t.count : '') + (t.title ? ` <span class="muted">${esc(t.title)}</span>` : '')
  if (t.type === 'advancement') return `${T('Progrès', 'Advancement')} <code>${esc(t.advancement)}</code>${t.title ? ' — ' + esc(t.title) : ''}`
  if (t.type === 'dimension') return `${T('Aller dans', 'Go to')} <code>${esc(t.dimension)}</code>`
  if (t.type === 'checkmark') return T('Case à cocher', 'Checkmark')
  return esc(t.title || t.type)
}
function mcText (s) {
  let out = ''; let open = 0
  const parts = String(s).split(/&([0-9a-fk-or])/i)
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) { out += esc(parts[i]); continue }
    const c = parts[i].toLowerCase()
    if (c === 'r') { out += '</span>'.repeat(open); open = 0 } else { out += `<span class="mc-${c}">`; open++ }
  }
  return out + '</span>'.repeat(open)
}

// ---- documents
pages.doc = (slug, anchor) => {
  const d = DOCS.get(slug)
  if (!d) return notFound()
  setTimeout(() => {
    if (anchor) { const el = document.getElementById(anchor); if (el) el.scrollIntoView() } else window.scrollTo(0, 0)
  })
  const toc = d.toc.length > 3 ? `<div class="toc"><b>${T('Sommaire', 'Contents')}</b>${d.toc.map(([l, t, a]) => `<a class="l${l}" href="#/doc/${enc(slug)}/${enc(a)}">${t}</a>`).join('')}</div>` : ''
  return page(d.title, esc(d.group), `<div class="doc">${toc}${d.path ? `<div class="muted small">Source : <code>${esc(d.path)}</code></div>` : ''}${d.html.replace(/href="#([a-z0-9-]+)"/g, (m, a) => `href="#/doc/${slug}/${a}"`).replace(/<i data-item="([^"]+)"><\/i>/g, (m, id) => itemChip(id, 24))}</div>`)
}

pages.search = q => {
  const res = search(q, 400)
  return page(T('Recherche', 'Search'), '', T(`<h1>Recherche : « ${esc(q)} »</h1><p class="muted">${res.length} résultats${res.length >= 400 ? ' (premiers 400)' : ''}</p>`,
    `<h1>Search: "${esc(q)}"</h1><p class="muted">${res.length} results${res.length >= 400 ? ' (first 400)' : ''}</p>`) +
    `<div>${res.map(r => `<a class="chip" href="${r.href}">${r.lg != null ? logo(r.lg, 24) : r.ic != null ? icon(r.ic, 24) : ''}${esc(r.label)} <span class="muted small">${esc(r.kind)}</span></a>`).join('')}</div>`)
}

function notFound () { return page(T('Introuvable', 'Not found'), '', T('<h1>Page introuvable</h1><p><a href="#/">Retour à l\'accueil</a></p>', '<h1>Page not found</h1><p><a href="#/">Back to the home page</a></p>')) }

// ---------------------------------------------------------------- search
let SEARCH = null
function search (q, limit) {
  if (!SEARCH) {
    SEARCH = []
    W.planets.forEach(p => SEARCH.push({ label: p.name, kind: T('planète', 'planet'), href: '#/planet/' + enc(p.id), ic: picon(p), k: (p.name + ' ' + p.id).toLowerCase(), w: 0 }))
    W.mods.forEach(m => SEARCH.push({ label: m.name, kind: 'mod', href: '#/mod/' + enc(m.slug), lg: m.logo, k: (m.name + ' ' + m.modids.join(' ')).toLowerCase(), w: 1 }))
    W.docs.forEach(d => SEARCH.push({ label: d.title, kind: 'page', href: '#/doc/' + enc(d.slug), k: d.title.toLowerCase(), w: 1 }))
    W.quests.chapters.forEach(c => c.quests.forEach(q => SEARCH.push({ label: qt(q, 'title'), kind: T('quête', 'quest'), href: `#/quests/${enc(c.key)}/${enc(q.key)}`, k: [q.title, q.subtitle, (q.fr || {}).title, (q.fr || {}).subtitle].filter(Boolean).join(' ').toLowerCase(), w: 2 })))
    Object.entries(W.items).forEach(([id, [name, , ic]]) => SEARCH.push({ label: name, kind: id, href: '#/item/' + enc(id), ic, k: (name + ' ' + id).toLowerCase(), w: 3 }))
  }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const out = []
  for (const e of SEARCH) {
    if (words.every(w => e.k.includes(w))) {
      out.push([e, (e.k.startsWith(words[0]) ? 0 : 10) + e.w + e.label.length / 100])
    }
  }
  out.sort((a, b) => a[1] - b[1])
  return out.slice(0, limit).map(x => x[0])
}
function setupSearch () {
  const inp = $('#q'); const box = $('#sugg')
  let sel = -1
  const draw = () => {
    const res = search(inp.value, 14)
    sel = -1
    box.hidden = !res.length
    box.innerHTML = res.map(r => `<a href="${r.href}">${r.lg != null ? logo(r.lg, 24) : r.ic != null ? icon(r.ic, 24) : '<span class="ic s24"></span>'}<span>${esc(r.label)}</span><span class="k">${esc(r.kind)}</span></a>`).join('') +
      (inp.value ? `<a href="#/search/${enc(inp.value)}"><span class="ic s24"></span><span class="muted">${T('Tous les résultats…', 'All results…')}</span></a>` : '')
  }
  inp.addEventListener('input', draw)
  inp.addEventListener('focus', () => { if (inp.value) draw() })
  inp.addEventListener('keydown', e => {
    const links = [...box.querySelectorAll('a')]
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length
      links.forEach((a, i) => a.classList.toggle('sel', i === sel))
    } else if (e.key === 'Enter') {
      location.hash = sel >= 0 ? links[sel].getAttribute('href') : '#/search/' + enc(inp.value)
      box.hidden = true; inp.blur()
    } else if (e.key === 'Escape') { box.hidden = true }
  })
  document.addEventListener('click', e => { if (!e.target.closest('.search')) box.hidden = true })
  box.addEventListener('click', () => { box.hidden = true })
}

// ---------------------------------------------------------------- nav, tooltips, tag cycling, router
function nav () {
  const groups = {}
  W.docs.forEach(d => { (groups[d.group] = groups[d.group] || []).push(d) })
  Object.values(groups).forEach(l => l.sort((a, b) => (a.order || 50) - (b.order || 50)))
  const docLinks = g => (groups[g] || []).map(d => `<a href="#/doc/${enc(d.slug)}">${esc(d.title)}</a>`).join('')
  if (PUB) {
    $('#nav').innerHTML = `<a href="#/">${T('Accueil', 'Home')}</a>
    <h4>${T('Le jeu', 'The game')}</h4><a href="#/planets">${T('Planètes', 'Planets')}</a>${W.planets.filter(p => p.body.wrap).map(p => `<a href="#/planet/${enc(p.id)}" style="padding-left:18px">${icon(picon(p), 20)}${esc(p.name)}</a>`).join('')}
    ${docLinks('Orrery')}
    <h4>Modpack</h4>${docLinks('Modpack')}<a href="#/mods">Mods</a><a href="#/retouches">${T('Retouches du pack', 'Pack changes')}</a><a href="#/endgame">${T('Grand planétaire', 'Grand Orrery')}</a>
    <a href="#/interactions">Interactions</a><a href="#/quests">Questbook</a>
    <h4>${T('Liens', 'Links')}</h4><a href="https://www.curseforge.com/projects/1863434" target="_blank" rel="noopener">${T('Orrery sur CurseForge', 'Orrery on CurseForge')}</a>
    <a href="https://github.com/Dr1mS/Orrery-issues/issues" target="_blank" rel="noopener">${T('Signaler un bug', 'Report a bug')}</a>`
    return
  }
  $('#nav').innerHTML = `<a href="#/">Accueil</a>
    <h4>Le jeu</h4><a href="#/planets">Planètes</a>${W.planets.filter(p => !p.lab && p.body.wrap).map(p => `<a href="#/planet/${enc(p.id)}" style="padding-left:18px">${icon(picon(p), 20)}${esc(p.name)}</a>`).join('')}
    ${docLinks('Orrery')}
    <h4>Modpack</h4><a href="#/mods">Mods</a><a href="#/retouches">Retouches du pack</a><a href="#/endgame">Grand planétaire</a>
    <a href="#/interactions">Interactions</a><a href="#/quests">Questbook</a>${docLinks('Modpack')}
    <h4>Audits</h4>${docLinks('Audits')}${docLinks('Compatibilité')}
    <h4>Projet</h4>${docLinks('Projet')}`
}
function markNav () {
  const h = location.hash || '#/'
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === h))
}

let tip = null
function setupTips () {
  tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip)
  document.addEventListener('mouseover', e => {
    const a = e.target.closest('[data-item]')
    if (!a) { tip.hidden = true; return }
    const id = a.dataset.item
    const [name, mid] = itemInfo(id)
    const sl = a.closest('[data-tag]')
    tip.innerHTML = `<div class="tn">${esc(name)}</div><div class="ti">${esc(id)}</div>${sl ? `<div class="ti">#${esc(sl.dataset.tag)}</div>` : ''}<div class="tm">${esc(modName(mid))}</div>`
    tip.hidden = false
  })
  document.addEventListener('mousemove', e => { if (!tip.hidden) { tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px' } })
}
let tick = 0
setInterval(() => {
  tick++
  document.querySelectorAll('[data-cycle]').forEach(s => {
    const c = JSON.parse(s.dataset.cycle)
    const id = c[tick % c.length]
    const a = s.querySelector('a')
    if (!a) return
    a.href = '#/item/' + enc(id); a.dataset.item = id
    a.innerHTML = icon(itemInfo(id)[2], 32)
  })
}, 1200)

function route () {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent)
  const [p0, p1, p2] = parts
  let html
  if (!p0) html = pages.home()
  else if (p0 === 'planets') html = pages.planets()
  else if (p0 === 'planet') html = pages.planet(parts.slice(1).join('/'))
  else if (p0 === 'mods') html = pages.mods()
  else if (p0 === 'mod') html = pages.mod(p1)
  else if (p0 === 'item') html = pages.item(parts.slice(1).join('/'))
  else if (p0 === 'retouches') html = p1 ? pages.retouchesList(p1) : pages.retouches()
  else if (p0 === 'endgame') html = pages.endgame()
  else if (p0 === 'interactions') html = pages.interactions()
  else if (p0 === 'quests') html = pages.quests(p1, p2)
  else if (p0 === 'doc') html = pages.doc(p1, p2)
  else if (p0 === 'search') html = pages.search(parts.slice(1).join('/'))
  else if (p0 === 'credits') html = page(T('Crédits', 'Credits'), '', `<h1>${T('Crédits', 'Credits')}</h1>` + credits())
  else html = notFound()
  $('#main').innerHTML = html
  if (p0 !== 'doc' && !(p0 === 'quests' && p2)) window.scrollTo(0, 0)
  markNav()
}
// ---- language switch (players' edition): swaps the French or English text into the data, then redraws
const EN = { items: {}, types: null }
function applyLang (l) {
  LANG = l; QLANG = l
  try { localStorage.setItem('wiki.lang', l) } catch (e) {}
  const fr = l === 'fr'
  for (const id in (W.itemsFr || {})) {
    if (!(id in EN.items)) EN.items[id] = W.items[id][0]
    W.items[id][0] = fr ? W.itemsFr[id] : EN.items[id]
  }
  if (W.typeNamesFr) { EN.types = EN.types || W.typeNames; W.typeNames = fr ? W.typeNamesFr : EN.types }
  W.planets.forEach(p => {
    p._en = p._en || { name: p.name, blurb: p.blurb, key: p.key, keyNote: p.keyNote, notes: p.notes }
    Object.assign(p, fr && p.fr ? { ...p._en, ...Object.fromEntries(Object.entries(p.fr).filter(([, v]) => v)) } : p._en)
    p.ores.forEach(o => { o._en = o._en || o.label; o.label = fr && o.labelFr ? o.labelFr : o._en })
  })
  W.docs.forEach(d => {
    d._en = d._en || { title: d.title, html: d.html, toc: d.toc }
    Object.assign(d, fr && d.fr ? d.fr : d._en)
  })
  W.modNames.c = fr ? 'Tags communs' : 'Common tags'
  document.documentElement.lang = l
  $('#q').placeholder = T('Chercher un item, un mod, une planète, une page…', 'Search an item, a mod, a planet, a page…')
  $('.tag-private').innerHTML = ['en', 'fr'].map(k => `<a href="javascript:setLang('${k}')" class="${k === l ? 'on' : ''}">${k.toUpperCase()}</a>`).join(' · ')
  SEARCH = null
}
window.setLang = l => { applyLang(l); nav(); route() }
if (PUB) applyLang(LANG)
nav(); setupSearch(); setupTips()
window.addEventListener('hashchange', route)
route()
