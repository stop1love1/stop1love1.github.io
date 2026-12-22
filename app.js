{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const here = document.currentScript.src;

// Bảng kỹ năng: 1 = có dùng trong dự án. Thứ tự cột: DCV, LMS, ERP, FoxEdu, CMC
const cols = [["DCV","2022"],["LMS","2023"],["ERP","2025"],["Fox","2025"],["CMC","2026"]];
const groups = [
  ["Frontend","Frontend",[["React, Next.js","11111"],["Vue.js","10000"]]],
  ["Backend","Backend",[["Node.js, NestJS","11111"],["Go","00110"],["WebSocket","00110"],["Kafka","00001"],["Keycloak","00100"]]],
  ["Công cụ AI","AI tools",[["Claude","00101"],["Cursor","01100"],["Codex","00100"]]],
  ["Dữ liệu","Data",[["MongoDB","00110"],["PostgreSQL","00001"],["Redis","00111"]]],
  ["DevOps, Cloud","DevOps, cloud",[["Docker","01111"],["Nginx","01100"],["Coolify, Nixpacks","01100"],["CI/CD","01110"],["Kubernetes","00001"],["AWS","00011"],["GCP","00100"],["Cloudflare","00010"],["Playwright","00010"]]]];
const grid = en => groups.map(([vi,e,list])=>`<div class="group"><table><thead><tr><th scope="col">${en?e:vi}</th>${cols.map(([a,b])=>`<th scope="col">${a}<br>${b}</th>`).join("")}</tr></thead><tbody>${list.map(([t,u])=>`<tr><th scope="row">${t}</th>${[...u].map(c=>`<td><i class="${c==="1"?"on":""}"></i><span class="sr">${c==="1"?(en?"yes":"có"):"–"}</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("");

// Song ngữ: mỗi thẻ mang cả hai bản. Trang /en/ được build.py tạo sẵn bằng tiếng Anh cho công cụ tìm kiếm
const tr = $$("[data-en]");
tr.forEach(e => e.dataset.vi ??= e.textContent);
let lang = document.documentElement.lang;
try { if (lang === "vi" && localStorage.getItem("lang") === "en") lang = "en"; } catch {}
const show = l => {
  const en = l === "en";
  document.documentElement.lang = l;
  tr.forEach(e => e.textContent = e.dataset[l]);
  $("#grid").innerHTML = grid(en);
  $("#lang").textContent = en ? "VI" : "EN";
  $("#lang").setAttribute("aria-label", en ? "Chuyển sang tiếng Việt" : "Switch to English");
};
show(lang);
$("#lang").onclick = () => { lang = lang === "vi" ? "en" : "vi"; show(lang); try { localStorage.setItem("lang", lang); } catch {} };

$("#copy").onclick = async e => {
  const b = e.currentTarget, en = lang === "en";
  try { await navigator.clipboard.writeText("dclong2504@gmail.com"); b.textContent = en ? "Copied" : "Đã sao chép"; }
  catch { b.textContent = en ? "Select the address to copy" : "Hãy chọn địa chỉ để sao chép"; }
  setTimeout(() => b.textContent = b.dataset[lang], 2000);
};

// Mục đang xem
const links = $$(".top nav a");
const spy = new IntersectionObserver(es => es.forEach(e => links.find(l => l.hash === "#" + e.target.id).classList.toggle("now", e.isIntersecting)), {rootMargin: "-50% 0px -49% 0px"});
links.forEach(a => spy.observe($(a.hash)));

/* ---------- Thế giới 3D (Three.js, đặt sẵn trong repo) ----------
   Mỗi thẻ có data-stop là một chặng. Cuộn trang làm camera bay từ chặng này sang chặng kế.
   t: điểm nhìn, r: bán kính vật thể cần thấy, az/el: góc camera (độ), side: vật thể nằm bên phải (1), trái (-1), giữa (0), c: màu nền */
const S = {ROSE: ["#ef4f84","#9c0d40"], BLUE: ["#4a66ff","#121d78"], NIGHT: ["#5b4a64","#1a141d"], WINE: ["#c22a5e","#3d0a20"]};
const C = [34, 0, 0], A = [92, 0, 0], F = [156, 0, 0], L = [196, 0, 0];
const stops = {
  hero:     {t:[0,3.5,0],  r:5.6, az:-36, el:27, side:1, c:S.ROSE, tier:-1},
  apps:     {t:[0,6.6,1],  r:4.4, az:-24, el:20, side:1, c:S.ROSE, tier:0},
  services: {t:[0,4.1,1],  r:4.3, az:24,  el:38, side:-1, c:S.NIGHT, tier:1},
  data:     {t:[0,2.4,1],  r:4.3, az:-24, el:34, side:1, c:S.BLUE, tier:2},
  infra:    {t:[0,.4,1],   r:4.3, az:24,  el:40, side:-1, c:S.WINE, tier:3},
  career:   {t:[C[0]+14.8,3.2,0], r:9, az:-34, el:20, side:1, c:S.ROSE, wide:1.62},
  dcv:      {t:[C[0]+4.2,2,0],   r:4.4, az:-24, el:20, side:1, c:S.WINE, wide:1.16, step:0},
  lms:      {t:[C[0]+12.2,3.2,0], r:4.4, az:24, el:22, side:-1, c:S.BLUE, wide:1.1, step:1},
  erp:      {t:[C[0]+20.6,5.1,0], r:5, az:-24, el:18, side:1, c:S.ROSE, wide:1.12, step:2},
  cmc:      {t:[C[0]+27.6,6.6,0], r:4, az:26, el:20, side:-1, c:S.NIGHT, step:3},
  ai:       {t:[A[0],0,0], r:4.9, az:0, el:24, side:1, c:S.BLUE, wide:1.14},
  bridge:   {t:[A[0]+22,.7,0], r:4.4, az:-42, el:20, side:-1, c:S.NIGHT, wide:1.35},
  plugo:    {t:[A[0]+42,1.5,0], r:3.7, az:-24, el:12, side:1, c:S.BLUE},
  fox:      {t:[F[0],1.7,0], r:4.5, az:-14, el:17, side:1, c:S.ROSE, wide:1.1},
  foxin:    {t:[F[0],1.2,0], r:4.6, az:34, el:34, side:-1, c:S.NIGHT, wide:1.1},
  skills:   {t:[F[0]+20,-2,0], r:9, az:20, el:50, side:0, c:S.WINE},
  contact:  {t:[L[0],2.1,0], r:4.5, az:-32, el:16, side:1, c:S.ROSE}};
$$(".stop").forEach(e => e.classList.toggle("right", stops[e.dataset.stop].side < 0));

const FACE = 'Geologica,"Be Vietnam Pro",sans-serif';
const world = () => {
  const T = THREE, sky = $("#sky"), gl = new T.WebGLRenderer({antialias: true, alpha: true, powerPreference: "high-performance"});
  let ratio = Math.min(devicePixelRatio, 2); gl.setPixelRatio(ratio);
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = .95;
  const FOV = 26, scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, .5, 220);
  const room = new T.Scene(); room.background = new T.Color("#8d8088");
  [[0,9,0,14,1,14,5],[-9,3,4,1,8,8,6],[8,2,9,6,6,1,3]].forEach(([x,y,z,w,h,d,k]) => {
    const m = new T.Mesh(new T.BoxGeometry(w,h,d), new T.MeshBasicMaterial({color: new T.Color(k,k,k)})); m.position.set(x,y,z); room.add(m); });
  scene.environment = new T.PMREMGenerator(gl).fromScene(room, .04).texture;
  const sun = new T.DirectionalLight("#fff4ee", 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, {left:-17, right:17, top:15, bottom:-13, near:1, far:60}); scene.add(sun, sun.target);
  const mat = (color, roughness = .38, metalness = .05, env = .4) => new T.MeshStandardMaterial({color, roughness, metalness, envMapIntensity: env});
  const slab = (w, d, h, rad, m) => {
    const s = new T.Shape(), x = w/2, y = d/2, b = Math.min(.05, h/4);
    s.moveTo(-x+rad,-y); s.lineTo(x-rad,-y); s.absarc(x-rad,-y+rad,rad,-Math.PI/2,0); s.lineTo(x,y-rad); s.absarc(x-rad,y-rad,rad,0,Math.PI/2);
    s.lineTo(-x+rad,y); s.absarc(-x+rad,y-rad,rad,Math.PI/2,Math.PI); s.lineTo(-x,-y+rad); s.absarc(-x+rad,-y+rad,rad,Math.PI,Math.PI*1.5);
    const g = new T.ExtrudeGeometry(s, {depth: h-2*b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 10});
    g.rotateX(-Math.PI/2); g.translate(0, b, 0);
    const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  const paint = (w, h, draw) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return new T.MeshBasicMaterial({map: t, transparent: true, toneMapped: false}); };
  const word = (t, w, h, color) => {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), paint(512, Math.round(512*h/w), (c, W, H) => {
      let z = H*.72; do c.font = `700 ${z--}px ${FACE}`; while (c.measureText(t).width > W*.94);
      c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, W/2, H/2); }));
    o.rotation.x = -Math.PI/2; return o; };
  const at = (o, x, y, z) => (o.position.set(x, y, z), o);
  const up = o => (o.rotation.x = 0, o); // dựng chữ đứng
  const floor = new T.Mesh(new T.PlaneGeometry(420, 90), new T.ShadowMaterial({color:"#12040c", opacity:.4})); floor.rotation.x = -Math.PI/2; floor.position.set(100, -.8, 0); floor.receiveShadow = true; scene.add(floor);
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  const glow = c => new T.MeshBasicMaterial({color: c});

  /* 1. Bốn tầng của một hệ thống */
  const root = new T.Group(); scene.add(root);
  const W = 6.4, D = 4.4, H = .26, gap = 2.05, tiers = [];
  const tier = (i, m) => { const g = new T.Group(); g.add(slab(W, D, H, .42, m)); g.userData = {i, y: (3-i)*gap}; g.position.y = g.userData.y; root.add(g); tiers.push(g); return g; };
  const white = mat("#ffffff"), rose = mat("#c4114b"), pen = mat("#1a33c4"), dark = mat("#2a2430"), dark2 = mat("#463c4e", .45);

  const a = tier(0, white);
  const rr = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const screen = (w, h, draw) => {
    const g = new T.Group(), s = slab(w, h, .13, .13, dark); s.rotation.x = Math.PI/2; g.add(s);
    const f = new T.Mesh(new T.PlaneGeometry(w-.14, h-.14), paint(Math.round((w-.14)*280), Math.round((h-.14)*280), draw)); f.position.z = .137; g.add(f); return g; };
  const web = screen(3.1, 2.05, (c, w, h) => {
    rr(c,0,0,w,h,26,"#fff"); rr(c,0,0,w*.2,h,[26,0,0,26],"#211c24");
    rr(c,24,28,60,60,16,"#d3205a"); for (let i=0;i<5;i++) rr(c,24,124+i*62,i==1?122:96,22,11,i==1?"#fff":"#6d6076");
    const x = w*.2+34; rr(c,x,32,230,30,15,"#211c24"); rr(c,w-150,28,116,40,20,"#2743d8");
    ["#fdeaf0","#e6eafd","#f1eef3"].forEach((f,i)=>{ const q=(w-x-34-40)/3, X=x+i*(q+20); rr(c,X,94,q,112,18,f); rr(c,X+18,114,q*.45,16,8,"#8a7d92"); rr(c,X+18,148,q*.62,34,12,["#d3205a","#2743d8","#211c24"][i]); });
    rr(c,x,230,w-x-34,h-262,18,"#f7f4f8");
    [.35,.5,.42,.66,.58,.8,.94].forEach((v,i)=>{ const q=(w-x-34-60)/7, bh=(h-330)*v; rr(c,x+34+i*q,h-52-bh,q*.56,bh,8,i==6?"#d3205a":"#f0a6bd"); }); });
  web.rotation.x = -.22; a.add(at(web, -.35, 1.27, -.75));
  const code = screen(1.75, 1.2, (c, w, h) => {
    rr(c,0,0,w,h,24,"#211c24"); ["#ff5d8f","#ffc4d5","#7f94ff"].forEach((f,i)=>rr(c,24+i*28,22,16,16,8,f));
    [[0,.3,"#ff86aa"],[1,.52,"#fff"],[2,.4,"#8fa1ff"],[2,.56,"#fff"],[1,.3,"#ff86aa"],[0,.16,"#fff"]].forEach(([d,l,f],i)=>rr(c,28+d*34,64+i*38,w*l,16,8,f)); });
  code.rotation.x = -.35; code.rotation.y = .12; a.add(at(code, -1.95, .8, 1.1));
  const phone = screen(.92, 1.75, (c, w, h) => {
    rr(c,0,0,w,h,34,"#d3205a"); rr(c,w*.34,16,w*.32,14,7,"#211c24"); rr(c,24,60,w*.6,24,12,"#fff");
    for (let i=0;i<4;i++) { rr(c,18,112+i*82,w-36,68,18,"#fff"); rr(c,32,130+i*82,32,32,16,i==1?"#2743d8":"#f0a6bd"); rr(c,78,138+i*82,w-126,16,8,"#8a7d92"); } });
  phone.rotation.x = -.25; phone.rotation.y = -.18; a.add(at(phone, 2.25, 1.08, .75));

  const b = tier(1, pen);
  [["NestJS",-1.55,-.95],["Go",1.55,-.95],["WebSocket",-1.55,.95],["Keycloak",1.55,.95]].forEach(([t,x,z],i) => {
    b.add(at(slab(2.7, 1.5, .34, .22, white), x, H, z)); b.add(at(word(t, 2.3, .95, i%2?"#2743d8":"#d3205a"), x, H+.346, z)); });

  const d = tier(2, white);
  [["MongoDB",-2.25,rose],["PostgreSQL",-.75,pen],["Redis",.75,rose],["Kafka",2.25,dark2]].forEach(([t,x,m]) => {
    for (let k=0;k<3;k++) { const o = new T.Mesh(new T.CylinderGeometry(.6,.6,.32,48), m); o.castShadow = o.receiveShadow = true; d.add(at(o, x, H+.18+k*.36, .35)); }
    d.add(at(word(t, 1.42, .6, "#211c24"), x, H+.012, 1.55)); });

  const e = tier(3, dark);
  [["Docker",-1.55,-.95,rose],["Kubernetes",1.55,-.95,pen],["AWS",-1.55,.95,dark2],["GCP",1.55,.95,dark2]].forEach(([t,x,z,m]) => {
    e.add(at(slab(2.7, 1.5, .55, .12, m), x, H, z)); e.add(at(word(t, 2.3, .95, "#fff"), x, H+.556, z)); });

  const rail = new T.MeshBasicMaterial({color: "#ffffff", transparent: true, opacity: .5}), beads = [];
  [[-2.85,1.85],[2.85,1.85],[2.85,-1.85]].forEach(([x,z],i) => {
    root.add(at(new T.Mesh(new T.CylinderGeometry(.018,.018,gap*3,8), rail), x, gap*1.5+.1, z));
    for (let k=0;k<2;k++) { const o = new T.Mesh(new T.SphereGeometry(.085,20,14), glow("#fff")); o.userData = {o: i*.31+k*.5, dir: i%2?1:-1}; beads.push(at(o,x,0,z)); root.add(o); } });

  /* 2. Bậc thang sự nghiệp: mỗi bậc một nơi làm việc, chiều dài gần theo thời gian */
  const career = new T.Group(); career.position.set(...C); scene.add(career);
  const steps = [["DCV","2022",8.4,1.1,rose],["LMS","2023",7.4,2.3,white],["ERP","2025",9.2,3.5,pen],["CMC","2026",4.6,4.7,white]];
  let sx = 0; const mid = [], rungs = steps.map(() => { const g = new T.Group(); career.add(g); return g; });
  steps.forEach(([n, y, w, h, m], i) => { const x = sx + w/2; mid.push([x, h]);
    rungs[i].add(at(slab(w-.12, 5, h+.8, .3, m), x, -.8, 0));
    const ink = m === white ? "#d3205a" : "#fff";
    rungs[i].add(at(up(word(y, Math.min(3.4, w*.6), 1, ink)), x - w/2 + Math.min(3.4, w*.6)/2 + .15, h-.6, 2.512)); sx += w; });
  const browser = screen(3, 2, (c, w, h) => { // DCV: website, landing page
    rr(c,0,0,w,h,24,"#fff"); rr(c,0,0,w,54,[24,24,0,0],"#211c24"); ["#ff5d8f","#ffc4d5","#7f94ff"].forEach((f,i)=>rr(c,22+i*28,19,16,16,8,f));
    rr(c,28,84,w*.52,38,14,"#d3205a"); rr(c,28,138,w*.42,18,9,"#cbbfd0"); rr(c,28,168,w*.36,18,9,"#cbbfd0"); rr(c,28,210,140,44,22,"#2743d8"); rr(c,w*.6,84,w*.4-28,170,20,"#fbd3df");
    for (let i=0;i<3;i++) rr(c,28+i*(w-40)/3,290,(w-40)/3-16,h-318,18,"#f1eef3"); });
  browser.rotation.x = -.16; rungs[0].add(at(browser, mid[0][0]-.7, 1.1+1.02, .3));
  const mob = screen(.95, 1.7, (c, w, h) => { rr(c,0,0,w,h,32,"#2743d8"); rr(c,20,50,w-40,150,18,"#fff"); rr(c,20,216,w*.6,18,9,"#fff"); rr(c,20,246,w*.45,18,9,"#aab6ff"); rr(c,20,h-70,w-40,42,21,"#d3205a"); });
  mob.rotation.set(-.16,-.2,0); rungs[0].add(at(mob, mid[0][0]+1.7, 1.1+.86, 1.1));
  // LMS: container dịch vụ xếp chồng
  [[-1.5,0,rose],[1.1,0,pen],[-.3,1.02,dark2],[2,1.02,rose],[-.9,2.04,pen]].forEach(([x,y,m], i) => {
    const o = slab(2.4, 1.5, .98, .06, m); rungs[1].add(at(o, mid[1][0]+x-.2, 2.3+y, -.2));
    for (let k=0;k<7;k++) rungs[1].add(at(mesh(new T.BoxGeometry(.07,.74,.05), m), mid[1][0]+x-.2-.96+k*.32, 2.3+y+.5, .57)); });
  // ERP: trường học
  const sch = new T.Group(); rungs[2].add(at(sch, mid[2][0], 3.5, -.3));
  const win = new T.MeshStandardMaterial({color:"#9fb0ff", roughness:.15, metalness:.3, envMapIntensity:.9});
  const roof = (w, d, h, m) => { const s = new T.Shape(); s.moveTo(-w/2,0); s.lineTo(w/2,0); s.lineTo(0,h); s.closePath(); const g = new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}); g.translate(0,0,-d/2); return mesh(g,m); };
  sch.add(at(slab(7, 2, 1.9, .08, white), 0, 0, 0)); sch.add(at(slab(7.3, 2.3, .2, .08, rose), 0, 1.9, 0));
  sch.add(at(slab(2.1, 2.7, 2.7, .08, white), 0, 0, .1)); sch.add(at(roof(2.6, 3.1, .95, rose), 0, 2.7, .1));
  [-2.9,-2.2,-1.5,1.5,2.2,2.9].forEach(x => [.35,1.12].forEach(y => sch.add(at(mesh(new T.BoxGeometry(.44,.5,.06), win), x, y+.25, 1.02))));
  sch.add(at(mesh(new T.BoxGeometry(.8,1.15,.08), dark), 0, .58, 1.47)); const clock = mesh(new T.CylinderGeometry(.33,.33,.08,36), dark); clock.rotation.x = Math.PI/2; sch.add(at(clock, 0, 2.05, 1.48));
  [[0,.1,.02,.2],[.07,0,.15,.02]].forEach(([x,y,w,h]) => sch.add(at(new T.Mesh(new T.BoxGeometry(w,h,.02), glow("#fff")), x, 2.05+y, 1.53)));
  sch.add(at(mesh(new T.CylinderGeometry(.03,.03,1.5,8), white), 0, 4.3, .1)); const flag = mesh(new T.BoxGeometry(.8,.46,.03), rose); sch.add(at(flag, .42, 4.8, .1));
  // CMC: cụm Kubernetes
  const pods = [], cl = new T.Group(); rungs[3].add(at(cl, mid[3][0], 4.7, 0));
  const hub = mesh(new T.CylinderGeometry(.75,.75,.8,7), pen); cl.add(at(hub, 0, .9, 0)); cl.add(at(mesh(new T.CylinderGeometry(1.9,1.9,.16,7), dark), 0, .1, 0));
  for (let i=0;i<7;i++) { const q = i/7*Math.PI*2, o = slab(.55,.55,.55,.1,i%3?rose:white); pods.push([o,q]); cl.add(o); }

  /* 3. AI: lõi điều phối, công cụ và các module quay quanh */
  const ai = new T.Group(); ai.position.set(...A); scene.add(ai);
  const core = mesh(new T.IcosahedronGeometry(1.25, 0), new T.MeshStandardMaterial({color:"#e0245f", roughness:.22, metalness:.25, flatShading:true, envMapIntensity:.9})); ai.add(core);
  const cage = new T.LineSegments(new T.EdgesGeometry(new T.IcosahedronGeometry(1.75, 0)), new T.LineBasicMaterial({color:"#ffffff", transparent:true, opacity:.55})); ai.add(cage);
  [3.1, 4.6].forEach(r => { const o = new T.Mesh(new T.TorusGeometry(r, .016, 8, 140), rail); o.rotation.x = Math.PI/2; ai.add(o); });
  const sky2 = mat("#7d92ff"), hot = mat("#e0245f");
  const tools = ["Claude","Cursor","Codex"].map((t, i) => {
    const g = new T.Group(), s = slab(2.15, .92, .24, .3, white); s.rotation.x = Math.PI/2; g.add(s);
    g.add(at(up(word(t, 1.8, .72, i === 0 ? "#d3205a" : "#1b2fae")), 0, 0, .25)); ai.add(g);
    const b = new T.Mesh(new T.SphereGeometry(.1, 20, 14), glow("#ffc4d5")); ai.add(b);
    const l = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1,0,0)]), new T.LineBasicMaterial({color:"#ffffff", transparent:true, opacity:.5})); l.frustumCulled = false; ai.add(l);
    return {g, b, l, a: i/3*Math.PI*2 + .5}; });
  const cubes = Array.from({length: 10}, (_, i) => { const o = slab(.56, .56, .5, .12, [white, hot, sky2, dark2, sky2][i%5]); ai.add(o); return {o, a: i/10*Math.PI*2, h: (i%3-1)*.28}; });

  // Claude Bridge: sáu cổng kiểm tra, công việc phải chui qua hết
  const br = new T.Group(); br.position.set(A[0]+22, 0, 0); scene.add(br);
  br.add(at(slab(12.4, 1.5, .2, .3, dark), 0, -.7, 0));
  const gates = Array.from({length: 6}, (_, i) => { const m = new T.MeshStandardMaterial({color: "#ffffff", roughness:.35, envMapIntensity:.4});
    const s = new T.Shape(), o = 1.2, p = .85, box4 = (S, q, r) => { S.moveTo(-q+r,-q); S.lineTo(q-r,-q); S.quadraticCurveTo(q,-q,q,-q+r); S.lineTo(q,q-r); S.quadraticCurveTo(q,q,q-r,q); S.lineTo(-q+r,q); S.quadraticCurveTo(-q,q,-q,q-r); S.lineTo(-q,-q+r); S.quadraticCurveTo(-q,-q,-q+r,-q); };
    box4(s, o, .35); const hole = new T.Path(); box4(hole, p, .22); s.holes.push(hole);
    const g = new T.ExtrudeGeometry(s, {depth:.26, bevelSize:.04, bevelThickness:.04, bevelSegments:3, curveSegments:8}); g.rotateY(Math.PI/2);
    const e = at(mesh(g, m), -5+i*2, .75, 0); br.add(e); return m; });
  const jobsRun = Array.from({length: 3}, (_, i) => { const o = slab(.62,.62,.62,.12, i%2 ? pen : hot); br.add(o); return {o, k: i/3}; });

  // Plugo: khung chat trên một website
  const pl = new T.Group(); pl.position.set(A[0]+42, 0, 0); scene.add(pl);
  const site = screen(4.4, 3, (c, w, h) => { rr(c,0,0,w,h,30,"#fff"); rr(c,0,0,w,64,[30,30,0,0],"#211c24"); ["#ff5d8f","#ffc4d5","#7f94ff"].forEach((f,i)=>rr(c,28+i*32,24,18,18,9,f));
    rr(c,44,110,w*.4,46,16,"#211c24"); for (let i=0;i<3;i++) rr(c,44,182+i*36,w*(.42-i*.05),20,10,"#d9d0dd"); rr(c,44,310,170,54,27,"#d3205a"); for (let i=0;i<3;i++) rr(c,44+i*(w-68)/3,420,(w-68)/3-20,h-464,22,["#fdeaf0","#e6eafd","#f1eef3"][i]); });
  site.rotation.x = -.1; pl.add(at(site, -.5, 1.45, -.4));
  const chat = screen(1.9, 2.5, (c, w, h) => { rr(c,0,0,w,h,40,"#f7f4f8"); rr(c,0,0,w,86,[40,40,0,0],"#d3205a"); rr(c,24,24,38,38,19,"#fff"); rr(c,78,34,170,20,10,"#fff");
    [[1,112,.56,46],[0,176,.7,86],[1,280,.46,46],[0,344,.74,110],[1,472,.5,46]].forEach(([me,y,k,H]) => { rr(c, me ? w-24-w*k : 24, y, w*k, H, 22, me ? "#2743d8" : "#fff"); for (let l=0;l<Math.floor(H/32);l++) rr(c,(me ? w-24-w*k : 24)+18,y+16+l*28,(w*k-36)*(l%2?.7:1),12,6,me?"#c4cdff":"#cbbfd0"); });
    rr(c,24,h-78,w-48,52,26,"#fff"); rr(c,w-72,h-72,40,40,20,"#d3205a"); });
  chat.rotation.set(-.1,-.22,0); pl.add(at(chat, 1.75, 1.3, 1.1));
  const puck = mesh(new T.SphereGeometry(.42, 40, 28), hot); pl.add(at(puck, 3.1, .1, 1.7)); pl.add(at(slab(8.4, 4.6, .3, .5, dark), .2, -.75, .3));

  /* 4. FoxEdu: năm ứng dụng trên một nền chung */
  const fox = new T.Group(); fox.position.set(...F); scene.add(fox);
  fox.add(at(mesh(new T.CylinderGeometry(4.6, 4.75, .4, 90), hot), 0, -.55, 0)); fox.add(at(mesh(new T.CylinderGeometry(3.1, 3.1, .34, 90), white), 0, -.18, 0));
  const ui = [["#d3205a","#fdeaf0"],["#2743d8","#e6eafd"],["#211c24","#f1eef3"],["#d3205a","#fbd3df"],["#2743d8","#dfe4fd"]];
  const apps = ui.map(([k, p], i) => { const s = screen(2.15, 1.55, (c, w, h) => {
      rr(c,0,0,w,h,24,"#fff"); rr(c,0,0,w,52,[24,24,0,0],k); rr(c,20,18,90,16,8,"#fff");
      if (i === 0) [.4,.7,.55,.9,.75].forEach((v,j)=>rr(c,34+j*104,h-34-(h-120)*v,62,(h-120)*v,10,j==3?k:p));
      if (i === 1) for (let j=0;j<6;j++) rr(c,26+(j%3)*186,78+Math.floor(j/3)*168,166,146,18,p);
      if (i === 2) { rr(c,26,78,w-52,150,20,k); for (let j=0;j<3;j++) rr(c,26,252+j*42,(w-52)*(1-j*.2),22,11,p); }
      if (i === 3) { rr(c,w*.27,86,w*.46,h-118,24,p); rr(c,w*.42,112,w*.16,w*.16,w*.08,k); for (let j=0;j<2;j++) rr(c,w*.33,232+j*46,w*.34,32,12,"#fff"); rr(c,w*.33,330,w*.34,36,18,k); }
      if (i === 4) for (let j=0;j<5;j++) { rr(c,26,78+j*64,w-52,48,14,p); rr(c,w-108,90+j*64,58,24,12,j%2?"#cbbfd0":k); } });
    const q = (i-2)*.4; s.position.set(Math.sin(q)*5.4, .95, Math.cos(q)*5.4-2.9); s.rotation.y = q; fox.add(s); return s; });
  const tower = new T.Group(); tower.scale.setScalar(1.5); fox.add(at(tower, 0, .16, -1));
  [[1.9,pen],[1.55,white],[1.2,hot]].forEach(([w,m],i) => tower.add(at(slab(w,w,.72,.2,m),0,i*.8,0)));
  tower.add(at(up(word("Go",1.2,.6,"#d3205a")),0,1.16,.79)); tower.add(at(up(word("NestJS",1.6,.6,"#fff")),0,.36,.965)); tower.add(at(up(word("SSO",.9,.5,"#fff")),0,1.96,.615));

  /* 5. Chữ L lớn ở chặng cuối */
  const last = new T.Group(); last.position.set(...L); scene.add(last);
  const ls = new T.Shape(); [[0,0],[3.4,0],[3.4,1.3],[1.4,1.3],[1.4,4.6],[0,4.6]].forEach(([x,y],i) => i ? ls.lineTo(x,y) : ls.moveTo(x,y)); ls.closePath();
  const lg = new T.ExtrudeGeometry(ls, {depth:1.3, bevelSize:.07, bevelThickness:.07, bevelSegments:5}); lg.translate(-1.7, 0, -.65);
  const big = mesh(lg, white); last.add(at(big, 0, .1, 0)); last.add(at(mesh(new T.CylinderGeometry(3.3,3.4,.4,90), dark), 0, -.4, 0));
  const sat = Array.from({length: 9}, (_, i) => { const o = slab(.5,.5,.46,.1,[hot,pen,sky2][i%3]); last.add(o); return o; });

  const halls = [[career, C[0]+15, 16], [ai, A[0], 9], [br, A[0]+22, 9], [pl, A[0]+42, 9], [fox, F[0], 13], [last, L[0], 12]];

  /* Camera theo cuộn trang */
  const names = [], ys = [], rad = Math.PI/180, V = (...a) => new T.Vector3(...a);
  let W0 = 1, H0 = 1, phone1 = false, px = 0, py = 0;
  const measure = () => { names.length = ys.length = 0; $$("[data-stop]").forEach(e => { const r = e.getBoundingClientRect(), y = r.top + scrollY;
    names.push(e.dataset.stop); ys.push(phone1 && e.classList.contains("stop") && e.dataset.stop !== "hero" ? y + H0*.52 : y + r.height/2); }); ys[0] = Math.min(ys[0], H0/2); };
  const view = n => { const s = stops[n], asp = W0/H0, k = 1/Math.tan(FOV/2*rad);
    const vf = phone1 ? (n === 'hero' ? .42 : .5) : .84, hf = phone1 ? .94 : (s.side ? .52 : 1), d = s.r*k*Math.max(1/vf, (s.wide || 1)/(asp*hf));
    return {t: V(...s.t), d, az: s.az, el: s.el, side: phone1 ? 0 : s.side, rise: phone1 ? (n === 'hero' ? -.19 : .2) : 0, c: s.c.map(c => new T.Color(c)), tier: s.tier ?? -1, step: s.step ?? -1}; };
  const mix = (a, b, k) => a + (b-a)*k, now = {}, c1 = new T.Color(), c2 = new T.Color();
  let A1, B1, key = "", p = V(), live = null, tierNow = -1, stepNow = -1;
  const aim = () => { const y = scrollY + H0/2; let i = 0; while (i < ys.length-2 && y > ys[i+1]) i++;
    let u = Math.max(0, Math.min(1, (y - ys[i]) / (ys[i+1] - ys[i] || 1)));
    u = calm ? Math.round(u) : Math.max(0, Math.min(1, (u-.24)/.52)); u = u*u*(3-2*u);
    if (key !== names[i] + W0 + H0) { key = names[i] + W0 + H0; A1 = view(names[i]); B1 = view(names[i+1]); }
    const far = A1.t.distanceTo(B1.t), arc = Math.sin(u*Math.PI)*Math.min(14, far*.22); // bay vồng lên khi đi xa
    tierNow = u < .5 ? A1.tier : B1.tier; stepNow = u < .5 ? A1.step : B1.step;
    return {x: mix(A1.t.x,B1.t.x,u), y: mix(A1.t.y,B1.t.y,u), z: mix(A1.t.z,B1.t.z,u), d: mix(A1.d,B1.d,u)+arc, az: mix(A1.az,B1.az,u), el: mix(A1.el,B1.el,u)+arc*.5,
      side: mix(A1.side,B1.side,u), rise: mix(A1.rise,B1.rise,u), u}; };
  const frame = (ms, snap) => {
    const t = calm ? 0 : ms/1000, dt = Math.min(.05, live === null ? .016 : (ms-live)/1000); live = ms;
    const k = snap || calm ? 1 : 1-Math.exp(-dt*8), g = aim();
    g.az += px*9; g.el += py*5;
    for (const n of ["x","y","z","d","az","el","side","rise"]) now[n] = snap || now[n] === undefined ? g[n] : mix(now[n], g[n], k);
    c1.copy(A1.c[0]).lerp(B1.c[0], g.u); c2.copy(A1.c[1]).lerp(B1.c[1], g.u);
    sky.style.setProperty("--c1", "#"+c1.getHexString()); sky.style.setProperty("--c2", "#"+c2.getHexString());
    sky.style.setProperty("--gx", 50+now.side*24+"%"); sky.style.setProperty("--gy", (phone1 ? 30 : 42)+"%");
    p.set(now.x, now.y, now.z); const az = now.az*rad, el = now.el*rad;
    cam.position.set(p.x + Math.sin(az)*Math.cos(el)*now.d, p.y + Math.sin(el)*now.d, p.z + Math.cos(az)*Math.cos(el)*now.d); cam.lookAt(p);
    cam.setViewOffset(W0, H0, -now.side*W0*.245, now.rise*H0, W0, H0);
    sun.target.position.copy(p); sun.position.set(p.x-8, p.y+20, p.z+10);

    // vật thể lớn lên khi camera tới gần, thu lại khi rời đi để không đè lên chữ
    halls.forEach(([o, x, reach]) => { const q = Math.max(0, Math.min(1, (reach+7-Math.abs(now.x-x))/7)); o.visible = q > .01; o.scale.setScalar(Math.max(.01, q*q*(3-2*q))); });
    rungs.forEach((o, i) => { const q = stepNow < 0 || stepNow === i ? 1 : 0, v = mix(o.userData.s ?? 1, q, snap||calm ? 1 : k*.7); o.userData.s = v; o.visible = v > .01;
      o.scale.setScalar(Math.max(.01, v)); o.position.set(mid[i][0]*(1-v), -.8*(1-v), 0); });

    // chuyển động riêng của từng vật
    const near = x => Math.abs(now.x - x) < 34;
    root.visible = near(0); if (root.visible) { const pk = tierNow;
      tiers.forEach((o, i) => { const s = pk < 0 || i === pk ? 0 : i < pk ? 2.4 : -.35;
        o.position.y = mix(o.position.y, o.userData.y + s + Math.sin(t*.9+i*.8)*.05, k*.6 + (snap?.4:0)); o.position.z = mix(o.position.z, i === pk ? 1.7 : 0, k*.6 + (snap?.4:0)); });
      beads.forEach(o => { let q = (t*.13 + o.userData.o) % 1; if (o.userData.dir < 0) q = 1-q; o.position.y = .1 + q*gap*3; }); }
    pods.forEach(([o, q], i) => { const a = q + t*.3; o.position.set(Math.cos(a)*1.5, .75 + Math.sin(t*1.2+i)*.12, Math.sin(a)*1.5); o.rotation.y = -a; }); hub.rotation.y = t*.3; flag.rotation.y = Math.sin(t*2)*.12;
    core.rotation.set(t*.18, t*.3, 0); cage.rotation.set(-t*.12, -t*.2, 0);
    cubes.forEach(({o, a, h}, i) => { const q = a - t*.12; o.position.set(Math.cos(q)*4.6, h + Math.sin(t+i)*.1 - .25, Math.sin(q)*4.6); o.rotation.set(t*.2+i, q, 0); });
    tools.forEach(({g, b, l, a}, i) => { const q = a + t*.16, x = Math.cos(q)*3.1, y = Math.sin(t*.8+i*2)*.12, z = Math.sin(q)*3.1, e = .4+.5*((t*.35+i/3)%1);
      g.position.set(x,y,z); g.quaternion.copy(cam.quaternion); b.position.set(x*e,y*e,z*e); const L1 = l.geometry.attributes.position; L1.setXYZ(1,x,y,z); L1.needsUpdate = true; });
    const lit = gates.map(() => 0);
    jobsRun.forEach(({o, k: q}) => { const u = (t*.07 + q + .12) % 1, x = -6.6 + u*13.2; o.position.set(x, .45, 0); o.rotation.y = t*.5+q*6; const s = Math.min(1, u*12, (1-u)*12); o.scale.setScalar(Math.max(.001, s)); gates.forEach((m, i) => { lit[i] = Math.max(lit[i], 1-Math.abs(x+4.87-i*2)); }); });
    gates.forEach((m, i) => { m.color.set("#ffffff").lerp(c1.set("#ff2f70"), lit[i]*.95); });
    puck.position.y = .1 + Math.abs(Math.sin(t*1.6))*.22; chat.position.y = 1.3 + Math.sin(t*.9)*.06;
    apps.forEach((s, i) => s.position.y = .95 + Math.sin(t*.9+i*.9)*.07); tower.rotation.y = Math.sin(t*.3)*.12;
    big.rotation.y = Math.sin(t*.4)*.16; sat.forEach((o, i) => { const q = i/9*Math.PI*2 + t*.2; o.position.set(Math.cos(q)*3.9, 1.6 + Math.sin(q*2+t*.4)*1.3, Math.sin(q)*3.9); o.rotation.set(t*.3+i, q, 0); });
    gl.render(scene, cam); };

  const size = () => { const h = sky.clientHeight, w = sky.clientWidth; if (w === W0 && h === H0) { measure(); return; } W0 = w; H0 = h; phone1 = w <= 860; gl.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); measure(); key = ""; frame(performance.now(), true); };
  if (!calm) addEventListener("pointermove", e => { if (e.pointerType === "mouse") { px = e.clientX/W0-.5; py = e.clientY/H0-.5; } }, {passive: true});
  sky.append(gl.domElement); size(); document.body.classList.add("live");
  const ro = new ResizeObserver(size); ro.observe(sky); ro.observe(document.body);
  if (calm) { addEventListener("scroll", () => frame(0, true), {passive: true}); return; }
  // Máy yếu: tự giảm độ nét rồi tắt bóng đổ
  let slow = 0, prev = 0;
  const loop = ms => { const d = ms-prev; prev = ms; slow = d > 30 && d < 400 ? slow+1 : Math.max(0, slow-1);
    if (slow > 45) { slow = 0; if (ratio > 1) { ratio = 1; gl.setPixelRatio(1); gl.setSize(W0, H0, false); } else if (sun.castShadow) sun.castShadow = false; }
    frame(ms); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};

const lib = document.createElement("script");
lib.src = new URL("three.min.js", here).href;
lib.onload = async () => {
  try { await document.fonts.load("700 40px Geologica"); } catch {}
  try { world(); } catch (err) { console.warn("3D:", err); $("#sky canvas")?.remove(); document.body.classList.remove("live"); }
};
document.head.append(lib);
}
