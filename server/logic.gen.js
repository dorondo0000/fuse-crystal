// 자동 생성 파일 — node build.mjs (원본: ../index.html LOGIC 블록)

// ===== 게임 로직: 순수·결정적 (DOM·Math.random·Date 안 씀). 같은 시드 + 같은 (tick, 플레이어, 액션) 입력 → 같은 결과 =====
const CFG={W:8,H:10,COLORS:5,
  T_SWAP:8,T_CRYST:14,T_IGNITE:20,T_HOP:10,T_POP:18,T_FALL_ROW:3,T_FALL_MIN:14,T_RECOVER:24,T_LAND_MIN:16,
  T_CLR:10,T_START:120,T_WARN:150,ATK_DIV:3,ATK_CAP:48,MULT_CAP:32,G_LIMIT:14,
  LAND_CAP:7,CHAIN_BONUS:.15,T_RECOVER0:12,           // 한 번에 떨어지는 방해 상한(원콤 방지), 연쇄 덩어리당 보너스, 공격 0 점화의 짧은 경직
  SD_START:5520,SD_EVERY:480,SD_RAMP:1200,SD_ATK:.25,  // 서든데스: 1:30부터 8초마다 양쪽에 방해 2개(20초마다 +1), 공격력 ×1.25에서 20초마다 +0.25
  T_SCORE:7200,DRIP_START:900,DRIP_EVERY:900,DRIP_RAMP:2400};// 스코어 어택: 2분, 15초부터 15초마다 방해 2개(+40초마다 +1) // 시간 단위: tick(1/60초). T_START: 시작 카운트다운(이전 입력 무시). G_LIMIT: 판 위 방해 조각 한도(패배)
const EMPTY=0,TILE=1,CRYS=2,LOGIC_VER=2; // LOGIC_VER: 규칙이 바뀌면 올림(순위표 서버 재검증과 맞춰야 함)

class RNG{constructor(s){this.s=(s>>>0)||1}
  next(){let t=(this.s=(this.s+0x6D2B79F5)>>>0);t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}
  int(n){return Math.floor(this.next()*n)}}

function nbrs(i){const{W,H}=CFG,r=(i/W)|0,c=i%W,o=[];if(r>0)o.push(i-W);if(c<W-1)o.push(i+1);if(r<H-1)o.push(i+W);if(c>0)o.push(i-1);return o}
const isAdj=(a,b)=>nbrs(a).includes(b);
const multOf=n=>n<3?1:Math.min(CFG.MULT_CAP,2**Math.floor((n-3)/3));
const chainBonus=blobs=>1+CFG.CHAIN_BONUS*(blobs-1);
// 스코어 모드 점수용 연쇄 배율: 엮인 덩어리 수에 따라 가파르게(2→×1.75, 3→×3, 4→×4.75, 5→×7, 6→×9.75). 대전 공격력엔 안 씀
const scoreChain=blobs=>1+.5*(blobs-1)+.25*(blobs-1)**2;
const attackOf=(cells,mult,blobs=1)=>Math.min(CFG.ATK_CAP,Math.floor(cells*mult*chainBonus(blobs)/CFG.ATK_DIV));
const LINES=(()=>{const{W,H}=CFG,L=[];for(let r=0;r<H;r++){const l=[];for(let c=0;c<W;c++)l.push(r*W+c);L.push(l)}
  for(let c=0;c<W;c++){const l=[];for(let r=0;r<H;r++)l.push(r*W+c);L.push(l)}return L})();

// 가로·세로로 같은 색 '타일' 3개 이상 (결정은 줄 길이에 안 셈 → 타일 하나가 결정 옆에 붙었다고 굳지 않음)
function findMatches(cells){const out=new Set(),col=i=>{const x=cells[i];return x.k===TILE?x.c:-1};
  for(const l of LINES){let s=0;
    for(let e=1;e<=l.length;e++){const cs=col(l[s]);if(e<l.length&&cs>=0&&col(l[e])===cs)continue;
      if(cs>=0&&e-s>=3)for(let k=s;k<e;k++)out.add(l[k]);
      s=e}}
  return out}

