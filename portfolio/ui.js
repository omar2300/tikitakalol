const filterButtons = [...document.querySelectorAll('[data-filter]')];
const cards = [...document.querySelectorAll('.card')];
function applyFilter(selected) {
  if (!filterButtons.length) return;
  const valid = filterButtons.some(button => button.dataset.filter === selected);
  const value = valid ? selected : 'All';
  for (const button of filterButtons) button.setAttribute('aria-pressed', String(button.dataset.filter === value));
  for (const card of cards) card.hidden = value !== 'All' && card.dataset.category !== value && !(value === 'play' && card.dataset.playable === 'true');
  document.querySelector('#filter-status').textContent = cards.filter(card => !card.hidden).length + ' projects shown.';
}
function setView(value) {
  const url = new URL(location.href);
  if (value === 'All') url.searchParams.delete('view'); else url.searchParams.set('view', value);
  url.hash = 'projects';
  history.pushState(null, '', url);
  applyFilter(value);
}
for (const button of filterButtons) button.addEventListener('click', () => setView(button.dataset.filter));
if (cards.length) {
  const restore = () => applyFilter(new URL(location.href).searchParams.get('view'));
  window.addEventListener('popstate', restore);
  restore();
}
const sceneButtons = [...document.querySelectorAll('[data-scene]')];
function chooseScene(key) {
  for (const button of sceneButtons) button.setAttribute('aria-pressed', String(button.dataset.scene === key));
  for (const photo of document.querySelectorAll('[data-scene-image]')) photo.hidden = photo.dataset.sceneImage !== key;
}
for (const button of sceneButtons) button.addEventListener('click', () => chooseScene(button.dataset.scene));
const trailer=document.querySelector('[data-scarab-video]');
if(trailer)trailer.addEventListener('click',e=>{
  e.preventDefault();
  const frame=document.createElement('iframe');
  frame.title='Scarab game video';
  frame.src='https://www.youtube-nocookie.com/embed/BOE7a6gGEw4?autoplay=1&rel=0';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  trailer.closest('.trailer-shell').replaceChildren(frame);
  frame.focus();
});
for (const button of document.querySelectorAll('[data-answer]')) button.addEventListener('click', () => {
  for (const choice of document.querySelectorAll('[data-answer]')) choice.setAttribute('aria-pressed', String(choice === button));
  document.querySelector('.sample-feedback').textContent = button.dataset.answer === 'true' ? 'Square claimed. Karma is an Ionian support.' : button.textContent + ' misses this square. Try another champion.';
});
const canvas = document.querySelector('canvas[data-model]');
const reel=document.querySelector('.reel-dialog');
if(reel && typeof reel.showModal==='function'){
  const player=reel.querySelector('video');
  const tracks=[...reel.querySelectorAll('[data-clip]')];
  let selected=0;
  function playTrack(index){
    selected=index;
    tracks.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===index)));
    const track=tracks[index];
    player.setAttribute('aria-label',track.textContent+' gameplay highlight');
    player.poster=track.dataset.poster;
    player.src=track.dataset.clip;
    player.play().catch(()=>{});
  }
  document.querySelector('[data-open-reel]').addEventListener('click',e=>{e.preventDefault();reel.showModal();playTrack(0)});
  tracks.forEach((t,i)=>t.addEventListener('click',()=>playTrack(i)));
  player.addEventListener('ended',()=>{if(selected+1<tracks.length)playTrack(selected+1)});
  reel.querySelector('.reel-close').addEventListener('click',()=>reel.close());
  reel.addEventListener('close',()=>{player.pause();player.removeAttribute('src');player.load()});
  reel.addEventListener('click',e=>{if(e.target===reel){const box=reel.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)reel.close();}});
}
if (canvas) import('./model.js').then(module => module.mountModel(canvas)).catch(() => {
  const fallback = document.createElement('img');
  fallback.alt = canvas.getAttribute('aria-label');
  fallback.src = canvas.dataset.fallback;
  canvas.replaceWith(fallback);
  document.querySelector('#orbit').disabled = true;
});
