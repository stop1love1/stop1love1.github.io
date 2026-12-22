{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const here = document.currentScript.src;

// Song ngữ: mỗi thẻ mang cả hai bản. Trang /en/ được build.py tạo sẵn bằng tiếng Anh cho công cụ tìm kiếm
const tr = $$("[data-en]");
tr.forEach(e => e.dataset.vi ??= e.textContent);
let lang = document.documentElement.lang;
try { if (lang === "vi" && localStorage.getItem("lang") === "en") lang = "en"; } catch {}
const show = l => {
  const en = l === "en";
  document.documentElement.lang = l;
  tr.forEach(e => e.textContent = e.dataset[l]);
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

/* ---------- Mô phỏng hệ thống thi trực tuyến ----------
   Mô hình đơn giản hóa để minh họa, không phải số liệu thật. Mỗi thí sinh gửi 1 yêu cầu mỗi 10 giây, 20% là nộp bài.
   Mỗi pod xử lý tối đa 160 yêu cầu/giây; bộ tự mở rộng giữ mỗi pod dưới 80% công suất, từ 2 đến 8 pod. */
const POD = 160, MAXPOD = 8, GRADE = 400;
const sim = {users: 500, rps: 50, queue: 0, wait: 0, ms: 40, hold: 0, goal: "", pods: Array.from({length: MAXPOD}, (_, i) => ({on: i < 2, up: i < 2 ? 1 : 0})),
  db: [{down: 0}, {down: 0}, {down: 0}], main: 0, vote: 0, trace: null};
const ready = () => sim.pods.filter(p => p.on && p.up >= 1).length;
const tell = (vi, en) => { const e = $("#say"); e.dataset.vi = vi; e.dataset.en = en; e.textContent = e.dataset[lang]; };
const pickPod = () => { const l = sim.pods.map((p, i) => p.on && p.up >= 1 ? i : -1).filter(i => i >= 0); return l.length ? l[Math.random()*l.length|0] : -1; };
const STEPS = [
  ["Thí sinh bấm nộp bài. Yêu cầu tới Nginx.", "A student submits. The request reaches Nginx."],
  ["Nginx chọn một pod NestJS đang rảnh và chuyển yêu cầu tới đó.", "Nginx picks an available NestJS pod and forwards the request."],
  ["NestJS kiểm tra bài nộp, đưa vào Kafka và báo ngay cho thí sinh là đã nhận bài.", "NestJS validates the submission, queues it in Kafka and confirms receipt to the student at once."],
  ["Bài nằm trong hàng đợi Kafka, chờ tới lượt chấm.", "The submission waits in the Kafka queue for grading."],
  ["Dịch vụ Go lấy bài ra khỏi hàng đợi và chấm điểm tự động.", "The Go service takes it from the queue and grades it."],
  ["Kết quả được lưu vào MongoDB và sao chép sang các bản còn lại. Hoàn tất.", "The result is saved to MongoDB and copied to the other replicas. Done."]];
const submit = () => { if (sim.trace) return; sim.trace = {i: 0, u: 0, pod: pickPod()}; tell(...STEPS[0]); };
const setLoad = n => { const more = n > sim.users; if (n === sim.users) return; sim.users = n; sim.goal = more ? "up" : "down";
  tell(...(more ? ["Lượng truy cập tăng, độ trễ tăng theo. Kubernetes bắt đầu thêm pod.", "Traffic rises and so does latency. Kubernetes starts adding pods."]
    : ["Lượng truy cập giảm. Kubernetes thu bớt pod để tiết kiệm tài nguyên.", "Traffic drops. Kubernetes removes pods to save resources."])); };
const killPod = i => { i ??= pickPod(); const p = sim.pods[i]; if (!p || !p.on || p.up < 1) return; p.on = false; p.up = 0; sim.hold = 1.6; sim.goal = "heal";
  if (sim.trace) sim.trace.pod = pickPod();
  tell("Một pod vừa ngừng. Nginx chuyển yêu cầu sang các pod còn lại, Kubernetes chuẩn bị tạo pod thay thế.", "A pod just stopped. Nginx routes requests to the remaining pods while Kubernetes prepares a replacement."); };
const killDb = () => { if (sim.vote || sim.db.some(d => d.down)) return; sim.db[sim.main].down = 8; sim.vote = 3;
  tell("Database chính vừa ngừng. Kafka giữ lại các bài đã nộp trong lúc các bản sao bầu database chính mới.", "The primary database just stopped. Kafka holds submissions while the replicas elect a new primary."); };
let shown = 0;
const step = dt => {
  sim.rps += (sim.users/10 - sim.rps)*(1-Math.exp(-dt*2.2));
  const want = Math.max(2, Math.min(MAXPOD, Math.ceil(sim.users/10/(POD*.8)))), on = sim.pods.filter(p => p.on).length;
  if ((sim.hold -= dt) <= 0) {
    if (on < want) { Object.assign(sim.pods.find(p => !p.on), {on: true, up: 0}); sim.hold = .55; }
    else if (on > want) { sim.pods.findLast(p => p.on).on = false; sim.hold = .4; } }
  sim.pods.forEach(p => { if (p.on) p.up = Math.min(1, p.up + dt/1.1); else p.up = 0; });
  const n = ready(), cap = n*POD;
  sim.queue = Math.max(0, sim.queue + (sim.rps-cap)*dt);
  const load = cap ? Math.min(.95, sim.rps/cap) : .95, ms = 30/(1-load*.85) + (cap ? sim.queue/cap*1000 : 5000);
  sim.ms += (Math.min(5000, ms) - sim.ms)*(1-Math.exp(-dt*5));
  sim.wait = Math.max(0, sim.wait + (sim.rps*.2 - (sim.vote ? 0 : GRADE))*dt);
  if (sim.goal && n === want && sim.queue < 1 && Math.abs(sim.rps-sim.users/10) < 5) {
    tell(...{up: [`Đã chạy đủ ${n} pod, hàng chờ đã xử lý hết và độ trễ ổn định trở lại.`, `${n} pods are running, the backlog is cleared and latency is stable again.`],
      down: [`Còn ${n} pod, đủ cho lượng truy cập hiện tại.`, `${n} pods remain, enough for current traffic.`],
      heal: ["Pod thay thế đã chạy. Hệ thống tự phục hồi mà không cần can thiệp.", "The replacement pod is running. The system recovered on its own."]}[sim.goal]); sim.goal = ""; }
  sim.db.forEach(d => d.down = Math.max(0, d.down-dt));
  if (sim.vote && (sim.vote -= dt) <= 0) { sim.vote = 0; const held = Math.round(sim.wait); sim.main = (sim.main+1) % 3;
    tell(`Đã có database chính mới. ${held.toLocaleString("vi")} bài chờ trong Kafka được xử lý tiếp, không mất bài nào.`, `A new primary is elected. The ${held.toLocaleString("en")} submissions held in Kafka resume, with none lost.`); }
  const q = sim.trace;
  if (q) { if (q.i === 1 && q.pod < 0) q.pod = pickPod();
    const stuck = (q.i === 1 && q.pod < 0) || (q.i >= 3 && sim.vote > 0);
    if (!stuck && (q.u += dt/1.9) >= 1) { q.i++; q.u = 0; if (q.i >= STEPS.length) sim.trace = null; else tell(...STEPS[q.i]); } }
  if ((shown -= dt) <= 0) { shown = .2; const f = v => Math.round(v).toLocaleString(lang);
    [["#m-rps", f(sim.rps)], ["#m-ms", sim.ms > 4500 ? "> 4.500 ms".replace(".", lang === "vi" ? "." : ",") : f(sim.ms) + " ms"], ["#m-pod", `${n}/${want}`], ["#m-wait", f(sim.wait)]]
      .forEach(([k, v]) => { const e = $(k); if (e.textContent !== v) e.textContent = v; });
    $("#send").disabled = !!sim.trace; $("#kill-pod").disabled = !n; $("#kill-db").disabled = sim.vote > 0 || sim.db.some(d => d.down); } };
$("#send").onclick = submit; $("#kill-pod").onclick = () => killPod(); $("#kill-db").onclick = killDb;
$$("[name=load]").forEach(e => { e.checked = +e.value === sim.users; e.onchange = () => setLoad(+e.value); });
let ticking = 0; // không có 3D hoặc người dùng tắt chuyển động: vẫn chạy số liệu
const tick = after => { ticking ||= setInterval(() => { step(.2); after?.(); }, 200); };

/* ---------- Thế giới 3D (Three.js, đặt sẵn trong repo) ----------
   Mỗi thẻ có data-stop là một chặng. Cuộn trang làm camera bay từ chặng này sang chặng kế.
   t: điểm nhìn, r: bán kính vật thể cần thấy, az/el: góc camera (độ), side: vật thể nằm bên phải (1), trái (-1), giữa (0), c: màu nền */
const S = {ROSE: ["#ef4f84","#9c0d40"], BLUE: ["#4a66ff","#121d78"], NIGHT: ["#5b4a64","#1a141d"], WINE: ["#c22a5e","#3d0a20"]};
const F = [34, 0, 0], A = [74, 0, 0], C = [150, 0, 0], K = 214, L = [248, 0, 0];
const stops = {
  hero:     {t:[0,.5,.1],  r:4.3, az:-30, el:36, side:1, c:S.ROSE, wide:1.74},
  lab:      {t:[0,.5,.1],  r:4.3, az:20, el:44, side:-1, c:S.NIGHT, wide:1.72, rise:.28},
  fox:      {t:[F[0],1.7,0], r:4.5, az:14, el:17, side:-1, c:S.BLUE, wide:1.1},
  foxin:    {t:[F[0],1.2,0], r:4.6, az:-32, el:34, side:1, c:S.NIGHT, wide:1.1},
  ai:       {t:[A[0],0,0], r:4.9, az:0, el:24, side:-1, c:S.BLUE, wide:1.14},
  bridge:   {t:[A[0]+22,.7,0], r:4.4, az:42, el:20, side:1, c:S.WINE, wide:1.35},
  plugo:    {t:[A[0]+42,1.5,0], r:3.8, az:20, el:12, side:-1, c:S.NIGHT, wide:1.12},
  career:   {t:[C[0]+14.8,3.2,0], r:9, az:-34, el:20, side:1, c:S.ROSE, wide:1.62},
  cmc:      {t:[C[0]+27.6,6.2,0], r:4.2, az:26, el:20, side:-1, c:S.BLUE, step:3},
  erp:      {t:[C[0]+20.6,5.1,0], r:5, az:-24, el:18, side:1, c:S.ROSE, wide:1.12, step:2},
  lms:      {t:[C[0]+12.2,3.2,0], r:4.4, az:24, el:22, side:-1, c:S.NIGHT, wide:1.1, step:1},
  dcv:      {t:[C[0]+4.2,2,0],   r:4.4, az:-24, el:20, side:1, c:S.BLUE, wide:1.16, step:0},
  skillA:   {t:[K,6.6,0],  r:5, az:24, el:24, side:-1, c:S.BLUE, tier:1.5},
  skillB:   {t:[K,1.5,0],  r:4.9, az:-24, el:34, side:1, c:S.WINE, tier:1.5},
  contact:  {t:[L[0],2.1,0], r:4.5, az:32, el:16, side:-1, c:S.ROSE}};
$$(".stop").forEach(e => e.classList.toggle("right", stops[e.dataset.stop].side < 0));

const FACE = 'Geologica,"Be Vietnam Pro",sans-serif';
const world = () => {
  const T = THREE, sky = $("#sky"), gl = new T.WebGLRenderer({antialias: true, alpha: true, powerPreference: "high-performance"});
  let ratio = Math.min(devicePixelRatio, 1.75); gl.setPixelRatio(ratio);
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

  // Nền chuyển màu vẽ ngay trong WebGL để trình duyệt không phải tô lại cả màn hình ở mỗi khung hình
  const back = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {a: {value: new T.Vector3()}, b: {value: new T.Vector3()}, g: {value: new T.Vector2(.5, .42)}, asp: {value: 1}},
    vertexShader: "varying vec2 v; void main(){ v = vec2(uv.x, 1.-uv.y); gl_Position = vec4(position.xy, 1., 1.); }",
    fragmentShader: `varying vec2 v; uniform vec3 a, b; uniform vec2 g; uniform float asp;
      void main(){ vec2 k = vec2(asp, 1.); float R = length(max(g, 1.-g)*k)*.72, n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453);
        gl_FragColor = vec4(mix(a, b, clamp(length((v-g)*k)/R, 0., 1.)) + (n-.5)/160., 1.); }`}));
  back.frustumCulled = false; back.renderOrder = -10; scene.add(back);

  // Khối nhỏ lơ lửng phía sau suốt hành trình: tạo chiều sâu khi camera bay, chỉ tốn một lệnh vẽ
  const dust = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({color: "#fff", transparent: true, opacity: .15, depthWrite: false}), 260);
  { const o = new T.Object3D(); let q = 7; const rnd = () => (q = q*16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { o.position.set(-22 + rnd()*292, rnd()*15, -8 - rnd()*17); o.rotation.set(rnd()*6, rnd()*6, 0); o.scale.setScalar(.09 + rnd()*rnd()*.42); o.updateMatrix(); dust.setMatrixAt(i, o.matrix); } }
  dust.frustumCulled = false; scene.add(dust);

  /* 1. Bốn tầng của một hệ thống */
  const root = new T.Group(); root.position.x = K; scene.add(root);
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

  /* Hệ thống thi trực tuyến đang chạy. Hàng sau đi sang phải: thí sinh, Nginx, NestJS. Hàng trước quay về trái: Kafka, Go, MongoDB */
  const sys = new T.Group(); scene.add(sys);
  const base = slab(12.4, 7, .4, .6, dark); sys.add(at(base, 0, -.4, 0));
  const tag = (t, w, x, z) => sys.add(at(word(t, w, w*.3, "#fff"), x, .02, z));
  const lap = screen(1.7, 1.15, (c, w, h) => { rr(c,0,0,w,h,22,"#fff"); rr(c,0,0,w,42,[22,22,0,0],"#d3205a"); for (let i=0;i<3;i++) { rr(c,28,66+i*66,34,34,17,i===1?"#2743d8":"#e3dbe6"); rr(c,80,76+i*66,w*(.62-i*.1),14,7,"#cbbfd0"); } });
  lap.rotation.set(-.2,.25,0); sys.add(at(lap, -5, .62, -2));
  const cell = screen(.68, 1.2, (c, w, h) => { rr(c,0,0,w,h,26,"#2743d8"); rr(c,16,40,w-32,h*.42,14,"#fff"); rr(c,16,h-70,w-32,40,20,"#d3205a"); });
  cell.rotation.set(-.2,.25,0); sys.add(at(cell, -4.25, .62, -.75));
  const lb = new T.Group(); lb.add(slab(1.7, 1.5, .62, .2, pen)); lb.add(at(word("Nginx", 1.45, .6, "#fff"), 0, .628, 0)); sys.add(at(lb, -1.75, 0, -1.7));
  const PX = [.45,1.75,3.05,4.35], podAt = i => [PX[i%4], i < 4 ? -2.35 : -1.1];
  sys.add(at(slab(5.5, 2.75, .1, .35, dark2), 2.4, 0, -1.72)); tag("NestJS", 1.9, 1.05, .12);
  const podBox = sim.pods.map((_, i) => { const m = white.clone(), o = slab(.95, .9, .7, .16, m); o.userData = {pod: i, m, v: 0}; const [x, z] = podAt(i); sys.add(at(o, x, .1, z)); return o; });
  const belt = slab(3.7, 1, .18, .2, dark2); sys.add(at(belt, 1.35, 0, 1.6)); tag("Kafka", 1.5, 1.35, 2.7);
  const can = (x, z, m, k = .52) => { const g = new T.Group(); for (let i=0;i<3;i++) g.add(at(mesh(new T.CylinderGeometry(k,k,.28,40), m), 0, .15+i*.32, 0)); sys.add(at(g, x, 0, z)); return g; };
  can(4.75, 1.5, rose); tag("Redis", 1.5, 4.75, 2.7);
  const go = new T.Group(); go.add(slab(1.3, 1.3, .6, .2, white)); go.add(at(word("Go", 1, .62, "#d3205a"), 0, .608, 0)); sys.add(at(go, -1.75, 0, 1.6));
  const DX = [-3.45,-4.5,-5.5], dbs = DX.map(x => can(x, 1.6, white, .42)); tag("MongoDB", 2.1, -4.5, 2.7);
  const crown = new T.Mesh(new T.TorusGeometry(.62, .05, 10, 60), glow("#ff4f86")); crown.rotation.x = Math.PI/2; sys.add(at(crown, DX[0], .06, 1.6));
  const cubeG = slab(.2, .2, .18, .04, white).geometry;
  const pool = n => { const o = new T.InstancedMesh(cubeG, new T.MeshBasicMaterial({color: "#fff"}), n); for (let i=0;i<n;i++) o.setColorAt(i, new T.Color("#fff")); o.frustumCulled = false; sys.add(o); return o; };
  const flow = pool(220), stock = pool(36), inkA = new T.Color("#ff4f86"), inkB = new T.Color("#8ea0ff"), tmp = new T.Object3D(), runs = [];
  for (let i=0;i<36;i++) stock.setColorAt(i, inkA);
  const hero1 = slab(.46, .46, .42, .1, new T.MeshBasicMaterial({color: "#ffd23f"})); hero1.visible = false; sys.add(hero1);
  const CL = [-4.3,.5,-1.7], NG = [-1.75,.78,-1.7], KI = [3.0,.34,1.6], KO = [-.35,.34,1.6], GO = [-1.75,.78,1.6], RD = [4.75,1.1,1.5], PD = i => { const [x, z] = podAt(i); return [x, 1, z]; }, DB = () => [DX[sim.main], 1.1, 1.6];
  const hop = (a, b, u, o, lift = .35) => { u = u*u*(3-2*u); o.position.set(mix(a[0],b[0],u), mix(a[1],b[1],u) + Math.sin(u*Math.PI)*lift, mix(a[2],b[2],u)); };
  const dist = (a, b) => Math.hypot(a[0]-b[0], a[2]-b[2]);
  let owed = 0;
  const live3d = (dt, t, show) => {
    podBox.forEach((o, i) => { const q = sim.pods[i], m = o.userData, to = q.on ? .35 + .65*q.up : 0; m.v = mix(m.v, to, 1-Math.exp(-dt*(q.on ? 7 : 11))); if (calm) m.v = to; o.visible = m.v > .02; o.scale.setScalar(Math.max(.01, m.v)); o.rotation.z = q.on ? 0 : (1-m.v)*1.1;
      const heat = q.up < 1 ? 0 : clamp((sim.rps/(Math.max(1, ready())*POD)-.55)/.45 + sim.queue/400); m.m.color.lerp(c1.set(q.on && q.up < 1 ? "#6f86ff" : "#ffffff").lerp(inkA, heat*.85), calm ? 1 : 1-Math.exp(-dt*6)); });
    dbs.forEach((g, i) => { const v = mix(g.scale.y, sim.db[i].down ? .12 : 1, calm ? 1 : 1-Math.exp(-dt*6)); g.scale.y = v; });
    crown.visible = !sim.vote; crown.position.x = calm ? DX[sim.main] : mix(crown.position.x, DX[sim.main], 1-Math.exp(-dt*7));
    const n = Math.min(36, Math.ceil(sim.wait/18)); stock.count = n;
    for (let i=0;i<n;i++) { tmp.position.set(-.2 + (i%12)*.27, .2 + Math.floor(i/24)*.2, 1.42 + (Math.floor(i/12)%2)*.36); tmp.rotation.set(0,0,0); tmp.scale.setScalar(1); tmp.updateMatrix(); stock.setMatrixAt(i, tmp.matrix); } stock.instanceMatrix.needsUpdate = true;
    const q = sim.trace; hero1.visible = !!q;
    if (q) { const P = PD(Math.max(0, q.pod)), way = [CL, NG, P, KI, KO, GO, DB()]; hop(way[q.i], way[q.i+1], clamp(q.u/.62), hero1, q.i === 3 ? 0 : .6); hero1.rotation.y = t*1.5; hero1.scale.setScalar(1 + Math.sin(t*6)*.08); }
    if (calm) { flow.count = 0; return; }
    owed += show ? dt*(4 + sim.rps*.036) : 0;
    for (; owed > 1; owed--) if (runs.length < 220) { const pod = pickPod(); runs.push({pod, write: Math.random() < .35, i: 0, u: 0, j: (Math.random()-.5)*.5}); }
    let c = 0;
    for (let k = runs.length-1; k >= 0; k--) { const o = runs[k]; if (o.i < 2 && (o.pod < 0 || !sim.pods[o.pod].on)) o.pod = pickPod();
      if (o.pod < 0) { runs.splice(k, 1); continue; }
      const P = PD(o.pod), way = o.write ? [CL, NG, P, KI, KO, GO, DB()] : [CL, NG, P, RD]; const a = way[o.i], b = way[o.i+1];
      o.u += dt*4.6/Math.max(.6, dist(a, b));
      if (o.u >= 1) { o.i++; o.u = 0; if (o.i >= way.length-1 || (o.write && o.i === 3 && (sim.vote || sim.wait > 20))) { runs.splice(k, 1); continue; } }
      hop(way[o.i], way[o.i+1], o.u, tmp, o.i === 3 ? 0 : .3); tmp.position.z += o.j*(1-Math.abs(o.u*2-1))+o.j*.3; tmp.rotation.set(0, t+o.j*9, 0); tmp.scale.setScalar(.85); tmp.updateMatrix(); flow.setMatrixAt(c, tmp.matrix); flow.setColorAt(c, o.write ? inkA : inkB); c++; }
    flow.count = c; flow.instanceMatrix.needsUpdate = true; flow.instanceColor.needsUpdate = true; };
  // Bấm thẳng vào một pod trong mô hình để tắt nó
  const ray = new T.Raycaster(), spot = new T.Vector2();
  const podUnder = e => { if (!e.target.closest?.("[data-stop=hero],[data-stop=lab]") || e.target.closest("article,.facts")) return -1;
    spot.set(e.clientX/W0*2-1, 1-e.clientY/H0*2); ray.setFromCamera(spot, cam); return ray.intersectObjects(podBox.filter(o => o.visible))[0]?.object.userData.pod ?? -1; };
  addEventListener("click", e => { const i = podUnder(e); if (i >= 0) killPod(i); });
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") document.body.style.cursor = podUnder(e) >= 0 ? "pointer" : ""; }, {passive: true});

  /* 2. Bậc thang sự nghiệp: mỗi bậc một nơi làm việc, chiều dài gần theo thời gian */
  const career = new T.Group(); career.position.set(...C); scene.add(career);
  const steps = [["DCV","2022",8.4,1.1,rose],["LMS","2023",7.4,2.3,white],["ERP","2025",9.2,3.5,pen],["CMC","2026",4.6,4.7,white]];
  let sx = 0; const mid = [], rungs = steps.map(() => { const g = new T.Group(); career.add(g); return g; });
  steps.forEach(([n, y, w, h, m], i) => { const x = sx + w/2; mid.push([x, h]);
    rungs[i].add(at(slab(w-.12, 5, h+.8, .3, m), x, -.8, 0));
    const ink = m === white ? "#d3205a" : "#fff";
    rungs[i].add(at(up(word(y, Math.min(3.4, w*.6), 1, ink)), x - w/2 + Math.min(3.4, w*.6)/2 + .15, h-.6, 2.512)); sx += w; });
  const props = [[], [], [], []];
  const browser = screen(3, 2, (c, w, h) => { // DCV: website, landing page
    rr(c,0,0,w,h,24,"#fff"); rr(c,0,0,w,54,[24,24,0,0],"#211c24"); ["#ff5d8f","#ffc4d5","#7f94ff"].forEach((f,i)=>rr(c,22+i*28,19,16,16,8,f));
    rr(c,28,84,w*.52,38,14,"#d3205a"); rr(c,28,138,w*.42,18,9,"#cbbfd0"); rr(c,28,168,w*.36,18,9,"#cbbfd0"); rr(c,28,210,140,44,22,"#2743d8"); rr(c,w*.6,84,w*.4-28,170,20,"#fbd3df");
    for (let i=0;i<3;i++) rr(c,28+i*(w-40)/3,290,(w-40)/3-16,h-318,18,"#f1eef3"); });
  browser.rotation.x = -.16; rungs[0].add(at(browser, mid[0][0]-.7, 1.1+1.02, .3));
  const mob = screen(.95, 1.7, (c, w, h) => { rr(c,0,0,w,h,32,"#2743d8"); rr(c,20,50,w-40,150,18,"#fff"); rr(c,20,216,w*.6,18,9,"#fff"); rr(c,20,246,w*.45,18,9,"#aab6ff"); rr(c,20,h-70,w-40,42,21,"#d3205a"); });
  mob.rotation.set(-.16,-.2,0); rungs[0].add(at(mob, mid[0][0]+1.7, 1.1+.86, 1.1)); props[0].push(browser, mob);
  // LMS: container dịch vụ xếp chồng
  [[-1.5,0,rose],[1.1,0,pen],[-.3,1.02,dark2],[2,1.02,rose],[-.9,2.04,pen]].forEach(([x,y,m], i) => {
    const o = slab(2.4, 1.5, .98, .06, m); rungs[1].add(at(o, mid[1][0]+x-.2, 2.3+y, -.2)); props[1].push(o);
    for (let k=0;k<7;k++) o.add(at(mesh(new T.BoxGeometry(.07,.74,.05), m), -.96+k*.32, .5, .77)); });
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
  props[2].push(sch);
  // CMC: cụm Kubernetes
  const pods = [], cl = new T.Group(); rungs[3].add(at(cl, mid[3][0], 4.7, 0));
  const hub = mesh(new T.CylinderGeometry(.75,.75,.8,7), pen); cl.add(at(hub, 0, .9, 0)); cl.add(at(mesh(new T.CylinderGeometry(1.9,1.9,.16,7), dark), 0, .1, 0));
  for (let i=0;i<7;i++) { const q = i/7*Math.PI*2, o = slab(.55,.55,.55,.1,i%3?rose:white); pods.push([o,q]); cl.add(o); }

  props[3].push(cl); props.flat().forEach(o => o.userData.y0 = o.position.y);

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
    const e = at(mesh(g, m), -5+i*2, .75, 0); br.add(e); m.userData.o = e; return m; });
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
    const vf = phone1 ? (n === 'hero' ? .345 : .5) : .84, hf = phone1 ? .94 : (s.side ? .52 : 1), d = s.r*k*Math.max(1/vf, (s.wide || 1)/(asp*hf));
    return {t: V(...s.t), d, az: s.az, el: s.el, side: phone1 ? 0 : s.side, rise: phone1 ? (n === 'hero' ? -.24 : s.rise ?? .2) : 0, c: s.c.map(c => new T.Color(c)), tier: s.tier ?? -1, step: s.step ?? -1}; };
  const mix = (a, b, k) => a + (b-a)*k, now = {}, vel = {}, c1 = new T.Color(), c2 = new T.Color(), clamp = v => Math.max(0, Math.min(1, v));
  // Lò xo tắt dần tới hạn: vị trí lẫn vận tốc đều liên tục nên camera không giật khi bắt đầu, dừng hay đổi hướng
  const spring = (n, to, T0, dt) => { const w = 2/T0, x = w*dt, e = 1/(1 + x + .48*x*x + .235*x*x*x), c = now[n]-to, m = ((vel[n] || 0) + w*c)*dt;
    vel[n] = ((vel[n] || 0) - w*m)*e; now[n] = to + (c+m)*e; };
  // Dựng cảnh: mỗi chặng chạy từ 0 tới 1 khi camera tới gần; các phần vào lần lượt, hơi nảy ở cuối
  const E = {}, stage = (n, on, dt, sec) => E[n] = calm ? 1 : clamp((E[n] || 0) + (on ? dt/sec : -dt*2.2));
  const enter = (n, i = 0, all = 1) => { const lag = all > 1 ? .55*i/(all-1) : 0, p = clamp((E[n]-lag)/.45) - 1; return Math.max(.001, 1 + 2.2*p*p*p + 1.2*p*p); };
  let A1, B1, key = "", p = V(), live = null, tierNow = -1, stepNow = -1;
  const aim = () => { const y = scrollY + H0/2; let i = 0; while (i < ys.length-2 && y > ys[i+1]) i++;
    let u = Math.max(0, Math.min(1, (y - ys[i]) / (ys[i+1] - ys[i] || 1)));
    u = calm ? Math.round(u) : Math.max(0, Math.min(1, (u-.2)/.6)); u = u*u*u*(u*(u*6-15)+10);
    if (key !== names[i] + W0 + H0) { key = names[i] + W0 + H0; A1 = view(names[i]); B1 = view(names[i+1]); }
    const far = A1.t.distanceTo(B1.t), arc = Math.sin(u*Math.PI)*Math.min(14, far*.22); // bay vồng lên khi đi xa
    tierNow = u < .5 ? A1.tier : B1.tier; stepNow = u < .5 ? A1.step : B1.step;
    return {x: mix(A1.t.x,B1.t.x,u), y: mix(A1.t.y,B1.t.y,u), z: mix(A1.t.z,B1.t.z,u), d: mix(A1.d,B1.d,u)+arc, az: mix(A1.az,B1.az,u), el: mix(A1.el,B1.el,u)+arc*.5,
      side: mix(A1.side,B1.side,u), rise: mix(A1.rise,B1.rise,u), u}; };
  const frame = (ms, snap) => {
    const t = calm ? 0 : ms/1000, dt = Math.min(.05, live === null ? .016 : (ms-live)/1000); live = ms;
    const k = snap || calm ? 1 : 1-Math.exp(-dt*8), g = aim();
    g.az += px*9; g.el += py*5;
    c1.copy(A1.c[0]).lerp(B1.c[0], g.u).convertLinearToSRGB(); c2.copy(A1.c[1]).lerp(B1.c[1], g.u).convertLinearToSRGB();
    Object.assign(g, {r1: c1.r, g1: c1.g, b1: c1.b, r2: c2.r, g2: c2.g, b2: c2.b});
    for (const n in g) if (n !== "u") { if (snap || calm || now[n] === undefined) { now[n] = g[n]; vel[n] = 0; } else spring(n, g[n], n === "az" || n === "el" ? .42 : .3, dt); }
    const U = back.material.uniforms; U.a.value.set(now.r1, now.g1, now.b1); U.b.value.set(now.r2, now.g2, now.b2); U.g.value.set(.5+now.side*.24, phone1 ? .3 : .42); U.asp.value = W0/H0;
    p.set(now.x, now.y, now.z); const az = now.az*rad, el = now.el*rad;
    cam.position.set(p.x + Math.sin(az)*Math.cos(el)*now.d, p.y + Math.sin(el)*now.d, p.z + Math.cos(az)*Math.cos(el)*now.d); cam.lookAt(p);
    cam.rotateZ(Math.max(-.045, Math.min(.045, -(vel.x || 0)*.0011))); // nghiêng nhẹ theo hướng bay
    cam.setViewOffset(W0, H0, -now.side*W0*.245, now.rise*H0, W0, H0);
    sun.target.position.copy(p); sun.position.set(p.x-8, p.y+20, p.z+10);

    // vật thể lớn lên khi camera tới gần, thu lại khi rời đi để không đè lên chữ
    halls.forEach(([o, x, reach]) => { const q = Math.max(0, Math.min(1, (reach+7-Math.abs(now.x-x))/7)); o.visible = q > .01; o.scale.setScalar(Math.max(.01, q*q*(3-2*q))); });
    rungs.forEach((o, i) => { const q = stepNow < 0 || stepNow === i ? 1 : 0, v = mix(o.userData.s ?? 1, q, snap||calm ? 1 : k*.7); stage("rung"+i, q && Math.abs(now.x-C[0]-15) < 18, dt, 1.3);
      props[i].forEach((o, j) => { const e = enter("rung"+i, j, props[i].length); o.scale.setScalar(e); o.position.y = o.userData.y0 + (1-e)*(i === 1 ? 3 : .6); }); o.userData.s = v; o.visible = v > .01;
      o.scale.setScalar(Math.max(.01, v)); o.position.set(mid[i][0]*(1-v), -.8*(1-v), 0); });

    // chuyển động riêng của từng vật
    const near = x => Math.abs(now.x - x) < 26;
    sys.visible = near(0); root.visible = near(K); stage("hero", near(0), dt, 1.5); stage("twin", near(K), dt, 1.5);
    if (!calm) step(dt); if (sys.visible) { live3d(dt, t, true); sys.scale.setScalar(enter("hero")); sys.rotation.y = (1-enter("hero"))*-.7; } stage("fox", Math.abs(now.x-F[0]) < 11, dt, 1.7); stage("ai", Math.abs(now.x-A[0]) < 10, dt, 1.5);
    stage("br", Math.abs(now.x-A[0]-22) < 9, dt, 1.5); stage("pl", Math.abs(now.x-A[0]-42) < 9, dt, 1.4); stage("last", Math.abs(now.x-L[0]) < 11, dt, 1.6);
    dust.position.y = Math.sin(t*.25)*.4;
    if (root.visible) {
      tiers.forEach((o, i) => { const d = tierNow < 0 || i > tierNow ? 0 : 2.6, e = snap ? 1 : k*.6, q = enter("twin", 3-i, 4), m = o.userData;
        m.c = mix(m.c ?? m.y, m.y + d, e); o.position.y = m.c + Math.sin(t*.9+i*.8)*.05 + (1-q)*4.5; o.scale.setScalar(q); o.rotation.y = (1-q)*.9; });
      beads.forEach(o => { let q = (t*.13 + o.userData.o) % 1; if (o.userData.dir < 0) q = 1-q; o.position.y = .1 + q*gap*3; }); }
    pods.forEach(([o, q], i) => { const a = q + t*.3, R = 1.5*enter("rung3", i, 7); o.position.set(Math.cos(a)*R, .75 + Math.sin(t*1.2+i)*.12, Math.sin(a)*R); o.rotation.y = -a; }); hub.rotation.y = t*.3; flag.rotation.y = Math.sin(t*2)*.12;
    const ea = enter("ai"); core.scale.setScalar(ea); cage.scale.setScalar(enter("ai", 1, 3)); core.rotation.set(t*.18, t*.3, 0); cage.rotation.set(-t*.12, -t*.2, 0);
    cubes.forEach(({o, a, h}, i) => { const e = enter("ai", i, 10), q = a - t*.12 - (1-e)*1.6; o.scale.setScalar(e); o.position.set(Math.cos(q)*4.6*e, h + Math.sin(t+i)*.1 - .25, Math.sin(q)*4.6*e); o.rotation.set(t*.2+i, q, 0); });
    tools.forEach(({g, b, l, a}, i) => { const en = enter("ai", i+1, 5), q = a + t*.16, x = Math.cos(q)*3.1*en, y = Math.sin(t*.8+i*2)*.12, z = Math.sin(q)*3.1*en, e = .4+.5*((t*.35+i/3)%1);
      g.scale.setScalar(en); g.position.set(x,y,z); g.quaternion.copy(cam.quaternion); b.position.set(x*e,y*e,z*e); const L1 = l.geometry.attributes.position; L1.setXYZ(1,x,y,z); L1.needsUpdate = true; });
    const lit = gates.map(() => 0);
    jobsRun.forEach(({o, k: q}) => { const u = (t*.07 + q + .12) % 1, x = -6.6 + u*13.2; o.position.set(x, .45, 0); o.rotation.y = t*.5+q*6; const s = Math.min(1, u*12, (1-u)*12); o.scale.setScalar(Math.max(.001, s)); gates.forEach((m, i) => { lit[i] = Math.max(lit[i], 1-Math.abs(x+4.87-i*2)); }); });
    gates.forEach((m, i) => { m.color.set("#ffffff").lerp(c1.set("#ff2f70"), lit[i]*.95); const e = enter("br", i, 6), o = m.userData.o; o.scale.setScalar(e); o.rotation.y = (1-e)*1.5; o.position.y = .75 - (1-e)*1.2; });
    puck.position.y = .1 + Math.abs(Math.sin(t*1.6))*.22; const e1 = enter("pl"), e2 = enter("pl", 1, 3), e3 = enter("pl", 2, 3);
    site.scale.setScalar(e1); site.rotation.x = -.1 - (1-e1)*1.2; chat.scale.setScalar(e2); chat.position.set(1.75 + (1-e2)*2.5, 1.3 + Math.sin(t*.9)*.06, 1.1); puck.scale.setScalar(e3);
    apps.forEach((s, i) => { const e = enter("fox", Math.abs(i-2)+2, 5), q = (i-2)*.4*e; s.scale.setScalar(e); s.position.set(Math.sin(q)*5.4, .95 + Math.sin(t*.9+i*.9)*.07, Math.cos(q)*5.4-2.9); s.rotation.y = q; });
    tower.children.forEach((o, i) => { const e = enter("fox", [0,1,2,1,0,2][i], 5), m = o.userData; m.y0 ??= o.position.y; m.z0 ??= o.position.z; o.scale.setScalar(e); o.position.z = m.z0*e; o.position.y = m.y0 + (1-e)*2.6; }); tower.rotation.y = Math.sin(t*.3)*.12;
    const el1 = enter("last"); big.scale.setScalar(el1); big.rotation.y = Math.sin(t*.4)*.16 - (1-el1)*2.4; sat.forEach((o, i) => { const q = i/9*Math.PI*2 + t*.2, e = enter("last", i+3, 12); o.scale.setScalar(e); o.position.set(Math.cos(q)*3.9*e, 1.6 + Math.sin(q*2+t*.4)*1.3, Math.sin(q)*3.9*e); o.rotation.set(t*.3+i, q, 0); });
    gl.render(scene, cam); };

  const size = () => { const h = sky.clientHeight, w = sky.clientWidth; if (w === W0 && h === H0) { measure(); return; } W0 = w; H0 = h; phone1 = matchMedia("(max-width:860px) and (orientation:portrait),(max-width:560px)").matches; gl.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); measure(); key = ""; frame(performance.now(), true); };
  if (!calm) addEventListener("pointermove", e => { if (e.pointerType === "mouse") { px = e.clientX/W0-.5; py = e.clientY/H0-.5; } }, {passive: true});
  // Vẽ thử một lần mọi vật thể để GPU nạp sẵn hình, màu và shader; nếu không, trang sẽ khựng mỗi khi tới một chặng mới
  const cull = []; scene.traverse(o => { cull.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; });
  cam.position.set(0, 5, 30); cam.lookAt(0, 0, 0); gl.setSize(64, 64, false); gl.render(scene, cam); cull.forEach(([o, f, v]) => { o.frustumCulled = f; o.visible = v; });
  sky.append(gl.domElement); size(); document.body.classList.add("live");
  const ro = new ResizeObserver(size); ro.observe(sky); ro.observe(document.body);
  if (calm) { addEventListener("scroll", () => frame(0, true), {passive: true}); tick(() => scrollY < H0*2.5 && frame(0, true)); return; }
  // Giữ chuyển động mượt trên mọi máy: đo mỗi 40 khung, dưới khoảng 45 khung/giây thì hạ độ nét từng nấc, cuối cùng mới tắt bóng đổ
  let sum = 0, cnt = 0, prev = 0;
  const loop = ms => { const d = ms-prev; prev = ms;
    if (d > 0 && d < 200) { sum += d; if (++cnt === 40) { const slow = sum/cnt > 22; sum = cnt = 0;
      if (slow) { if (ratio > 1) { ratio = Math.max(1, ratio-.35); gl.setPixelRatio(ratio); gl.setSize(W0, H0, false); } else if (sun.castShadow) sun.castShadow = false; } } }
    frame(ms); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};

const lib = document.createElement("script");
lib.src = new URL("three.min.js", here).href;
lib.onload = async () => {
  try { await document.fonts.load("700 40px Geologica"); } catch {}
  try { world(); } catch (err) { console.warn("3D:", err); $("#sky canvas")?.remove(); document.body.classList.remove("live"); tick(); }
};
lib.onerror = () => tick();
document.head.append(lib);
}