function listMoves(cells){const{W,H}=CFG,out=[];
  for(let i=0;i<W*H;i++){if(cells[i].k!==TILE)continue;const c=i%W,r=(i/W)|0;
    for(const j of[c<W-1?i+1:-1,r<H-1?i+W:-1]){if(j<0||cells[j].k!==TILE||cells[j].c===cells[i].c)continue;
      let t=cells[i];cells[i]=cells[j];cells[j]=t;const m=findMatches(cells);t=cells[i];cells[i]=cells[j];cells[j]=t;
      if(m.size)out.push({a:i,b:j,m})}}
  return out}

// 매치가 생기는 스왑이 하나라도 있는지(찾으면 바로 끝냄 — listMoves().length>0 과 같은 결과, 훨씬 빠름)
function hasMove(cells){const{W,H}=CFG;for(let i=0;i<W*H;i++){if(cells[i].k!==TILE)continue;const c=i%W,r=(i/W)|0;
    for(const j of[c<W-1?i+1:-1,r<H-1?i+W:-1]){if(j<0||cells[j].k!==TILE||cells[j].c===cells[i].c)continue;
      let t=cells[i];cells[i]=cells[j];cells[j]=t;const ok=findMatches(cells).size>0;t=cells[i];cells[i]=cells[j];cells[j]=t;if(ok)return true}}
  return false}

// 덩어리 = 같은 색 결정의 연결 성분 (저장하지 않고 매번 유도 → 낙하·분리·병합이 자동 처리됨)
function computeBlobs(cells){const N=cells.length,id=new Int16Array(N).fill(-1),blobs=[];
  for(let i=0;i<N;i++){if(cells[i].k!==CRYS||id[i]>=0)continue;
    const b={id:blobs.length,color:cells[i].c,cells:[],adj:new Set(),garb:0};id[i]=b.id;const st=[i];
    while(st.length){const j=st.pop();b.cells.push(j);if(cells[j].g)b.garb++;for(const n of nbrs(j))if(id[n]<0&&cells[n].k===CRYS&&cells[n].c===b.color){id[n]=b.id;st.push(n)}}
    b.size=b.cells.length;b.mult=multOf(b.size);blobs.push(b)}
  for(const b of blobs)for(const j of b.cells)for(const n of nbrs(j))if(cells[n].k===CRYS&&id[n]!==b.id)b.adj.add(id[n]); // 도화선(다른 색 결정 접촉)
  return{id,blobs}}

// 점화한 덩어리에서 도화선 그래프 BFS → 각 덩어리의 hop(연쇄 순서), 총 칸수, 공유 최고 배율, 공격량
function chainFrom(info,start){const hop=new Map([[start,0]]),q=[start];
  while(q.length){const b=q.shift();for(const a of info.blobs[b].adj)if(!hop.has(a)){hop.set(a,hop.get(b)+1);q.push(a)}}
  let cells=0,maxMult=1,maxHop=0,garb=0;for(const[b,h]of hop){const B=info.blobs[b];cells+=B.size;garb+=B.garb;maxMult=Math.max(maxMult,B.mult);maxHop=Math.max(maxHop,h)}
  return{hop,cells,garb,maxMult,maxHop,attack:attackOf(cells,maxMult,hop.size),sChain:scoreChain(hop.size),score:Math.round(cells*maxMult*scoreChain(hop.size)*10),start:info.blobs[start].cells[0]}}
function allChains(info){const seen=new Set(),out=[];for(const b of info.blobs){if(seen.has(b.id))continue;const ch=chainFrom(info,b.id);for(const k of ch.hop.keys())seen.add(k);out.push(ch)}return out}

