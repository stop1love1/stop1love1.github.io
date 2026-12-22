{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const here = document.currentScript.src;

// Song ngữ: mỗi thẻ mang cả hai bản. Trang /en/ được build.py tạo sẵn bằng tiếng Anh cho công cụ tìm kiếm
const tr = $$("[data-en]");
tr.forEach(e => e.dataset.vi ??= e.textContent);
let lang = document.documentElement.lang;
try { if (lang === "vi" && localStorage.getItem("lang") === "en") lang = "en"; } catch {}
let relabel = () => {};
const show = l => {
  const en = l === "en";
  document.documentElement.lang = l;
  tr.forEach(e => e.textContent = e.dataset[l]);
  $("#lang").textContent = en ? "VI" : "EN";
  $("#lang").setAttribute("aria-label", en ? "VI: Chuyển sang tiếng Việt" : "EN: Switch to English");
  relabel();
};
show(lang);
$("#lang").onclick = () => { lang = lang === "vi" ? "en" : "vi"; show(lang); try { localStorage.setItem("lang", lang); } catch {} };

$("#copy").onclick = async e => {
  const b = e.currentTarget, en = lang === "en";
  try { await navigator.clipboard.writeText("dclong2504@gmail.com"); b.textContent = en ? "Copied" : "Đã sao chép"; }
  catch { b.textContent = en ? "Select the address to copy" : "Hãy chọn địa chỉ để sao chép"; }
  setTimeout(() => b.textContent = b.dataset[lang], 2000);
};

/* ---------- Nhạc nền ----------
   Tạo trực tiếp bằng Web Audio nên không có file nhạc hay vấn đề bản quyền. Trình duyệt chỉ cho phát tiếng sau thao tác đầu tiên của người xem. */
/*tune*/
const tune = (ac, out) => {
  const hz = n => 440*2**((n-69)/12), CHORD = [[50,57,61,66,69],[47,54,57,62,66],[43,50,54,59,66],[45,52,57,59,64]], TOP = [74,76,78,81,83,86], BAR = 7;
  const low = ac.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 900; low.connect(out);
  const wet = ac.createDelay(2), back = ac.createGain(), dry = ac.createGain(), soft = ac.createBiquadFilter(); wet.delayTime.value = .4375*1.5; back.gain.value = .42; soft.type = "lowpass"; soft.frequency.value = 2200;
  dry.connect(out); dry.connect(wet); wet.connect(soft); soft.connect(back); back.connect(wet); soft.connect(out);
  let q = 11; const rnd = () => (q = q*16807 % 2147483647)/2147483647;
  const note = (type, f, t, up, len, v, to) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t+up); g.gain.exponentialRampToValueAtTime(.0001, t+len); o.connect(g); g.connect(to); o.start(t); o.stop(t+len+.05); };
  return (bar, t) => { CHORD[bar%4].forEach((n, i) => { note("triangle", hz(n)*(1+(i%2 ? .0015 : -.0015)), t, 2.4, BAR+3, i ? .05 : .085, low); });
    for (let k = 0; k < 16; k++) if (rnd() < (k%4 ? .24 : .6)) { const f = hz(TOP[rnd()*TOP.length|0]), at = t+k*BAR/16; note("sine", f, at, .012, 1.9, .05, dry); note("sine", f*2, at, .008, .7, .01, dry); }
    return t+BAR; }; };
/*end*/
{ const b = $("#music"), AC = window.AudioContext || window.webkitAudioContext; let ac, out, play1, bar = 0, next = 0, timer = 0, on = false, want = true;
  try { want = localStorage.getItem("music") !== "off"; } catch {}
  if (!AC) b.hidden = true;
  const fill = () => { while (next < ac.currentTime+4) next = play1(bar++, next); };
  const start = async () => { if (on || !AC) return;
    if (!ac) { ac = new AC(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); play1 = tune(ac, out); }
    await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 400))]); if (ac.state !== "running" || on || !want || document.hidden) return;
    on = true; b.setAttribute("aria-pressed", "true"); next = Math.max(next, ac.currentTime+.1); fill(); timer = setInterval(fill, 1000);
    out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(.9, ac.currentTime, 1.2); };
  const stop = () => { if (!on) return; on = false; clearInterval(timer); b.setAttribute("aria-pressed", "false"); out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => on || ac.suspend(), 700); };
  b.onclick = () => { want = !on; try { localStorage.setItem("music", want ? "on" : "off"); } catch {} want ? start() : stop(); };
  const first = e => { if (on) ["click","keydown","touchend"].forEach(n => removeEventListener(n, first)); else if (want && !e.target.closest?.("#music")) start(); };
  ["click","keydown","touchend"].forEach(n => addEventListener(n, first, {passive: true}));
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : want && ac && start());
  if (want && navigator.userActivation?.hasBeenActive) start(); }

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
const hold = t => Math.max(2.2, t[0].length/24); // giây dừng ở mỗi bước, đủ để đọc hết lời giải thích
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
const examStep = dt => {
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
    if (!stuck && (q.u += dt/hold(STEPS[q.i])) >= 1) { q.i++; q.u = 0; if (q.i >= STEPS.length) sim.trace = null; else tell(...STEPS[q.i]); } }
  if ((shown -= dt) <= 0) { shown = .2; const f = v => Math.round(v).toLocaleString(lang);
    meters([f(sim.rps), sim.ms > 4500 ? "> " + f(4500) + " ms" : f(sim.ms) + " ms", `${n}/${want}`, f(sim.wait)]);
    $("#send").disabled = !!sim.trace; $("#kill-pod").disabled = !n; $("#kill-db").disabled = sim.vote > 0 || sim.db.some(d => d.down); } };
$("#send").onclick = submit; $("#kill-pod").onclick = () => killPod(); $("#kill-db").onclick = killDb;
$$("[name=load]").forEach(e => { e.checked = +e.value === sim.users; e.onchange = () => setLoad(+e.value); });

/* ---------- Các kịch bản còn lại ----------
   Mỗi kịch bản: nodes [tên, nhãn, loại, x, z, màu], links các đường nối, st trạng thái, meters bốn chỉ số, acts các thao tác.
   Một thao tác trả về danh sách bước [từ, tới, tiếng Việt, tiếng Anh, thay đổi khi tới nơi]; các bước phụ thuộc trạng thái hiện tại. */
