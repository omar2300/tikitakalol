import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { projects, gameURL, github } from './projects.mjs';

const checkout = fileURLToPath(new URL('../',import.meta.url));
const dist = existsSync(path.join(checkout,'media')) ? checkout : path.join(checkout,'dist');
const origin = (process.env.PORTFOLIO_URL || 'https://omar-alhassan-games.omaralhassan90-d2a.workers.dev').replace(/\/$/,'');
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const homeTitle = 'Omar Alhassan — Games & interactive work';
const homeIntro = 'Game developer in Copenhagen. A collection of playable games, movement prototypes, and experiments in how things feel.';
const imageExists = filename => existsSync(path.join(dist, 'media', filename));
const locationFor = p => 'projects/' + p.slug + '/';
const section = (name, body) => '<section class="story-section"><h2>' + name + '</h2><p>' + body + '</p></section>';

function frame({title, description, prefix, route, active, body, shareImage='arcade.jpg'}) {
  const nav = (label, href, key) => '<a href="'+href+'"'+(key===active?' aria-current="page"':'')+'>'+label+'</a>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta name="theme-color" content="#111210">
<link rel="canonical" href="${origin}/${route}"><meta property="og:type" content="website"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:image" content="${origin}/media/${shareImage}"><meta property="og:url" content="${origin}/${route}">
<link rel="icon" href="${prefix}favicon.ico"><link rel="preload" href="${prefix}fonts/headline.ttf" as="font" type="font/ttf" crossorigin><link rel="stylesheet" href="${prefix}style.css">
<script type="module" src="${prefix}ui.js"></script></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="mast"><div class="wrap mast-inner"><a class="identity" href="${prefix}" aria-label="Omar Alhassan home"><span class="mark" aria-hidden="true">oa<span>.</span></span><span class="identity-name">Omar Alhassan</span></a>
<nav aria-label="Main">${nav('Projects',prefix+'#projects','projects')}${nav('Play',prefix+'?view=play#projects','play')}${nav('About',prefix+'about/','about')}</nav>
<a class="git-link" href="${github}">GitHub</a></div></header>
<main id="main">${body}</main>
<footer><div class="wrap foot"><a class="identity" href="${prefix}"><span class="mark" aria-hidden="true">oa<span>.</span></span> Omar Alhassan</a><div><a href="${prefix}about/">About</a><a href="${github}">GitHub</a><a href="${prefix}credits/">Credits</a></div></div></footer>
</body></html>`;
}

function artwork(p, prefix, mode='cover') {
  const media=prefix+'media/';
  const external=p.cover.startsWith('https://');
  const has=external||imageExists(p.cover);
  const img = has ? `<img class="poster-img" src="${external?p.cover:media+p.cover}" alt="${escape(p.alt)}" ${mode==='hero'?'fetchpriority="high"':'loading="lazy"'} decoding="async">` : '';
  const beetle = p.art==='scarab' ? `<img class="beetle" src="${media}scarab-beetle.webp" alt="" decoding="async">` : '';
  const typeTreatment = !has ? `<span aria-hidden="true" class="type-cover">${escape(p.title)}</span>` : '';
  return `<div class="poster poster-${p.art} ${has?'':'type-only'}" style="--project:${p.color};view-transition-name:poster-${p.slug}">${img}${beetle}${typeTreatment}</div>`;
}

function card(p) {
  const play=p.action ? `<a class="quick-play" href="${p.action[1]}" aria-label="${escape(p.action[0]+' — '+p.title)}"><span aria-hidden="true">${p.slug==='scarab'?'↓':'▶'}</span> ${p.slug==='scarab'?'Download':'Play'}</a>`:'';
  return `<article class="card" data-category="${p.category}" data-playable="${!!p.action}">
  <div class="card-image"><a href="${locationFor(p)}" aria-label="Explore ${escape(p.title)}">${artwork(p,'')}</a>${play}</div>
  <div class="card-copy"><div class="card-format">${escape(p.format)}</div><h3><a href="${locationFor(p)}">${escape(p.title)}</a></h3><p>${escape(p.summary)}</p></div></article>`;
}

function write(route, html) {
  const folder=path.join(dist,route);
  mkdirSync(folder,{recursive:true});
  writeFileSync(path.join(folder,'index.html'),html);
}
const buttons=[['All projects','All'],['Games','Games'],['Experiments','Experiments'],['Playable','play']].map(([label,val])=>`<button type="button" class="filter" data-filter="${val}" aria-pressed="${val==='All'}">${label}</button>`).join('');
const panels = projects.map(card).join('');
const filmProjects=projects.filter(p=>imageExists(p.slug+'.mp4'));
const filmPoster=(p,prefix)=>prefix+'media/'+(imageExists(p.slug+'-still.webp')?p.slug+'-still.webp':p.cover);
const reelLink=filmProjects.length?`<a class="reel-link" data-open-reel href="${locationFor(filmProjects[0])}#gameplay"><span aria-hidden="true">▶</span> Watch gameplay</a>`:'';
const reel=filmProjects.length?`<dialog class="reel-dialog" aria-labelledby="reel-title"><header><h2 id="reel-title">Gameplay highlights</h2><button class="reel-close" type="button" aria-label="Close highlights">×</button></header><video playsinline controls muted preload="none" poster="${filmPoster(filmProjects[0],'')}"></video><div class="reel-track" role="group" aria-label="Choose a project clip">${filmProjects.map((p,i)=>`<button data-clip="media/${p.slug}.mp4" data-poster="${filmPoster(p,'')}" aria-pressed="${i===0}">${escape(p.title)}</button>`).join('')}</div></dialog>`:'';
const hero = `<section class="hero" aria-labelledby="name">
<div class="hero-art"><img data-scene-image="studio" src="media/arcade.jpg" alt="" fetchpriority="high"><img data-scene-image="scarab" src="media/scarab-day.webp" alt="" hidden><img data-scene-image="boss" src="media/movement-boss.webp" alt="" hidden></div>
<div class="hero-shade"></div>
<div class="wrap hero-inner"><div class="hero-text"><p class="eyebrow"><i></i> Game developer <span>/</span> Copenhagen, DK</p>
<h1 id="name">Omar<br>Alhassan<span>.</span></h1>
<p class="lead">I build games about movement, competition,<br class="wide-break"> and playing together.</p>
<div class="hero-actions"><a class="primary" href="#projects">Explore my projects</a>${reelLink}</div></div><div class="hero-scenes" role="group" aria-label="Choose cover image"><button class="scene" data-scene="studio" aria-pressed="true">Arcade</button><button class="scene" data-scene="scarab" aria-pressed="false">Scarab</button><button class="scene" data-scene="boss" aria-pressed="false">Movement FPS</button></div></div>
</section>${reel}`;
write('',frame({title: homeTitle,description: homeIntro,prefix:'./',route:'',active:'projects',body:hero+
  `<section class="archive wrap" id="projects" aria-labelledby="projects-title"><div class="archive-head"><h2 id="projects-title">Project archive<span>.</span></h2>
  <div class="filters" aria-label="Filter projects">${buttons}</div></div><p class="sr-only" aria-live="polite" id="filter-status"></p><div class="grid">${panels}</div></section>
  <aside class="bio-strip"><div class="wrap bio-inner"><div><p class="eyebrow"><i></i> About</p><h2>Behind the games<span>.</span></h2></div><div><p>I’m Omar, a developer in Copenhagen. A game jam with friends in 2019 is part of the story behind this collection.</p><a class="text-link" href="about/">More about me</a></div></div></aside>`}));

function special(p) {
  if(p.module==='realms') return `<section class="exhibit"><h2>Scarab in motion</h2><div class="trailer-shell"><div class="trailer-cover"><img src="../../media/scarab-day.webp" alt=""><img class="trailer-beetle" src="../../media/scarab-beetle.webp" alt=""><a class="trailer-play" data-scarab-video href="https://www.youtube.com/watch?v=BOE7a6gGEw4" aria-label="Watch Scarab on YouTube"><span aria-hidden="true">▶</span> Watch Scarab</a></div></div><p class="caption"><a class="text-link" href="https://www.youtube.com/watch?v=BOE7a6gGEw4">Open video on YouTube</a></p></section>`;
  if(p.module==='car'||p.module==='course') {
    const model=p.module==='car'?'feellab-car':'movement-course';
    return `<section class="exhibit"><h2>${p.module==='car'?'Inspect the test car':'Explore the course'}</h2><div class="model-frame"><canvas data-model="../../media/${model}.json" data-subject="${p.module}" data-fallback="../../media/${model}.webp" style="background:center/contain no-repeat url(../../media/${model}.webp)" aria-label="Rotatable view of the original Unity ${p.module==='car'?'car':'course'} geometry"></canvas></div><div class="exhibit-toolbar"><label for="orbit">Rotate model</label><input id="orbit" aria-label="Model rotation" type="range" min="0" max="360" value="${p.module==='car'?330:56}"></div></section>`;
  }
  if(p.module==='tiki') return `<section class="exhibit sample-board"><div><p class="eyebrow"><i></i> A sample square</p><h2>Ionia × Support</h2><p>Which champion fits both? Try a square, then launch the full game.</p></div><div class="sample-choices" role="group" aria-label="Pick a champion"><button data-answer="false">Garen</button><button data-answer="true">Karma</button><button data-answer="false">Ashe</button></div><p class="sample-feedback" role="status"></p></section>`;
  return '';
}

for(const p of projects) {
  const other=projects[(projects.indexOf(p)+1)%projects.length];
  const playable=p.action ? `<a class="primary" href="${p.action[1]}">${escape(p.action[0])}</a>`:'';
  const studio = p.slug==='movement-shooter' ? '<section class="exhibit"><h2>The boss encounter</h2><video controls playsinline loop muted preload="none" style="width:100%;max-height:510px;background:#1f232b" poster="../../media/movement-boss.webp" src="../../media/movement-boss.webm"></video><p class="caption">The 64-part boss model from the original Unity scene. Six red targets mark its weak points.</p></section>' : p.slug==='feellab' ? '<section class="exhibit"><h2>Countersteer telemetry</h2><a href="../../media/feellab-drift-evidence.webp"><img loading="lazy" src="../../media/feellab-drift-evidence.webp" alt="The original countersteer evidence chart from FeelLab"></a></section>' : '';
  const clip = imageExists(p.slug+'.mp4') ? `<section class="exhibit" id="gameplay"><h2>Gameplay highlights</h2><video controls muted playsinline preload="none" poster="${filmPoster(p,'../../')}" src="../../media/${p.slug}.mp4" aria-label="${escape(p.title)} gameplay highlight"></video></section>`:'';
  const story=`<article class="detail" style="--project:${p.color}"><div class="wrap"><a class="back" href="../../#projects">All projects</a><header class="detail-head"><div><p class="eyebrow"><i></i> ${escape(p.category)} <span>/</span> ${escape(p.format)}</p><h1>${escape(p.title)}<span>.</span></h1><p>${escape(p.summary)}</p></div>${playable}</header><div class="detail-art">${artwork(p,'../../','hero')}</div>
  <div class="story-grid"><aside class="facts"><dl><dt>Contribution</dt><dd>${escape(p.role)}</dd><dt>Built with</dt><dd>${escape(p.tools)}</dd><dt>Project</dt><dd>${escape(p.context)}</dd></dl>${p.extra?'<a class="text-link" href="'+p.extra[1]+'">'+escape(p.extra[0])+'</a>':''}</aside><div class="story"><p class="story-intro">${escape(p.intro)}</p>${section(escape(p.sections[0][0]),escape(p.sections[0][1]))}${special(p)}${studio}${clip}${section(escape(p.sections[1][0]),escape(p.sections[1][1]))}${playable}</div></div><div class="next"><span>Next project</span><a href="../../${locationFor(other)}">${escape(other.title)}</a></div></div></article>`;
  write(locationFor(p),frame({title:p.title+' — Omar Alhassan',description:p.summary,prefix:'../../',route:locationFor(p),active:'projects',body:story,shareImage:imageExists(p.cover)?p.cover:'arcade.jpg'}));
}
write('about/',frame({title:'About — Omar Alhassan',description:'Omar Alhassan, game developer in Copenhagen.',route:'about/',prefix:'../',active:'about',body:`<div class="wrap editorial"><p class="eyebrow"><i></i> About the developer</p><h1>Omar Alhassan<span>.</span></h1><p class="story-intro">I make games and interactive experiments in Copenhagen. I’m interested in the moment a small change to a control changes how a whole game feels.</p><div class="about-columns">${section('Working with a team','In 2019 my friends and I built Scarab for DM i spiludvikling. It took first place in Judge’s Choice. Our original Windows build is still available to play.')}${section('What I build','My work ranges from Unity movement and vehicle systems to Godot browser games, online multiplayer and computer vision. Here you can try the playable builds or explore how individual systems work.')}</div><div class="actions"><a class="primary" href="../#projects">Explore my projects</a><a class="text-link" href="${github}">Find me on GitHub</a></div></div>`}));
write('credits/',frame({title:'Credits — Omar Alhassan',description:'Project and photography credits.',route:'credits/',prefix:'../',active:'',body:`<div class="wrap editorial"><p class="eyebrow"><i></i> Portfolio</p><h1>Credits<span>.</span></h1><div class="credit-list">
<p><b>Arcade photography</b><a href="https://unsplash.com/photos/m3hn2Kn5Bns">Carl Raw on Unsplash</a></p>
<p><b>Scarab</b><a href="https://venelyx.itch.io/scarab">The 2019 Scarab jam team</a></p><p><b>Sonic Lost Runners</b>Code by Omar Alhassan. Sonic characters and assets belong to Sega.</p><p><b>TikiTakaLoL and ProxiLeague</b>Fan projects. League of Legends, its characters and game artwork belong to Riot Games.</p><p><b>Unity project exhibits</b>Project visuals, model geometry and validation output from the original projects.</p><p><b>Typography</b><a href="../fonts/OFL.txt">Barlow Condensed · SIL Open Font License</a></p></div></div>`}));
writeFileSync(path.join(dist,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['','about/',...projects.map(locationFor)].map(s=>'<url><loc>'+origin+'/'+s+'</loc></url>').join('')+'</urlset>');