// 보드 상태 머신: IDLE → SWAP → (CRYST | SWAPBACK | IDLE[1칸 덩어리 자유 이동]) → IDLE
//                 IDLE → BURN(점화·연쇄) → FALL(타일 낙하·리필) → [CLEAR(자동 매치 폭발) → FALL]* → RECOVER(경직, 공격 송신) → IDLE
//                 IDLE + 예고 만료 → LAND(방해 조각 낙하) → [CLEAR → FALL]* → IDLE      / 방해 조각 G_LIMIT개 → DEAD
class Board{
  constructor(seed,pid){this.pid=pid;this.rng=new RNG(seed);this.grng=new RNG(seed^0x5bd1e995);
    this.state='IDLE';this.t=0;this.dur=0;this.incoming=[];this.outbox=0;this.held=null;this.buf=null;this.events=[];
    this.ver=0;this.dead=false;this.swapA=-1;this.swapB=-1;this.free=false;this.burn=null;this.crystSet=null;this.after='IDLE';this.noMoves=false;
    this.stats={sent:0,offset:0,best:0,chains:0,score:0};this.cells=[];
    for(let i=0;i<CFG.W*CFG.H;i++){let x;do{x=this.newTile()}while(this.badInit(i,x.c));this.cells.push(x)}
    this.checkStuck()}
  newTile(){return{k:TILE,c:this.rng.int(CFG.COLORS),dy:0,g:0}}
  badInit(i,col){const{W}=CFG,c=i%W,r=(i/W)|0,C=this.cells;return(c>=2&&C[i-1].c===col&&C[i-2].c===col)||(r>=2&&C[i-W].c===col&&C[i-2*W].c===col)}
  info(){if(this._iv!==this.ver){this._info=computeBlobs(this.cells);this._iv=this.ver}return this._info}
  movable(i){const x=this.cells[i];if(!x)return false;if(x.k===TILE)return true;if(x.k!==CRYS)return false;const f=this.info();return f.blobs[f.id[i]].size===1}
  garbageCount(){let n=0;for(const x of this.cells)if(x.g)n++;return n}
  set(s,d){this.state=s;this.t=0;this.dur=d}
  canAct(){return this.state==='IDLE'&&!this.dead}
  swapCells(a,b){const t=this.cells[a];this.cells[a]=this.cells[b];this.cells[b]=t;this.ver++}
  trySwap(a,b){if(!this.canAct()||a===b||!isAdj(a,b)||!this.movable(a)||!this.movable(b))return false;
    const A=this.cells[a],B=this.cells[b];if(A.k===B.k&&A.c===B.c)return false;
    this.free=A.k===CRYS||B.k===CRYS; // 1칸 덩어리가 끼면 매치 없이도 이동 허용
    this.swapCells(a,b);this.swapA=a;this.swapB=b;this.set('SWAP',CFG.T_SWAP);return true}
  tryIgnite(i){if(!this.canAct()||!this.cells[i]||this.cells[i].k!==CRYS)return false;
    const info=this.info(),ch=chainFrom(info,info.id[i]);this.burn=new Map();
    for(const[b,h]of ch.hop)for(const ci of info.blobs[b].cells)this.burn.set(ci,CFG.T_IGNITE+h*CFG.T_HOP);
    this.held=ch;this.stats.chains++;this.stats.best=Math.max(this.stats.best,ch.attack);
    this.events.push({type:'ignite',i,ch});this.set('BURN',CFG.T_IGNITE+ch.maxHop*CFG.T_HOP+CFG.T_POP);return true}
  crystallize(m,after){for(const i of m)this.cells[i].k=CRYS;this.ver++;this.crystSet=m;this.after=after;
    this.events.push({type:'cryst',n:m.size,cells:[...m]});this.set('CRYST',CFG.T_CRYST)}
  clearDy(){for(const x of this.cells)x.dy=0}
  // 결정은 제자리 고정. 타일만 결정 사이 빈 자리로 떨어지고 위에서 새 타일이 채워진다(덩어리가 찢어지지 않음)
  gravity(){const{W,H}=CFG;let maxDrop=0;
    for(let c=0;c<W;c++){const tiles=[];for(let r=H-1;r>=0;r--){const x=this.cells[r*W+c];if(x.k===TILE)tiles.push([x,r])}
      let ti=0,k=0;
      for(let r=H-1;r>=0;r--){const i=r*W+c;if(this.cells[i].k===CRYS)continue;
        if(ti<tiles.length){const[x,or]=tiles[ti++];x.dy=r-or;this.cells[i]=x}else{const n=this.newTile();n.dy=r+1+k++;this.cells[i]=n}
        maxDrop=Math.max(maxDrop,this.cells[i].dy)}}
    this.ver++;this.set('FALL',Math.max(CFG.T_FALL_MIN,maxDrop*CFG.T_FALL_ROW))}
  // 리필·방해 낙하로 저절로 생긴 매치는 굳히지 않고 터뜨린다(공격 없음)
  autoClear(m){this.burn=new Map();for(const i of m)this.burn.set(i,2);this.events.push({type:'autoclear',n:m.size});this.set('CLEAR',2+CFG.T_CLR)}
  settle(){const m=findMatches(this.cells);if(m.size)this.autoClear(m);else if(this.held)this.recover();else this.toIdle()}
  recover(){const ch=this.held;this.held=null;if(ch){this.outbox+=ch.attack;this.stats.score+=ch.score;this.events.push({type:'chainEnd',ch})}this.set('RECOVER',ch&&ch.attack>0?CFG.T_RECOVER:CFG.T_RECOVER0)}
  toIdle(){this.clearDy();this.swapA=this.swapB=-1;this.set('IDLE',0);this.checkStuck()}
  lose(){this.dead=true;this.state='DEAD';this.events.push({type:'lose'})}
  checkStuck(){if(hasMove(this.cells)){this.noMoves=false;return}this.noMoves=true;
    if(this.cells.some(x=>x.k===CRYS))return; // 결정이 있으면 점화·1칸 이동으로 풀어야 함
    for(let k=0;k<40;k++){for(const x of this.cells)if(x.k===TILE)x.c=this.rng.int(CFG.COLORS);
      if(findMatches(this.cells).size===0&&hasMove(this.cells)){this.noMoves=false;this.ver++;this.events.push({type:'shuffle'});return}}
    this.lose()}
  // 방해 = 색깔 있는 1칸 결정 덩어리. 열마다 맨 위 타일 자리에 떨어진다
  land(n){const{W,H}=CFG,tiles=this.cells.filter(x=>x.k===TILE).length,put=Math.min(n,tiles);let order=[],placed=0,maxR=0;const landed=[];
    while(placed<put){if(!order.length){order=[...Array(W).keys()];for(let k=W-1;k>0;k--){const j=this.grng.int(k+1);[order[k],order[j]]=[order[j],order[k]]}}
      const c=order.pop();let r=0;while(r<H&&this.cells[r*W+c].k!==TILE)r++;
      if(r<H){this.cells[r*W+c]={k:CRYS,c:this.grng.int(CFG.COLORS),dy:r+1,g:1};placed++;landed.push(r*W+c);maxR=Math.max(maxR,r)}}
    this.ver++;this.events.push({type:'land',n:put,cells:landed});
    if(put<n||this.garbageCount()>=CFG.G_LIMIT){this.lose();return}
    this.set('LAND',Math.max(CFG.T_LAND_MIN,(maxR+1)*2+6))}
  step(){if(this.dead||this.state==='IDLE')return;const T=++this.t;
    switch(this.state){
      case'SWAP':if(T>=this.dur){const m=findMatches(this.cells);
        if(m.size)this.crystallize(m,'IDLE');else if(this.free)this.toIdle();
        else{this.swapCells(this.swapA,this.swapB);this.set('SWAPBACK',CFG.T_SWAP);this.events.push({type:'bad'})}}break;
      case'CRYST':if(T>=this.dur){this.crystSet=null;this.toIdle()}break;
      case'BURN':case'CLEAR':for(const[ci,t]of this.burn)if(t===T)this.events.push({type:'pop',i:ci,c:this.cells[ci].c,hop:Math.round((t-CFG.T_IGNITE)/CFG.T_HOP)});
        if(T>=this.dur){for(const ci of this.burn.keys())this.cells[ci]={k:EMPTY,c:-1,dy:0,g:0};this.burn=null;this.gravity()}break;
      case'FALL':case'LAND':if(T>=this.dur){this.clearDy();this.settle()}break;
      default:if(T>=this.dur)this.toIdle(); // SWAPBACK, RECOVER
    }}
}