const yes = ["Có", "Yes"], no = ["Không", "No"];
const SC = {
  code: {used: ["ERP giáo dục, FoxEdu", "Education ERP, FoxEdu"],
    nodes: [["web","Next.js","screen",-4.7,-1.2,"rose"],["api","NestJS","block",-2.3,-1.2,"white"],["q","Queue","belt",.4,-1.2],["b1","Docker 1","block",3.9,-2.3,"pen"],["b2","Docker 2","block",3.9,-.5,"pen"],["b3","Docker 3","block",3.9,1.3,"pen"],["db","MongoDB","db",-1.4,1.7,"rose"]],
    links: [["web","api"],["api","q"],["q","b1"],["q","b2"],["q","b3"],["b1","db"],["b2","db"],["b3","db"],["db","web"]],
    st: () => ({n: 0, ok: 0, late: 0, box: 3, next: 1}),
    meters: [["Bài đã chấm","Graded",s => s.n],["Đạt","Passed",s => s.ok],["Quá thời gian","Timed out",s => s.late],["Container sẵn sàng","Containers ready",s => `${s.box}/3`]],
    hello: ["Mỗi bài code chạy trong một container riêng. Hãy nộp thử một bài đúng và một bài bị lặp vô hạn.", "Each program runs in its own container. Try submitting a correct one and one with an infinite loop."],
    acts: [["Nộp code đúng","Submit correct code", s => { const b = "b"+s.next; s.next = s.next%3+1; return [
        ["web","api","Người học gửi mã nguồn tới NestJS.","The learner sends source code to NestJS."],
        ["api","q","NestJS kiểm tra yêu cầu rồi đưa bài vào hàng đợi.","NestJS validates the request and queues the program."],
        ["q",b,"Một container trống nhận bài, biên dịch và chạy với bộ test.","A free container picks it up, compiles it and runs the test cases.",(s,N) => { s.box = 2; N[b] = "busy"; }],
        [b,"db","Chạy đúng mọi test. Kết quả được lưu lại, container được dọn sạch.","All tests pass. The result is saved and the container is cleaned.",(s,N) => { s.box = 3; N[b] = ""; s.n++; s.ok++; }],
        ["db","web","Người học thấy kết quả: Đạt.","The learner sees the result: Passed."]]; }],
      ["Nộp code lặp vô hạn","Submit an infinite loop", s => { const b = "b"+s.next; s.next = s.next%3+1; return [
        ["web","api","Người học gửi một chương trình không bao giờ dừng.","The learner sends a program that never stops."],
        ["api","q","Hệ thống chưa biết bài bị lỗi, vẫn xếp vào hàng đợi như thường.","The system cannot tell yet, so it is queued as usual."],
        ["q",b,"Container chạy mãi không xong và chạm giới hạn thời gian.","The container keeps running and hits its time limit.",(s,N) => { s.box = 2; N[b] = "bad"; }],
        [b,"db","Container bị hủy và ghi nhận: Quá thời gian. Hai container kia không bị ảnh hưởng.","The container is destroyed and the result recorded: Timed out. The other two are unaffected.",(s,N) => { N[b] = "off"; s.n++; s.late++; }],
        ["db","web","Container mới thay thế đã sẵn sàng, người học nhận được thông báo lỗi.","A fresh container takes its place and the learner sees the error.",(s,N) => { N[b] = ""; s.box = 3; }]]; }]]},
  sso: {used: ["ERP giáo dục (Keycloak), FoxEdu (SSO tự phát triển)", "Education ERP (Keycloak), FoxEdu (in-house SSO)"],
    nodes: [["learn","Learner","screen",-4.6,-1.5,"rose"],["admin","Admin","screen",-4.6,1.5,"pen"],["kc","Keycloak","block",-.6,-1.5,"pen"],["api","NestJS","block",1.2,1.5,"white"],["log","Audit log","db",4.6,1.5,"rose"]],
    links: [["learn","kc"],["admin","kc"],["admin","api"],["api","log"]],
    st: () => ({role: "", pw: 0, ok: 0, deny: 0}),
    meters: [["Đang đăng nhập","Signed in",s => ({"": ["Chưa","No"], learner: ["Học viên","Learner"], admin: ["Quản trị","Admin"]}[s.role])],["Lần nhập mật khẩu","Password entries",s => s.pw],["Được phép","Allowed",s => s.ok],["Bị chặn","Denied",s => s.deny]],
    hello: ["Đăng nhập một lần, dùng cho mọi ứng dụng. Hãy đăng nhập học viên rồi thử mở trang quản trị.", "Sign in once for every app. Sign in as a learner, then try opening the admin app."],
    acts: [...[["learner","Đăng nhập học viên","Sign in as learner","học viên","learner"],["admin","Đăng nhập quản trị","Sign in as admin","quản trị","admin"]].map(([k,vi,en,rv,re]) => [vi,en, () => [
        ["learn","kc","Ứng dụng chuyển người dùng tới Keycloak để đăng nhập.","The app redirects the user to Keycloak to sign in."],
        ["kc","learn",`Mật khẩu đúng. Keycloak cấp token với vai trò ${rv}.`,`Password accepted. Keycloak issues a token with the ${re} role.`,s => { s.role = k; s.pw++; }]]]),
      ["Mở trang quản trị","Open the admin app", s => !s.role ? [["admin","kc","Chưa có phiên đăng nhập. Ứng dụng chuyển tới Keycloak và dừng ở màn hình nhập mật khẩu.","No session yet. The app redirects to Keycloak and stops at the password screen."]] : [
        ["admin","kc","Trang quản trị là ứng dụng khác, nên hỏi Keycloak người dùng là ai.","The admin app is a separate app, so it asks Keycloak who the user is."],
        ["kc","admin","Phiên SSO còn hiệu lực. Token được cấp ngay, không hỏi lại mật khẩu.","The SSO session is still valid. A token is issued with no password prompt."],
        ["admin","api","NestJS đọc vai trò trong token và đối chiếu với quyền truy cập (RBAC).","NestJS reads the role in the token and checks it against permissions (RBAC).",(s,N) => { if (s.role === "admin") s.ok++; else { s.deny++; N.api = "bad"; } }],
        s.role === "admin" ? ["api","log","Đúng quyền. Dữ liệu quản trị được trả về và thao tác được ghi vào audit log.","Permission granted. Admin data is returned and the action is written to the audit log."]
          : ["api","log","Học viên không có quyền quản trị: trả về lỗi 403 và ghi vào audit log.","A learner has no admin permission: 403 is returned and logged.",(s,N) => { N.api = ""; }]]],
      ["Đăng xuất","Sign out", s => s.role ? [["learn","kc","Phiên SSO bị hủy. Mọi ứng dụng đều phải đăng nhập lại.","The SSO session ends. Every app must sign in again.",s => { s.role = ""; }]] : [["learn","kc","Hiện không có phiên đăng nhập nào.","There is no active session."]]]]},
  live: {used: ["ERP giáo dục, FoxEdu", "Education ERP, FoxEdu"],
    nodes: [["stu","Student","screen",-4.7,-.2,"rose"],["ws","WebSocket","block",-1.4,-.2,"pen"],["redis","Redis","db",1.6,-1.9,"rose"],["db","MongoDB","db",4.6,-1.9,"white"],["sup","Proctor","screen",2.8,1.5,"pen"]],
    links: [["stu","ws"],["ws","redis"],["redis","db"],["ws","sup"]],
    st: () => ({on: true, saved: 0, local: 0, msg: 0, late: 0}),
    meters: [["Kết nối","Connected",s => s.on ? yes : no],["Câu đã lưu","Answers saved",s => s.saved],["Câu lưu tạm","Held on device",s => s.local],["Thông báo đã nhận","Messages received",s => s.msg]],
    hello: ["Bài làm được lưu ngay sau mỗi câu trả lời. Hãy ngắt mạng, trả lời vài câu rồi nối lại.", "Work is saved after every answer. Cut the connection, answer a few questions, then reconnect."],
    acts: [["Trả lời một câu","Answer a question", s => s.on ? [
        ["stu","ws","Câu trả lời được gửi ngay qua kết nối WebSocket đang mở.","The answer is sent at once over the open WebSocket."],
        ["ws","redis","Bài làm mới nhất được ghi vào Redis.","The latest work is written to Redis.",s => { s.saved++; }],
        ["ws","sup","Màn hình giám thị cập nhật tiến độ, không cần tải lại trang.","The proctor's screen updates progress without a page reload."],
        ["redis","db","Bài làm được lưu lâu dài vào MongoDB.","The work is stored permanently in MongoDB."]]
        : [["stu","stu","Đang mất mạng. Câu trả lời được giữ tạm trên máy thí sinh.","Offline. The answer is held on the student's device.",s => { s.local++; }]]],
      ["Ngắt hoặc nối mạng","Toggle connection", s => s.on ? [["ws","stu","Mất kết nối. Thí sinh vẫn làm bài tiếp được.","Connection lost. The student can keep working.",(s,N) => { s.on = false; N.stu = "off"; }]]
        : [["stu","ws","Kết nối lại thành công. Máy thí sinh gửi bù phần còn thiếu.","Reconnected. The device sends whatever is missing.",(s,N) => { s.on = true; N.stu = ""; }],
          ["ws","redis","Bài làm và thông báo đã đồng bộ đầy đủ, không mất câu nào.","Answers and messages are fully in sync, with nothing lost.",s => { s.saved += s.local; s.local = 0; s.msg += s.late; s.late = 0; }]]],
      ["Giám thị gửi thông báo","Proctor sends a message", s => [
        ["sup","ws","Giám thị gửi thông báo tới phòng thi.","The proctor sends a message to the exam room."],
        s.on ? ["ws","stu","Thí sinh nhận được ngay lập tức.","The student receives it instantly.",s => { s.msg++; }] : ["ws","redis","Thí sinh đang mất mạng. Thông báo được giữ lại, chờ kết nối.","The student is offline. The message is held until they reconnect.",s => { s.late++; }]]]]},
  cicd: {used: ["LMS Edusoft, ERP giáo dục, FoxEdu", "Edusoft LMS, Education ERP, FoxEdu"],
    nodes: [["git","Git","block",-4.9,-1.5,"white"],["ci","Playwright","block",-2.3,-1.5,"pen"],["cool","Coolify","block",.4,-1.5,"white"],["nix","Nixpacks","block",3.5,-1.5,"pen"],["ng","Nginx","block",-2.3,1.6,"pen"],["a1","App 1","block",.9,1.6,"white"],["a2","App 2","block",3.5,1.6,"white"]],
    links: [["git","ci"],["ci","cool"],["cool","nix"],["nix","a2"],["nix","a1"],["ng","a1"]],
    st: () => ({v: 1, max: 1, n: 0, stop: 0, up: 2}),
    meters: [["Phiên bản đang chạy","Live version",s => "v"+s.v],["Lần triển khai","Deployments",s => s.n],["Bị chặn khi kiểm thử","Blocked by tests",s => s.stop],["App đang phục vụ","Apps serving",s => `${s.up}/2`]],
    hello: ["Từ lúc đẩy code tới khi chạy production, không thao tác tay. Hãy thử cả bản tốt lẫn bản lỗi.", "From push to production with no manual steps. Try a good release and a broken one."],
    acts: [["Đẩy bản mới","Push a new version", s => { const v = s.max+1; return [
        ["git","ci",`Code v${v} được đẩy lên. Playwright chạy kiểm thử đầu cuối.`,`v${v} is pushed. Playwright runs end-to-end tests.`,(s,N) => { N.ci = "busy"; }],
        ["ci","cool","Kiểm thử đạt. Git webhook báo cho Coolify bắt đầu triển khai.","Tests pass. A Git webhook tells Coolify to deploy.",(s,N) => { N.ci = ""; }],
        ["cool","nix","Nixpacks đóng gói mã nguồn thành một image Docker.","Nixpacks packages the source into a Docker image."],
        ["nix","a1","App 1 được thay bằng bản mới. Nginx tạm chuyển hết yêu cầu sang App 2.","App 1 is replaced. Nginx sends all requests to App 2 meanwhile.",(s,N) => { N.a1 = "busy"; s.up = 1; }],
        ["nix","a2","App 1 đã chạy tốt, tới lượt App 2. Người dùng không bị gián đoạn.","App 1 is healthy, so App 2 is next. Users see no interruption.",(s,N) => { N.a1 = ""; N.a2 = "busy"; }],
        ["ng","a1",`Cả hai app đã chạy v${v}.`,`Both apps now run v${v}.`,(s,N) => { N.a2 = ""; s.up = 2; s.max = s.v = v; s.n++; }]]; }],
      ["Đẩy bản có lỗi","Push a broken version", s => [
        ["git","ci","Code có lỗi được đẩy lên. Playwright phát hiện một luồng không chạy đúng.","Broken code is pushed. Playwright finds a failing user flow.",(s,N) => { N.ci = "bad"; s.stop++; }],
        ["ci","git",`Quy trình dừng lại và báo cho lập trình viên. Production vẫn chạy v${s.v}.`,`The pipeline stops and notifies the developer. Production stays on v${s.v}.`,(s,N) => { N.ci = ""; }]]],
      ["Quay về bản trước","Roll back", s => s.v < 2 ? [["cool","cool","Đang ở phiên bản đầu tiên, chưa có bản nào để quay về.","This is the first version, so there is nothing to roll back to."]] : [
        ["cool","a1",`Image v${s.v-1} vẫn còn lưu, Coolify chạy lại ngay mà không cần đóng gói lại.`,`The v${s.v-1} image is still stored, so Coolify starts it without rebuilding.`,(s,N) => { N.a1 = "busy"; s.up = 1; }],
        ["ng","a1",`Hệ thống đã trở về v${s.v-1}.`,`The system is back on v${s.v-1}.`,(s,N) => { N.a1 = ""; s.up = 2; s.v--; s.n++; }]]]]},
  cdn: {used: ["CMC Global", "CMC Global"],
    nodes: [["cli","Client","screen",-5,-.2,"rose"],["cdn","CDN","block",-2.2,-2.1,"white"],["aws","AWS","block",1.3,-2.1,"dark"],["api","NestJS","block",-2.2,1.4,"pen"],["redis","Redis","db",.6,-.6,"rose"],["pg","PostgreSQL","db",3.9,-.9,"white"],["kf","Kafka","belt",1.1,2],["wk","Worker","block",4.6,2.3,"pen"]],
    links: [["cli","cdn"],["cdn","aws"],["cli","api"],["api","redis"],["redis","pg"],["api","kf"],["kf","wk"],["wk","pg"]],
    st: () => ({ms: 0, hit: 0, sql: 0, rep: 0, video: false, stat: false}),
    meters: [["Phản hồi gần nhất","Last response",s => s.ms ? s.ms+" ms" : "–"],["Trúng cache","Cache hits",s => s.hit],["Truy vấn PostgreSQL","PostgreSQL queries",s => s.sql],["Báo cáo đã xong","Reports done",s => s.rep]],
    hello: ["Hãy mở cùng một video hoặc thống kê hai lần và so sánh thời gian phản hồi.", "Open the same video or statistics twice and compare response times."],
    acts: [["Mở video bài học","Open a lesson video", s => s.video ? [["cli","cdn","CDN đã có sẵn video ở máy chủ gần người học nên trả về ngay.","The CDN already holds the video near the learner and returns it at once.",s => { s.hit++; s.ms = 40; }]] : [
        ["cli","cdn","CDN chưa có video này.","The CDN does not have this video yet."],
        ["cdn","aws","CDN lấy video từ kho lưu trữ gốc trên AWS và giữ lại một bản.","The CDN fetches it from origin storage on AWS and keeps a copy."],
        ["cdn","cli","Người học xem được video. Lần sau sẽ nhanh hơn nhiều.","The learner can watch. Next time will be much faster.",s => { s.video = true; s.ms = 620; }]]],
      ["Xem thống kê","View statistics", s => s.stat ? [["cli","api","NestJS nhận yêu cầu xem thống kê.","NestJS receives the statistics request."],
        ["api","redis","Redis có sẵn kết quả. PostgreSQL không phải làm gì.","Redis has the result ready. PostgreSQL does no work.",s => { s.hit++; s.ms = 25; }]] : [
        ["cli","api","NestJS nhận yêu cầu xem thống kê.","NestJS receives the statistics request."],
        ["api","redis","Redis chưa có kết quả.","Redis has no result yet."],
        ["redis","pg","PostgreSQL chạy truy vấn tổng hợp trên dữ liệu lớn.","PostgreSQL runs an aggregate query over a large data set.",(s,N) => { N.pg = "busy"; s.sql++; }],
        ["pg","redis","Kết quả được lưu vào Redis để dùng lại cho lần sau.","The result is kept in Redis for reuse.",(s,N) => { N.pg = ""; s.stat = true; s.ms = 480; }]]],
      ["Xuất báo cáo lớn","Export a large report", () => [
        ["cli","api","Báo cáo cần nhiều thời gian, NestJS không bắt người dùng ngồi chờ.","The report takes time, so NestJS does not keep the user waiting."],
        ["api","kf","Việc được đưa vào Kafka. Người dùng nhận phản hồi ngay và dùng tiếp hệ thống.","The job goes to Kafka. The user gets a reply at once and carries on.",s => { s.ms = 60; }],
        ["kf","wk","Worker nhận việc và xử lý ở phía sau.","A worker picks up the job in the background.",(s,N) => { N.wk = "busy"; }],
        ["wk","pg","Worker đọc dữ liệu từ PostgreSQL và tạo báo cáo.","The worker reads from PostgreSQL and builds the report.",s => { s.sql++; }],
        ["api","cli","Báo cáo đã xong, người dùng nhận thông báo.","The report is ready and the user is notified.",(s,N) => { N.wk = ""; s.rep++; }]]],
      ["Xóa cache","Clear cache", () => [["api","redis","Cache đã xóa. Lần truy cập tới sẽ phải lấy lại dữ liệu từ nguồn.","Cache cleared. The next request must fetch from the source again.",s => { s.video = s.stat = false; }]]]]},
  mfe: {used: ["ERP giáo dục, FoxEdu", "Education ERP, FoxEdu"],
    nodes: [["ui","Shared UI","block",0,1.7,"white"],["p1","Admin","screen",-4.8,-1.2,"rose"],["p2","Learner","screen",-2.4,-1.2,"rose"],["p3","Portal","screen",0,-1.2,"rose"],["p4","Auth","screen",2.4,-1.2,"rose"],["p5","System","screen",4.8,-1.2,"rose"]],
    links: [1,2,3,4,5].map(i => ["ui","p"+i]),
    st: () => ({ui: 1, up: 5, solo: 0, hue: 0}),
    meters: [["Phiên bản UI chung","Shared UI version",s => "v"+s.ui],["Ứng dụng đang chạy","Apps running",s => `${s.up}/5`],["Triển khai riêng","Solo deployments",s => s.solo],["App dùng chung UI","Apps sharing UI",() => 5]],
    hello: ["Năm ứng dụng Next.js dùng chung một thư viện giao diện. Hãy đổi component chung và xem cả năm cùng cập nhật.", "Five Next.js apps share one UI library. Change a shared component and watch all five update."],
    acts: [["Đổi component dùng chung","Change a shared component", () => [["ui",["p1","p2","p3","p4","p5"],"Sửa một lần trong thư viện chung, cả năm ứng dụng cùng nhận giao diện mới.","One edit in the shared library reaches all five apps.",(s,N) => { s.ui++; s.hue = (s.hue+1)%3; ["p1","p2","p3","p4","p5"].forEach(p => N[p] = ["","blue","ink"][s.hue]); }]]],
      ["Triển khai riêng một app","Deploy one app", s => [
        ["ui","p2","Chỉ ứng dụng học viên được đóng gói lại với tính năng mới.","Only the learner app is rebuilt with a new feature.",(s,N) => { s.keep = N.p2; N.p2 = "busy"; }],
        ["ui","p2","Đã xong. Bốn ứng dụng còn lại không phải triển khai lại.","Done. The other four apps did not need redeploying.",(s,N) => { N.p2 = s.keep || ""; s.solo++; }]]],
      ["Làm hỏng một app","Break one app", () => [
        ["ui","p3","Cổng thông tin gặp lỗi. Bốn ứng dụng kia vẫn hoạt động vì chạy độc lập.","The portal fails. The other four keep working because they run independently.",(s,N) => { s.keep = N.p3; N.p3 = "off"; s.up = 4; }],
        ["ui","p3","Bản sửa được triển khai riêng cho cổng thông tin. Đủ năm ứng dụng.","A fix is deployed to the portal alone. All five apps are back.",(s,N) => { N.p3 = s.keep || ""; s.up = 5; s.solo++; }]]]]},
  ai: {used: ["Claude Bridge", "Claude Bridge"],
    nodes: [["task","Task","screen",-5,-.1,"rose"],["br","Bridge","block",-2.5,-.1,"pen"],["c1","Coder A","block",.2,-1.9,"white"],["c2","Coder B","block",.2,1.6,"white"],["rv","Reviewer","block",2.8,-.1,"pen"],["fx","Fixer","block",2.8,2.1,"white"],["git","Git","db",5.1,-.1,"rose"]],
    links: [["task","br"],["br","c1"],["br","c2"],["c1","rv"],["c2","rv"],["rv","fx"],["rv","git"]],
    st: () => ({done: 0, gate: 0, back: 0, run: 0}),
    meters: [["Việc hoàn tất","Tasks done",s => s.done],["Cổng đã qua","Gates passed",s => `${s.gate}/6`],["Lần trả lại","Sent back",s => s.back],["Agent đang chạy","Agents running",s => s.run]],
    hello: ["Agent viết code nhưng không tự duyệt bài của mình. Hãy giao một việc và theo dõi sáu cổng kiểm định.", "Agents write code but never approve their own work. Assign a task and follow the six checks."],
    acts: [[0,"Giao một việc","Assign a task"],[1,"Giao việc phát sinh lỗi","Assign a task that fails"]].map(([bad,vi,en]) => [vi,en, () => [
        ["task","br","Bridge đọc mô tả công việc và xác định hai repository liên quan.","Bridge reads the task and identifies two repositories.",s => { s.gate = 0; }],
        ["br",["c1","c2"],"Hai agent coder làm việc song song, mỗi agent một repository.","Two coder agents work in parallel, one per repository.",(s,N) => { N.c1 = N.c2 = "busy"; s.run = 2; }],
        ...(bad ? [[["c1","c2"],"rv","Test đạt, nhưng cổng thứ tư phát hiện API hai bên không khớp.","Tests pass, but the fourth check finds the two APIs do not match.",(s,N) => { N.c1 = N.c2 = ""; N.rv = "bad"; s.gate = 3; s.back++; s.run = 1; }],
          ["rv","fx","Lỗi được chuyển cho agent fixer kèm lý do cụ thể.","The failure goes to a fixer agent with the exact reason.",(s,N) => { N.rv = ""; N.fx = "busy"; }],
          ["fx","rv","Bản sửa được kiểm định lại từ đầu và qua đủ sáu cổng.","The fix is checked again from the start and passes all six.",(s,N) => { N.fx = ""; s.gate = 6; }]]
        : [[["c1","c2"],"rv","Kết quả lần lượt qua sáu cổng: test, preflight, đối chiếu, API, quy chuẩn và ngữ nghĩa.","The work goes through six checks: tests, preflight, diff, API, style and semantics.",(s,N) => { N.c1 = N.c2 = ""; s.gate = 6; s.run = 1; }]]),
        ["rv","git","Công việc được tính là hoàn tất và sẵn sàng để lập trình viên xem lại.","The task counts as done and is ready for a developer to review.",s => { s.done++; s.run = 0; }]]])}};
