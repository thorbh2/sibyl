import { makeReader, write, connectWallet, activeAccount, balanceOf, short, toGen, GEN, fmtErr }
  from "../shared/genlayer-lite.js";

const CONTRACT = "0xeefA6242387E4aEF1cbD7092EE78a7f43B6b2359";
const { read } = makeReader(CONTRACT);
const S_OPEN = 0, S_ACTIVE = 1, S_PAID = 2, S_CLOSED = 3, S_CANCELLED = 4;
const STLABEL = ["Open", "Active", "Paid out", "Closed", "Cancelled"];
const PCLS = ["ps-open", "ps-active", "ps-paid", "ps-closed", "ps-cancelled"];
const CARDCLS = ["open", "active", "paid", "closed", "open"];
let account = null, policies = [];
const $ = (id) => document.getElementById(id);
const esc = (s) => (s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

$("contractLink").textContent = "Contract " + short(CONTRACT) + " \u2197";

function toast(msg, kind = "", title = "sibyl") {
  const el = document.createElement("div"); el.className = "toast " + kind;
  el.innerHTML = `<span class="tt">${title}</span>`; el.appendChild(document.createTextNode(msg));
  $("log").appendChild(el); setTimeout(() => el.remove(), kind === "err" ? 15000 : 5000);
}

async function refreshWallet() {
  account = await activeAccount();
  const slot = $("walletslot");
  if (account) { let bal = 0n; try { bal = await balanceOf(account); } catch (_) {} slot.innerHTML = `<span class="mono" style="font-size:13px;color:var(--grey)">${short(account)} \u00b7 ${toGen(bal)} GEN</span>`; }
  else { slot.innerHTML = `<button class="btn ghost sm" id="connectBtn">Connect</button>`; $("connectBtn").onclick = doConnect; }
}
async function doConnect() { try { account = await connectWallet(); toast("Connected on studionet.", "ok"); await refreshWallet(); } catch (e) { toast(fmtErr(e), "err"); } }
async function ensureWallet() { if (!account) account = await connectWallet(); await refreshWallet(); }

async function load() {
  try {
    const count = Number(await read("get_policy_count"));
    const out = [];
    for (let i = 0; i < count; i++) out.push({ id: i, ...(await read("get_policy", [i])) });
    policies = out; renderList(); renderCard();
    $("polCount").textContent = count + (count === 1 ? " policy" : " policies");
    $("stActive").textContent = out.filter((p) => Number(p.status) === S_ACTIVE).length;
    const locked = out.filter((p) => Number(p.status) === S_ACTIVE).reduce((a, p) => a + BigInt(p.payout), 0n);
    $("stLocked").textContent = toGen(locked.toString());
    $("stSettled").textContent = out.filter((p) => [S_PAID, S_CLOSED].includes(Number(p.status))).length;
  } catch (e) { $("polList").innerHTML = `<div class="p-empty">Could not reach the chain. ${fmtErr(e)}</div>`; }
}

function renderCard() {
  const feat = policies.find((p) => Number(p.status) === S_PAID) || policies[policies.length - 1];
  if (!feat) { $("pcDesc").textContent = "No policies yet"; $("pcCond").textContent = "-"; return; }
  const st = Number(feat.status);
  $("pcDesc").textContent = feat.description;
  $("pcCond").textContent = feat.trigger_condition;
  $("pcPremium").textContent = toGen(feat.premium);
  $("pcPayout").textContent = toGen(feat.payout);
  const el = $("pcStatus"); el.textContent = STLABEL[st]; el.className = "pc-status " + CARDCLS[st];
}

function renderList() {
  const el = $("polList");
  if (!policies.length) { el.innerHTML = `<div class="p-empty">No policies yet. Open the first one.</div>`; return; }
  el.innerHTML = "";
  [...policies].reverse().forEach((p) => {
    const st = Number(p.status);
    const row = document.createElement("div"); row.className = "pol";
    row.innerHTML = `<div class="pol-l">
        <div class="pol-desc">${esc(p.description)}</div>
        <div class="pol-cond">Pays out if <b>${esc(p.trigger_condition)}</b></div>
      </div>
      <div class="pol-r"><span class="pol-amt">${toGen(p.payout)} <small>GEN</small></span><span class="pstatus ${PCLS[st]}">${STLABEL[st]}</span></div>
      ${([S_PAID, S_CLOSED].includes(st) && p.rationale) ? `<div class="pol-reason">${esc(p.rationale)}</div>` : ""}`;
    row.onclick = () => openDetail(p.id);
    el.appendChild(row);
  });
}

function openDrawer() { $("scrim").classList.add("on"); $("drawer").classList.add("on"); }
function closeDrawer() { $("scrim").classList.remove("on"); $("drawer").classList.remove("on"); }

function openNew() {
  $("drawerTitle").textContent = "Open a policy";
  $("drawerBody").innerHTML = `
    <div class="wiz">
      <div class="wz"><span class="wz-n">1</span><div class="wz-b"><h4>What are you insuring?</h4><input id="nDesc" maxlength="90" placeholder="Flight delay cover for AA100" /></div></div>
      <div class="wz"><span class="wz-n">2</span><div class="wz-b"><h4>What triggers a payout?</h4><textarea id="nCond" placeholder="Flight AA100 on 2025-06-20 was delayed by more than 2 hours"></textarea></div></div>
      <div class="wz"><span class="wz-n">3</span><div class="wz-b"><h4>Where can it be read?</h4><input id="nUrl" placeholder="https://flightstats.com/..." /></div></div>
      <div class="wz"><span class="wz-n">4</span><div class="wz-b"><h4>Premium and payout</h4><div class="wz-row"><input id="nPremium" type="number" min="0" step="0.1" value="1" placeholder="premium" /><input id="nPayout" type="number" min="0" step="0.5" value="5" placeholder="payout" /></div></div></div>
      <button class="btn primary block" id="createBtn">Open policy & pay premium</button>
    </div>`;
  $("createBtn").onclick = doCreate; openDrawer();
}

function openDetail(id) {
  const p = policies.find((x) => x.id === id); if (!p) return;
  const st = Number(p.status);
  const isHolder = account && account.toLowerCase() === p.holder.toLowerCase();
  $("drawerTitle").textContent = "Policy #" + id;
  let verdict = "";
  if (st === S_PAID) verdict = `<div class="verdict-box vb-ok"><b>Paid out to the holder.</b> ${p.rationale ? esc(p.rationale) : "The trigger condition was read as true."}</div>`;
  if (st === S_CLOSED) verdict = `<div class="verdict-box vb-no"><b>Closed, no payout.</b> ${p.rationale ? esc(p.rationale) : "The trigger condition was read as false."}</div>`;
  let actions = "";
  if (st === S_OPEN) {
    actions = `<button class="btn primary block" id="underwriteBtn"><i class="ph-bold ph-handshake"></i> Underwrite (stake ${toGen(p.payout)} GEN)</button>`;
    if (isHolder) actions += `<button class="btn line block" id="cancelBtn" style="margin-top:8px">Cancel & refund premium</button>`;
  } else if (st === S_ACTIVE) {
    actions = `<button class="btn primary block" id="settleBtn"><i class="ph-bold ph-scales"></i> Settle from the source</button><div class="hint" style="text-align:center;margin-top:8px">Validators read the source URL and agree if the trigger is true. Calls a real LLM.</div>`;
  }
  $("drawerBody").innerHTML = `
    <div class="d-desc">${esc(p.description)}</div>
    ${verdict}
    <div class="kv"><span class="k">Pays out if</span><span class="v">${esc(p.trigger_condition)}</span></div>
    <div class="kv"><span class="k">Source</span><span class="v"><a href="${esc(p.trigger_url)}" target="_blank" rel="noopener">link \u2197</a></span></div>
    <div class="kv"><span class="k">Premium</span><span class="v mono">${toGen(p.premium)} GEN</span></div>
    <div class="kv"><span class="k">Payout</span><span class="v mono">${toGen(p.payout)} GEN</span></div>
    <div class="kv"><span class="k">Holder</span><span class="v mono">${short(p.holder)}</span></div>
    <div class="kv"><span class="k">Status</span><span class="v">${STLABEL[st]}</span></div>
    <div style="margin-top:16px">${actions}</div>`;
  openDrawer();
  if (st === S_OPEN) { if ($("underwriteBtn")) $("underwriteBtn").onclick = () => doUnderwrite(id, p.payout); if ($("cancelBtn")) $("cancelBtn").onclick = () => doCancel(id); }
  else if (st === S_ACTIVE && $("settleBtn")) $("settleBtn").onclick = () => doSettle(id);
}

async function doCreate() {
  const desc = $("nDesc").value.trim(), cond = $("nCond").value.trim(), url = $("nUrl").value.trim();
  const premium = parseFloat($("nPremium").value), payout = parseFloat($("nPayout").value);
  if (!desc) return toast("Describe what you're insuring.", "err");
  if (!cond) return toast("State the trigger condition.", "err");
  if (!url) return toast("Cite a public source URL.", "err");
  if (!(premium > 0)) return toast("Premium must be above zero.", "err");
  if (!(payout > 0)) return toast("Payout must be above zero.", "err");
  const btn = $("createBtn"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> opening';
  try { await ensureWallet(); await write(CONTRACT, "open_policy", [desc, url, cond, GEN(payout)], GEN(premium)); toast("Policy opened.", "ok"); closeDrawer(); await load(); }
  catch (e) { toast(fmtErr(e), "err"); btn.disabled = false; btn.innerHTML = "Open policy & pay premium"; }
}
async function doUnderwrite(id, payoutWei) {
  const btn = $("underwriteBtn"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> underwriting';
  try { await ensureWallet(); await write(CONTRACT, "underwrite", [id], BigInt(payoutWei)); toast("Policy underwritten.", "ok"); closeDrawer(); await load(); }
  catch (e) { toast(fmtErr(e), "err"); btn.disabled = false; btn.textContent = "Underwrite"; }
}
async function doSettle(id) {
  if (!confirm("Settle now? Validators read the source URL and agree whether the trigger is true. Calls a real LLM.")) return;
  const btn = $("settleBtn"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> reading the source';
  try { await ensureWallet(); toast("Validators reading the source\u2026", "", "settle"); await write(CONTRACT, "settle", [id]); toast("Settled on-chain.", "ok"); closeDrawer(); await load(); }
  catch (e) { toast(fmtErr(e), "err"); if (btn) { btn.disabled = false; btn.textContent = "Settle from the source"; } }
}
async function doCancel(id) {
  const btn = $("cancelBtn"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> cancelling';
  try { await ensureWallet(); await write(CONTRACT, "cancel", [id]); toast("Policy cancelled, premium refunded.", "ok"); closeDrawer(); await load(); }
  catch (e) { toast(fmtErr(e), "err"); btn.disabled = false; btn.textContent = "Cancel & refund premium"; }
}

$("heroPostBtn").onclick = openNew;
$("ctaPostBtn").onclick = openNew;
$("navPostBtn").onclick = openNew;
$("refreshBtn").onclick = load;
$("closeDrawer").onclick = closeDrawer;
$("scrim").onclick = closeDrawer;
const _cb = $("connectBtn"); if (_cb) _cb.onclick = doConnect;
if (window.ethereum) window.ethereum.on?.("accountsChanged", refreshWallet);

refreshWallet();
load();

// ====== refined orbit/orb (Three.js, Mercury-calm) ======
(function orb() {
  const canvas = $("orbCanvas"); if (!canvas || !window.THREE) return;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 15);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  const ACCENT = 0x5a4af4;
  const grp = new THREE.Group(); scene.add(grp);
  // concentric wireframe rings (an "oracle" reading the world)
  for (let i = 0; i < 4; i++) {
    const r = 3 + i * 1.5;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 120),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: .16 - i * 0.02 }));
    ring.rotation.x = Math.PI / 2.4 + i * 0.16; ring.rotation.y = i * 0.4;
    grp.add(ring);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1),
    new THREE.MeshBasicMaterial({ color: ACCENT, wireframe: true, transparent: true, opacity: .22 }));
  grp.add(core);
  // soft dots
  const N = 120, pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * 6.28, r = 4 + Math.random() * 8; pp[i*3]=Math.cos(a)*r; pp[i*3+1]=(Math.random()-.5)*10; pp[i*3+2]=Math.sin(a)*r - 3; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  grp.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: ACCENT, size: .045, transparent: true, opacity: .3 })));

  resize(); addEventListener("resize", resize);
  let running = true;
  const vis = new IntersectionObserver((es) => { running = es[0].isIntersecting; if (running) loop(); }, { threshold: 0 });
  vis.observe(canvas);
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    grp.rotation.y += 0.0016; core.rotation.x += 0.003; core.rotation.y += 0.004;
    renderer.render(scene, camera);
  }
  loop();
})();