// 매치 = 두 보드 + tick 단위 입력 큐. P2P는 이 큐에 (tick+지연)으로 상대 입력을 넣는 락스텝으로 붙이면 됨.
class Match{
  // opts: {sd:true} 대전(서든데스) / {score:true} 스코어 어택(1인, 2분, 공격은 상대 대신 점수) / {} 연습
  constructor(seed,opts={}){this.seed=seed;this.opts=opts;this.timeUp=false;this.tick=0;this.boards=[new Board(seed,0),new Board(seed,1)];this.queue=[];this.winner=-1}
  input(p,a,tick=this.tick){this.queue.push({tick,p,a})}
  apply(p,a){const b=this.boards[p];
    if(a.t==='garbage'){b.incoming.push({n:a.n,land:this.tick+CFG.T_WARN});return}
    if(this.tick<CFG.T_START)return;
    if(!b.canAct()){if(!b.dead&&(b.state==='SWAP'||b.state==='SWAPBACK'||b.state==='CRYST'||b.state==='LAND'))b.buf=a;return} // 짧은 연출 중 입력은 1개 버퍼
    if(a.t==='swap')b.trySwap(a.a,a.b);else if(a.t==='ignite')b.tryIgnite(a.i)}
  step(){if(this.winner>=0)return;const B=this.boards;
    for(const b of B)if(b.canAct()){let due=0;while(b.incoming.length&&b.incoming[0].land<=this.tick)due+=b.incoming.shift().n;
      if(due>0){const put=Math.min(due,CFG.LAND_CAP);if(due>put){b.incoming.push({n:due-put,land:this.tick+CFG.T_WARN});b.incoming.sort((x,y)=>x.land-y.land)}b.land(put)}}
    for(const b of B)if(b.canAct()&&b.buf){const a=b.buf;b.buf=null;this.apply(b.pid,a)}
    const now=this.queue.filter(q=>q.tick<=this.tick);if(now.length){this.queue=this.queue.filter(q=>q.tick>this.tick);now.sort((x,y)=>x.tick-y.tick||x.p-y.p);for(const q of now)this.apply(q.p,q.a)}
    for(const b of B)b.step();
    const am=this.sdMult();
    for(let p=0;p<2;p++){const b=B[p],o=B[1-p];if(b.outbox<=0)continue;let n=Math.round(b.outbox*am);b.outbox=0;let off=0;
      while(n>0&&b.incoming.length){const x=b.incoming[0],k=Math.min(n,x.n);x.n-=k;n-=k;off+=k;if(!x.n)b.incoming.shift()}
      if(off){b.stats.offset+=off;b.events.push({type:'offset',n:off})}
      if(n>0&&!this.opts.score){b.stats.sent+=n;o.incoming.push({n,land:this.tick+CFG.T_WARN});b.events.push({type:'send',n})}}
    const d0=B[0].dead,d1=B[1].dead;if(d0||d1)this.winner=d0&&d1?2:(d0?1:0);
    const t=this.tick,o=this.opts;
    if(o.sd&&t>=CFG.SD_START&&(t-CFG.SD_START)%CFG.SD_EVERY===0){const n=2+Math.floor((t-CFG.SD_START)/CFG.SD_RAMP);for(const b of B){b.incoming.push({n,land:t+CFG.T_WARN});b.events.push({type:'sudden',n,first:t===CFG.SD_START})}}
    if(o.score){const e=t-CFG.T_START;if(e>=CFG.DRIP_START&&(e-CFG.DRIP_START)%CFG.DRIP_EVERY===0)B[0].incoming.push({n:2+Math.floor((e-CFG.DRIP_START)/CFG.DRIP_RAMP),land:t+CFG.T_WARN});
      if(e>=CFG.T_SCORE&&this.winner<0){this.winner=0;this.timeUp=true}}
    this.tick++}
  sdMult(){return this.opts.sd&&this.tick>=CFG.SD_START?1+CFG.SD_ATK*(1+Math.floor((this.tick-CFG.SD_START)/CFG.SD_RAMP)):1} // 서든데스 공격 배율
  hash(){let h=2166136261;const mix=v=>{h^=(v&0xffff);h=Math.imul(h,16777619)};
    for(const b of this.boards){for(const x of b.cells){mix(x.k);mix(x.c+1);mix(x.g)}mix(b.state.charCodeAt(0));mix(b.t);for(const q of b.incoming){mix(q.n);mix(q.land)}}return h>>>0}
}