const EXAM = {used: ["ERP giáo dục, FoxEdu, CMC Global", "Education ERP, FoxEdu, CMC Global"], hello: ["Hệ thống đang chạy ổn định. Hãy thử tăng số thí sinh hoặc tắt một pod.", "The system is stable. Try adding students or stopping a pod."],
  meters: [["Yêu cầu/giây","Requests/s"],["Độ trễ","Latency"],["Pod đang chạy","Pods running"],["Bài chờ chấm","Awaiting grading"]]};
for (const k in SC) { SC[k].s = SC[k].st(); SC[k].N = {}; }
let scene = "exam", play = null; // play: thao tác đang chạy trong kịch bản hiện tại
const say2 = p => Array.isArray(p) ? p[lang === "en" ? 1 : 0] : String(p);
const dds = $$(".meters dd"), dts = $$(".meters dt");
const meters = v => dds.forEach((e, i) => { if (e.textContent !== v[i]) e.textContent = v[i]; });
const paintMeters = () => { if (scene !== "exam") meters(SC[scene].meters.map(m => say2(m[2](SC[scene].s)))); };
const buttons = () => { const d = SC[scene]; $("#acts").replaceChildren(...(d ? d.acts.map(([vi, en, go], i) => { const b = document.createElement("button");
  b.type = "button"; b.className = i ? "btn" : "btn full"; b.textContent = lang === "en" ? en : vi; b.disabled = !!play;
  b.onclick = () => { if (play) return; play = {steps: go(d.s), i: 0, u: 0, hit: false}; tell(play.steps[0][2], play.steps[0][3]); $$("#acts button").forEach(x => x.disabled = true); }; return b; }) : [])); };
