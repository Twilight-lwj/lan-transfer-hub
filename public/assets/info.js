/* 信息管理中枢模块脚本（合并自 info-hub v1.0.7，作用域封装）*/
(function(){
"use strict";
/* ================= 状态与持久化 ================= */
const LS_KEY = "info-hub-v1";
/* 出厂不再预置任何类型 / 平台 / 账号，全部由用户自己添加 */
const FACTORY_TYPES = ["快递","账号","订阅","取件码","备忘","收藏"];
const FACTORY_PLATS = ["抖音","淘宝","京东","拼多多","微信","美团"];
/* 内置类型：随应用自带，不可删除（截图识别会直接落到这两项上） */
const BUILTIN_TYPES = ["快递","代金券"];
/* 自带平台：首次加载补齐一次，之后可自行删除 */
const BUILTIN_PLATS = ["淘宝","京东","抖音","美团","淘宝闪购"];

/* 字体栈：system = 系统字体 / builtin = 内置（WenYuan 圆体 + Maple Mono）/ ink = 墨账（Nunito + 圆体） */
const FONT_STACKS = {
  system:{
    font:'system-ui,-apple-system,"Noto Sans CJK SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
    mono:'ui-monospace,SFMono-Regular,Menlo,Consolas,"Noto Sans Mono",monospace'
  },
  builtin:{
    font:'"Maple Mono","WenYuan Round","Yuanti SC","YouYuan","幼圆","Hiragino Sans GB","PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans CJK SC","Microsoft YaHei",sans-serif',
    mono:'"Maple Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace'
  },
  ink:{
    font:'"Nunito","WenYuan Round","Yuanti SC","YouYuan","幼圆","Hiragino Sans GB","PingFang SC","Microsoft YaHei",sans-serif',
    mono:'"Nunito","Maple Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace'
  }
};
const FONT_LABELS = { system:"系统字体", builtin:"内置字体", ink:"墨账字体" };
/* 信息页筛选项：all 固定显示，其余可在设置里开关 */
const CHIP_DEFS = [
  {k:"all", label:"全部"}, {k:"text", label:"文本"}, {k:"link", label:"链接"},
  {k:"image", label:"图片"}, {k:"parcel", label:"快递"}, {k:"voucher", label:"代金券"}
];
const CHIP_KEYS = CHIP_DEFS.map(c=>c.k);
let state = { items: [], settings: { themeMode:"system", fontMode:"ink", chips:null, fabX:92, fabY:92, types:[], plats:[], accounts:[] } };
try{
  const raw = localStorage.getItem(LS_KEY);
  if(raw){
    const p = JSON.parse(raw);
    state.items = p.items||[];
    Object.assign(state.settings, p.settings||{});
    if(!state.settings.themeMode && p.settings && p.settings.theme) state.settings.themeMode = p.settings.theme;
    if(!Array.isArray(state.settings.types)) state.settings.types=[];
    if(!Array.isArray(state.settings.plats)) state.settings.plats=[];
    if(!Array.isArray(state.settings.accounts)) state.settings.accounts=[];
    if(typeof state.settings.fabX!=="number") state.settings.fabX=92;
    if(typeof state.settings.fabY!=="number") state.settings.fabY=92;
    if(!FONT_STACKS[state.settings.fontMode]) state.settings.fontMode="builtin";
    if(state.settings.chips!==null && !Array.isArray(state.settings.chips)) state.settings.chips=null;
    delete state.settings.tags; delete state.settings.fabPos; delete state.settings.fabOffset;
    delete state.settings.maskPhone;
    /* 一次性清掉「出厂预置」的那批类型 / 平台（只清和出厂完全一致、用户没动过的列表） */
    const sameSet = (arr, def) => Array.isArray(arr) && arr.length===def.length && def.every(x=>arr.includes(x));
    if(!state.settings.factoryCleared){
      if(sameSet(state.settings.types, FACTORY_TYPES)) state.settings.types=[];
      if(sameSet(state.settings.plats, FACTORY_PLATS)) state.settings.plats=[];
      state.settings.factoryCleared = true;
      try{ localStorage.setItem(LS_KEY, JSON.stringify(state)); }catch(_){}
    }
    /* 内置类型补齐（始终排在最前，缺失则补回） */
    state.settings.types = [...BUILTIN_TYPES, ...state.settings.types.filter(t=>!BUILTIN_TYPES.includes(t))];
  }
}catch(e){}
if(!Array.isArray(state.settings.types)) state.settings.types=[];
state.settings.types = [...BUILTIN_TYPES, ...state.settings.types.filter(t=>!BUILTIN_TYPES.includes(t))];
if(!Array.isArray(state.settings.plats)) state.settings.plats=[];
if(!state.settings.platsSeeded){
  state.settings.plats = [...BUILTIN_PLATS, ...state.settings.plats.filter(p=>p && !BUILTIN_PLATS.includes(p))];
  state.settings.platsSeeded = true;
  save();
}
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(state)); }catch(e){ toast("保存失败：存储空间不足"); } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtTime = ts => { const d=new Date(ts); const p=n=>String(n).padStart(2,"0"); return `${d.getMonth()+1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
function maskAccount(a){
  if(!a) return "";
  if(/^1\d{10}$/.test(a)) return a.slice(0,3)+"****"+a.slice(7);
  return a;
}

/* ================= UI 基础 ================= */
const $ = s => document.querySelector(s);
function toast(msg){
  const t=$("#toast"); t.textContent=msg; t.classList.add("show");
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),1800);
}
function nativeShell(){
  try{ return (window.AndroidShell && typeof window.AndroidShell === "object") ? window.AndroidShell : null; }catch(_){ return null; }
}
/* 原生注入安全区（状态栏 / 手势条高度，单位 px）：内容避让，背景仍延伸至浮条下方 */
window.__applyInsets = function(top, bottom){
  const r = document.documentElement;
  const t = Math.max(0, Math.round(+top) || 0);
  const b = Math.max(0, Math.round(+bottom) || 0);
  r.style.setProperty("--sat", t + "px");
  r.style.setProperty("--sab", b + "px");
};
/* 系统是否为深色：安卓壳走原生读取（WebView 的 prefers-color-scheme 不跟随系统），浏览器走媒体查询 */
function systemDark(){
  const b = nativeShell();
  if(b && typeof b.isSystemDark === "function"){
    try{
      const v = b.isSystemDark();
      if(v === true || v === "true") return true;
      if(v === false || v === "false") return false;
    }catch(_){}
  }
  try{ return window.matchMedia("(prefers-color-scheme: dark)").matches; }catch(_){ return false; }
}
function resolveDark(){
  const m = state.settings.themeMode;
  if(m==="dark") return true;
  if(m==="system") return systemDark();
  if(m==="sunset"){ const h=new Date().getHours(); return h>=18||h<6; }
  return false;
}
/* 同步系统栏 / 主题色（安卓壳会真实改状态栏与导航栏底色） */
function syncSystemChrome(dark){
  const b = nativeShell();
  if(b && typeof b.setNight === "function"){
    try{ b.setNight(!!dark); }catch(_){}
  }
  let m = document.querySelector('meta[name="theme-color"]');
  if(!m){ m=document.createElement("meta"); m.setAttribute("name","theme-color"); document.head.appendChild(m); }
  m.setAttribute("content", dark ? "#000000" : "#ffffff");
}
/* 应用字体：三档字体栈（系统 / 内置 / 墨账） */
function applyFont(){
  const mode = FONT_STACKS[state.settings.fontMode] ? state.settings.fontMode : "builtin";
  const st = FONT_STACKS[mode];
  const root = document.documentElement;
  root.style.setProperty("--font", st.font);
  root.style.setProperty("--mono", st.mono);
  root.style.setProperty("--ink-font-interface", st.font);
  root.setAttribute("data-font", mode);
  document.querySelectorAll("#fontSeg button").forEach(b=>b.classList.toggle("is-active", b.dataset.font===mode));
}
function applySettings(){
  const dark = resolveDark();
  document.documentElement.setAttribute("data-theme", dark?"dark":"light");
  syncSystemChrome(dark);
  ihPlaceFab();
  document.querySelectorAll("#themeSeg button").forEach(b=>b.classList.toggle("is-active", b.dataset.mode===state.settings.themeMode));
  applyFont();
  $("#fabXLabel").textContent = state.settings.fabX;
  $("#fabYLabel").textContent = state.settings.fabY;
  $("#fabX").value = state.settings.fabX;
  $("#fabY").value = state.settings.fabY;
}
function refreshSystemTheme(){ if(state.settings.themeMode==="system") applySettings(); }
try{
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  if(mq.addEventListener) mq.addEventListener("change", refreshSystemTheme);
  else if(mq.addListener) mq.addListener(refreshSystemTheme);
}catch(_){}
window.__sysThemeChanged = refreshSystemTheme;
setInterval(()=>{ if(state.settings.themeMode==="sunset") applySettings(); }, 60000);

/* ================= 合并壳适配：信息/归档 切换、FAB、与传输中枢导航协同 ================= */
let ihTab = "info";
let posMode=false;
function ihArea(){
  const topEl = document.querySelector("#app > .topbar");
  const top = topEl ? topEl.getBoundingClientRect().bottom : 0;
  const h = window.innerHeight || document.documentElement.clientHeight;
  const w = window.innerWidth || document.documentElement.clientWidth;
  const rail = !!(window.matchMedia && window.matchMedia("(min-width:600px)").matches);
  const bottom = rail ? 16 : 84;
  return { top: top, h: Math.max(140, h - top - bottom), w: w };
}
function ihSyncFab(){
  const fab = $("#fab"); if(!fab) return;
  const view = (typeof window.__lthView === "function") ? window.__lthView() : "info";
  const show = posMode || (view === "info" && ihTab === "info");
  fab.classList.toggle("hide", !show);
}
function ihPlaceFab(){
  const fab = $("#fab"); if(!fab) return;
  const a = ihArea();
  fab.style.left = Math.round(a.w * state.settings.fabX / 100) + "px";
  fab.style.top = Math.round(a.top + a.h * state.settings.fabY / 100) + "px";
  ihSyncFab();
}
function ihShowTab(tab){
  ihTab = (tab === "archive") ? "archive" : "info";
  document.querySelectorAll("#ihTabs [data-ih-tab]").forEach(b=>{
    const on = b.dataset.ihTab === ihTab;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  const i = $("#ih-info"), ar = $("#ih-archive");
  if(i) i.classList.toggle("hide", ihTab !== "info");
  if(ar) ar.classList.toggle("hide", ihTab !== "archive");
  ihSyncFab();
  render();
}
function ihCleanup(){
  try{ if($("#editOverlay") && $("#editOverlay").classList.contains("show")) closeEdit(); }catch(_){}
  try{ if(posMode) exitPos(true); }catch(_){}
  try{ closeTrack(); }catch(_){}
  const lb=$("#lightbox"); if(lb) lb.classList.remove("show");
  document.querySelectorAll(".selbox.open").forEach(b=>b.classList.remove("open"));
}
function ihOnView(view){
  if(view !== "info") ihCleanup();
  ihSyncFab();
  if(view === "info"){ ihPlaceFab(); render(); }
}
window.__ihOnView = ihOnView;
window.__ihCleanup = ihCleanup;
window.__ihBack = function(){
  const lb=$("#lightbox"); if(lb && lb.classList.contains("show")){ lb.classList.remove("show"); return true; }
  if($("#editOverlay") && $("#editOverlay").classList.contains("show")){ closeEdit(); return true; }
  if($("#trackOverlay") && $("#trackOverlay").classList.contains("show")){ closeTrack(); return true; }
  if(posMode){ exitPos(); return true; }
  const so=document.querySelector(".selbox.open"); if(so){ so.classList.remove("open"); return true; }
  const view=(typeof window.__lthView === "function") ? window.__lthView() : "";
  if(view === "info" && ihTab === "archive"){ ihShowTab("info"); return true; }
  return false;
};
window.addEventListener("resize", ()=>{ ihPlaceFab(); });
(function bindIhTabs(){
  const el = $("#ihTabs"); if(!el) return;
  el.addEventListener("click", e=>{
    const b = e.target.closest("[data-ih-tab]"); if(!b) return;
    ihShowTab(b.dataset.ihTab);
  });
})();

/* ================= 卡片渲染 ================= */
let filterKind="all", searchQ="";
function kindLabel(k){ return {text:"文本",link:"链接",image:"图片"}[k]; }
function parcelTitleOf(it){
  const pl=it.platform||"", ty=it.type||"";
  if(pl && ty) return pl+ty;
  return it.title || pl || ty || "快递";
}
function parcelCardHTML(it, archived){
  const tel = maskAccount(it.account);
  const acts = archived
    ? `<button class="act-btn" data-restore="${it.id}" title="恢复">↩</button><button class="act-btn danger" data-del="${it.id}" title="彻底删除">🗑</button>`
    : `<button class="act-btn" data-edit="${it.id}" title="编辑">✎</button><button class="act-btn" data-arch="${it.id}" title="归档">📦</button><button class="act-btn danger" data-del="${it.id}" title="删除">🗑</button><button class="act-btn" data-copy="${it.id}" title="复制为新信息">📋</button>`;
  return `<article class="item parcel kind-text" tabindex="0">
    <div class="parcel-head">
      <span class="plat-ico">${esc((it.platform||"快").slice(0,1))}</span>
      <span class="parcel-title">${esc(parcelTitleOf(it))}</span>
      ${tel?`<span class="pill">${esc(tel)}</span>`:""}
    </div>
    <div class="parcel-kv">
      <div class="cell"><span class="k">收货人：</span><span class="v">${esc(it.recipient||"—")}</span></div>
      ${(it.carrier||it.tracking)?`<div class="cell no-wrap">
        ${it.carrier?`<span class="carrier">${esc(it.carrier)}</span>`:""}
        ${it.tracking?`<button type="button" class="pill" data-trk="${it.id}" title="点击查询物流">${esc(it.tracking)}</button>`:""}
      </div>`:""}
    </div>
    <div class="parcel-addr"><span class="k">地址：</span><span class="v">${esc(it.addr || it.content || "—")}</span></div>
    <div class="card-foot">
      <span class="time">${fmtTime(it.createdAt)}</span>
      <div class="acts">${acts}</div>
    </div>
  </article>`;
}
function voucherCardHTML(it, archived){
  const acts = archived
    ? `<button class="act-btn" data-restore="${it.id}" title="恢复">↩</button><button class="act-btn danger" data-del="${it.id}" title="彻底删除">🗑</button>`
    : `<button class="act-btn" data-edit="${it.id}" title="编辑">✎</button><button class="act-btn" data-arch="${it.id}" title="归档">📦</button><button class="act-btn danger" data-del="${it.id}" title="删除">🗑</button><button class="act-btn" data-copy="${it.id}" title="复制为新信息">📋</button>`;
  /* 右侧位置：有账号显示脱敏账号（无前缀，胶囊），否则回落到面额 */
  const right = it.account
    ? `<span class="pill">${esc(maskAccount(it.account))}</span>`
    : (it.amount ? `<span class="v-amt">${esc(it.amount)}<i>元</i></span>` : "");
  const ch = (it.channels||[]).join(" / ") || "—";
  const md = (it.methods||[]).join(" / ") || "—";
  return `<article class="item voucher kind-text" tabindex="0">
    <div class="parcel-head">
      <span class="plat-ico">${esc((it.platform||"券").slice(0,1))}</span>
      <span class="parcel-title">${esc(it.title || parcelTitleOf(it))}</span>
      ${right}
    </div>
    <div class="parcel-kv">
      <div class="cell"><span class="k">有效期：</span><span class="v">${esc(it.expiry||"—")}</span></div>
      <div class="cell"><span class="k">下单方式：</span><span class="v">${esc(md)}</span></div>
    </div>
    <div class="parcel-addr"><span class="k">适用渠道：</span><span class="v">${esc(ch)}</span></div>
    <div class="card-foot">
      <span class="time">${fmtTime(it.createdAt)}</span>
      <div class="acts">${acts}</div>
    </div>
  </article>`;
}
function cardHTML(it, archived){
  if(it.kind==="text" && (it.amount || (it.channels&&it.channels.length) || (it.methods&&it.methods.length)))
    return voucherCardHTML(it, archived);
  if(it.kind==="text" && (it.tracking || it.recipient || it.addr || it.carrier)) return parcelCardHTML(it, archived);
  const meta = [];
  if(it.type) meta.push(`<span class="badge type">${esc(it.type)}</span>`);
  if(it.platform) meta.push(`<span class="badge plain">${esc(it.platform)}</span>`);
  const acct = maskAccount(it.account);
  if(acct) meta.push(`<span class="badge plain acct">${esc(acct)}</span>`);
  let body = "";
  if(it.kind==="text") body = `<div class="item-body">${esc(it.content)}</div>`;
  if(it.kind==="link"){
    let host = ""; try{ host = new URL(it.url).host; }catch(e){ host = it.url; }
    body = `<div class="item-body">${esc(it.content||"点击卡片自动打开链接")}</div>
      <div class="item-url"><span class="go">跳转 ↗</span>${esc(host)}</div>`;
  }
  if(it.kind==="image"){
    const imgs = it.images && it.images.length ? it.images : (it.img?[it.img]:[]);
    if(imgs.length===1) body = `<img class="item-img" src="${imgs[0]}" data-lb="${it.id}/0" alt="${esc(it.title||"图片")}">`;
    else body = `<div class="img-strip">${imgs.map((s,i)=>`<img src="${s}" data-lb="${it.id}/${i}" alt="切片${i+1}">`).join("")}</div>`;
  }
  return `<article class="item kind-${it.kind} ${it.kind==="link"?"link-card":""}" ${it.kind==="link"&&!archived?`data-open="${it.id}"`:""} tabindex="0">
    <div class="item-title"><span class="kind-ico">${{text:"文",link:"链",image:"图"}[it.kind]}</span>${esc(it.title||kindLabel(it.kind))}</div>
    ${body}
    ${meta.length?`<div class="meta-row">${meta.join("")}</div>`:""}
    <div class="card-foot">
      <span class="time">${fmtTime(it.createdAt)}</span>
      <div class="acts">
        ${archived
          ? `<button class="act-btn" data-restore="${it.id}" title="恢复">↩</button><button class="act-btn danger" data-del="${it.id}" title="彻底删除">🗑</button>`
          : `<button class="act-btn" data-edit="${it.id}" title="编辑">✎</button><button class="act-btn" data-arch="${it.id}" title="归档">📦</button><button class="act-btn danger" data-del="${it.id}" title="删除">🗑</button><button class="act-btn" data-copy="${it.id}" title="复制为新信息">📋</button>`}
      </div>
    </div>
  </article>`;
}
const emptyHTML = msg => `<div class="empty"><div class="big">🗂</div><p>${msg}</p></div>`;

function visibleChipKeys(){
  const picks = state.settings.chips;
  /* 未设置（null）= 全部显示；已设置则为用户勾选的子集，「全部」始终保留 */
  if(!Array.isArray(picks)) return CHIP_KEYS.slice();
  return CHIP_KEYS.filter(k=> k==="all" || picks.includes(k));
}
/* 卡片归属哪个筛选：券 / 快递优先于 kind */
function chipOf(it){
  const ty = it.type||"";
  if(it.amount || /代金券|优惠券|卡券/.test(ty)) return "voucher";
  if(it.tracking || /快递|物流|包裹/.test(ty)) return "parcel";
  return it.kind;
}
function ensureChips(){
  const keys = visibleChipKeys();
  if(!keys.includes(filterKind)) filterKind = "all";
  const box = $("#kindChips");
  const cur = [...box.querySelectorAll(".chip")].map(b=>b.dataset.kind);
  if(cur.join(",") !== keys.join(",")){
    box.innerHTML = keys.map(k=>{
      const d = CHIP_DEFS.find(x=>x.k===k);
      return `<button class="chip" data-kind="${k}">${d?d.label:k}</button>`;
    }).join("");
  }
  box.querySelectorAll(".chip").forEach(b=>b.classList.toggle("is-active", b.dataset.kind===filterKind));
}
function renderChipPick(){
  const on = visibleChipKeys();
  const box = $("#chipPick"); if(!box) return;
  box.innerHTML = CHIP_DEFS.map(d=>{
    const active = on.includes(d.k);
    return `<button type="button" data-chip="${d.k}" class="${active?"on":""}${d.k==="all"?" locked":""}">${d.label}</button>`;
  }).join("");
}
function visibleItems(){
    let list = state.items.filter(i=>!i.archived);
  if(filterKind!=="all") list = list.filter(i=>chipOf(i)===filterKind);
  if(searchQ){
    const q = searchQ.toLowerCase();
    list = list.filter(i=>
      (i.title||"").toLowerCase().includes(q) || (i.content||"").toLowerCase().includes(q) ||
      (i.url||"").toLowerCase().includes(q) || (i.type||"").toLowerCase().includes(q) ||
      (i.platform||"").toLowerCase().includes(q) || (i.account||"").toLowerCase().includes(q));
  }
  return list.sort((a,b)=>b.createdAt-a.createdAt);
}
function render(){
  ensureChips();
  $("#cntInfo").textContent = state.items.filter(i=>!i.archived).length;
  $("#cntArc").textContent = state.items.filter(i=>i.archived).length;
  const grid = $("#grid"), arc = $("#arcGrid");
  const list = visibleItems();
  grid.innerHTML = list.length ? list.map(i=>cardHTML(i,false)).join("")
    : emptyHTML(state.items.length ? "没有符合条件的信息" : "还没有信息，点击下方圆形按钮添加第一条");
  const al = state.items.filter(i=>i.archived).sort((a,b)=>b.createdAt-a.createdAt);
  arc.innerHTML = al.length ? al.map(i=>cardHTML(i,true)).join("")
    : emptyHTML("归档为空");
  $("#countHint").textContent = list.length ? `${list.length} 条` : "";
}
document.addEventListener("click", e=>{
  const t = e.target.closest("[data-edit],[data-arch],[data-del],[data-restore],[data-open],[data-lb],[data-copy],[data-trk]");
  if(!t) return;
  if(t.dataset.trk){
    const it = state.items.find(x=>x.id===t.dataset.trk);
    if(it) openTrack(it);
    return;
  }
  if(t.dataset.copy){
    const it = state.items.find(x=>x.id===t.dataset.copy);
    if(it) openEdit(it, true);          /* 复制为新信息：打开已填好的添加页 */
    return;
  }
  if(t.dataset.lb){ const [id,idx]=t.dataset.lb.split("/"); const it=state.items.find(x=>x.id===id);
    const imgs = it && it.images && it.images.length ? it.images : (it&&it.img?[it.img]:[]);
    if(imgs[+idx]){ $("#lbImg").src = imgs[+idx]; $("#lightbox").classList.add("show"); } return; }
  if(t.dataset.open){ const it=state.items.find(x=>x.id===t.dataset.open);
    if(it&&it.url){ if(nativeShell()){ location.href = it.url; } else { window.open(it.url, "_blank", "noopener"); } } return; }
  const id = t.dataset.edit||t.dataset.arch||t.dataset.del||t.dataset.restore;
  if(t.dataset.edit){ openEdit(state.items.find(x=>x.id===id)); return; }
  if(t.dataset.arch){ const it=state.items.find(x=>x.id===id); if(it){ it.archived=true; save(); render(); toast("已归档"); } return; }
  if(t.dataset.restore){ const it=state.items.find(x=>x.id===id); if(it){ it.archived=false; save(); render(); toast("已恢复到信息页"); } return; }
  if(t.dataset.del){ const it=state.items.find(x=>x.id===id); if(!it) return;
    if(confirm(`确定删除「${it.title||kindLabel(it.kind)}」？${it.archived?"此操作不可恢复。":""}`)){
      state.items = state.items.filter(x=>x.id!==id); save(); render(); toast("已删除");
    } return; }
});
$("#searchBox").addEventListener("input", e=>{ searchQ=e.target.value.trim(); render(); });
$("#kindChips").addEventListener("click", e=>{
  const b=e.target.closest(".chip"); if(!b) return;
  filterKind = b.dataset.kind;
  render();
});
$("#lightbox").addEventListener("click", ()=>$("#lightbox").classList.remove("show"));

/* ================= 物流查询（点单号胶囊弹出） ================= */
const KUAIDI_COM = {
  "极兔速递":"jtexpress","顺丰速运":"shunfeng","京东物流":"jd","中通快递":"zhongtong",
  "圆通速递":"yuantong","申通快递":"shentong","韵达快递":"yunda","中国邮政":"youzhengguonei",
  "德邦快递":"debangwuliu","EMS":"ems","邮政EMS":"ems"
};
const TRACK_PREFIX = [["JT","jtexpress"],["SF","shunfeng"],["JD","jd"],["YTO","yuantong"],
  ["YT","yuantong"],["YD","yunda"],["ZTO","zhongtong"],["STO","shentong"],["DP","debangwuliu"],["DB","debangwuliu"]];
function comCodeOf(it){
  if(KUAIDI_COM[it.carrier]) return KUAIDI_COM[it.carrier];
  const no = (it.tracking||"").toUpperCase();
  const hit = TRACK_PREFIX.find(([p])=>no.startsWith(p));
  return hit ? hit[1] : "";
}
let trackCur=null, trackSeq=0;
function trackSetState(txt, err){
  const el=$("#trackState"); if(!el) return;
  el.textContent = txt||""; el.classList.toggle("err", !!err);
}
function openTrack(it){
  if(!it || !it.tracking) return;
  trackCur = it;
  $("#trackSub").textContent = [it.carrier, it.tracking].filter(Boolean).join(" · ");
  $("#trackList").innerHTML = "";
  $("#trackOverlay").classList.add("show");
  const com = comCodeOf(it);
  if(!com){
    trackSetState("未识别快递公司，无法自动查询。可点「在浏览器查看」手动查询。", true);
    return;
  }
  trackSetState("正在查询物流信息…");
  const url = "https://www.kuaidi100.com/query?type=" + com +
    "&postid=" + encodeURIComponent(it.tracking) + "&temp=" + Date.now();
  const seq = ++trackSeq;
  /* 同步桥会占用 JS 线程，先让卡片上屏再发起请求 */
  setTimeout(()=>trackFetch(url, seq), 40);
}
async function trackFetch(url, seq){
  const bridge = nativeShell();
  let txt = "";
  try{
    if(bridge && typeof bridge.httpGet === "function"){
      txt = bridge.httpGet(url) || "";
    }else{
      const r = await fetch(url, {cache:"no-store"});
      txt = await r.text();
    }
  }catch(e){
    if(seq !== trackSeq) return;
    trackSetState(bridge && typeof bridge.httpGet === "function"
      ? "查询失败，请检查网络后重试，或点「在浏览器查看」。"
      : "浏览器预览受跨域限制，自动查询需在 App 内进行；可点「在浏览器查看」。", true);
    return;
  }
  if(seq !== trackSeq) return;
  let d = null;
  try{ d = JSON.parse(txt); }catch(_){}
  if(!d){ trackSetState("查询接口返回异常。可点「在浏览器查看」。", true); return; }
  if(d.error){ trackSetState("查询失败：" + d.error, true); return; }
  if(d.status === "200" && Array.isArray(d.data) && d.data.length){
    trackSetState("共 " + d.data.length + " 条轨迹");
    $("#trackList").innerHTML = d.data.map((x,i)=>{
      const t = String(x.ftime || x.time || "").slice(5,16);
      return `<div class="tl-item${i===0?" now":""}"><div class="tl-time">${esc(t)}</div><div class="tl-txt">${esc(x.context||"")}</div></div>`;
    }).join("");
    return;
  }
  trackSetState((d.message && d.message !== "ok") ? d.message : "暂无物流轨迹，可能刚揽收或单号有误", true);
}
function closeTrack(){
  trackSeq++; trackCur = null;
  $("#trackOverlay").classList.remove("show");
}
$("#trackClose").addEventListener("click", closeTrack);
$("#trackOverlay").addEventListener("click", e=>{ if(e.target===e.currentTarget) closeTrack(); });
$("#btnTrackWeb").addEventListener("click", ()=>{
  if(!trackCur || !trackCur.tracking) return;
  const u = "https://m.kuaidi100.com/result.jsp?nu=" + encodeURIComponent(trackCur.tracking);
  /* App 内：WebView 会拦截外链并交给系统浏览器，页面本身不跳走；浏览器预览：新标签打开 */
  if(nativeShell()){ location.href = u; }
  else { window.open(u, "_blank"); }
});
$("#btnTrackCopy").addEventListener("click", ()=>{
  if(!trackCur || !trackCur.tracking) return;
  copyPlain(trackCur.tracking);
});
function copyPlain(txt){
  const done = ()=>toast("已复制单号");
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(done, ()=>legacyCopyPlain(txt, done));
    return;
  }
  legacyCopyPlain(txt, done);
}
function legacyCopyPlain(txt, done){
  const ta = document.createElement("textarea");
  ta.value = txt; ta.setAttribute("readonly","");
  ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
  document.body.appendChild(ta);
  try{ ta.select(); document.execCommand("copy"); done && done(); }
  catch(_){ toast("复制失败，请长按选择文字"); }
  document.body.removeChild(ta);
}

/* ================= 添加 / 编辑 ================= */
let editing=null, editKind="text", pieces=[], dupMode=false;

/* 点击选择框（类型 / 平台）：点开后选预设项或输入自定义 */
function setupSel(box){
  const presets = () => (state.settings[box.dataset.src]||[]).filter(Boolean);
  const masked = box.dataset.mask === "1";
  const label = v => masked ? maskAccount(v) : v;
  const valEl = box.querySelector(".sel-val");
  const pop = document.createElement("div"); pop.className="selpop"; box.appendChild(pop);
  function setVal(v){
    box.dataset.val = v||"";
    valEl.textContent = v ? label(v) : "点击选择";
    valEl.classList.toggle("placeholder", !v);
    box.classList.remove("is-err");
    if(box._onChange) box._onChange(v||"");
  }
  function openPop(){
    const cur = box.dataset.val||"";
    const list = presets();
    /* 同一时刻只允许一个下拉展开 */
    document.querySelectorAll(".selbox.open").forEach(b=>{ if(b!==box) b.classList.remove("open"); });
    pop.innerHTML = (list.length
        ? list.map(o=>`<button type="button" data-opt="${esc(o)}" class="${o===cur?"cur":""}">${esc(label(o))}</button>`).join("")
        : `<div class="sel-empty">暂无选项，可到设置中添加</div>`)
      + (cur ? `<button type="button" class="sel-clear" data-clear>清除选择</button>` : "");
    box.classList.add("open");
    /* 下方空间不足时向上展开，避免盖住弹层底部按钮 */
    pop.classList.remove("up");
    const r = box.getBoundingClientRect();
    const host = box.closest(".modal") || document.documentElement;
    const limit = Math.min(window.innerHeight - 10, host.getBoundingClientRect().bottom - 8);
    const need = Math.min(pop.scrollHeight || 0, 260) + 10;
    if(limit - r.bottom < need && r.top > need) pop.classList.add("up");
  }
  box.addEventListener("click", e=>{
    if(e.target.closest(".selpop")) return;
    if(box.classList.contains("open")){ box.classList.remove("open"); return; }
    openPop();
  });
  pop.addEventListener("click", e=>{
    e.stopPropagation();
    const b=e.target.closest("[data-opt]");
    if(b){
      setVal(b.dataset.opt);
      box.classList.remove("open");
      return;
    }
    if(e.target.closest("[data-clear]")){
      setVal("");
      box.classList.remove("open");
      return;
    }
  });
  box._set = setVal;
}
setupSel($("#selType"));
setupSel($("#selPlat"));
setupSel($("#selAcct"));
/* 点击选择框以外区域收起下拉 */
document.addEventListener("click", e=>{
  if(e.target.closest(".selbox")) return;
  document.querySelectorAll(".selbox.open").forEach(b=>b.classList.remove("open"));
});

/* 设置：类型 / 平台 / 账号选项管理（用户自行添加，供添加页点击选择） */
function renderOptManage(){
  const mk=(key, boxId, masked, builtin)=>{
    const arr = state.settings[key]||[];
    $(boxId).innerHTML = arr.map(v=>{
      const fixed = builtin && BUILTIN_TYPES.includes(v);
      return `<span class="tagm">${esc(masked?maskAccount(v):v)}${
        fixed ? `<span class="tagm-fix">内置</span>`
              : `<button data-rmopt="${key}:${esc(v)}" aria-label="删除选项">✕</button>`}</span>`;
    }).join("")
      || `<span style="font-size:.7rem;color:var(--ink3)">暂无选项</span>`;
  };
  mk("types","#typeManage",false,true);
  mk("plats","#platManage",false);
  mk("accounts","#acctManage",true);
}
function addOpt(key, inputId){
  const inp=$(inputId);
  const v=inp.value.trim();
  if(!v) return;
  if((state.settings[key]||[]).includes(v)){ toast("选项已存在"); return; }
  state.settings[key]=[...(state.settings[key]||[]), v];
  save(); inp.value="";
  renderOptManage(); toast("已添加");
}
$("#btnAddType").addEventListener("click", ()=>addOpt("types","#newTypeInput"));
$("#newTypeInput").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); addOpt("types","#newTypeInput"); } });
$("#btnAddPlat").addEventListener("click", ()=>addOpt("plats","#newPlatInput"));
$("#newPlatInput").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); addOpt("plats","#newPlatInput"); } });
$("#btnAddAcct").addEventListener("click", ()=>addOpt("accounts","#newAcctInput"));
$("#newAcctInput").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); addOpt("accounts","#newAcctInput"); } });
document.addEventListener("click", e=>{
  const b=e.target.closest("[data-rmopt]"); if(!b) return;
  const s=b.dataset.rmopt, i=s.indexOf(":");
  const key=s.slice(0,i), v=s.slice(i+1);
  if(key==="types" && BUILTIN_TYPES.includes(v)){ toast("内置类型不可删除"); return; }
  state.settings[key]=(state.settings[key]||[]).filter(x=>x!==v);
  save(); renderOptManage();
});

/* 类型切换 */
$("#kindSeg").addEventListener("click", e=>{
  const b=e.target.closest("button[data-k]"); if(!b) return;
  editKind=b.dataset.k;
  document.querySelectorAll("#kindSeg button[data-k]").forEach(x=>x.classList.toggle("is-active",x===b));
  $("#rowText").classList.toggle("hide", editKind!=="text");
  $("#rowLink").classList.toggle("hide", editKind!=="link");
  $("#rowImage").classList.toggle("hide", editKind!=="image");
  $("#rowOcr").classList.toggle("hide", editKind!=="text");
  applyTxtLock();
});

/* 图片：上传 + 拆切 */
let srcImg=null;
$("#drop").addEventListener("click", ()=>$("#imgFile").click());
$("#drop").addEventListener("dragover", e=>{ e.preventDefault(); $("#drop").classList.add("drag"); });
$("#drop").addEventListener("dragleave", ()=>$("#drop").classList.remove("drag"));
$("#drop").addEventListener("drop", e=>{
  e.preventDefault(); $("#drop").classList.remove("drag");
  const f=e.dataTransfer.files[0]; if(f) loadImage(f);
});
(function(){
  const inp=document.createElement("input"); inp.type="file"; inp.accept="image/*"; inp.id="imgFile"; inp.className="hide";
  inp.addEventListener("change", ()=>{ if(inp.files[0]) loadImage(inp.files[0]); });
  $("#rowImage").appendChild(inp);
})();
function loadImage(file){
  const rd=new FileReader();
  rd.onload=()=>{
    const img=new Image();
    img.onload=()=>{
      srcImg=img; pieces=[];
      $("#cropImg").src=img.src;
      $("#drop").classList.add("hide"); $("#cropArea").classList.remove("hide");
      doSplit(); renderPieces();
    };
    img.src=rd.result;
  };
  rd.readAsDataURL(file);
}
function doSplit(){
  const R=+$("#splitRows").value, C=+$("#splitCols").value;
  const w=Math.floor(srcImg.naturalWidth/C), h=Math.floor(srcImg.naturalHeight/R);
  const cvs=document.createElement("canvas");
  cvs.width=w; cvs.height=h;
  const ctx=cvs.getContext("2d");
  const out=[];
  for(let r=0;r<R;r++) for(let c=0;c<C;c++){
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(srcImg, c*w, r*h, w, h, 0, 0, w, h);
    out.push(cvs.toDataURL("image/png"));
  }
  pieces = out.map((s,i)=>({src:s, picked:true, i}));
  renderPieces();
}
$("#btnSplit").addEventListener("click", doSplit);
$("#btnClearPieces").addEventListener("click", ()=>{ pieces=[]; renderPieces(); });
function renderPieces(){
  $("#pieces").innerHTML = pieces.map(p=>
    `<div class="piece ${p.picked?"picked":""}" data-pc="${p.i}" title="点击选中/取消">
       <img src="${p.src}" alt="切块${p.i+1}">
       <span class="no">${p.i+1}</span><span class="tagc">✓</span>
     </div>`).join("");
}
$("#pieces").addEventListener("click", e=>{
  const el=e.target.closest("[data-pc]"); if(!el) return;
  const p=pieces[+el.dataset.pc]; p.picked=!p.picked; renderPieces();
});
/* 自由裁剪：在图上拖拽 */
(function(){
  const stage=$("#cropStage"), box=$("#cropBox");
  let sx=0, sy=0, dragging=false;
  function rel(e){
    const r=stage.getBoundingClientRect();
    const x=Math.min(Math.max((e.clientX-r.left)/r.width,0),1);
    const y=Math.min(Math.max((e.clientY-r.top)/r.height,0),1);
    return {x,y,r};
  }
  stage.addEventListener("pointerdown", e=>{
    if(!srcImg) return; dragging=true; stage.setPointerCapture(e.pointerId);
    const p=rel(e); sx=p.x; sy=p.y;
    box.style.display="block"; upd(p);
  });
  stage.addEventListener("pointermove", e=>{ if(dragging) upd(rel(e)); });
  stage.addEventListener("pointerup", ()=>{ dragging=false; });
  function upd(p){
    const x=Math.min(sx,p.x), y=Math.min(sy,p.y),
          w=Math.abs(p.x-sx), h=Math.abs(p.y-sy);
    box.style.left=(x*100)+"%"; box.style.top=(y*100)+"%";
    box.style.width=(w*100)+"%"; box.style.height=(h*100)+"%";
    box._r={x:x*srcImg.naturalWidth, y:y*srcImg.naturalHeight, w:w*srcImg.naturalWidth, h:h*srcImg.naturalHeight};
  }
})();
$("#btnAddCrop").addEventListener("click", ()=>{
  const r=$("#cropBox")._r;
  if(!r || r.w<8 || r.h<8){ toast("请先在图片上拖拽出裁剪区域"); return; }
  const cvs=document.createElement("canvas");
  cvs.width=Math.round(r.w); cvs.height=Math.round(r.h);
  cvs.getContext("2d").drawImage(srcImg, r.x, r.y, r.w, r.h, 0, 0, cvs.width, cvs.height);
  pieces.push({src:cvs.toDataURL("image/png"), picked:true, i:pieces.length});
  $("#cropBox").style.display="none";
  renderPieces();
  toast("已加入裁剪块");
});

/* 打开 / 关闭弹层 */
function openEdit(it, dup){
  editing = it||null; dupMode = !!dup && !!it; editKind = it? it.kind : "text"; pieces=[];
  document.querySelectorAll("#kindSeg button[data-k]").forEach(b=>b.classList.toggle("is-active", b.dataset.k===editKind));
  $("#rowText").classList.toggle("hide", editKind!=="text");
  $("#rowLink").classList.toggle("hide", editKind!=="link");
  $("#rowImage").classList.toggle("hide", editKind!=="image");
  $("#rowOcr").classList.toggle("hide", editKind!=="text");
  $("#editTitle").textContent = dupMode ? "复制信息" : (it? "编辑信息" : "添加信息");
  $("#fTitle").value = it?.title||"";
  $("#fText").value = it?.content||"";
  $("#fUrl").value = it?.url||"";
  $("#selType")._set(it?.type||"");
  $("#selPlat")._set(it?.platform||"");
  $("#selAcct")._set(it?.account||"");
  $("#fCarrier").value = it?.carrier||"";
  $("#fTracking").value = it?.tracking||"";
  $("#fRecipient").value = it?.recipient||"";
  $("#fAddr").value = it?.addr||"";
  $("#fAmount").value = it?.amount||"";
  $("#fExpiry").value = it?.expiry||"";
  setChips("#vChannels", it?.channels||[]);
  setChips("#vMethods", it?.methods||[]);
  $("#acctHint").className = "acct-hint";
  $("#acctHint").textContent = "";
  $("#selAcct").classList.remove("is-err"); $("#selPlat").classList.remove("is-err");
  resetOcr();
  syncParcelRow(); syncVoucherRow(); refreshHints();
  txtOpen = false;
  applyTxtLock();
  if(it && it.kind==="image"){
    const imgs = it.images?.length? it.images : (it.img?[it.img]:[]);
    if(imgs.length===1 && !it.images){
      $("#drop").classList.remove("hide"); $("#cropArea").classList.add("hide");
      const img=new Image(); img.onload=()=>{ srcImg=img; $("#cropImg").src=img.src; $("#drop").classList.add("hide"); $("#cropArea").classList.remove("hide"); };
      img.src=imgs[0];
    }else{
      srcImg=null; $("#cropImg").removeAttribute("src");
      $("#drop").classList.add("hide"); $("#cropArea").classList.remove("hide");
      pieces = imgs.map((s,i)=>({src:s,picked:true,i})); renderPieces();
    }
  }else{
    srcImg=null; $("#drop").classList.remove("hide"); $("#cropArea").classList.add("hide"); $("#pieces").innerHTML="";
  }
  $("#editOverlay").classList.add("show");
  autoGrow($("#fText"));
  if(!$("#fTitle").readOnly) $("#fTitle").focus();
}
function closeEdit(){ $("#editOverlay").classList.remove("show"); editing=null; dupMode=false; txtOpen=false; applyTxtLock(); }
$("#fab").addEventListener("click", ()=>{ if(posMode) return; openEdit(null); });
$("#editClose").addEventListener("click", closeEdit);
$("#editCancel").addEventListener("click", closeEdit);
$("#editOverlay").addEventListener("click", e=>{ if(e.target===e.currentTarget) closeEdit(); });

/* 「打开文本」开关胶囊：关闭时标题 / 内容只读 */
let txtOpen = false;
function applyTxtLock(){
  const locked = editKind==="text" && !txtOpen;
  $("#txtSwitch").classList.toggle("on", txtOpen);
  $("#txtSwitch").setAttribute("aria-pressed", txtOpen ? "true" : "false");
  $("#txtSwitchLabel").textContent = txtOpen ? "已开" : "打开";
  $("#txtSwitch").classList.toggle("hide", editKind!=="text");
  $("#fTitle").readOnly = locked;
  $("#fText").readOnly = locked;
  $("#fTitle").classList.toggle("is-locked", locked);
  $("#fText").classList.toggle("is-locked", locked);
  updateTitlePlaceholder();
  $("#fText").placeholder = locked ? "未打开「打开文本」· 只读" : "输入要保存的文字…";
  autoGrow($("#fText"));
}
$("#txtSwitch").addEventListener("click", ()=>{
  txtOpen = !txtOpen;
  applyTxtLock();
  if(txtOpen) $("#fTitle").focus();
});
$("#fText").addEventListener("input", ()=>autoGrow($("#fText")));
document.addEventListener("keydown", e=>{
  if(e.key!=="Escape") return;
  closeEdit(); $("#lightbox").classList.remove("show"); closeTrack();
});

/* 保存 */
$("#editSave").addEventListener("click", ()=>{
  const title=$("#fTitle").value.trim();
  const platVal=$("#selPlat").dataset.val||"";
  const tyVal=$("#selType").dataset.val||"";
  if(!platVal){
    flagErr($("#selPlat")); toast("平台为必填项");
    $("#selPlat").scrollIntoView({block:"center",behavior:"smooth"}); return;
  }
  const parcelFilled = !!($("#fCarrier").value.trim()||$("#fTracking").value.trim()||
                         $("#fRecipient").value.trim()||$("#fAddr").value.trim());
  const voucherFilled = !!($("#fAmount").value.trim()||$("#fExpiry").value.trim()||
                          chipVals("#vChannels").length||chipVals("#vMethods").length);
  if(editKind==="text" && !$("#fText").value.trim() && !parcelFilled && !voucherFilled){
    toast($("#fText").readOnly ? "内容为空：打开「打开文本」手动写，或用截图识别自动填入" : "请输入文本内容，或识别截图自动填写");
    return;
  }
  if(editKind==="link"){
    const u=$("#fUrl").value.trim();
    if(!u){ toast("请输入链接地址"); return; }
    if(!/^https?:\/\//i.test(u) && !/^[\w-]+(\.[\w-]+)+/.test(u)){ toast("链接格式不正确"); return; }
  }
  if(editKind==="image"){
    const picked=pieces.filter(p=>p.picked);
    if(!picked.length){ toast("请上传图片并选择至少一个切块"); return; }
    if(picked.length===1 && !editing){ /* 单张也按正常流程 */ }
  }
  const mergedTitle = title || (isVoucherType(tyVal) && platVal
    ? platVal + ($("#fAmount").value.trim() ? $("#fAmount").value.trim()+"元" : "") + "代金券"
    : (platVal && tyVal ? platVal+tyVal : (platVal || tyVal || "")));
  const base = {
    title: mergedTitle,
    type: tyVal, platform: platVal,
    account:$("#selAcct").dataset.val||"",
    carrier:$("#fCarrier").value.trim(), tracking:$("#fTracking").value.trim(),
    recipient:$("#fRecipient").value.trim(), addr:$("#fAddr").value.trim(),
    amount:$("#fAmount").value.trim(), expiry:$("#fExpiry").value.trim(),
    channels:chipVals("#vChannels"), methods:chipVals("#vMethods"),
  };
  if(editing && dupMode){
    const copy = { ...editing, ...base, id:uid(), createdAt:Date.now(), archived:false };
    if(editKind==="text") copy.content=$("#fText").value.trim();
    if(editKind==="link") copy.url=$("#fUrl").value.trim();
    if(editKind==="image"){
      const imgs=pieces.filter(p=>p.picked).map(p=>p.src);
      if(imgs.length){ copy.images=imgs; delete copy.img; }
    }
    copy.kind=editKind;
    state.items.push(copy);
    toast("已复制为新信息");
  }else if(editing){
    Object.assign(editing, base);
    if(editKind==="text") editing.content=$("#fText").value.trim();
    if(editKind==="link") editing.url=$("#fUrl").value.trim();
    if(editKind==="image"){
      const imgs=pieces.filter(p=>p.picked).map(p=>p.src);
      if(imgs.length){ editing.images=imgs; delete editing.img; }
    }
    editing.kind=editKind;
    toast("已保存");
  }else{
    if(editKind==="image"){
      const picked=pieces.filter(p=>p.picked);
      picked.forEach((p,i)=>{
        state.items.push({ id:uid(), kind:"image",
          title: picked.length>1 ? (title||"图片")+` · ${i+1}/${picked.length}` : (title||"图片"),
          images:[p.src], createdAt:Date.now()+i, archived:false, ...base });
      });
    }else{
      state.items.push({ id:uid(), kind:editKind,
        title: title || (editKind==="link" ? ($("#fUrl").value.trim().replace(/^https?:\/\//,"").slice(0,40)||"链接") : ""),
        content: editKind==="text" ? $("#fText").value.trim() : $("#fText").value.trim(),
        url: editKind==="link" ? $("#fUrl").value.trim() : undefined,
        createdAt:Date.now(), archived:false, ...base });
    }
    toast("已添加");
  }
  save(); closeEdit(); render();
});

/* ================= 设置交互 ================= */
$("#themeSeg").addEventListener("click", e=>{
  const b=e.target.closest("button"); if(!b) return;
  state.settings.themeMode=b.dataset.mode; save(); applySettings();
});
$("#fontSeg").addEventListener("click", e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(!FONT_STACKS[b.dataset.font]) return;
  state.settings.fontMode=b.dataset.font; save(); applyFont();
});
$("#chipPick").addEventListener("click", e=>{
  const b=e.target.closest("[data-chip]"); if(!b) return;
  const k = b.dataset.chip;
  if(k==="all"){ toast("「全部」固定显示"); return; }
  let on = visibleChipKeys();
  const next = on.includes(k) ? on.filter(x=>x!==k) : on.concat(k);
  state.settings.chips = CHIP_KEYS.filter(x=>x!=="all" && next.includes(x));
  save(); renderChipPick(); ensureChips(); render();
});
/* 添加键：拖动定位（信息页可用区域范围） */
function enterPos(){
  posMode=true; document.body.classList.add("positioning");
  if(typeof window.__lthGo === "function") window.__lthGo("info");
  ihPlaceFab();
}
function exitPos(silent){
  if(!posMode) return;
  posMode=false; document.body.classList.remove("positioning");
  ihPlaceFab();
  save(); if(!silent) toast("位置已保存");
}
$("#btnPosition").addEventListener("click", enterPos);
$("#posOverlay").addEventListener("click", exitPos);
$("#fabX").addEventListener("input", e=>{
  state.settings.fabX = +e.target.value; save(); applySettings();
});
$("#fabY").addEventListener("input", e=>{
  state.settings.fabY = +e.target.value; save(); applySettings();
});
(function(){
  const fab=$("#fab"); let drag=false;
  fab.addEventListener("pointerdown", e=>{
    if(!posMode) return;
    drag=true; e.preventDefault();
    try{ fab.setPointerCapture(e.pointerId); }catch(_){}
  });
  fab.addEventListener("pointermove", e=>{
    if(!drag || !posMode) return;
    const a=ihArea();
    state.settings.fabX=Math.round(Math.min(98,Math.max(2, e.clientX/a.w*100)));
    state.settings.fabY=Math.round(Math.min(98,Math.max(2, (e.clientY-a.top)/a.h*100)));
    ihPlaceFab();
    $("#fabXLabel").textContent=state.settings.fabX;
    $("#fabYLabel").textContent=state.settings.fabY;
  });
  fab.addEventListener("pointerup", ()=>{ drag=false; });
})();

/* 数据管理 */
$("#btnExport").addEventListener("click", ()=>{
  const json = JSON.stringify(state,null,2);
  if(window.AndroidShell && typeof AndroidShell.saveText === "function"){
    AndroidShell.saveText("局域网传输中枢-信息备份.json", json);
    toast("请选择保存位置");
    return;
  }
  const blob=new Blob([json],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download="局域网传输中枢-信息备份.json"; a.click();
  URL.revokeObjectURL(a.href); toast("已导出");
});
$("#btnImport").addEventListener("click", ()=>$("#importFile").click());
$("#importFile").addEventListener("change", e=>{
  const f=e.target.files[0]; if(!f) return;
  const rd=new FileReader();
  rd.onload=()=>{
    try{
      const p=JSON.parse(rd.result);
      if(!Array.isArray(p.items)) throw 0;
      state.items=p.items; Object.assign(state.settings, p.settings||{});
      save(); applySettings(); renderChipPick(); render(); toast("导入成功");
    }catch(_){ toast("导入失败：文件格式不正确"); }
  };
  rd.readAsText(f); e.target.value="";
});
$("#btnClear").addEventListener("click", ()=>{
  if(confirm("确定清空全部信息与归档？此操作不可恢复。")){
    state.items=[]; save(); render(); toast("已清空");
  }
});


/* ================= 坚果云备份（WebDAV） ================= */
function nutCfg(){
  state.settings.nutstore = {
    url: $("#nutUrl").value.trim() || "https://dav.jianguoyun.com/dav/",
    user: $("#nutUser").value.trim(),
    pass: $("#nutPass").value,
    path: $("#nutPath").value.trim() || "信息管理中枢/backup.json"
  };
  save(); return state.settings.nutstore;
}
function nutTarget(c){
  const base = c.url.endsWith("/") ? c.url : c.url + "/";
  const seg = (c.path||"backup.json").split("/").filter(Boolean).map(encodeURIComponent).join("/");
  return base + seg;
}
const nutAuth = c => "Basic " + btoa(unescape(encodeURIComponent(c.user + ":" + c.pass)));
function setNutHint(msg){ $("#nutHint").textContent = msg; }
const NUT_BROWSER_HINT = "浏览器预览受跨域策略限制，无法直连坚果云；装本应用的 APK 即可正常备份，或改用「数据 → 导出」。";
function nutErrMsg(e){
  const s = String((e && e.message) || e || "");
  if(/Failed to fetch|NetworkError|Load failed|CORS|cross-origin/i.test(s)) return NUT_BROWSER_HINT;
  if(/Unable to resolve host|UnknownHost|EHOSTUNREACH|ENETUNREACH/i.test(s)) return "网络不可用或域名无法解析";
  if(/timeout|timed out|Timeout/i.test(s)) return "连接超时，请检查网络后重试";
  if(/SSL|certificate|Cert/i.test(s)) return "证书校验失败：" + s;
  return s || "未知错误";
}
/* 请求层：安卓壳走原生 HTTP（绕开浏览器跨域限制），浏览器走 fetch */
async function nutWebdav(method, c, body){
  const url = nutTarget(c), auth = nutAuth(c);
  const b = nativeShell();
  if(b && typeof b.webdav === "function"){
    const raw = b.webdav(method, url, auth, body==null ? "" : body);
    let r; try{ r=JSON.parse(raw); }catch(_){ throw new Error("原生请求无响应"); }
    if(r && r.error) throw new Error(r.error);
    const st = Number(r && r.status) || 0;
    return { status: st, ok: st>=200 && st<300, text: (r && r.text) || "" };
  }
  const init = { method: method, headers:{ Authorization: auth } };
  if(body != null){ init.headers["Content-Type"]="application/json;charset=utf-8"; init.body=body; }
  const res = await fetch(url, init);
  let text=""; try{ text = await res.text(); }catch(_){}
  return { status: res.status, ok: res.ok, text: text };
}
$("#btnNutTest").addEventListener("click", async ()=>{
  const c=nutCfg();
  if(!c.user || !c.pass){ toast("请先填写账号与应用密码"); return; }
  setNutHint("测试中…");
  try{
    const r = await nutWebdav("GET", c);
    if(r.status===401 || r.status===403){ setNutHint("连接失败：" + r.status + "，账号或应用密码错误"); toast("账号或应用密码错误"); }
    else if(r.status===404){ setNutHint("连接成功 · 云端暂无备份文件，可直接上传"); toast("连接正常"); }
    else if(r.ok){ setNutHint("连接成功 · 云端已有备份文件"); toast("连接正常"); }
    else setNutHint("连接异常：HTTP " + r.status);
  }catch(e){
    setNutHint("连接失败：" + nutErrMsg(e));
    toast("测试未完成");
  }
});
$("#btnNutUpload").addEventListener("click", async ()=>{
  const c=nutCfg();
  if(!c.user || !c.pass){ toast("请先填写账号与应用密码"); return; }
  setNutHint("上传中…");
  try{
    const r = await nutWebdav("PUT", c, JSON.stringify(state));
    if(r.ok || r.status===201 || r.status===204){
      setNutHint("已上传 · " + fmtTime(Date.now())); toast("已备份到坚果云");
    }else if(r.status===401 || r.status===403){ setNutHint("上传失败：" + r.status + "，账号或应用密码错误"); toast("账号或应用密码错误"); }
    else if(r.status===409){ setNutHint("上传失败：409，云端目录无法创建，请检查「备份文件」路径"); }
    else if(r.status===507){ setNutHint("上传失败：507，坚果云空间不足"); }
    else setNutHint("上传失败：HTTP " + r.status);
  }catch(e){
    setNutHint("上传失败：" + nutErrMsg(e));
    toast("上传未完成");
  }
});
$("#btnNutDownload").addEventListener("click", async ()=>{
  const c=nutCfg();
  if(!c.user || !c.pass){ toast("请先填写账号与应用密码"); return; }
  if(!confirm("从坚果云恢复将覆盖当前全部信息，继续？")) return;
  setNutHint("下载中…");
  try{
    const r = await nutWebdav("GET", c);
    if(r.status===401 || r.status===403){ setNutHint("恢复失败：" + r.status + "，账号或应用密码错误"); return; }
    if(r.status===404){ setNutHint("恢复失败：云端还没有备份文件，请先上传"); return; }
    if(!r.ok){ setNutHint("恢复失败：HTTP " + r.status); return; }
    const p = JSON.parse(r.text);
    if(!Array.isArray(p.items)) throw new Error("bad");
    state.items = p.items;
    if(p.settings) Object.assign(state.settings, p.settings);
    if(!Array.isArray(state.settings.accounts)) state.settings.accounts=[];
    save(); applySettings(); renderChipPick(); renderOptManage(); render();
    setNutHint("已从云端恢复 · " + fmtTime(Date.now())); toast("恢复成功");
  }catch(e){
    setNutHint("恢复失败：" + (/bad/.test(String(e&&e.message)) ? "文件格式不正确" : nutErrMsg(e)));
    toast("恢复未完成");
  }
});
(function initNut(){
  const n = state.settings.nutstore || {};
  $("#nutUrl").value = n.url || "https://dav.jianguoyun.com/dav/";
  $("#nutUser").value = n.user || "";
  $("#nutPass").value = n.pass || "";
  $("#nutPath").value = n.path || "信息管理中枢/backup.json";
  ["#nutUrl","#nutUser","#nutPass","#nutPath"].forEach(sel=>{
    $(sel).addEventListener("change", ()=>nutCfg());
  });
})();

/* 坚果云备份面板：默认折叠，点击标题展开（本次会话内记住状态） */
let nutOpen = false;
function applyNutOpen(){
  $("#panelNut").classList.toggle("open", nutOpen);
  $("#nutToggle").setAttribute("aria-expanded", nutOpen ? "true" : "false");
}
$("#nutToggle").addEventListener("click", ()=>{
  nutOpen = !nutOpen;
  applyNutOpen();
});
applyNutOpen();


/* ================= 截图 OCR（快递信息提取） ================= */
/* 引擎与语言包均按需加载，失败自动切换镜像；首次约 1.7MB，之后走缓存 */
const OCR_SRC = [
  "https://registry.npmmirror.com/tesseract.js/5.1.1/files/dist",
  "https://unpkg.com/tesseract.js@5.1.1/dist",
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist"
];
const OCR_CORE = [
  "https://registry.npmmirror.com/tesseract.js-core/5.1.0/files",
  "https://unpkg.com/tesseract.js-core@5.1.0",
  "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0"
];
const OCR_LANG = [
  "https://tessdata.projectnaptha.com/4.0.0_fast",
  "https://gcore.jsdelivr.net/gh/naptha/tessdata@gh-pages/4.0.0_fast"
];
let ocrWorker = null, ocrSrcIdx = 0, ocrBusy = false, ocrLastPhone = null;

function loadScript(src){
  return new Promise((res, rej)=>{
    const el = document.createElement("script");
    el.src = src; el.async = true;
    el.onload = ()=>res(); el.onerror = ()=>rej(new Error("load fail"));
    document.head.appendChild(el);
  });
}
async function ensureOcrLib(){
  if(window.Tesseract) return window.Tesseract;
  let err = null;
  for(let i=0;i<OCR_SRC.length;i++){
    try{
      await loadScript(OCR_SRC[i] + "/tesseract.min.js");
      if(window.Tesseract){ ocrSrcIdx = i; return window.Tesseract; }
    }catch(e){ err = e; }
  }
  throw err || new Error("OCR 引擎加载失败");
}
function setOcrBar(pct){ const f=$("#ocrFill"); if(f) f.style.width = Math.max(0,Math.min(100,pct))+"%"; }
function ocrSetStatus(msg){ const t=$("#ocrTip"); if(t) t.innerHTML = esc(msg); }
async function ocrRecognize(file, onStatus){
  if(!ocrWorker){
    const T = await ensureOcrLib();
    onStatus && onStatus("加载识别模型…");
    ocrWorker = await T.createWorker("chi_sim", 1, {
      workerPath: OCR_SRC[ocrSrcIdx] + "/worker.min.js",
      corePath: OCR_CORE[ocrSrcIdx] || OCR_CORE[0],
      langPath: OCR_LANG[0],
      gzip: true,
      logger: m=>{
        if(m.status === "recognizing text"){ setOcrBar(Math.round((m.progress||0)*100)); }
        else if(/loading language|initializing|loading tesseract/i.test(m.status||"")){ setOcrBar(12); }
      }
    });
  }
  const { data } = await ocrWorker.recognize(file);
  return data.text || "";
}

/* ---- 文本归一化与关键词解析 ---- */
function normText(t){
  let x = String(t||"").replace(/\r/g,"\n").replace(/[|｜]/g," ");
  for(let i=0;i<4;i++) x = x.replace(/([\u4e00-\u9fa5]) (?=[\u4e00-\u9fa5])/g,"$1");
  return x.replace(/[ \t]{2,}/g," ").trim();
}
const ADDR_HINT = /[路号省市区县街镇村公]/;
const CARRIER_KEYS = [
  ["极兔速递", ["极兔","极免","免速递","兔速递","J&T"]],
  ["顺丰速运", ["顺丰","丰速运"]],
  ["京东物流", ["京东物流","京东快递","京尊达"]],
  ["中通快递", ["中通"]],
  ["圆通速递", ["圆通"]],
  ["申通快递", ["申通"]],
  ["韵达快递", ["韵达"]],
  ["中国邮政", ["中国邮政","邮政","EMS"]],
  ["德邦快递", ["德邦"]],
  ["菜鸟驿站", ["菜鸟"]],
  ["丰巢", ["丰巢"]]
];
function findCarrier(t){
  const U = t.toUpperCase();
  for(const [name,keys] of CARRIER_KEYS){
    if(keys.some(k=> U.includes(k.toUpperCase()) || t.includes(k))) return name;
  }
  return "";
}
function findTracking(t){
  const pats = [
    /(?:运单号|快递单号|快递号|物流单号|单号)[:：\s]*([A-Za-z0-9]{8,24})/,
    /\b(?:JT|SF|YT|YD|ZTO|STO|JD|DP|DB|EMS|YTO)[A-Z0-9]{8,20}\b/i,
    /\b[A-Z]{2}\d{9,20}\b/i,
    /\b\d{12,18}\b/
  ];
  for(const re of pats){
    const m = t.match(re);
    if(m){
      const v = (m[1]||m[0]).replace(/[^A-Za-z0-9]/g,"");
      if(v.length>=8) return v.toUpperCase();
    }
  }
  return "";
}
function findPhone(t){
  let m = t.match(/(?<!\d)(1[3-9]\d{9})(?!\d)/);
  if(m) return { digit:m[1], prefix:m[1].slice(0,3), suffix:m[1].slice(7), masked:false };
  m = t.match(/(?<!\d)(1[3-9]\d{0,2})[\s#＊*·.．xX]{2,8}(\d{2,4})(?!\d)/);
  if(m){
    const pre = m[1].replace(/\D/g,""), suf = m[2];
    if(pre.length>=2 && suf.length>=2)
      return { prefix:pre.slice(0,3), suffix:suf, masked:true, display:pre.slice(0,3)+"****"+suf };
  }
  return null;
}
function findRecipient(t){
  for(const line of t.split("\n")){
    const ph = findPhone(line);
    if(!ph) continue;
    const mm = ph.masked ? line.match(/1[3-9][\d#＊*·.．xX \s]{2,10}\d{2,4}/) : null;
    const key = ph.masked ? (mm? mm[0] : "") : ph.digit;
    if(!key) continue;
    const before = line.slice(0, line.indexOf(key)).trim()
      .replace(/^(收货人|收件人|联系人|收方|姓名)\s*[：:]?/,"");
    const cn = before.match(/([\u4e00-\u9fa5]{2,4})\s*[：:]?$/);
    if(cn && !ADDR_HINT.test(cn[1])) return cn[1];
  }
  const m = t.match(/(?:收货人|收件人|联系人)\s*[：:]?\s*([\u4e00-\u9fa5]{2,6})/);
  if(m && !ADDR_HINT.test(m[1])) return m[1];
  return "";
}
function tidyAddr(s){
  return String(s||"")
    .replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/,"")
    .replace(/^[收寄址]\s*/,"")
    .replace(/["“”'’]/g,"")
    .replace(/\s*(号码保护中|已通过虚拟号码发货|虚拟号码|复制|联系物流|查看.*)$/,"")
    .trim();
}
function findAddress(t){
  const lines = t.split("\n").map(x=>x.trim()).filter(Boolean);
  for(const l of lines){
    const m = l.match(/(?:收货地址|收件地址|地址|送至|寄至|送到)\s*[：:]?\s*(.{4,})/);
    if(m) return tidyAddr(m[1]);
  }
  for(const l of lines){
    const s = tidyAddr(l);
    if(/(省|市|区|县)/.test(s) && /(路|街|号|道|镇|村|大厦|公司|小区|广场|园区|楼|室)/.test(s)) return s;
  }
  for(const l of lines){
    const s = tidyAddr(l);
    if(s.length>=6 && s.length<=60 &&
       /(路|街|号|道|镇|村|大厦|公司|小区|广场|园区|楼|室)/.test(s) &&
       !/(单号|运单|快递|物流|取件|验证码)/.test(s)) return s;
  }
  return "";
}
function parseCourierText(raw){
  const text = normText(raw);
  const p = { carrier:findCarrier(text), tracking:findTracking(text), phone:findPhone(text) };
  p.recipient = findRecipient(text);
  p.address = findAddress(text);
  p.isParcel = !!(p.tracking || p.phone || /快递|运单|物流|包裹|揽收|派送|签收|送达/.test(text));
  p.type = p.isParcel ? "快递" : "备忘";
  return p;
}

/* ---- 代金券 / 卡券解析 ---- */
const VOUCHER_BRANDS = [
  ["古茗", ["古茗","goodme"]],
  ["蜜雪冰城", ["蜜雪冰城","蜜雪"]],
  ["瑞幸咖啡", ["瑞幸","luckin"]],
  ["星巴克", ["星巴克","starbucks"]],
  ["喜茶", ["喜茶","heytea"]],
  ["奈雪的茶", ["奈雪","nayuki"]],
  ["茶百道", ["茶百道"]],
  ["沪上阿姨", ["沪上阿姨"]],
  ["霸王茶姬", ["霸王茶姬"]],
  ["库迪咖啡", ["库迪","cotti"]],
  ["塔斯汀", ["塔斯汀"]],
  ["麦当劳", ["麦当劳","mcdonald"]],
  ["肯德基", ["肯德基","kfc"]]
];
function findVoucherBrand(t){
  const U = t.toUpperCase();
  for(const [name,keys] of VOUCHER_BRANDS){
    if(keys.some(k=>U.includes(k.toUpperCase()))) return name;
  }
  return "";
}
const amountClean = v => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n*100)/100) : String(v||"");
};
function findVoucherAmount(t){
  const pats = [
    /(\d+(?:\.\d+)?)\s*元代金券/,
    /代金券[^\d\n]{0,6}(\d+(?:\.\d+)?)\s*元/,
    /(?:面额|金额)[^\d\n]{0,4}(\d+(?:\.\d+)?)/,
    /(?:立减|减)\s*(\d+(?:\.\d+)?)\s*元/,
    /(\d+(?:\.\d+)?)\s*元(?:优惠券|券|红包)?/
  ];
  for(const re of pats){
    const m = t.match(re);
    if(m && m[1]) return amountClean(m[1]);
  }
  return "";
}
function findVoucherExpiry(t){
  let m = t.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if(!m) return "";
  const pad = n => String(n).padStart(2,"0");
  return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
}
/* 取「标签：值」同行值，同行为空时向下看 1~2 行 */
const SEC_LABELS = /^(使用说明|适用商品|适用门店|适用渠道|下单方式|优惠说明|活动规则|退款说明|使用规则|温馨提示)$/;
function lineAfter(t, labelRe){
  const lines = t.split("\n").map(x=>x.trim()).filter(Boolean);
  for(let i=0;i<lines.length;i++){
    const m = lines[i].match(labelRe);
    if(!m) continue;
    const tail = lines[i].slice(m.index + m[0].length).replace(/^[：:\s]+/,"").trim();
    if(tail) return tail;
    for(let j=i+1;j<Math.min(lines.length,i+3);j++){
      const nx = lines[j].trim();
      if(nx && !SEC_LABELS.test(nx)) return nx;
    }
  }
  return "";
}
function canonicalChannel(s){
  if(/微信/.test(s)) return "微信小程序";
  if(/支付宝/.test(s)) return "支付宝小程序";
  if(/抖音/.test(s)) return "抖音小程序";
  if(/门店|到店|线下/.test(s)) return "线下门店";
  return "";
}
function findVoucherChannels(t){
  const seg = lineAfter(t, /适用渠道/);
  const out = [];
  if(seg){
    seg.split(/[，,、;；\/|]+/).forEach(x=>{
      const c = canonicalChannel(x);
      if(c && !out.includes(c)) out.push(c);
    });
    if(!out.length){ const c = canonicalChannel(seg); if(c) out.push(c); }
  }
  if(!out.length){
    ["微信小程序","支付宝小程序","抖音小程序"].forEach(c=>{ if(t.includes(c)) out.push(c); });
  }
  return out;
}
function findVoucherMethods(t){
  const seg = lineAfter(t, /下单方式|购买方式|取货方式|配送方式/);
  const src = seg || t;
  const out = [];
  if(/自提|自取|到店取|门店取|堂食/.test(src)) out.push("自取");
  if(/外卖|外送|配送|送货/.test(src)) out.push("外卖");
  return out;
}
function parseVoucherText(raw){
  const text = normText(raw);
  const brand = findVoucherBrand(text);
  const amount = findVoucherAmount(text);
  return {
    isVoucher: true,
    platform: brand,
    amount,
    expiry: findVoucherExpiry(text),
    channels: findVoucherChannels(text),
    methods: findVoucherMethods(text),
    title: (brand||"") + (amount ? amount+"元" : "") + "代金券"
  };
}
/* 统一入口：先判别券，再走快递 */
function parseAnyText(raw){
  const text = normText(raw);
  const looksVoucher = /代金券|优惠券|卡券|现金券|兑换券|立减|满\s*\d+(?:\.\d+)?\s*元?\s*减/.test(text);
  const looksParcel = /运单号|快递单号|取件码|派送|签收|揽收|物流单号|待取件/.test(text);
  return (looksVoucher && !looksParcel) ? parseVoucherText(text) : parseCourierText(text);
}
function parsedCount(p){
  if(!p) return 0;
  if(p.isVoucher){
    return [p.platform,p.amount,p.expiry].filter(Boolean).length + (p.channels||[]).length + (p.methods||[]).length;
  }
  return [p.carrier,p.tracking,p.recipient,p.address].filter(Boolean).length;
}

/* ---- 结果回填 ---- */
function applyPhone(ph){
  const accts = (state.settings.accounts||[]).filter(Boolean);
  const disp = ph.digit ? maskAccount(ph.digit) : (ph.prefix+"****"+ph.suffix);
  ocrLastPhone = ph;
  const hit = ph.digit ? accts.find(a=>a===ph.digit)
                       : accts.find(a=>a.startsWith(ph.prefix) && a.endsWith(ph.suffix));
  if(hit){
    ph.matched = hit;
    $("#selAcct")._set(hit);
    $("#acctHint").className = "acct-hint";
    $("#acctHint").innerHTML = `已匹配账号选项 · 显示 <b>${esc(maskAccount(hit))}</b>`;
    return true;
  }
  $("#selAcct")._set("");
  $("#selAcct").classList.add("is-err");
  $("#acctHint").className = "acct-hint hint-err";
  $("#acctHint").innerHTML = ph.digit
    ? `未在账号选项中找到 <b>${esc(disp)}</b> · <button type="button" class="btn" id="btnAddOcrAcct">加入账号选项</button>`
    : `截图手机号已脱敏（${esc(disp)}），未匹配到账号选项 · 请在设置中补全完整号码`;
  return false;
}
function ocrChipsHTML(p, phoneOk){
  const chips = [];
  if(p.isVoucher){
    if(p.platform) chips.push(`<span class="ocr-chip hit">${esc(p.platform)}</span>`);
    if(p.amount) chips.push(`<span class="ocr-chip hit">面额 ${esc(p.amount)} 元</span>`);
    if(p.expiry) chips.push(`<span class="ocr-chip hit">至 ${esc(p.expiry)}</span>`);
    (p.channels||[]).forEach(c=>chips.push(`<span class="ocr-chip hit">${esc(c)}</span>`));
    (p.methods||[]).forEach(m=>chips.push(`<span class="ocr-chip hit">${esc(m)}</span>`));
    return chips.length ? chips.join("") : `<span class="ocr-chip miss">未识别到代金券信息，可手动填写</span>`;
  }
  if(p.carrier) chips.push(`<span class="ocr-chip hit">${esc(p.carrier)}</span>`);
  if(p.tracking) chips.push(`<span class="ocr-chip hit">${esc(p.tracking)}</span>`);
  if(p.recipient) chips.push(`<span class="ocr-chip hit">收货人 ${esc(p.recipient)}</span>`);
  if(p.phone){
    const disp = p.phone.matched ? maskAccount(p.phone.matched)
      : (p.phone.digit ? maskAccount(p.phone.digit) : p.phone.display);
    chips.push(`<span class="ocr-chip ${phoneOk?"hit":"miss"}">手机 ${esc(disp)}</span>`);
  }
  if(p.address) chips.push(`<span class="ocr-chip hit">${esc(p.address.length>18? p.address.slice(0,18)+"…" : p.address)}</span>`);
  return chips.length ? chips.join("") : `<span class="ocr-chip miss">未识别到快递信息，可手动填写</span>`;
}
function applyParsed(p){
  if(!p) return;
  if(p.isVoucher){
    const ty = $("#selType").dataset.val||"";
    /* 类型自动选取「代金券」；平台补全（古茗等） */
    if(!ty || BUILTIN_TYPES.includes(ty)) $("#selType")._set("代金券");
    if(p.platform && !($("#selPlat").dataset.val||"")) $("#selPlat")._set(p.platform);
    if(p.amount) $("#fAmount").value = p.amount;
    if(p.expiry) $("#fExpiry").value = p.expiry;
    if(p.channels && p.channels.length) setChips("#vChannels", p.channels);
    if(p.methods && p.methods.length) setChips("#vMethods", p.methods);
    const curTitle = $("#fTitle").value.trim();
    if(p.title && (!curTitle || /代金券$/.test(curTitle))) $("#fTitle").value = p.title;
  }else{
    if(p.type && !($("#selType").dataset.val||"")) $("#selType")._set(p.type);
    if(p.carrier) $("#fCarrier").value = p.carrier;
    if(p.tracking) $("#fTracking").value = p.tracking;
    if(p.recipient) $("#fRecipient").value = p.recipient;
    if(p.address) $("#fAddr").value = p.address;
  }
  const ok = p.phone ? applyPhone(p.phone) : false;
  $("#ocrRes").innerHTML = ocrChipsHTML(p, ok);
  $("#ocrRes").classList.remove("hide");
  syncParcelRow(); syncVoucherRow(); refreshHints(); updateTitlePlaceholder();
}

/* ---- 表单联动 / 校验 ---- */
function isParcelType(t){ return /快递|包裹|物流/.test(t||""); }
function isVoucherType(t){ return /代金券|券/.test(t||""); }
function chipVals(sel){ return [...document.querySelectorAll(sel+" button.on")].map(b=>b.dataset.v); }
function setChips(sel, vals){
  const set = new Set(vals||[]);
  document.querySelectorAll(sel+" button").forEach(b=>b.classList.toggle("on", set.has(b.dataset.v)));
}
function syncParcelRow(){
  const show = isParcelType($("#selType").dataset.val||"") ||
    !!($("#fCarrier").value.trim()||$("#fTracking").value.trim()||
       $("#fRecipient").value.trim()||$("#fAddr").value.trim());
  $("#rowParcel").classList.toggle("hide", !show);
}
function syncVoucherRow(){
  const show = isVoucherType($("#selType").dataset.val||"") ||
    !!($("#fAmount").value.trim()||$("#fExpiry").value.trim()||
       chipVals("#vChannels").length||chipVals("#vMethods").length);
  $("#rowVoucher").classList.toggle("hide", !show);
}
function refreshHints(){
  const ty = $("#selType").dataset.val||"";
  const bad = !!ty && !(state.settings.types||[]).includes(ty);
  $("#selType").classList.toggle("is-err", bad);
  $("#typeHint").className = "acct-hint" + (bad ? " hint-err" : "");
  $("#typeHint").textContent = bad ? `类型「${ty}」不在设置的类型选项里，请到设置 → 类型选项 添加` : "";
}
function updateTitlePlaceholder(){
  if($("#fTitle").readOnly){ $("#fTitle").placeholder = "未打开「打开文本」· 只读"; return; }
  const pl = $("#selPlat").dataset.val||"", ty = $("#selType").dataset.val||"";
  $("#fTitle").placeholder = (pl && ty) ? pl+ty : "如：抖音快递取件码";
}
function autoGrow(el){
  el.style.height = "auto";
  const max = 200;
  const h = Math.min(el.scrollHeight, max);
  el.style.height = Math.max(h, 35) + "px";
  el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
}
function flagErr(el){
  if(!el) return;
  el.classList.add("is-err");
  try{ el.animate([{transform:"translateX(-3px)"},{transform:"translateX(3px)"},{transform:"none"}],{duration:180}); }catch(e){}
}
function resetOcr(){
  const res=$("#ocrRes");
  if(res){ res.classList.add("hide"); res.innerHTML=""; }
  $("#ocrBar").classList.add("hide"); setOcrBar(0);
  const paste=$("#ocrPaste");
  paste.value=""; paste.classList.add("hide");
  ocrSetStatus("点击选择截图，也可按 Ctrl+V 粘贴，或拖拽图片到这里");
  $("#ocrTip").innerHTML = '点击选择截图，也可 <b>Ctrl+V 粘贴</b> 或拖拽图片到这里';
}

/* ---- UI 事件 ---- */
async function handleOcrImage(file){
  if(ocrBusy){ toast("正在识别，请稍候"); return; }
  ocrBusy = true;
  $("#ocrBar").classList.remove("hide");
  $("#ocrRes").classList.add("hide");
  setOcrBar(6);
  ocrSetStatus("准备识别…");
  try{
    const text = await ocrRecognize(file, s=>ocrSetStatus(s));
    setOcrBar(100);
    if(!text.trim()){
      ocrSetStatus("未识别到文字，可换一张更清晰的截图");
      $("#ocrPaste").classList.remove("hide");
      return;
    }
    const p = parseAnyText(text);
    applyParsed(p);
    $("#ocrPaste").value = text.slice(0, 4000);
    ocrSetStatus("识别完成 · 已提取 " + parsedCount(p) + " 项，可下方核对修改");
  }catch(err){
    ocrWorker = null;
    ocrSetStatus("识别失败：引擎或语言包未能下载（网络受限）。可把识别文字粘贴到下方输入框");
    $("#ocrPaste").classList.remove("hide");
    toast("OCR 未完成，可用文字方式提取");
  }finally{
    ocrBusy = false;
    setTimeout(()=>$("#ocrBar").classList.add("hide"), 400);
  }
}
(function initOcr(){
  const box=$("#ocrBox"), file=$("#ocrFile"), paste=$("#ocrPaste");
  $("#ocrZone").addEventListener("click", ()=>{ if(!ocrBusy) file.click(); });
  file.addEventListener("change", e=>{
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if(f) handleOcrImage(f);
  });
  ["dragenter","dragover"].forEach(ev=>box.addEventListener(ev, e=>{ e.preventDefault(); box.classList.add("drag"); }));
  ["dragleave","drop"].forEach(ev=>box.addEventListener(ev, e=>{ e.preventDefault(); box.classList.remove("drag"); }));
  box.addEventListener("drop", e=>{
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if(f) handleOcrImage(f);
  });
  document.addEventListener("paste", e=>{
    if(!$("#editOverlay").classList.contains("show") || editKind!=="text") return;
    const items = [...((e.clipboardData && e.clipboardData.items) || [])];
    const img = items.find(i=>i.type && i.type.startsWith("image/"));
    if(!img) return;
    const f = img.getAsFile();
    if(f){ e.preventDefault(); handleOcrImage(f); }
  });
  let tmr = null;
  paste.addEventListener("input", ()=>{
    clearTimeout(tmr);
    tmr = setTimeout(()=>{
      const v = paste.value.trim();
      if(v.length >= 6) applyParsed(parseAnyText(v));
    }, 400);
  });
  /* 类型 / 平台变更联动 */
  $("#selType")._onChange = ()=>{ syncParcelRow(); syncVoucherRow(); refreshHints(); updateTitlePlaceholder(); };
  $("#selPlat")._onChange = ()=>{ updateTitlePlaceholder(); };
  /* 代金券渠道 / 下单方式：多选胶囊 */
  ["#vChannels","#vMethods"].forEach(sel=>{
    $(sel).addEventListener("click", e=>{
      const b = e.target.closest("button[data-v]"); if(!b) return;
      b.classList.toggle("on");
      syncVoucherRow();
    });
  });
  ["#fAmount","#fExpiry"].forEach(sel=>{
    $(sel).addEventListener("input", syncVoucherRow);
    $(sel).addEventListener("change", syncVoucherRow);
  });
  /* 手机号加入账号选项 */
  document.addEventListener("click", e=>{
    const b = e.target.closest("#btnAddOcrAcct");
    if(!b) return;
    const v = ocrLastPhone && ocrLastPhone.digit;
    if(!v){ toast("请先补全完整手机号"); return; }
    if(!(state.settings.accounts||[]).includes(v)){
      state.settings.accounts = [...(state.settings.accounts||[]), v];
      save(); renderOptManage();
    }
    $("#selAcct")._set(v);
    $("#acctHint").className = "acct-hint";
    $("#acctHint").innerHTML = `已加入账号选项 · 显示 <b>${esc(maskAccount(v))}</b>`;
    toast("已加入账号选项");
  });
})();

/* ================= 启动 ================= */
applySettings();
renderChipPick();
syncParcelRow(); syncVoucherRow(); refreshHints();
renderOptManage();
render();
ihShowTab("info");
})();