// P2P 락스텝(전송 방식과 무관): 내 입력은 tick+delay 에 예약해 보내고, 상대 입력이 확정된 tick 까지만 진행한다.
// 60tick 마다 상태 해시를 교환해 어긋남(desync)을 잡는다.
class Lockstep{
  constructor(match,me,delay,send){this.m=match;this.me=me;this.D=delay;this.send=send;this.remoteUpTo=delay-1;this.sentUpTo=-1;this.pend=[];this.myH=new Map();this.rH=new Map();this.desync=-1;this.checked=0}
  local(a){const tick=this.m.tick+this.D;this.m.input(this.me,a,tick);this.pend.push({tick,a})}
  canStep(){return this.m.tick<=this.remoteUpTo}
  afterStep(){const t=this.m.tick;if(t%60===0){const h=this.m.hash();this.myH.set(t,h);this.send({t:'hash',tick:t,h});this.cmp(t)}}
  flush(){const up=this.m.tick+this.D-1;if(up>this.sentUpTo||this.pend.length){this.send({t:'in',up,acts:this.pend});this.pend=[];this.sentUpTo=up}}
  onMsg(m){if(m.t==='in'){for(const q of m.acts)this.m.input(1-this.me,q.a,q.tick);if(m.up>this.remoteUpTo)this.remoteUpTo=m.up}
    else if(m.t==='hash'){this.rH.set(m.tick,m.h);this.cmp(m.tick)}}
  cmp(t){if(this.myH.has(t)&&this.rH.has(t)){this.checked++;if(this.myH.get(t)!==this.rH.get(t)&&this.desync<0)this.desync=t;this.myH.delete(t);this.rH.delete(t)}}
}