relabel = () => { const d = SC[scene] || EXAM; $("#used").textContent = (lang === "en" ? "Used in: " : "Đã dùng trong: ") + say2(d.used) + (lang === "en" ? ". Figures are simulated." : ". Số liệu mô phỏng.");
  dts.forEach((e, i) => e.textContent = say2(d.meters[i])); buttons(); paintMeters(); };
const pick = id => { if (id !== "exam" && !SC[id]) return; if (id !== scene) { if (play) { const d = SC[scene]; d.s = d.st(); d.N = {}; play = null; } // bỏ dở thì bắt đầu lại từ đầu
    scene = id; tell(...(SC[id] || EXAM).hello); }
  $$("#tabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.sim === id)); $("#exam-ui").hidden = id !== "exam"; relabel();
  const b = $(`#tabs [data-sim=${id}]`); b.parentNode.scrollTo({left: b.offsetLeft - 20, behavior: calm ? "auto" : "smooth"}); };
$$("[data-sim]").forEach(b => b.addEventListener("click", () => pick(b.dataset.sim)));
pick("exam");
const MOVE = 1.1; // giây để khối dữ liệu đi hết một chặng
const step = dt => {
  if (scene === "exam") return examStep(dt);
  if (!play) return; const d = SC[scene], q = play.steps[play.i];
  play.u += dt;
  if (!play.hit && play.u >= MOVE) { play.hit = true; q[4]?.(d.s, d.N); paintMeters(); }
  if (play.u >= hold([q[2]])) { play.i++; play.u = 0; play.hit = false;
    if (play.i >= play.steps.length) { play = null; $$("#acts button").forEach(b => b.disabled = false); } else tell(play.steps[play.i][2], play.steps[play.i][3]); } };
let ticking = 0; // không có 3D hoặc người dùng tắt chuyển động: vẫn chạy số liệu
const tick = after => { ticking ||= setInterval(() => { step(.2); after?.(); }, 200); };

/* ---------- Thế giới 3D (Three.js, đặt sẵn trong repo) ----------
   Mỗi thẻ có data-stop là một chặng. Cuộn trang làm camera bay từ chặng này sang chặng kế.
   t: điểm nhìn, r: bán kính vật thể cần thấy, az/el: góc camera (độ), side: vật thể nằm bên phải (1), trái (-1), giữa (0), c: màu nền */
const S = {ROSE: ["#ffbdd1","#fff4f7"], BLUE: ["#b9c7ff","#f3f5ff"], LILAC: ["#d6c8ea","#f8f4fb"], PEACH: ["#ffcbb5","#fff6f1"]};
// Thứ tự trong không gian trùng thứ tự đọc: giới thiệu, kinh nghiệm, FoxEdu, AI, kỹ năng, mô phỏng, liên hệ
const C = [26, 0, 0], F = [84, 0, 0], A = [120, 0, 0], K = 196, X = 232, L = [270, 0, 0];
const stops = {
  hero:     {t:[0,.5,.1],  r:4.3, az:-30, el:36, c:S.ROSE, wide:1.74},
  career:   {t:[C[0]+14.8,3.2,0], r:9, az:-34, el:20, c:S.PEACH, wide:1.62},
  cmc:      {t:[C[0]+27.6,6.2,0], r:4.2, az:-20, el:20, c:S.BLUE, step:3},
  erp:      {t:[C[0]+20.6,5.1,0], r:5, az:-28, el:18, c:S.ROSE, wide:1.12, step:2},
  lms:      {t:[C[0]+12.2,3.2,0], r:4.4, az:-20, el:22, c:S.LILAC, wide:1.1, step:1},
  dcv:      {t:[C[0]+4.2,2,0],   r:4.4, az:-28, el:20, c:S.PEACH, wide:1.16, step:0},
  fox:      {t:[F[0],1.7,0], r:4.5, az:-12, el:17, c:S.BLUE, wide:1.1},
  foxin:    {t:[F[0],1.2,0], r:4.6, az:-38, el:34, c:S.LILAC, wide:1.1},
  ai:       {t:[A[0],0,0], r:4.9, az:0, el:24, c:S.PEACH, wide:1.14},
  bridge:   {t:[A[0]+22,.7,0], r:4.4, az:-40, el:20, c:S.ROSE, wide:1.35},
  plugo:    {t:[A[0]+42,1.5,0], r:3.8, az:-18, el:12, c:S.BLUE, wide:1.12},
  skillA:   {t:[K,6.6,0],  r:5, az:-24, el:24, c:S.LILAC, tier:1.5},
  skillB:   {t:[K,1.5,0],  r:4.9, az:-34, el:34, c:S.PEACH, tier:1.5},
  lab:      {t:[X,.5,.1],  r:4.3, az:-22, el:44, c:S.LILAC, wide:1.72, rise:.28},
  contact:  {t:[L[0],2.1,0], r:4.5, az:-30, el:16, c:S.ROSE}};

const FACE = 'Geologica,"Be Vietnam Pro",sans-serif';
const world = () => {
  const T = THREE, sky = $("#sky"), gl = new T.WebGLRenderer({antialias: true, alpha: true, powerPreference: "high-performance"});
  let ratio = Math.min(devicePixelRatio, 1.75); gl.setPixelRatio(ratio);
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1;
  const FOV = 26, space = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, .5, 220);
  const room = new T.Scene(); room.background = new T.Color("#8d8088");
  [[0,9,0,14,1,14,5],[-9,3,4,1,8,8,6],[8,2,9,6,6,1,3]].forEach(([x,y,z,w,h,d,k]) => {
    const m = new T.Mesh(new T.BoxGeometry(w,h,d), new T.MeshBasicMaterial({color: new T.Color(k,k,k)})); m.position.set(x,y,z); room.add(m); });
  space.environment = new T.PMREMGenerator(gl).fromScene(room, .04).texture;
  const sun = new T.DirectionalLight("#fff4ee", 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, {left:-17, right:17, top:15, bottom:-13, near:1, far:60}); space.add(sun, sun.target);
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
  const floor = new T.Mesh(new T.PlaneGeometry(460, 90), new T.ShadowMaterial({color:"#4a2a63", opacity:.24})); floor.rotation.x = -Math.PI/2; floor.position.set(130, -.8, 0); floor.receiveShadow = true; space.add(floor);
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  const glow = c => new T.MeshBasicMaterial({color: c});

  // Nền chuyển màu vẽ ngay trong WebGL để trình duyệt không phải tô lại cả màn hình ở mỗi khung hình
  const back = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {a: {value: new T.Vector3()}, b: {value: new T.Vector3()}, g: {value: new T.Vector2(.5, .42)}, asp: {value: 1}},
    vertexShader: "varying vec2 v; void main(){ v = vec2(uv.x, 1.-uv.y); gl_Position = vec4(position.xy, 1., 1.); }",
    fragmentShader: `varying vec2 v; uniform vec3 a, b; uniform vec2 g; uniform float asp;
      void main(){ vec2 k = vec2(asp, 1.); float R = length(max(g, 1.-g)*k)*.72, n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453);
        gl_FragColor = vec4(mix(a, b, clamp(length((v-g)*k)/R, 0., 1.)) + (n-.5)/160., 1.); }`}));
  back.frustumCulled = false; back.renderOrder = -10; space.add(back);

  // Các chi tiết nền mờ dần về phía cột chữ, không bao giờ chạy ngang sau chữ (đơn vị: điểm ảnh)
  const edge = {value: new T.Vector2(-2, -1)};
  // Khối nhỏ lơ lửng phía sau suốt hành trình: tạo chiều sâu khi camera bay, chỉ tốn một lệnh vẽ
  const dust = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({color: "#fff", transparent: true, opacity: .5, depthWrite: false}), 260);
  { const o = new T.Object3D(); let q = 7; const rnd = () => (q = q*16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { o.position.set(-22 + rnd()*320, rnd()*15, -8 - rnd()*17); o.rotation.set(rnd()*6, rnd()*6, 0); o.scale.setScalar(.09 + rnd()*rnd()*.42); o.updateMatrix(); dust.setMatrixAt(i, o.matrix); dust.setColorAt(i, new T.Color(["#f3a3bd","#a9b7ff","#ffffff","#cdb8e6"][i%4])); } }
  dust.material.onBeforeCompile = o => { o.uniforms.edge = edge; o.fragmentShader = "uniform vec2 edge;\n" + o.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n gl_FragColor.a *= smoothstep(edge.x, edge.y, gl_FragCoord.x);"); };
  dust.frustumCulled = false; space.add(dust);

  /* 1. Bốn tầng của một hệ thống */
  const root = new T.Group(); root.position.x = K; space.add(root);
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

  const rail = new T.MeshBasicMaterial({color: "#8a72a6", transparent: true, opacity: .6}), beads = [];
  [[-2.85,1.85],[2.85,1.85],[2.85,-1.85]].forEach(([x,z],i) => {
    root.add(at(new T.Mesh(new T.CylinderGeometry(.018,.018,gap*3,8), rail), x, gap*1.5+.1, z));
    for (let k=0;k<2;k++) { const o = new T.Mesh(new T.SphereGeometry(.085,20,14), glow("#e0245f")); o.userData = {o: i*.31+k*.5, dir: i%2?1:-1}; beads.push(at(o,x,0,z)); root.add(o); } });

  /* Hệ thống thi trực tuyến đang chạy. Hàng sau đi sang phải: thí sinh, Nginx, NestJS. Hàng trước quay về trái: Kafka, Go, MongoDB */
  const lab = new T.Group(); space.add(lab);
  const base = slab(12.4, 7, .4, .6, dark); lab.add(at(base, 0, -.4, 0));
  const sys = new T.Group(); lab.add(sys);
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
  const pool = n => { const o = new T.InstancedMesh(cubeG, new T.MeshBasicMaterial({color: "#fff"}), n); for (let i=0;i<n;i++) o.setColorAt(i, new T.Color("#fff")); o.frustumCulled = false; lab.add(o); return o; };
  const flow = pool(220), stock = pool(36), inkA = new T.Color("#ff4f86"), inkB = new T.Color("#8ea0ff"), tmp = new T.Object3D(), runs = [];
  for (let i=0;i<36;i++) stock.setColorAt(i, inkA);
  const hero1 = slab(.46, .46, .42, .1, new T.MeshBasicMaterial({color: "#ffd23f"})); hero1.visible = false; lab.add(hero1);
  const more = Array.from({length: 4}, () => { const o = new T.Mesh(hero1.geometry, hero1.material); o.visible = false; lab.add(o); return o; }), gold = [hero1, ...more];
  const CL = [-4.3,.5,-1.7], NG = [-1.75,.78,-1.7], KI = [3.0,.34,1.6], KO = [-.35,.34,1.6], GO = [-1.75,.78,1.6], RD = [4.75,1.1,1.5], PD = i => { const [x, z] = podAt(i); return [x, 1, z]; }, DB = () => [DX[sim.main], 1.1, 1.6];
  const hop = (a, b, u, o, lift = .35) => { u = u*u*(3-2*u); o.position.set(mix(a[0],b[0],u), mix(a[1],b[1],u) + Math.sin(u*Math.PI)*lift, mix(a[2],b[2],u)); };
  const dist = (a, b) => Math.hypot(a[0]-b[0], a[2]-b[2]);
  let owed = 0;
  // Các kịch bản khác dùng chung sàn: khối dịch vụ, cơ sở dữ liệu, màn hình, băng chuyền, và vạch nối giữa chúng
  const MOOD = {bad: "#ff2348", busy: "#ffc21f", off: "#4d4355", blue: "#2743d8", ink: "#211c24"}, tone = {rose, pen, white, dark: dark2};
  const line = new T.MeshBasicMaterial({color: "#fff", transparent: true, opacity: .3});
  const sets = Object.fromEntries(Object.entries(SC).map(([id, d]) => { const g = new T.Group(); g.visible = false; lab.add(g); const at3 = {}, bits = [];
    d.nodes.forEach(([k, name, kind, x, z, col]) => { const o = new T.Group(), m = (tone[col] || dark2).clone(), n = {o, m, base: m.color.clone(), top: .8};
      if (kind === "block") { o.add(slab(2.05, 1.35, .6, .2, m)); o.add(at(word(name, 1.8, .7, col === "white" ? "#1b2fae" : "#fff"), 0, .608, 0)); }
      else { o.add(at(word(name, 1.7, .5, "#fff"), 0, .02, kind === "screen" ? .72 : .92));
        if (kind === "db") { for (let i=0;i<3;i++) o.add(at(mesh(new T.CylinderGeometry(.56,.56,.28,40), m), 0, .15+i*.32, 0)); n.top = 1.15; }
        if (kind === "belt") { o.add(slab(2.9, 1, .18, .2, m)); n.top = .4; }
        if (kind === "screen") { const p = screen(1.75, 1.2, (c, w, h) => { rr(c,0,0,w,h,22,"#fff"); rr(c,24,h*.34,w*.5,h*.24,14,"#f1eef3"); rr(c,w*.62,h*.34,w*.32,h*.24,14,"#e6eafd"); for (let i=0;i<2;i++) rr(c,24,h*(.68+i*.13),w*(.7-i*.2),14,7,"#cbbfd0"); });
          m.dispose(); n.m = new T.MeshBasicMaterial({color: m.color, toneMapped: false}); n.base = m.color.clone(); p.add(at(new T.Mesh(new T.PlaneGeometry(1.6, .27), n.m), 0, .39, .145)); p.rotation.x = -.2; o.add(at(p, 0, .66, 0)); n.top = 1; } }
      g.add(at(o, x, 0, z)); at3[k] = Object.assign(n, {p: [x, n.top, z]}); });
    d.links.forEach(([a, b]) => { const p = at3[a].p, q = at3[b].p, l = dist(p, q), o = new T.Mesh(new T.BoxGeometry(l, .02, .06), line); o.position.set((p[0]+q[0])/2, .012, (p[2]+q[2])/2); o.rotation.y = -Math.atan2(q[2]-p[2], q[0]-p[0]); g.add(o); bits.push(o); });
    return [id, {g, at3, bits}]; }));
  const shade = new T.Color(), trips = []; let due = 0, lastScene = "exam";
  const script3d = (dt, t) => {
    const cur = scene;
    if (lastScene !== cur) { lastScene = cur; trips.length = 0; flow.count = 0; if (cur !== "exam") { stock.count = 0; } gold.forEach(o => o.visible = false); }
    for (const id in sets) { const S3 = sets[id], on = id === cur; stage("s-"+id, on, dt, 1.1); if (calm) E["s-"+id] = on ? 1 : 0; S3.g.visible = E["s-"+id] > .02 && (on || E.xs <= 0); if (!S3.g.visible) continue;
      const list = Object.entries(S3.at3); list.forEach(([k, n], i) => { const e = enter("s-"+id, i, list.length); n.o.scale.setScalar(e); n.o.position.y = (1-e)*1.6;
        const md = SC[id].N[k]; shade.copy(n.base); if (md) shade.set(MOOD[md]); n.m.color.lerp(shade, calm ? 1 : 1-Math.exp(-dt*8)); }); S3.bits.forEach(o => o.visible = E["s-"+id] > .6); }
    if (cur === "exam") return;
    const S3 = sets[cur], q = play?.steps[play.i], P = k => S3.at3[k].p; gold.forEach(o => o.visible = false);
    if (q) { const from = [q[0]].flat(), to = [q[1]].flat(), n = Math.max(from.length, to.length), u = clamp(play.u/MOVE);
      for (let i=0;i<n;i++) { const o = gold[i], a = P(from[i % from.length]), b = P(to[i % to.length]); o.visible = true; hop(a, b, u, o, a === b ? 1.1 : .6); o.position.y += .3; o.rotation.y = t*1.5; o.scale.setScalar(1 + Math.sin(t*6)*.08); } }
    if (calm) { flow.count = 0; return; }
    if (E["s-"+cur] >= 1) due += dt*5;
    for (; due > 1; due--) { const l = SC[cur].links[Math.random()*SC[cur].links.length|0], back = Math.random() < .4; trips.push({a: P(l[back ? 1 : 0]), b: P(l[back ? 0 : 1]), u: 0, back}); }
    let c = 0; for (let k = trips.length-1; k >= 0; k--) { const o = trips[k]; if ((o.u += dt*2.6/Math.max(1, dist(o.a, o.b))) >= 1) { trips.splice(k, 1); continue; }
      hop(o.a, o.b, o.u, tmp, .25); tmp.rotation.set(0, t, 0); tmp.scale.setScalar(.8); tmp.updateMatrix(); flow.setMatrixAt(c, tmp.matrix); flow.setColorAt(c, o.back ? inkB : inkA); c++; }
    flow.count = c; flow.instanceMatrix.needsUpdate = true; flow.instanceColor.needsUpdate = true; };
  const live3d = (dt, t, show) => {
    podBox.forEach((o, i) => { const q = sim.pods[i], m = o.userData, to = q.on ? .35 + .65*q.up : 0; m.v = mix(m.v, to, 1-Math.exp(-dt*(q.on ? 7 : 11))); if (calm) m.v = to; o.visible = m.v > .02; o.scale.setScalar(Math.max(.01, m.v)); o.rotation.z = q.on ? 0 : (1-m.v)*1.1;
      const heat = q.up < 1 ? 0 : clamp((sim.rps/(Math.max(1, ready())*POD)-.55)/.45 + sim.queue/400); m.m.color.lerp(c1.set(q.on && q.up < 1 ? "#6f86ff" : "#ffffff").lerp(inkA, heat*.85), calm ? 1 : 1-Math.exp(-dt*6)); });
    dbs.forEach((g, i) => { const v = mix(g.scale.y, sim.db[i].down ? .12 : 1, calm ? 1 : 1-Math.exp(-dt*6)); g.scale.y = v; });
    crown.visible = !sim.vote; crown.position.x = calm ? DX[sim.main] : mix(crown.position.x, DX[sim.main], 1-Math.exp(-dt*7));
    const n = Math.min(36, Math.ceil(sim.wait/18)); stock.count = n;
    for (let i=0;i<n;i++) { tmp.position.set(-.2 + (i%12)*.27, .2 + Math.floor(i/24)*.2, 1.42 + (Math.floor(i/12)%2)*.36); tmp.rotation.set(0,0,0); tmp.scale.setScalar(1); tmp.updateMatrix(); stock.setMatrixAt(i, tmp.matrix); } stock.instanceMatrix.needsUpdate = true;
    const q = sim.trace; hero1.visible = !!q;
    if (q) { const P = PD(Math.max(0, q.pod)), way = [CL, NG, P, KI, KO, GO, DB()]; hop(way[q.i], way[q.i+1], clamp(q.u*hold(STEPS[q.i])/MOVE), hero1, q.i === 3 ? 0 : .6); hero1.rotation.y = t*1.5; hero1.scale.setScalar(1 + Math.sin(t*6)*.08); }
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
  const podUnder = e => { if (!e.target.closest?.("[data-stop=hero],[data-stop=lab]") || e.target.closest("article,.facts") || scene !== "exam") return -1;
    spot.set(e.clientX/W0*2-1, 1-e.clientY/H0*2); ray.setFromCamera(spot, cam); return ray.intersectObjects(podBox.filter(o => o.visible))[0]?.object.userData.pod ?? -1; };
  addEventListener("click", e => { if (dragged) return; const i = podUnder(e); if (i >= 0) killPod(i); });
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") document.body.style.cursor = podUnder(e) >= 0 ? "pointer" : ""; }, {passive: true});

  /* 2. Bậc thang sự nghiệp: mỗi bậc một nơi làm việc, chiều dài gần theo thời gian */
  const career = new T.Group(); career.position.set(...C); space.add(career);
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
  const ai = new T.Group(); ai.position.set(...A); space.add(ai);
  const core = mesh(new T.IcosahedronGeometry(1.25, 0), new T.MeshStandardMaterial({color:"#e0245f", roughness:.22, metalness:.25, flatShading:true, envMapIntensity:.9})); ai.add(core);
  const cage = new T.LineSegments(new T.EdgesGeometry(new T.IcosahedronGeometry(1.75, 0)), new T.LineBasicMaterial({color:"#c4114b", transparent:true, opacity:.5})); ai.add(cage);
  [3.1, 4.6].forEach(r => { const o = new T.Mesh(new T.TorusGeometry(r, .016, 8, 140), rail); o.rotation.x = Math.PI/2; ai.add(o); });
  const sky2 = mat("#7d92ff"), hot = mat("#e0245f");
  const tools = ["Claude","Cursor","Codex"].map((t, i) => {
    const g = new T.Group(), s = slab(2.15, .92, .24, .3, white); s.rotation.x = Math.PI/2; g.add(s);
    g.add(at(up(word(t, 1.8, .72, i === 0 ? "#d3205a" : "#1b2fae")), 0, 0, .25)); ai.add(g);
    const b = new T.Mesh(new T.SphereGeometry(.1, 20, 14), glow("#e0245f")); ai.add(b);
    const l = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1,0,0)]), new T.LineBasicMaterial({color:"#8a72a6", transparent:true, opacity:.7})); l.frustumCulled = false; ai.add(l);
    return {g, b, l, a: i/3*Math.PI*2 + .5}; });
  const cubes = Array.from({length: 10}, (_, i) => { const o = slab(.56, .56, .5, .12, [white, hot, sky2, dark2, sky2][i%5]); ai.add(o); return {o, a: i/10*Math.PI*2, h: (i%3-1)*.28}; });

  // Claude Bridge: sáu cổng kiểm tra, công việc phải chui qua hết
  const br = new T.Group(); br.position.set(A[0]+22, 0, 0); space.add(br);
  br.add(at(slab(12.4, 1.5, .2, .3, dark), 0, -.7, 0));
  const gates = Array.from({length: 6}, (_, i) => { const m = new T.MeshStandardMaterial({color: "#ffffff", roughness:.35, envMapIntensity:.4});
    const s = new T.Shape(), o = 1.2, p = .85, box4 = (S, q, r) => { S.moveTo(-q+r,-q); S.lineTo(q-r,-q); S.quadraticCurveTo(q,-q,q,-q+r); S.lineTo(q,q-r); S.quadraticCurveTo(q,q,q-r,q); S.lineTo(-q+r,q); S.quadraticCurveTo(-q,q,-q,q-r); S.lineTo(-q,-q+r); S.quadraticCurveTo(-q,-q,-q+r,-q); };
    box4(s, o, .35); const hole = new T.Path(); box4(hole, p, .22); s.holes.push(hole);
    const g = new T.ExtrudeGeometry(s, {depth:.26, bevelSize:.04, bevelThickness:.04, bevelSegments:3, curveSegments:8}); g.rotateY(Math.PI/2);
    const e = at(mesh(g, m), -5+i*2, .75, 0); br.add(e); m.userData.o = e; return m; });
  const jobsRun = Array.from({length: 3}, (_, i) => { const o = slab(.62,.62,.62,.12, i%2 ? pen : hot); br.add(o); return {o, k: i/3}; });

  // Plugo: khung chat trên một website
  const pl = new T.Group(); pl.position.set(A[0]+42, 0, 0); space.add(pl);
  const site = screen(4.4, 3, (c, w, h) => { rr(c,0,0,w,h,30,"#fff"); rr(c,0,0,w,64,[30,30,0,0],"#211c24"); ["#ff5d8f","#ffc4d5","#7f94ff"].forEach((f,i)=>rr(c,28+i*32,24,18,18,9,f));
    rr(c,44,110,w*.4,46,16,"#211c24"); for (let i=0;i<3;i++) rr(c,44,182+i*36,w*(.42-i*.05),20,10,"#d9d0dd"); rr(c,44,310,170,54,27,"#d3205a"); for (let i=0;i<3;i++) rr(c,44+i*(w-68)/3,420,(w-68)/3-20,h-464,22,["#fdeaf0","#e6eafd","#f1eef3"][i]); });
  site.rotation.x = -.1; pl.add(at(site, -.5, 1.45, -.4));
  const chat = screen(1.9, 2.5, (c, w, h) => { rr(c,0,0,w,h,40,"#f7f4f8"); rr(c,0,0,w,86,[40,40,0,0],"#d3205a"); rr(c,24,24,38,38,19,"#fff"); rr(c,78,34,170,20,10,"#fff");
    [[1,112,.56,46],[0,176,.7,86],[1,280,.46,46],[0,344,.74,110],[1,472,.5,46]].forEach(([me,y,k,H]) => { rr(c, me ? w-24-w*k : 24, y, w*k, H, 22, me ? "#2743d8" : "#fff"); for (let l=0;l<Math.floor(H/32);l++) rr(c,(me ? w-24-w*k : 24)+18,y+16+l*28,(w*k-36)*(l%2?.7:1),12,6,me?"#c4cdff":"#cbbfd0"); });
    rr(c,24,h-78,w-48,52,26,"#fff"); rr(c,w-72,h-72,40,40,20,"#d3205a"); });
  chat.rotation.set(-.1,-.22,0); pl.add(at(chat, 1.75, 1.3, 1.1));
  const puck = mesh(new T.SphereGeometry(.42, 40, 28), hot); pl.add(at(puck, 3.1, .1, 1.7)); pl.add(at(slab(8.4, 4.6, .3, .5, dark), .2, -.75, .3));

  /* 4. FoxEdu: năm ứng dụng trên một nền chung */
  const fox = new T.Group(); fox.position.set(...F); space.add(fox);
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
  const last = new T.Group(); last.position.set(...L); space.add(last);
  const ls = new T.Shape(); [[0,0],[3.4,0],[3.4,1.3],[1.4,1.3],[1.4,4.6],[0,4.6]].forEach(([x,y],i) => i ? ls.lineTo(x,y) : ls.moveTo(x,y)); ls.closePath();
  const lg = new T.ExtrudeGeometry(ls, {depth:1.3, bevelSize:.07, bevelThickness:.07, bevelSegments:5}); lg.translate(-1.7, 0, -.65);
  const big = mesh(lg, white); last.add(at(big, 0, .1, 0)); last.add(at(mesh(new T.CylinderGeometry(3.3,3.4,.4,90), dark), 0, -.4, 0));
  const sat = Array.from({length: 9}, (_, i) => { const o = slab(.5,.5,.46,.1,[hot,pen,sky2][i%3]); last.add(o); return o; });

  const halls = [[career, C[0]+15, 16], [ai, A[0], 9], [br, A[0]+22, 9], [pl, A[0]+42, 9], [fox, F[0], 13], [last, L[0], 12]];

  // Dải dữ liệu chạy suốt hành trình: phần đã đi qua có màu, các xung sáng chạy dọc theo
  const trail = [-16, 0, 14, 28, 44, 62, F[0]-9, F[0], F[0]+18, A[0], A[0]+22, A[0]+42, 178, K, 214, X, 250, L[0], 290].map((x, i) => new T.Vector3(x, -.62, -5.4 - (i%2)*2.4));
  const ribbon = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(trail), 900, .11, 8), new T.ShaderMaterial({toneMapped: false, transparent: true, depthWrite: false, uniforms: {t: {value: 0}, x: {value: 0}, edge},
    vertexShader: "varying float w; void main(){ vec4 q = modelMatrix*vec4(position, 1.); w = q.x; gl_Position = projectionMatrix*viewMatrix*q; }",
    fragmentShader: `varying float w; uniform float t, x; uniform vec2 edge;
      void main(){ float on = 1.-smoothstep(x-.5, x+5., w), k = pow(fract(-w*.07 + t*.3), 14.);
        vec3 c = mix(vec3(.80,.74,.87), mix(vec3(.88,.14,.37), vec3(.15,.26,.85), .5+.5*sin(w*.06)), on);
        gl_FragColor = vec4(mix(c, vec3(1.), k*.85*on), smoothstep(edge.x, edge.y, gl_FragCoord.x)); }`})); ribbon.frustumCulled = false; space.add(ribbon);

  /* Camera theo cuộn trang */
  const names = [], ys = [], rad = Math.PI/180, V = (...a) => new T.Vector3(...a);
  let W0 = 1, H0 = 1, phone1 = false, px = 0, py = 0, yaw = 0, spin = 0, grab = null, dragged = false;
  const measure = () => { names.length = ys.length = 0; $$("[data-stop]").forEach(e => { const r = e.getBoundingClientRect(), y = r.top + scrollY;
    names.push(e.dataset.stop); ys.push(phone1 && e.classList.contains("stop") && e.dataset.stop !== "hero" ? y + H0*.52 : y + r.height/2); }); ys[0] = Math.min(ys[0], H0/2); };
  const view = n => { const s = stops[n], asp = W0/H0, k = 1/Math.tan(FOV/2*rad);
    const vf = phone1 ? (n === 'hero' ? .345 : .5) : .84, hf = phone1 ? .94 : .52, d = s.r*k*Math.max(1/vf, (s.wide || 1)/(asp*hf));
    return {t: V(...s.t), d, az: s.az, el: s.el, side: phone1 ? 0 : 1, rise: phone1 ? (n === 'hero' ? -.24 : s.rise ?? .2) : 0, c: s.c.map(c => new T.Color(c)), tier: s.tier ?? -1, step: s.step ?? -1}; };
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
    const t = calm ? 0 : ms/1000, dt = Math.max(0, Math.min(.05, live === null ? .016 : (ms-live)/1000)); // không âm: đồng hồ có thể lùi khi đổi cỡ cửa sổ
    live = ms;
    const k = snap || calm ? 1 : 1-Math.exp(-dt*8), g = aim();
    if (!grab) { yaw += spin*dt; spin *= Math.exp(-dt*3); yaw *= Math.exp(-dt*(Math.abs(spin) > 8 ? .2 : 1.6)); } // thả tay: xoay theo đà rồi về góc cũ
    if (g.u > .02 && g.u < .98) yaw *= Math.exp(-dt*6);
    g.az += px*9; g.el += py*5;
    c1.copy(A1.c[0]).lerp(B1.c[0], g.u).convertLinearToSRGB(); c2.copy(A1.c[1]).lerp(B1.c[1], g.u).convertLinearToSRGB();
    Object.assign(g, {r1: c1.r, g1: c1.g, b1: c1.b, r2: c2.r, g2: c2.g, b2: c2.b});
    for (const n in g) if (n !== "u") { if (snap || calm || now[n] === undefined) { now[n] = g[n]; vel[n] = 0; } else spring(n, g[n], n === "az" || n === "el" ? .42 : .3, dt); }
    const U = back.material.uniforms; U.a.value.set(now.r1, now.g1, now.b1); U.b.value.set(now.r2, now.g2, now.b2); U.g.value.set(.5+now.side*.24, phone1 ? .3 : .42); U.asp.value = W0/H0; phone1 ? edge.value.set(-2, -1) : edge.value.set(W0*ratio*.49, W0*ratio*.62);
    p.set(now.x, now.y, now.z); const az = (now.az+yaw)*rad, el = now.el*rad;
    cam.position.set(p.x + Math.sin(az)*Math.cos(el)*now.d, p.y + Math.sin(el)*now.d, p.z + Math.cos(az)*Math.cos(el)*now.d); cam.lookAt(p);
    cam.rotateZ(Math.max(-.045, Math.min(.045, -(vel.x || 0)*.0011))); // nghiêng nhẹ theo hướng bay
    cam.setViewOffset(W0, H0, -now.side*W0*.245, now.rise*H0, W0, H0);
    sun.target.position.copy(p); sun.position.set(p.x-8, p.y+20, p.z+10);

    ribbon.material.uniforms.t.value = t; ribbon.material.uniforms.x.value = now.x;

    // vật thể lớn lên khi camera tới gần, thu lại khi rời đi để không đè lên chữ
    halls.forEach(([o, x, reach]) => { const q = Math.max(0, Math.min(1, (reach+7-Math.abs(now.x-x))/7)); o.visible = q > .01; o.scale.setScalar(Math.max(.01, q*q*(3-2*q))); });
    rungs.forEach((o, i) => { const q = stepNow < 0 || stepNow === i ? 1 : 0, v = mix(o.userData.s ?? 1, q, snap||calm ? 1 : k*.7); stage("rung"+i, q && Math.abs(now.x-C[0]-15) < 18, dt, 1.3);
      props[i].forEach((o, j) => { const e = enter("rung"+i, j, props[i].length); o.scale.setScalar(e); o.position.y = o.userData.y0 + (1-e)*(i === 1 ? 3 : .6); }); o.userData.s = v; o.visible = v > .01;
      o.scale.setScalar(Math.max(.01, v)); o.position.set(mid[i][0]*(1-v), -.8*(1-v), 0); });

    // chuyển động riêng của từng vật
    const near = x => Math.abs(now.x - x) < 26;
    lab.position.x = now.x > X/2 ? X : 0; lab.visible = near(lab.position.x); root.visible = near(K); stage("hero", lab.visible, dt, 1.5); stage("twin", near(K), dt, 1.5);
    if (!calm) step(dt); if (lab.visible) { const ex = scene === "exam"; stage("xs", ex && Object.keys(sets).every(k => !(E["s-"+k] > .02)), dt, .8); if (calm) E.xs = ex ? 1 : 0;
      script3d(dt, t); sys.visible = E.xs > .02; if (ex) live3d(dt, t, sys.visible); sys.scale.setScalar(enter("xs")); lab.scale.setScalar(enter("hero")); lab.rotation.y = (1-enter("hero"))*-.7; } stage("fox", Math.abs(now.x-F[0]) < 11, dt, 1.7); stage("ai", Math.abs(now.x-A[0]) < 10, dt, 1.5);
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
    gl.render(space, cam); };

  const size = () => { const h = sky.clientHeight, w = sky.clientWidth; if (w === W0 && h === H0) { measure(); return; } W0 = w; H0 = h; phone1 = matchMedia("(max-width:860px) and (orientation:portrait),(max-width:560px)").matches; gl.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); measure(); key = ""; frame(performance.now(), true); };
  // Giữ chuột kéo ngang trên vùng trống để xoay mô hình
  if (!calm) {
    addEventListener("pointerdown", e => { dragged = false; if (e.pointerType === "mouse" && e.button === 0 && e.target.closest?.(".stop") && !e.target.closest("article,.facts,a,button")) { grab = {x: e.clientX, ms: e.timeStamp}; spin = 0; } });
    addEventListener("pointermove", e => { if (!grab) return; const d = (grab.x-e.clientX)*.32; if (Math.abs(d) > .8) dragged = true; if (!dragged) return; document.body.classList.add("drag");
      yaw = Math.max(-170, Math.min(170, yaw+d)); spin = Math.max(-260, Math.min(260, d/Math.max(8, e.timeStamp-grab.ms)*1000)); grab = {x: e.clientX, ms: e.timeStamp}; }, {passive: true});
    ["pointerup","pointercancel","blur"].forEach(n => addEventListener(n, () => { grab = null; document.body.classList.remove("drag"); })); }
  if (!calm) addEventListener("pointermove", e => { if (e.pointerType === "mouse") { px = e.clientX/W0-.5; py = e.clientY/H0-.5; } }, {passive: true});
  // Vẽ thử một lần mọi vật thể để GPU nạp sẵn hình, màu và shader; nếu không, trang sẽ khựng mỗi khi tới một chặng mới
  const cull = []; space.traverse(o => { cull.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; });
  cam.position.set(0, 5, 30); cam.lookAt(0, 0, 0); gl.setSize(64, 64, false); gl.render(space, cam); cull.forEach(([o, f, v]) => { o.frustumCulled = f; o.visible = v; });
  sky.append(gl.domElement); size(); document.body.classList.add("live");
  const ro = new ResizeObserver(size); ro.observe(sky); ro.observe(document.body);
  if (calm) { addEventListener("scroll", () => frame(0, true), {passive: true}); tick(() => lab.visible && frame(0, true)); return; }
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
