// The match service owns the board. Serialize browser requests so an older poll can never overwrite a move.
let matchState = {status:'idle'};
let token = '';
let savedName = '';
let sequence = Promise.resolve();
let pollTimer;
let pollFailures = 0;
const handleInput = document.querySelector('#handle');
const inviteButton = document.querySelector('#invite-btn');
const inviteLink = document.querySelector('#invite-link');
function storageGet(storage,key) {try{return window[storage].getItem(key)||''}catch{return ''}}
function storageSet(storage,key,value) {try{if(value)window[storage].setItem(key,value);else window[storage].removeItem(key)}catch{}}
function setOnlineStatus(message,tone='') {
  onlineStatusElement.className='online-status '+tone;
  if(onlineStatusElement.textContent!==message) onlineStatusElement.textContent=message;
}
function updateRematchButtonState() {
  const canVote=onlineModeEnabled && onlineMatched && Boolean(matchState.outcome);
  rematchButton.hidden=!canVote;
  rematchButton.disabled=!canVote||Boolean(matchState.rematchVotes?.[onlineSymbol]);
  rematchButton.textContent=rematchButton.disabled && canVote ? 'Waiting for opponent’s vote' : 'Vote for rematch';
}
function controls() {
  const busy=onlineQueued||onlineMatched;
  document.querySelector('#online-options').hidden=!onlineModeEnabled;
  findMatchButton.disabled=!onlineModeEnabled;
  findMatchButton.textContent=onlineMatched?'Leave match':onlineQueued?'Cancel search':matchCodeInput.value.trim()?'Join private room':'Find random match';
  matchCodeInput.disabled=busy;
  handleInput.disabled=busy;
  inviteButton.hidden=busy;
  if(!busy) inviteLink.hidden=true;
  rerollBoardBtn.disabled=onlineModeEnabled;
  updateRematchButtonState();
}
async function request(path,data,auth=token) {
  const headers={Accept:'application/json'};
  if(auth) headers.Authorization='Bearer '+auth;
  if(data) headers['Content-Type']='application/json';
  const response=await fetch('./api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,cache:'no-store',signal:AbortSignal.timeout(10000)});
  const result=await response.json().catch(()=>({error:'The match service is unavailable.'}));
  if(!response.ok) {
    if(result.state) applyState(result.state);
    const error=new Error(result.error||'Match service returned '+response.status+'.');
    error.status=response.status;throw error;
  }
  return result;
}
function schedulePoll() {
  clearTimeout(pollTimer);
  if(!onlineModeEnabled||!token||(!onlineQueued&&!onlineMatched && !pollFailures))return;
  const delay=pollFailures?Math.min(12000,1200*2**Math.min(pollFailures,4)):document.hidden?6000:onlineQueued?1500:1150;
  pollTimer=setTimeout(()=>run(async()=>{if(onlineModeEnabled && token)applyState((await request('state')).state)}),delay);
}
function run(operation) {
  clearTimeout(pollTimer);
  sequence=sequence.then(async()=>{
    try {await operation();pollFailures=0;}
    catch(error) {
      if(error.status===401){token='';savedName='';storageSet('sessionStorage','tiki.active','');applyState({status:'idle'});}
      if(!error.status||error.status>=500)pollFailures++;
      setOnlineStatus(error.message||'Connection interrupted. Reconnecting…','status-warn');
    } finally {schedulePoll();}
  });
  return sequence;
}
function displayInvite(code) {
  const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',code);
  inviteLink.href=url.href;
  inviteLink.textContent='Room '+code+' · copy or share invite';
  inviteLink.hidden=false;
}
function applyState(state) {
  const prev=matchState;
  matchState=state;
  onlineQueued=state.status==='queued';
  onlineMatched=state.status==='matched';
  onlineRoomId=state.roomId||'';
  onlineSymbol=state.symbol||'';
  controls();
  if (state.status==='queued') {
    if(state.code)displayInvite(state.code);
    setOnlineStatus(state.code?'Waiting for a friend in room '+state.code+'.':'Searching for an opponent…','status-warn');
    setStatus('Waiting for a second player.','info'); return;
  }
  if (state.status!=='matched') {
    document.querySelector('.modal')?.dispatchEvent(new Event('tiki-dismiss'));
    if(prev.status==='matched'||prev.status==='queued')resetGame({reroll:true});
    setOnlineStatus(state.status==='opponent_left'?'Your opponent left. You can find another match.':onlineModeEnabled?'Ready for a match.':'Two players can share this screen.');
    return;
  }
  const changed=prev.status!=='matched'||prev.roomId!==state.roomId||prev.revision!==state.revision;
  if (!changed)return;
  if (prev.ply!==state.ply||prev.round!==state.round||prev.roomId!==state.roomId) document.querySelector('.modal')?.dispatchEvent(new Event('tiki-dismiss'));
  [lane1,lane2,lane3]=state.lanes;[reg1,reg2,reg3]=state.regions;
  board=[...state.board];claimedChampions=[...state.champions];currentPlayer=state.currentPlayer;
  opponentSelectedCell=state.opponentSelectedCell??-1;gameOver=Boolean(state.outcome);
  setOnlineStatus('You are '+state.symbol+' · '+(state.opponentHandle||'Guest opponent')+(state.ranked?' · Ranked':''),'status-ok');
  const result=state.outcome==='draw'?'Draw.':state.outcome===state.symbol?'You won.':'Your opponent won.';
  setStatus(gameOver?result:currentPlayer===state.symbol?'Your turn. Choose a square.':'Your opponent’s turn.',gameOver?'win':'info');
  if(gameOver&&prev.status==='matched'&&!prev.outcome&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if(state.outcome===state.symbol)launchEmojiConfetti();else if(state.outcome!=='draw')launchSadEmojiConfetti();
    if(document.querySelector('#standings').open)loadStandings();
  }
  renderBoard();updateRematchButtonState();
}
async function ensureIdentity() {
  const handle=handleInput.value.trim();
  if(token&&handle.toLowerCase()===savedName.toLowerCase())return;
  const key='tiki.named.'+handle.toLowerCase();
  const stored=handle?storageGet('localStorage',key):'';
  if(stored) {
    const restored=await request('state',null,stored);
    token=stored;savedName=restored.state.handle||'';applyState(restored.state);
  } else {
    const player=await request('session',{handle},'');
    token=player.token;savedName=player.state.handle||'';applyState(player.state);
    if(savedName) storageSet('localStorage',key,token);
  }
  storageSet('localStorage','tiki.name',savedName);
  storageSet('sessionStorage','tiki.active',token);
}
function join(code) {
  return run(async()=>{
    if(!onlineModeEnabled)return;
    await ensureIdentity();
    if(onlineQueued||onlineMatched)return;
    applyState((await request('action',code?{type:'join_code',code}:{type:'join_random'})).state);
    if(code&&onlineQueued)displayInvite(code);
  });
}
function sendOnlineMessage(payload) {
  if(!onlineModeEnabled||!onlineRoomId)return;
  const {type,cellIndex,champion}=payload;
  const packet={type,roomId:onlineRoomId};
  if(type!=='leave')packet.round=matchState.round;
  if(['move','turn_pass','opponent_selecting'].includes(type))packet.ply=matchState.ply;
  if(cellIndex!=null)packet.cellIndex=cellIndex;
  if(champion!=null)packet.champion=champion;
  return run(async()=>{if(onlineRoomId===packet.roomId)applyState((await request('action',packet)).state)});
}
async function loadStandings() {
  const scores=document.querySelector('#scores');
  try {
    const {players}=await request('leaderboard',null,'');
    if(!players.length){scores.textContent='No ranked games have finished yet.';return;}
    const table=document.createElement('table');
    const hdr=table.createTHead().insertRow();
    for (const label of ['Player','W','D','L']) {const cell=document.createElement('th');cell.scope='col';cell.textContent=label;hdr.append(cell)}
    const body=table.createTBody();
    for(const entry of players){const row=body.insertRow();for(const key of ['handle','wins','draws','losses'])row.insertCell().textContent=entry[key];}
    scores.replaceChildren(table);
  }catch{scores.textContent='Standings are unavailable. Try refreshing.';}
}
function startOnlineControls() {
  const code=new URLSearchParams(location.search).get('room')?.slice(0,32)||'';
  token=storageGet('sessionStorage','tiki.active');
  savedName=handleInput.value=storageGet('localStorage','tiki.name');
  matchCodeInput.value=code;
  onlineModeEnabled=onlineModeToggle.checked=Boolean(code||token);
  onlineModeToggle.disabled=false;controls();
  if(token)run(async()=>{const {state}=await request('state');savedName=handleInput.value=state.handle||'';applyState(state)});
  else if(code)setOnlineStatus('Room '+code+' is ready. Choose Join private room.');
  onlineModeToggle.addEventListener('change',()=>{
    const enabled=onlineModeToggle.checked;
    if(!enabled) {
      run(async()=>{
        if(onlineRoomId)await request('action',{type:'leave',roomId:onlineRoomId});
        onlineModeEnabled=false;storageSet('sessionStorage','tiki.active','');applyState({status:'idle'});resetGame({reroll:true});
      }).then(()=>{onlineModeToggle.checked=onlineModeEnabled});
    }else{onlineModeEnabled=true;setOnlineStatus('Ready for a match.');controls();}
  });
  matchCodeInput.addEventListener('input',controls);
  findMatchButton.addEventListener('click',()=>onlineQueued||onlineMatched?sendOnlineMessage({type:'leave'}):join(matchCodeInput.value.trim()));
  inviteButton.addEventListener('click',()=>{const code=matchCodeInput.value.trim()||crypto.randomUUID().slice(0,8).toUpperCase();matchCodeInput.value=code;join(code);});
  inviteLink.addEventListener('click',async e=>{e.preventDefault();try{await navigator.clipboard.writeText(inviteLink.href);inviteLink.textContent='Invite link copied';}catch{inviteLink.textContent=inviteLink.href;}});
  rematchButton.addEventListener('click',()=>sendOnlineMessage({type:'rematch_request'}));
  document.querySelector('#standings').addEventListener('toggle',e=>{if(e.currentTarget.open)loadStandings()});
  document.querySelector('#refresh-scores').addEventListener('click',loadStandings);
  document.addEventListener('visibilitychange',schedulePoll);
}