// 더미 상대 봇 (입력 생성기일 뿐, 로직은 건드리지 않음)
const BOT_LV=[{iv:70,g:[3,8]},{iv:42,g:[6,14]},{iv:24,g:[10,24]}];
// 1칸 덩어리 이동 후보: 같은 색에 붙이기·도화선 다리 놓기 등 (점수는 scoreMove 가 결과 판으로 평가)
function listFree(b){const out=[];for(let i=0;i<b.cells.length;i++){if(b.cells[i].k!==CRYS||!b.movable(i))continue;
    for(const j of nbrs(i))if(b.movable(j)&&!(b.cells[j].k===b.cells[i].k&&b.cells[j].c===b.cells[i].c))out.push({a:i,b:j,free:true})}return out}
function scoreMove(cells,mv){const sim=cells.map(x=>({k:x.k,c:x.c,g:x.g}));const t=sim[mv.a];sim[mv.a]=sim[mv.b];sim[mv.b]=t;
  const m=mv.m||findMatches(sim);for(const i of m)sim[i].k=CRYS;const focus=m.size?m.values().next().value:mv.b;if(sim[focus].k!==CRYS)return-1e9;
  const info=computeBlobs(sim),bl=info.blobs[info.id[focus]],ch=chainFrom(info,bl.id),src=m.size?[...m]:[focus];let low=0;for(const i of src)low+=(i/CFG.W)|0;
  return bl.size*2+ch.attack*3+ch.cells*.5+bl.adj.size*2+low/src.length*.3-(mv.free&&!m.size&&bl.size===1&&!bl.adj.size?6:0)}
class Bot{constructor(p,lv){this.out=null;this.last=null;this.p=p;this.L=BOT_LV[lv]||BOT_LV[1];this.rng=new RNG(7777+p*31+lv);this.cool=60;this.greed=this.rollGreed()}
  send(m,a){if(this.out)this.out(m,a);else m.input(this.p,a)}
  rollGreed(){const[a,b]=this.L.g;return a+this.rng.int(b-a+1)}
  think(m){const b=m.boards[this.p];if(m.tick<CFG.T_START||!b.canAct()||--this.cool>0)return;this.cool=this.L.iv+this.rng.int(16);
    const chains=allChains(b.info()),best=[...chains].sort((x,y)=>y.attack-x.attack||y.cells-x.cells)[0],
      gch=[...chains].sort((x,y)=>y.garb-x.garb||y.attack-x.attack)[0],gc=b.garbageCount();
    const threat=b.incoming.reduce((s,q)=>s+q.n,0),soon=b.incoming.length&&b.incoming[0].land-m.tick<60;
    const moves=listMoves(b.cells).concat(listFree(b).filter(f=>!(this.last&&f.a===this.last.b&&f.b===this.last.a))),crowd=b.cells.filter(x=>x.k!==TILE).length/b.cells.length;
    if(gch&&gch.garb>0&&gc>=CFG.G_LIMIT*.6&&gch.attack<this.greed){this.send(m,{t:'ignite',i:gch.start});return} // 방해 한도 위험 → 방해 섞인 연쇄 처리
    if(best&&(best.attack>=this.greed||(soon&&threat>0&&(best.attack>0||crowd>.5))||!moves.length||crowd>.7)){this.send(m,{t:'ignite',i:best.start});this.greed=this.rollGreed();return}
    if(!moves.length)return;let bm=null,bs=-1e9;for(const mv of moves){const s=scoreMove(b.cells,mv)+this.rng.next()*3;if(s>bs){bs=s;bm=mv}}
    this.last=bm.free?bm:null;this.send(m,{t:'swap',a:bm.a,b:bm.b})}}

export { CFG, Match, LOGIC_VER };

// 입력 기록 [tick, 0=swap|1=ignite, a, b] 로 스코어 어택 한 판을 처음부터 다시 돌려 점수를 계산
export function replay(seed, log) {
  const N = CFG.W * CFG.H, lim = CFG.T_START + CFG.T_SCORE + 5; let prev = 0;
  for (const q of log) {
    if (!Array.isArray(q) || q.length < 4) return null;
    const [tk, ty, a, b] = q;
    if (!Number.isInteger(tk) || tk < prev || tk > lim || (ty !== 0 && ty !== 1) || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || a >= N || b < 0 || b >= N) return null;
    prev = tk;
  }
  const m = new Match(seed, { score: true }); let k = 0, g = 0;
  while (m.winner < 0 && g++ < lim) {
    while (k < log.length && log[k][0] <= m.tick) { const q = log[k++]; m.input(0, q[1] === 0 ? { t: 'swap', a: q[2], b: q[3] } : { t: 'ignite', i: q[2] }, q[0]); }
    m.step(); for (const bb of m.boards) bb.events.length = 0;
  }
  if (m.winner < 0) return null;
  const s = m.boards[0].stats; return { score: s.score, best: s.best, chains: s.chains };
}
