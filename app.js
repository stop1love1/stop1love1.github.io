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
const links = $$(".top nav a"), listNow = () => { if (!document.body.classList.contains("list")) return; const l = links.findLast(a => $(a.hash).getBoundingClientRect().top < innerHeight/2) || links[0]; links.forEach(a => a.classList.toggle("now", a === l)); };
addEventListener("scroll", listNow, {passive: true});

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

/* ---------- Bit, nhân vật dẫn đường ----------
   Mỗi mục có class "room" là một điểm dừng trong sảnh trưng bày hình tròn. Bit đi tới đó, chỉ vào hiện vật và nói câu trong GUIDE. */
const NAME = {top: ["Tổng quan","Overview"], experience: ["Kinh nghiệm","Experience"], cmc: ["CMC Global","CMC Global"], erp: ["ERP giáo dục","Education ERP"], lms: ["LMS Edusoft","Edusoft LMS"], dcv: ["DCV","DCV"], projects: ["Dự án","Projects"], foxedu: ["FoxEdu","FoxEdu"], "claude-bridge": ["Claude Bridge","Claude Bridge"], plugo: ["Plugo","Plugo"], skills: ["Kỹ năng","Skills"], lab: ["Mô phỏng","Simulations"], contact: ["Liên hệ","Contact"]};
const GUIDE = {
  top: ["Chào bạn, tôi là Bit, hướng dẫn viên của trang này. Mời bạn đi cùng tôi để tìm hiểu kinh nghiệm và dự án của Long.", "Hi, I'm Bit, your guide here. Come with me to explore Long's experience and projects."],
  experience: ["Đây là bốn chặng công việc của Long từ năm 2022. Bấm vào một bảng, hoặc đi cùng tôi từ dự án mới nhất.", "These are Long's four jobs since 2022. Pick a panel, or come with me starting from the latest one."],
  cmc: ["Hiện tại Long làm ở CMC Global, lo hiệu năng dữ liệu và vận hành Kubernetes trên AWS cho một hệ thống LMS doanh nghiệp.", "Long is currently at CMC Global, working on data performance and Kubernetes operations on AWS for a corporate LMS."],
  erp: ["Ở dự án này Long trở thành Team Leader của nhóm 8 người, đồng thời xây dựng API thi trực tuyến bằng Go.", "On this project Long became Team Leader of 8 people while also building the online exam API in Go."],
  lms: ["Tại Edusoft, Long dựng hạ tầng production: container hóa, triển khai tự động và giám sát sự cố.", "At Edusoft, Long set up production infrastructure: containers, automated deployment and incident monitoring."],
  dcv: ["Đây là nơi Long bắt đầu: giao diện web bằng React, Vue.js và các màn hình quản trị nội bộ.", "This is where Long started: web interfaces in React and Vue.js, plus internal admin screens."],
  projects: ["Tiếp theo là ba dự án cá nhân. FoxEdu là nền tảng LMS, Claude Bridge và Plugo là hai công cụ AI.", "Next, three personal projects. FoxEdu is an LMS platform; Claude Bridge and Plugo are AI tools."],
  foxedu: ["FoxEdu do một mình Long phát triển và vận hành. Màn hình này là ảnh chụp trang thật tại foxedu.io.vn.", "Long builds and runs FoxEdu alone. This screen shows the real site at foxedu.io.vn."],
  "claude-bridge": ["Claude Bridge giao việc cho nhiều agent lập trình, rồi kiểm định kết quả qua sáu bước. Ba bạn nhỏ này là coder, reviewer và fixer.", "Claude Bridge hands work to several coding agents, then checks the result in six steps. These three little ones are the coder, reviewer and fixer."],
  plugo: ["Plugo gắn trợ lý AI vào website bằng một thẻ script. Mã nguồn mở, giấy phép MIT.", "Plugo adds an AI assistant to a website with one script tag. Open source, MIT licensed."],
  skills: ["Tủ máy chủ này gom các công nghệ Long đã dùng. Bấm vào một công nghệ để xem nó hoạt động.", "This rack holds the technologies Long has used. Pick one to see it at work."],
  lab: ["Đến lượt bạn thử. Hãy tăng số thí sinh hoặc tắt một pod và xem hệ thống tự phục hồi.", "Your turn. Add students or stop a pod, and watch the system recover on its own."],
  contact: ["Cảm ơn bạn đã đi cùng tôi. Nếu thấy phù hợp, hãy gửi email cho Long nhé!", "Thanks for walking with me. If this looks like a good fit, please email Long!"]};
const rooms = $$(".room"), order = rooms.map(r => r.id), seen = new Set(), body = document.body;
let spot = "", world3 = null;
const say3 = (vi, en) => lang === "en" ? en : vi, title = id => say3(...NAME[id || "top"]);

// Hộp thoại: chữ hiện dần theo nhịp nói, trình đọc màn hình nhận cả câu một lần
let typing = 0;
const speak = (t, mood) => { clearInterval(typing); $("#line-sr").textContent = t; const a = $("#line b"), b = $("#line i"); let n = calm ? t.length : 0; const put = () => { a.textContent = t.slice(0, n); b.textContent = t.slice(n); if (n >= t.length) clearInterval(typing); n += 2; }; put(); if (!calm) typing = setInterval(put, 28); world3?.talk(t.length*.014+.6, mood); };
const pickBtn = (text, go, full) => { const a = document.createElement(typeof go === "string" ? "a" : "button"); a.className = "btn" + (full ? " full" : ""); a.textContent = text; if (typeof go === "string") a.href = go; else { a.type = "button"; a.onclick = go; } return a; };
const guide = mood => { const i = order.indexOf(spot), box = $("#picks"); box.replaceChildren(); $("#step").textContent = spot ? `${i+1}/${order.length}` : ""; $("#guide").classList.toggle("start", !spot);
  if (!spot) { box.append(pickBtn(say3("Dẫn tôi đi xem","Show me around"), "#"+order[0], true)); box.append(pickBtn(say3("Xem dự án","See projects"), "#projects")); }
  else { box.append(pickBtn(say3("Quay lại","Back"), "#"+(order[i-1] || "top"))); box.append(pickBtn(order[i+1] ? say3("Tiếp: ","Next: ") + title(order[i+1]) : say3("Về đầu","Back to start"), "#"+(order[i+1] || "top"), true)); }
  speak(say3(...GUIDE[spot || "top"]), mood); fit(); };
const label3 = () => { $("#mode").textContent = body.classList.contains("list") ? say3("Bản 3D","3D view") : say3("Danh sách","List view"); };
const relabel0 = relabel; relabel = () => { relabel0(); label3(); guide(); };

// Trên điện thoại thẻ nội dung nằm ngay dưới hộp thoại, hộp cao bao nhiêu thì thẻ lùi xuống bấy nhiêu
const fit = () => { const g = $("#guide"); if (g.offsetHeight) document.documentElement.style.setProperty("--sheet", g.offsetTop + g.offsetHeight + "px"); };
new ResizeObserver(fit).observe($("#guide"));

// Địa chỉ sau dấu # quyết định điểm dừng, nên nút Quay lại và liên kết chia sẻ đều dùng được
const MENU = id => !id ? "top" : ["experience","cmc","erp","lms","dcv"].includes(id) ? "experience" : ["projects","foxedu","claude-bridge","plugo"].includes(id) ? "projects" : id;
const route = () => { const e = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), r = e && e.closest(".room"), id = r ? r.id : "", moved = id !== spot; spot = id; if (id) seen.add(id);
  rooms.forEach(x => x.classList.toggle("open", x === r)); body.classList.toggle("inside", !!id); if (body.classList.contains("list")) return;
  links.forEach(a => a.classList.toggle("now", a.hash === "#"+MENU(id))); scrollTo(0, 0);
  if (r) { r.scrollTop = 0; if (e !== r) r.scrollTop = e.getBoundingClientRect().top - r.getBoundingClientRect().top - 14; if (moved) { const h = r.querySelector("h2,h3"); h.tabIndex = -1; h.focus({preventScroll: true}); } }
  if (moved) guide(!id || id === "contact" ? "wave" : "point"); world3?.go(); };
addEventListener("hashchange", route);
addEventListener("keydown", e => { if (body.classList.contains("list") || e.target.matches("input")) return; const i = order.indexOf(spot); if (e.key === "Escape" && spot) location.hash = "top"; if (e.key === "ArrowRight" && i < order.length-1) location.hash = order[i+1]; if (e.key === "ArrowLeft" && spot) location.hash = order[i-1] || "top"; });
const setMode = list => { body.classList.toggle("list", list); label3(); if (list) { const e = spot && $("#"+spot); e ? e.scrollIntoView() : scrollTo(0, 0); } else { route(); guide(); } };
$("#mode").onclick = $("#as-list").onclick = () => setMode(!body.classList.contains("list"));

const FACE = 'Geologica,"Be Vietnam Pro",sans-serif';
const world = async report => {
  const T = THREE, sky = $("#sky"), gl = new T.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
  let ratio = Math.min(devicePixelRatio, 1.75); gl.setPixelRatio(ratio); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.16; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const space = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .1, 60), rad = Math.PI/180, home = new T.Group(); space.add(home); space.background = new T.Color("#efe7ea");
  const mix = (a, b, k) => a + (b-a)*k, clamp = v => Math.max(0, Math.min(1, v)), c1 = new T.Color(), ez = u => u*u*(3-2*u);
  const paint = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshBasicMaterial({map: t, transparent: true, toneMapped: false}); };
  const rr = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const tx = (c, s, x, y, z, f, w = 600, al = "left") => { c.font = `${w} ${z}px ${FACE}`; c.fillStyle = f; c.textAlign = al; c.textBaseline = "middle"; c.fillText(s, x, y); };
  const mat = (color, roughness = .38, metalness = .05, env = 1) => new T.MeshStandardMaterial({color, roughness, metalness, envMapIntensity: env});
  const slab = (w, d, h, r, m, b = Math.min(.05, h/4)) => { const s = new T.Shape(), x = w/2, y = d/2; // khối bo góc nằm trên mặt đất
    s.moveTo(-x+r,-y); s.lineTo(x-r,-y); s.absarc(x-r,-y+r,r,-Math.PI/2,0); s.lineTo(x,y-r); s.absarc(x-r,y-r,r,0,Math.PI/2); s.lineTo(-x+r,y); s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI); s.lineTo(-x,-y+r); s.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5);
    const g = new T.ExtrudeGeometry(s, {depth: h-2*b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 8}); g.rotateX(-Math.PI/2); g.translate(0, b, 0); return new T.Mesh(g, m); };
  const word = (t, w, h, color) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), paint(512, Math.round(512*h/w), (c, W, H) => { let z = H*.72; do c.font = `700 ${z--}px ${FACE}`; while (c.measureText(t).width > W*.94); c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, W/2, H/2); })); o.material.depthWrite = false; o.rotation.x = -Math.PI/2; return o; };
  const at = (o, x, y, z) => (o.position.set(x, y, z), o), mesh = (g, m) => new T.Mesh(g, m), glow = c => new T.MeshBasicMaterial({color: c, toneMapped: false}), cyl = (a, b, h, m, n = 40) => mesh(new T.CylinderGeometry(a, b, h, n), m);
  const white = mat("#f2eff1", .3), rose = mat("#c4114b", .3), pen = mat("#1f38cf", .3), dark = mat("#1b181e", .35), dark2 = mat("#4a4252", .4), slit = mat("#15121a", .6), metal = mat("#b9b4bb", .28, .9), stone = mat("#f4efec", .55);
  const vent = (o, w, d, h) => { for (let i=0;i<3;i++) o.add(at(mesh(new T.BoxGeometry(w*.62, h*.07, .02), slit), -w*.08, h*(.3+i*.2), d/2)); o.add(at(mesh(new T.BoxGeometry(.07,.07,.025), glow("#46e08a")), w*.36, h*.5, d/2)); return o; };
  const plate = (w, h, d, r, m) => { const o = new T.Group(), s = slab(w, h, d, r, m, Math.min(.03, d/3)); s.rotation.x = Math.PI/2; o.add(s); return o; }; // tấm đứng, mặt trước ở z = d
  const screen = (w, h, draw) => { const g = plate(w, h, .1, .1, dark); const f = new T.Mesh(new T.PlaneGeometry(w-.12, h-.12), paint(Math.round((w-.12)*280), Math.round((h-.12)*280), draw)); f.position.z = .104; g.add(f); return g; };
  const E = {}, stage = (n, on, dt, sec) => E[n] = calm ? +!!on : clamp((E[n] || 0) + (on ? dt/sec : -dt*2.2));
  const enter = (n, i = 0, all = 1) => { const lag = all > 1 ? .55*i/(all-1) : 0, p = clamp((E[n]-lag)/.45) - 1; return Math.max(.001, 1 + 2.2*p*p*p + 1.2*p*p); };
  report(.35);

  /* Sảnh tròn khép kín: sàn đá mài, tường nan dọc, mỗi hiện vật đứng trước một vòm màu có viền sáng */
  const WALL = 13, HIGH = 6.6, polar = (a, r, y = 0) => new T.Vector3(Math.sin(a*rad)*r, y, -Math.cos(a*rad)*r);
  const zone = (a, r) => { const g = new T.Group(); g.position.copy(polar(a, r)); g.rotation.y = -a*rad; home.add(g); return g; }; // trục +z hướng về tâm sảnh
  let q0 = 7; const rnd = () => (q0 = q0*16807 % 2147483647)/2147483647;
  { const f = paint(1024, 1024, (c, w) => { c.fillStyle = "#f3ece8"; c.fillRect(0,0,w,w); for (let i=0;i<5200;i++) { c.fillStyle = ["#d9cbc6","#f7f1ee","#c9b9b8","#e3c9cd","#cfd2e2"][rnd()*5|0]; const x = rnd()*w, y = rnd()*w, s = 1.5+rnd()*6; c.beginPath(); for (let k=0;k<5;k++) c.lineTo(x+Math.cos(k*1.26+rnd())*s, y+Math.sin(k*1.26+rnd())*s); c.fill(); } }).map;
    f.wrapS = f.wrapT = T.RepeatWrapping; f.repeat.set(7, 7); const o = mesh(new T.CircleGeometry(WALL, 96), new T.MeshStandardMaterial({map: f, roughness: .42, envMapIntensity: .8})); o.rotation.x = -Math.PI/2; o.receiveShadow = true; home.add(o);
    const path = mesh(new T.RingGeometry(5.35, 7.35, 128), new T.MeshStandardMaterial({color: "#f5e3e6", roughness: .5, envMapIntensity: .7})); path.rotation.x = -Math.PI/2; path.position.y = .004; path.receiveShadow = true; home.add(path);
    [5.33, 7.35].forEach(r => { const l = mesh(new T.RingGeometry(r, r+.035, 160), new T.MeshBasicMaterial({color: "#d3205a", toneMapped: false})); l.rotation.x = -Math.PI/2; l.position.y = .008; home.add(l); }); }
  { const n = 960, g = new T.PlaneGeometry(1, 1, n, 6), P = g.attributes.position, col = []; for (let i=0;i<P.count;i++) { const u = P.getX(i)+.5, v = P.getY(i)+.5, r = WALL - .1*Math.abs(Math.sin(u*Math.PI*160)), a = u*Math.PI*2; P.setXYZ(i, Math.sin(a)*r, v*HIGH, Math.cos(a)*r); const s = .72 + .28*Math.min(1, v*2.4); col.push(s, s*.985, s*.98); }
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const w = mesh(g, new T.MeshStandardMaterial({color: "#fffaf8", roughness: .78, vertexColors: true, side: T.DoubleSide, envMapIntensity: .9})); home.add(w);
    const b = mesh(new T.CylinderGeometry(WALL-.12, WALL-.12, .28, 128, 1, true), new T.MeshStandardMaterial({color: "#4a3f4c", roughness: .5, side: T.BackSide})); b.position.y = .14; home.add(b);
    const c = mesh(new T.CircleGeometry(WALL, 96), new T.MeshStandardMaterial({color: "#f6f0ee", roughness: .9})); c.rotation.x = Math.PI/2; c.position.y = HIGH; home.add(c); }
  const lamps = []; [[4.4, .32], [9.6, .2]].forEach(([r, w]) => { const m = new T.MeshBasicMaterial({color: "#fff8ee"}), l = mesh(new T.RingGeometry(r, r+w, 128), m); l.rotation.x = Math.PI/2; l.position.y = HIGH-.03; home.add(l); lamps.push(m); });
  const arch = (a, w, h, color) => { const g = zone(a, WALL-.3), s = new T.Shape(), x = w/2, y = h-x; s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(x, y); s.absarc(0, y, x, 0, Math.PI); s.lineTo(-x, 0);
    g.add(mesh(new T.ExtrudeGeometry(s, {depth: .12, bevelEnabled: false, curveSegments: 40}), mat(color, .7, 0, .8))); const pts = []; pts.push(new T.Vector3(-x-.09, .02, .1)); for (let i=0;i<=40;i++) { const k = Math.PI*(1-i/40); pts.push(new T.Vector3(Math.cos(k)*(x+.09), y+Math.sin(k)*(x+.09), .1)); } pts.push(new T.Vector3(x+.09, .02, .1));
    g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, "catmullrom", .02), 120, .035, 8), glow("#fff3e4"))); return g; };
  const blob = paint(256, 256, (c, w) => { const g = c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2); g.addColorStop(0,"rgba(60,34,52,.55)"); g.addColorStop(.55,"rgba(60,34,52,.22)"); g.addColorStop(1,"rgba(60,34,52,0)"); c.fillStyle = g; c.fillRect(0,0,w,w); }); blob.depthWrite = false;
  const shadowAt = (g, w, d, x = 0, z = 0) => { const o = mesh(new T.PlaneGeometry(w, d), blob); o.rotation.x = -Math.PI/2; o.position.set(x, .012, z); o.renderOrder = 1; g.add(o); return o; };
  const hits = [], hit = (g, id, w, h, d, y = h/2, x = 0, z = 0) => { const o = mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({visible: false})); o.position.set(x, y, z); o.userData.id = id; g.add(o); hits.push(o); };

  /* Bốn chặng công việc: bảng đứng và mô hình nhỏ trên bệ */
  const jobs = [["dcv","2022","DCV",48,"#d3205a","#fff","#e9a9bd"],["lms","2023","LMS Edusoft",67,"#f7f2ec","#211c24","#d8c3a5"],["erp","2025","ERP giáo dục",86,"#2743d8","#fff","#a9b6ee"],["cmc","2026","CMC Global",105,"#211c24","#fff","#b9adc0"]], minis = [];
  const mini = {
    dcv: g => { const a = screen(1, .7, (c, w, h) => { rr(c,0,0,w,h,16,"#fff"); rr(c,0,0,w,34,[16,16,0,0],"#211c24"); rr(c,20,56,w*.45,20,8,"#d3205a"); rr(c,20,88,w*.35,10,5,"#cbbfd0"); rr(c,20,106,w*.3,10,5,"#cbbfd0"); rr(c,w*.56,56,w*.36,h-80,12,"#e6eafd"); }); g.add(at(a, -.06, .4, -.1)); const b = screen(.32, .6, (c, w, h) => { rr(c,0,0,w,h,14,"#2743d8"); rr(c,8,20,w-16,h*.35,8,"#fff"); rr(c,8,h-34,w-16,22,10,"#ff7ba3"); }); g.add(at(b, .44, .32, .16)); },
    lms: g => [["#c4114b",-.3,0],["#1f38cf",.3,0],["#2a2430",0,.36]].forEach(([f, x, y]) => { const m = mat(f, .45, .2), o = new T.Group(); o.add(at(mesh(new T.BoxGeometry(.54, .32, .5), m), 0, .17, 0)); for (let i=0;i<9;i++) [-.255,.255].forEach(z => o.add(at(mesh(new T.BoxGeometry(.028, .28, .02), m), -.23+i*.0575, .17, z))); g.add(at(o, x, y, 0)); }),
    erp: g => { const w = mat("#f7f2ee", .5); g.add(at(mesh(new T.BoxGeometry(1.05, .42, .42), w), 0, .21, 0)); g.add(at(mesh(new T.BoxGeometry(.34, .6, .5), w), 0, .3, .02)); const s = new T.Shape(); s.moveTo(-.22,0); s.lineTo(.22,0); s.lineTo(0,.2); const r = mesh(new T.ExtrudeGeometry(s, {depth: .56, bevelEnabled: false}), rose); g.add(at(r, 0, .6, -.26)); g.add(at(mesh(new T.BoxGeometry(1.1, .05, .48), rose), 0, .44, 0)); const win = mat("#7f97f5", .15, .1); for (let x of [-.44,-.3,.3,.44]) for (let y of [.13,.3]) g.add(at(mesh(new T.BoxGeometry(.085, .1, .02), win), x, y, .212)); g.add(at(mesh(new T.BoxGeometry(.12, .2, .02), dark), 0, .1, .272)); g.add(at(cyl(.055, .055, .02, white), 0, .46, .275)).children.at(-1).rotation.x = Math.PI/2; g.add(at(cyl(.008, .008, .3, metal, 8), 0, .92, 0)); g.add(at(mesh(new T.BoxGeometry(.16, .09, .01), rose), .085, 1.02, 0)); },
    cmc: g => { const c = at(new T.Group(), 0, .52, 0); g.add(c); c.add(mesh(new T.IcosahedronGeometry(.17, 1), pen)); for (let i=0;i<7;i++) { const a = i/7*Math.PI*2, y = Math.sin(i*2.4)*.2, p = new T.Vector3(Math.cos(a)*.44, y, Math.sin(a)*.44), o = slab(.15, .15, .15, .03, i%3 ? rose : white); c.add(at(o, p.x, p.y-.07, p.z)); const l = cyl(.011, .011, p.length(), metal, 8); l.position.copy(p).multiplyScalar(.5); l.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), p.clone().normalize()); c.add(l); } minis.push(c); }};
  const cur = {}; jobs.forEach(([id, y, n, a, b, f, wall]) => { arch(a, 2.7, 4.3, wall); const g = zone(a, 9); g.add(at(slab(1.9, .5, .12, .06, dark), 0, 0, 0)); const p = plate(1.62, 2.55, .12, .07, mat(b, .32)); g.add(at(p, 0, 1.38, -.06));
    const art = mesh(new T.PlaneGeometry(1.5, 2.4), paint(640, 1024, (c, w, h) => { tx(c, y, 44, 130, 168, f, 700); rr(c, 48, 240, 90, 12, 6, b === "#d3205a" ? "#fff" : "#ff4f86"); tx(c, n, 44, h-150, 62, f, 700); const sub = {dcv: "Full-stack Developer", lms: "Full-stack Developer", erp: "Team Leader", cmc: "Software Engineer"}[id]; tx(c, sub, 44, h-78, 40, f, 500); })); g.add(at(art, 0, 1.38, .066)); shadowAt(g, 3, 1.7);
    const st = new T.Group(); g.add(at(st, 1.02, 0, 1.1)); const base = cyl(.5, .54, .72, stone, 64); st.add(at(base, 0, .36, 0)); st.add(at(cyl(.505, .505, .03, metal, 64), 0, .73, 0)); shadowAt(st, 1.9, 1.9); const m = new T.Group(); mini[id](m); m.scale.setScalar(.95); st.add(at(m, 0, .75, 0)); m.rotation.y = -.25; cur[id] = m; hit(g, id, 2.7, 2.7, 1.8, 1.35, .2, .5); });

  /* Dự án */
  const foxT = await new Promise((ok, no) => { const im = new Image(); im.onload = () => { const t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; im.onerror = no; im.src = new URL("fox.webp", here).href; });
  const stand = (g, w, h, y, m) => { const p = plate(w+.14, h+.14, .12, .1, dark); p.position.set(0, y, -.06); g.add(p); const f = mesh(new T.PlaneGeometry(w, h), m); g.add(at(f, 0, y, .066)); g.add(at(cyl(.07, .07, y-h/2, metal), 0, (y-h/2)/2, -.02)); g.add(at(cyl(.62, .66, .06, dark, 64), 0, .03, 0)); shadowAt(g, w+1, 2); };
  arch(148, 4.6, 5.2, "#f0b49a"); { const g = zone(148, 9); stand(g, 3.5, 1.97, 1.78, new T.MeshBasicMaterial({map: foxT, toneMapped: false})); hit(g, "foxedu", 3.8, 3, 1); }
  arch(176, 4, 5, "#9fb0f2"); const crew = []; { const g = zone(176, 9); stand(g, 2.9, 1.84, 1.75, paint(1160, 736, (c, w, h) => { rr(c,0,0,w,h,0,"#f7f4f8"); rr(c,0,0,250,h,0,"#211c24"); tx(c,"Claude Bridge",26,56,30,"#fff",700); ["Tasks","Agents","Checks"].forEach((s,i) => tx(c,s,26,140+i*56,27,i?"#a79db0":"#ff86aa"));
      [["Coder","api","#2743d8",.8],["Reviewer","web","#d3205a",.55],["Fixer","api","#211c24",.3]].forEach(([a,b,f,v],i) => { rr(c,284,40+i*138,w-324,118,18,"#fff"); rr(c,310,72+i*138,54,54,27,f); tx(c,a,388,82+i*138,31,"#211c24",700); tx(c,b,388,120+i*138,24,"#6d6076",500); rr(c,640,92+i*138,430,18,9,"#eee7f0"); rr(c,640,92+i*138,430*v,18,9,f); });
      ["Test","Preflight","Diff","API","Style","Semantic"].forEach((s,i) => { const x = 284+(i%3)*282, y = 470+Math.floor(i/3)*114; rr(c,x,y,264,94,18,i<4?"#e2f5e9":"#eee7f0"); tx(c,s,x+70,y+48,28,"#211c24"); rr(c,x+24,y+35,26,26,13,i<4?"#1f9d57":"#b9adc0"); }); })); hit(g, "claude-bridge", 3.2, 3, 1); }
  arch(202, 2.9, 4.5, "#efa3ba"); const puffs = []; { const g = zone(202, 9); stand(g, 1.35, 2.2, 1.75, paint(700, 1140, (c, w, h) => { rr(c,0,0,w,h,0,"#f7f4f8"); rr(c,0,0,w,130,0,"#d3205a"); tx(c,"Plugo",46,68,52,"#fff",700); [[1,190,400],[0,320,500],[0,440,420],[1,570,330],[0,690,520],[0,810,300]].forEach(([me,y,l]) => { const x = me?w-44-l:44; rr(c,x,y,l,92,32,me?"#2743d8":"#fff"); rr(c,x+34,y+37,l-68,18,9,me?"#c4cdff":"#cbbfd0"); }); rr(c,44,h-130,w-88,88,44,"#fff"); rr(c,w-122,h-120,68,68,34,"#d3205a"); }));
    [[pen,1.05,2.3,.5,.62],[white,1.2,1.55,.7,.5],[rose,-1.05,2.75,.35,.44]].forEach(([m, x, y, z, s]) => { const o = plate(1, .62, .22, .2, m); for (let i=0;i<3;i++) o.add(at(mesh(new T.SphereGeometry(.065, 20, 14), m === white ? rose : white), -.2+i*.2, 0, .23)); const t = mesh(new T.ConeGeometry(.12, .24, 4), m); t.rotation.z = Math.PI*.9; o.add(at(t, -.28, -.36, .11)); o.scale.setScalar(s); g.add(at(o, x, y, z)); o.userData.y = y; puffs.push(o); }); hit(g, "plugo", 2.8, 3, 1); }

  /* Kỹ năng: tủ máy chủ */
  arch(231, 3, 4.6, "#c9b6e0"); const rackNames = ["Next.js  React  TypeScript","NestJS  Node.js","Go","MongoDB  PostgreSQL","Redis","Kafka","Docker  Kubernetes","AWS  GCP  Cloudflare","Nginx  Coolify  Nixpacks","CI/CD  Playwright","Keycloak  WebSocket"], LED = ["#46e08a","#46e08a","#ffc21f","#5b7dff"]; let led;
  { const g = zone(231, 9), fr = mat("#232027", .4, .5); [[-.83,0],[.83,0]].forEach(([x]) => [-.38,.38].forEach(z => g.add(at(mesh(new T.BoxGeometry(.08, 2.92, .08), fr), x, 1.5, z)))); [.06, 2.94].forEach(y => g.add(at(mesh(new T.BoxGeometry(1.74, .08, .86), fr), 0, y, 0)));
    const u = .252; rackNames.forEach((s, i) => { const y = 2.76-i*u, o = plate(1.58, u-.03, .7, .02, i%4 === 1 ? mat("#34303b", .35, .5) : mat("#1d1a21", .35, .5)); g.add(at(o, 0, y, -.35)); const l = mesh(new T.PlaneGeometry(1.5, u-.05), paint(1040, 140, (c) => { tx(c, s, 20, 48, 46, "#f6f2f8", 600); for (let k=0;k<30;k++) rr(c, 22+k*20, 92, 11, 26, 3, "#57505f"); })); g.add(at(l, 0, y, .354)); });
    led = new T.InstancedMesh(new T.BoxGeometry(.028, .028, .012), new T.MeshBasicMaterial({toneMapped: false}), 44); const d = new T.Object3D(); for (let i=0;i<44;i++) { d.position.set(.5+(i%4)*.065, 2.72-Math.floor(i/4)*u, .356); d.updateMatrix(); led.setMatrixAt(i, d.matrix); led.setColorAt(i, c1.set(LED[i%4])); } led.frustumCulled = false; g.add(led); shadowAt(g, 2.8, 1.9); hit(g, "skills", 1.9, 3, 1.1); }

  /* Bàn mô phỏng: hệ thống thu nhỏ trên mặt kính */
  arch(263, 4.4, 5.1, "#8fc4bd"); const tz = zone(263, 8), lab = new T.Group();
  { const top = slab(3.75, 2.35, .14, .16, mat("#8a5638", .45)); tz.add(at(top, 0, .74, 0)); tz.add(at(slab(3.5, 2.1, .02, .1, mat("#17141c", .22, .1), .004), 0, .87, 0)); [[-1.6,-.9],[1.6,-.9],[-1.6,.9],[1.6,.9]].forEach(([x, z]) => tz.add(at(cyl(.05, .035, .76, dark, 20), x, .38, z))); shadowAt(tz, 5, 3.6); lab.scale.setScalar(.272); lab.position.y = .893; tz.add(lab); hit(tz, "lab", 3.8, 1.6, 2.5); }
  const sys = new T.Group(); lab.add(sys);
  const tag = (t, w, x, z) => sys.add(at(word(t, w, w*.3, "#fff"), x, .02, z));
  const lap = screen(1.7, 1.15, (c, w, h) => { rr(c,0,0,w,h,22,"#fff"); rr(c,0,0,w,42,[22,22,0,0],"#d3205a"); for (let i=0;i<3;i++) { rr(c,28,66+i*66,34,34,17,i===1?"#2743d8":"#e3dbe6"); rr(c,80,76+i*66,w*(.62-i*.1),14,7,"#cbbfd0"); } });
  lap.rotation.set(-.2,.25,0); sys.add(at(lap, -5, .62, -2));
  const cell = screen(.68, 1.2, (c, w, h) => { rr(c,0,0,w,h,26,"#2743d8"); rr(c,16,40,w-32,h*.42,14,"#fff"); rr(c,16,h-70,w-32,40,20,"#d3205a"); });
  cell.rotation.set(-.2,.25,0); sys.add(at(cell, -4.25, .62, -.75));
  const lb = new T.Group(); lb.add(vent(slab(1.7, 1.5, .62, .12, pen), 1.7, 1.5, .62)); lb.add(at(word("Nginx", 1.45, .6, "#fff"), 0, .628, 0)); sys.add(at(lb, -1.75, 0, -1.7));
  const PX = [.45,1.75,3.05,4.35], podAt = i => [PX[i%4], i < 4 ? -2.35 : -1.1];
  sys.add(at(slab(5.5, 2.75, .1, .35, dark2), 2.4, 0, -1.72)); tag("NestJS", 1.9, 1.05, .12);
  const podBox = sim.pods.map((_, i) => { const m = white.clone(), o = vent(slab(.95, .9, .7, .1, m), .95, .9, .7); o.userData = {pod: i, m, v: 0}; const [x, z] = podAt(i); sys.add(at(o, x, .1, z)); return o; });
  const belt = slab(3.7, 1, .18, .2, dark2); sys.add(at(belt, 1.35, 0, 1.6)); tag("Kafka", 1.5, 1.35, 2.7);
  const can = (x, z, m, k = .52) => { const g = new T.Group(); for (let i=0;i<3;i++) g.add(at(mesh(new T.CylinderGeometry(k,k,.28,40), m), 0, .15+i*.32, 0)); sys.add(at(g, x, 0, z)); return g; };
  can(4.75, 1.5, rose); tag("Redis", 1.5, 4.75, 2.7);
  const go = new T.Group(); go.add(vent(slab(1.3, 1.3, .6, .12, white), 1.3, 1.3, .6)); go.add(at(word("Go", 1, .62, "#d3205a"), 0, .608, 0)); sys.add(at(go, -1.75, 0, 1.6));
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
      if (kind === "block") { o.add(vent(slab(2.05, 1.35, .6, .12, m), 2.05, 1.35, .6)); o.add(at(word(name, 1.8, .7, col === "white" ? "#1b2fae" : "#fff"), 0, .608, 0)); }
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
  const simFrame = (dt, t) => { const ex = scene === "exam"; stage("xs", ex && Object.keys(sets).every(k => !(E["s-"+k] > .02)), dt, .8); if (calm) E.xs = ex ? 1 : 0;
    script3d(dt, t); sys.visible = E.xs > .02; if (ex) live3d(dt, t, sys.visible); sys.scale.setScalar(enter("xs")); };

  /* Liên hệ và khối chữ L ở lối vào */
  arch(301, 3.4, 4.8, "#f2c6a0"); { const g = zone(301, 9), card = plate(2.5, 1.55, .08, .1, mat("#fffaf6", .4)); const f = mesh(new T.PlaneGeometry(2.4, 1.45), paint(1200, 725, (c, w, h) => { rr(c,0,0,34,h,17,"#d3205a"); tx(c,"Đỗ Cao Long",100,190,120,"#211c24",700); tx(c,"Full-stack Developer",100,310,58,"#6d6076",500); tx(c,"dclong2504@gmail.com",100,520,64,"#a80f45"); tx(c,"github.com/stop1love1",100,615,54,"#211c24",500); })); f.position.z = .084; card.add(f); card.rotation.x = -.12; g.add(at(card, 0, 1.85, 0)); g.add(at(slab(1.3, .6, .98, .08, stone), 0, 0, .05)); shadowAt(g, 3, 2);
    const en = plate(.95, .62, .06, .05, rose); [[-1],[1]].forEach(([s]) => { const l = mesh(new T.BoxGeometry(.57, .02, .02), white); l.rotation.z = s*.55; en.add(at(l, s*.235, .13, .07)); }); en.rotation.set(-.2,-.35,.1); g.add(at(en, 1.15, 2.72, .4)); en.userData.y = 2.72; puffs.push(en); hit(g, "contact", 2.8, 3.2, 1); }
  { const bg = arch(4, 5, 5.5, "#9fb0f2"); void bg; const g = zone(0, 9.6), s = new T.Shape(); [[0,0],[1.5,0],[1.5,.62],[.66,.62],[.66,2.3],[0,2.3]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const l = mesh(new T.ExtrudeGeometry(s, {depth: .5, bevelSize: .05, bevelThickness: .05, bevelSegments: 4}), rose); g.add(at(l, .75, .47, -.3)); g.add(at(slab(2.6, 1.3, .42, .1, stone), 1.5, 0, 0)); shadowAt(g, 4, 2.6, 1.5); }
  report(.7);

  /* Bit: vỏ sứ trắng, khớp tối màu, mặt kính hiển thị cảm xúc. Mỗi bộ phận là một nhóm để xoay tại khớp */
  const pw = (v, e) => Math.sign(v)*Math.pow(Math.abs(v), e);
  const sup = (a, b, c, e1, e2, m, nu = 56, nv = 36, ur = Math.PI, vr = Math.PI/2) => { const g = new T.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position, N = g.attributes.normal, n = new T.Vector3(); for (let i=0;i<P.count;i++) { const u = P.getX(i)*2*ur, v = P.getY(i)*2*vr, cv = Math.max(0, Math.cos(v)), sv = Math.sin(v), cu = Math.cos(u), su = Math.sin(u); P.setXYZ(i, a*pw(cv,e1)*pw(su,e2), b*pw(sv,e1), c*pw(cv,e1)*pw(cu,e2)); n.set(pw(cv,2-e1)*pw(su,2-e2)/a, pw(sv,2-e1)/b, pw(cv,2-e1)*pw(cu,2-e2)/c).normalize(); N.setXYZ(i, n.x, n.y, n.z); } return mesh(g, m); };
  const shell = new T.MeshPhysicalMaterial({color: "#f7f3f4", roughness: .28, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.05}), glass = new T.MeshPhysicalMaterial({color: "#0d0b12", roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.2}), joint = mat("#2b2730", .45, .4), skin = new T.MeshPhysicalMaterial({color: "#d3205a", roughness: .3, clearcoat: .8, clearcoatRoughness: .15});
  const ball = (r, m) => mesh(new T.SphereGeometry(r, 32, 24), m), cap = (r, l, m) => mesh(new T.CapsuleGeometry(r, l, 8, 24), m), ring = (r, w, m) => { const o = mesh(new T.TorusGeometry(r, w, 14, 48), m); o.rotation.x = Math.PI/2; return o; };
  const headOf = (m, accent) => { const g = new T.Group(); g.add(sup(.36, .285, .315, .55, .62, m)); const v = sup(.3, .205, .3, .5, .55, glass); g.add(at(v, 0, -.005, .05)); [-1,1].forEach(s => { const e = cyl(.1, .115, .07, accent); e.rotation.z = -s*Math.PI/2; g.add(at(e, s*.375, 0, 0)); const i = cyl(.058, .058, .02, m); i.rotation.z = Math.PI/2; g.add(at(i, s*.415, 0, 0)); }); return g; };
  const bot = new T.Group(), hips = new T.Group(), chest = new T.Group(), head = new T.Group(); home.add(bot); bot.add(hips); hips.add(chest); chest.add(at(head, 0, .62, 0)); bot.scale.setScalar(1.28);
  hips.add(sup(.165, .085, .13, .8, .8, joint)); chest.add(at(sup(.255, .265, .195, .82, .85, shell), 0, .285, 0)); chest.add(at(ring(.125, .028, skin), 0, .53, 0)); chest.add(at(cyl(.065, .075, .14, joint), 0, .57, 0)); chest.add(at(sup(.17, .17, .09, .5, .5, skin), 0, .3, -.17));
  const badge = mesh(new T.CircleGeometry(.075, 40), paint(200, 200, (c, w) => { rr(c,0,0,w,w,100,"#d3205a"); c.fillStyle = "#fff"; c.beginPath(); [[66,44],[96,44],[96,122],[142,122],[142,152],[66,152]].forEach(([x,y]) => c.lineTo(x,y)); c.fill(); })); badge.rotation.x = -.12; chest.add(at(badge, .0, .36, .2));
  const skull = headOf(shell, skin); head.add(at(skull, 0, .27, 0)); const ant = cyl(.01, .014, .2, metal, 12); ant.rotation.z = -.18; skull.add(at(ant, .395, .19, 0)); const bulb = ball(.034, glow("#ff4f86")); skull.add(at(bulb, .415, .3, 0));
  const faceC = document.createElement("canvas"); faceC.width = 384; faceC.height = 256; const fx = faceC.getContext("2d"), faceT = new T.CanvasTexture(faceC); faceT.colorSpace = T.SRGBColorSpace; const face = sup(.3, .205, .3, .5, .55, new T.MeshBasicMaterial({map: faceT, transparent: true, toneMapped: false}), 40, 28, .98, .92); face.scale.setScalar(1.006); face.renderOrder = 2; skull.add(at(face, 0, -.005, .05));
  let faceKey = ""; const drawFace = (mood, open, dx, dy, mouth) => { const k = [mood, open.toFixed(1), dx.toFixed(1), dy.toFixed(1), mouth.toFixed(1)].join(); if (k === faceKey) return; faceKey = k; fx.clearRect(0,0,384,256); fx.fillStyle = fx.strokeStyle = fx.shadowColor = "#a9e6ff"; fx.shadowBlur = 16; fx.lineCap = "round"; fx.lineWidth = 15;
    [-1,1].forEach(s => { const x = 192+s*66+dx*20, y = 116+dy*12; if (mood === "happy") { fx.beginPath(); fx.arc(x, y+14, 26, Math.PI*1.12, Math.PI*1.88); fx.stroke(); } else { const h = Math.max(7, 60*open); fx.beginPath(); fx.roundRect(x-19, y-h/2, 38, h, Math.min(19, h/2)); fx.fill(); } });
    fx.lineWidth = 9; fx.beginPath(); if (mouth > .08) { fx.ellipse(192+dx*20, 180+dy*10, 17, 3+mouth*13, 0, 0, 7); fx.fill(); } else { fx.arc(192+dx*20, 164+dy*10, 20, Math.PI*.2, Math.PI*.8); fx.stroke(); } faceT.needsUpdate = true; };
  const limb = s => { const a = at(new T.Group(), s*.275, .435, 0), f = at(new T.Group(), 0, -.235, 0); a.add(ball(.075, joint)); a.add(at(cap(.052, .12, shell), 0, -.125, 0)); f.add(ball(.052, joint)); f.add(at(sup(.07, .125, .07, .75, 1, shell), 0, -.135, 0)); f.add(at(ring(.05, .016, skin), 0, -.245, 0)); const h = at(new T.Group(), 0, -.3, 0); h.add(sup(.055, .06, .04, .9, .9, joint)); const fingers = [-1,0,1].map(i => { const p = at(new T.Group(), i*.034, -.045, 0), c = cap(.0165, .05, joint); p.add(at(c, 0, -.034, 0)); h.add(p); return p; }); const th = cap(.017, .035, joint); th.rotation.z = -s*.9; h.add(at(th, -s*.062, -.012, .012)); f.add(h); a.add(f); chest.add(a); return {s, a, f, fingers, u: [s*.3,-1,.05], d: [s*.1,-1,.3], U: [s*.3,-1,.05], D: [s*.1,-1,.3]}; };
  const arms = [limb(1), limb(-1)];
  const legs = [1,-1].map(s => { const a = at(new T.Group(), s*.1, -.03, 0), k = at(new T.Group(), 0, -.17, 0); a.add(ball(.06, joint)); a.add(at(cap(.048, .08, joint), 0, -.085, 0)); k.add(ball(.05, joint)); k.add(at(sup(.075, .1, .078, .7, .95, shell), 0, -.1, 0)); const ft = at(new T.Group(), 0, -.215, 0); ft.add(at(sup(.088, .058, .145, .7, .8, shell), 0, 0, .035)); ft.add(at(sup(.093, .022, .152, .5, .75, skin), 0, -.045, .035)); const jet = mesh(new T.ConeGeometry(.055, .34, 24, 1, true), new T.MeshBasicMaterial({color: "#8fdcff", transparent: true, opacity: .75, depthWrite: false, toneMapped: false})); jet.rotation.x = Math.PI; jet.position.y = -.23; jet.visible = false; ft.add(jet); k.add(ft); a.add(k); hips.add(a); return {s, a, k, ft, jet}; });
  bot.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; }); const HIP = .482; const foot = mesh(new T.PlaneGeometry(1.5, 1.5), blob); foot.rotation.x = -Math.PI/2; foot.renderOrder = 1; home.add(foot);
  // Ba agent nhỏ của Claude Bridge
  { const g = zone(176, 7.9); [["#2743d8",pen],["#d3205a",rose],["#3a3542",dark]].forEach(([, m], i) => { const o = new T.Group(), h = headOf(shell, m); o.add(h); const f = mesh(face.geometry, new T.MeshBasicMaterial({map: paint(384, 256, c => { c.fillStyle = ["#9fb4ff","#ffb3c9","#ffe08a"][i]; [-1,1].forEach(s => { c.beginPath(); c.roundRect(192+s*66-19, 86, 38, 60, 19); c.fill(); }); }).map, transparent: true, toneMapped: false})); f.scale.setScalar(1.006); f.position.set(0,-.005,.05); f.renderOrder = 2; h.add(f); const b = sup(.17, .16, .14, .8, .9, m); o.add(at(b, 0, -.4, 0)); o.scale.setScalar(.62); g.add(at(o, .1+i*.72, .82, .1)); shadowAt(g, .8, .8, .1+i*.72, .1); o.userData.i = i; crew.push(o); }); }

  /* Ánh sáng: phản chiếu lấy từ chính căn sảnh, một đèn chính đi theo Bit để có bóng đổ thật */
  const hemi = new T.HemisphereLight("#fff6f0", "#d9c2c4", 2.2); space.add(hemi); lamps.forEach(m => m.color.multiplyScalar(5)); home.position.y = -1.4; const soft = [[-5,3.2,-3,3],[5,3.6,2,2.4],[0,4,5,3]].map(([x, y, z, s]) => { const m = new T.MeshBasicMaterial({color: new T.Color("#fff4ea").multiplyScalar(6), side: T.DoubleSide}), o = mesh(new T.PlaneGeometry(s, s*.7), m); o.position.set(x, y, z); o.lookAt(0, 0, 0); space.add(o); return o; }); bot.visible = foot.visible = false;
  const pm = new T.PMREMGenerator(gl); space.environment = pm.fromScene(space, .02, .05, 40).texture; soft.forEach(o => space.remove(o)); home.position.y = 0; bot.visible = foot.visible = true; lamps.forEach(m => m.color.set("#fffaf3")); hemi.intensity = .55; space.environmentIntensity = 1;
  const key = new T.DirectionalLight("#fff1e2", 2.1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, {left: -3.4, right: 3.4, top: 3.6, bottom: -2.6, near: 1, far: 16}); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02; space.add(key, key.target);
  home.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.vertexColors) o.receiveShadow = true; });

  /* Điểm dừng. a, r: tâm nhìn; w, h: khung cần thấy; el: góc nhìn xuống; b: góc đứng của Bit; to: chỗ Bit chỉ tay */
  const st = (a, w, h, y, el, b, br, tr, ty) => ({a, w, h, y, el, b, br, to: polar(a, tr, ty)});
  const STOP = {top: st(2, 5, 3.4, 1.4, 5, 0, 5.9, 9, 2), experience: st(79, 11, 4, 1.5, 5, 76.5, 5.6, 9, 1.8), projects: st(177, 11, 4, 1.5, 5, 162, 5.6, 9, 1.8), foxedu: st(145, 5.7, 3.4, 1.55, 4, 129.5, 6.7, 9, 1.8), "claude-bridge": st(173, 5.4, 3.3, 1.5, 4, 159, 6.7, 9, 1.8), plugo: st(200, 4.4, 3.4, 1.55, 4, 189, 6.8, 9, 1.8), skills: st(229, 4.2, 3.5, 1.55, 4, 217.5, 6.8, 9, 1.7), lab: st(261, 5.1, 2.5, 1, 30, 247, 6.9, 8, .9), contact: st(299, 4.6, 3.5, 1.6, 4, 287.5, 6.8, 9, 1.9)};
  jobs.forEach(([id,,,a]) => STOP[id] = st(a-1.5, 5.1, 3.5, 1.4, 4, a-13, 6.7, 9, 1.6));
  let W0 = 1, H0 = 1, phone1 = false, yaw = 0, tilt = 0, zoom = 1, px = 0, py = 0, grab = null, dragged = false, live = null; const now = {}, vel = {};
  const spring = (n, to, T0, dt) => { const w = 2/T0, x = w*dt, e = 1/(1 + x + .48*x*x + .235*x*x*x), c = now[n]-to, m = ((vel[n] || 0) + w*c)*dt; vel[n] = ((vel[n] || 0) - w*m)*e; now[n] = to + (c+m)*e; };
  const me = {a: 0, r: 5.9, from: null, u: 1, T: 1, fly: 0, dir: 0, ph: 0, mood: "", moodT: 0, talkT: 0, face: 0, jump: 0, sp: 0}, near = (to, from) => from + ((to-from+540) % 360 + 360) % 360 - 180;
  const goal = () => { const s = STOP[spot || "top"], k = Math.tan(cam.fov/2*rad)*2, asp = W0/H0, vf = phone1 ? (spot ? .36 : .4) : .72, hf = phone1 ? .98 : (spot ? .56 : .6), d = Math.min(Math.max(s.h/(k*vf), (phone1 ? Math.min(s.w, 7)*(spot ? .92 : .7) : s.w)/(k*asp*hf)), 13.4);
    const base = s.b, k1 = me.u < 1 ? ez(me.u) : 1, off = me.from ? mix(me.from.off, s.a-base, k1) : s.a-base; return {a: me.a+off+yaw+px*3.5, d: d*zoom, y: s.y, el: Math.max(-4, s.el+tilt+py*2.5), side: phone1 ? 0 : (spot ? .2 : .16), rise: phone1 ? (spot ? .2 : .03) : (spot ? .105 : .09)}; };
  const v1 = new T.Vector3(), v2 = new T.Vector3(), p = new T.Vector3(), qa = new T.Quaternion(), qb = new T.Quaternion(), DOWN = new T.Vector3(0,-1,0);
  const head2 = {x: 0, y: 0, z: 0}; let blink = 2;
  const depart = snap => { const s = STOP[spot || "top"], to = near(s.b, me.a), len = Math.hypot((to-me.a)*rad*(me.r+s.br)/2, s.br-me.r); if (len < .05 || snap || calm) { me.a = to; me.r = s.br; me.u = 1; me.from = null; return; }
    me.from = {a: me.a, r: me.r, off: near((now.a ?? me.a)-yaw, me.a)-me.a}; me.from.off = Math.max(-25, Math.min(25, me.from.off)); me.to = to; me.r2 = s.br; me.u = 0; me.long = len > 4.2; me.T = me.long ? Math.min(3, 1.1+len/8) : Math.max(.7, len/1.9); };
  const bitFrame = (dt, t) => { let step3 = 0, turn = 0; const s = STOP[spot || "top"];
    if (me.u < 1) { me.u = Math.min(1, me.u+dt/me.T); const k = ez(me.u), a = mix(me.from.a, me.to, k), r = mix(me.from.r, me.r2, k), dx = (a-me.a)*rad*me.r, dr = r-me.r; step3 = Math.hypot(dx, dr); me.sp = step3/Math.max(dt, .001); me.a = a; me.r = r; turn = me.u < .9 ? Math.atan2(dx, -dr) : 0; } else me.sp = 0;
    me.fly += ((me.u < .84 && me.long && me.u < 1 ? 1 : 0)-me.fly)*(1-Math.exp(-dt*6)); const run = me.long ? 0 : clamp(me.sp/1.2), W = me.w = mix(me.w || 0, run, calm ? 1 : 1-Math.exp(-dt*9)); me.ph += step3*2*Math.PI/1.28;
    me.talkT = Math.max(0, me.talkT-dt); me.moodT = Math.max(0, me.moodT-dt); if (me.moodT <= 0) me.mood = ""; me.jump = Math.max(0, me.jump-dt*1.6);
    const pose = me.u < .8 ? (me.fly > .3 ? "fly" : "walk") : calm ? (me.mood || (spot && spot !== "contact" ? "point" : "wave")) : me.mood || (me.talkT > 0 ? "talk" : "idle"), rest = pose === "point" ? .3 : 0; let df = turn + (me.u < .9 && me.u < 1 ? 0 : rest) - me.face; me.face += df*(calm ? 1 : 1-Math.exp(-dt*7));
    const hop = Math.sin(Math.PI*me.jump)*.28*(me.jump > 0); bot.position.copy(polar(me.a, me.r, me.fly*(.55+Math.sin(t*5)*.03)+hop)); bot.rotation.y = -me.a*rad + me.face;
    const c = Math.sin(me.ph), br = calm ? 0 : Math.sin(t*1.9); hips.position.y = HIP - W*.02 + W*Math.abs(Math.cos(me.ph))*.03 + br*.004*(1-W); hips.rotation.set(me.fly*.42 + W*.07, W*c*.08, calm ? 0 : Math.sin(t*.8)*.018*(1-W)); chest.rotation.set(br*.012, -W*c*.16, 0);
    legs.forEach(l => { const f = Math.sin(me.ph + (l.s > 0 ? 0 : Math.PI)), kn = Math.max(0, Math.cos(me.ph + (l.s > 0 ? 0 : Math.PI))); l.a.rotation.x = -W*f*.58 + me.fly*.25; l.k.rotation.x = W*(.12+kn*.8) + me.fly*.35; l.ft.rotation.x = -(l.a.rotation.x+l.k.rotation.x)*.55*(1-me.fly) + me.fly*.4; l.a.rotation.z = l.s*.03; l.jet.visible = me.fly > .15; l.jet.scale.set(1, me.fly*(.8+Math.sin(t*40+l.s)*.18), 1); });
    bot.updateMatrixWorld(); arms.forEach((m, i) => { const s1 = m.s, sw = Math.sin(me.ph + (s1 > 0 ? Math.PI : 0))*W; let u = [s1*.3,-1,.06], d = [s1*.08,-1,.32], curl = .35;
      if (pose === "walk") { u = [s1*.26,-1,sw*.75]; d = [s1*.05,-1,.55+sw*.6]; } else if (pose === "fly") { if (s1 > 0) { u = [.1,.25,1]; d = [0,.2,1]; curl = 1.2; } else { u = [-.3,-1,-.35]; d = [-.2,-1,-.3]; } }
      else if (pose === "talk") { const w = calm ? 0 : Math.sin(t*3.1+i*1.7), z = calm ? 0 : Math.sin(t*2.3+i); u = [s1*.42,-.9,.28+w*.06]; d = [s1*(.25+z*.25),.12+w*.25,.95]; curl = .15; }
      else if (pose === "wave" && s1 > 0) { u = [.95,-.12,.25]; d = [.2+(calm ? 0 : Math.sin(t*8.5)*.42),1,.18]; curl = .02; }
      else if (pose === "happy") { u = [s1*.75,.5,.2]; d = [s1*(.35+(calm ? 0 : Math.sin(t*9)*.12)),1,.1]; curl = .05; }
      else if (pose === "point" && s1 > 0) { v1.copy(s.to); chest.worldToLocal(v1).sub(m.a.position).normalize(); u = [v1.x, v1.y-.1, v1.z]; d = [v1.x, v1.y+.02, v1.z]; curl = 1.35; }
      const e = calm ? 1 : 1-Math.exp(-dt*(pose === "wave" || pose === "happy" ? 14 : 8)); for (let k=0;k<3;k++) { m.u[k] = mix(m.u[k], u[k], e); m.d[k] = mix(m.d[k], d[k], e); }
      qa.setFromUnitVectors(DOWN, v1.fromArray(m.u).normalize()); m.a.quaternion.copy(qa); qb.setFromUnitVectors(DOWN, v2.fromArray(m.d).normalize()); m.f.quaternion.copy(qa.invert().multiply(qb)); m.fingers.forEach((g, k) => { const c2 = pose === "point" && s1 > 0 && k === 1 ? 0 : curl; g.rotation.x = mix(g.rotation.x, -c2, e); }); });
    const look = pose === "point" && me.moodT > 1.4 ? .55 : 0, hy = look - me.face*.75*(me.u >= .8) + px*.9 + (me.u < .8 ? 0 : (calm ? 0 : Math.sin(t*.7)*.05)), hx = py*.35 + (me.talkT > 0 && !calm ? Math.sin(t*5.3)*.045 : 0) + me.fly*-.35, hz = (calm ? 0 : Math.sin(t*.9)*.03), e = calm ? 1 : 1-Math.exp(-dt*6); head2.x = mix(head2.x, hx, e); head2.y = mix(head2.y, hy, e); head2.z = mix(head2.z, hz, e); head.rotation.set(head2.x, head2.y, head2.z);
    if ((blink -= dt) < -.16) blink = 1.8+Math.random()*3; const open = calm || blink > 0 ? 1 : Math.abs(blink+.08)/.08; drawFace(pose === "happy" || pose === "wave" ? "happy" : "", open, px*.9 + (look ? .6 : 0), py*.8, me.talkT > 0 && !calm ? .5+.5*Math.sin(t*17)*Math.sin(t*6.1) : 0); bulb.scale.setScalar(1 + (me.talkT > 0 && !calm ? .25*Math.sin(t*12) : 0));
    foot.position.set(bot.position.x, .014, bot.position.z); foot.scale.setScalar(1+me.fly*.3); key.target.position.set(bot.position.x*1.12, .9, bot.position.z*1.12); v1.set(-Math.cos(me.a*rad), 0, -Math.sin(me.a*rad)); key.position.copy(key.target.position).addScaledVector(v1, 2.6); key.position.x *= .72; key.position.z *= .72; key.position.y = 6.3; };
  const frame = (ms, snap) => { const t = calm ? 3 : ms/1000, gone = Math.max(0, Math.min(.4, live === null ? .016 : (ms-live)/1000)), dt = Math.min(.05, gone); live = ms; bitFrame(Math.min(.12, gone), t);
    const g = goal(); for (const n in g) { if (snap || now[n] === undefined) { now[n] = g[n]; vel[n] = 0; } else spring(n, g[n], n === "a" ? .13 : .6, Math.min(.12, gone)); }
    const a = now.a, pr = 7.6, el = now.el*rad, d = now.d; p.copy(polar(a, pr, now.y)); cam.position.set(p.x - Math.sin(a*rad)*Math.cos(el)*d, Math.min(HIGH-.4, p.y + Math.sin(el)*d), p.z + Math.cos(a*rad)*Math.cos(el)*d); cam.lookAt(p); cam.setViewOffset(W0, H0, -now.side*W0, now.rise*H0, W0, H0);
    if (!calm) for (let s = gone; s > 1e-4; s -= .05) step(Math.min(.05, s)); simFrame(dt, t); minis.forEach(o => o.rotation.y = t*.35); puffs.forEach((o, i) => { o.position.y = o.userData.y + (calm ? 0 : Math.sin(t*1.3+i*2)*.05); }); crew.forEach((o, i) => { o.position.y = .84 + (calm ? 0 : Math.sin(t*2+i*1.4)*.06); o.rotation.y = -.25 + (calm ? 0 : Math.sin(t*.9+i*2)*.25); });
    for (let i=0;i<44;i++) { const on = i%4 === 0 || Math.sin(t*(3+i%5)+i*2.1) > (i%4 === 2 ? .7 : -.1); led.setColorAt(i, c1.set(on ? LED[i%4] : "#26222b")); } led.instanceColor.needsUpdate = true;
    gl.render(space, cam);
  };

  /* Bấm hiện vật để đi tới, bấm Bit để chào, kéo để nhìn quanh sảnh, lăn chuột để lại gần */
  const me3 = mesh(new T.CylinderGeometry(.45, .4, 1.7, 12), new T.MeshBasicMaterial({visible: false})); me3.position.y = .75; me3.userData.bit = 1; bot.add(me3);
  const ray = new T.Raycaster(), spot2 = new T.Vector2(), under3 = e => { spot2.set(e.clientX/W0*2-1, 1-e.clientY/H0*2); ray.setFromCamera(spot2, cam); if (spot === "lab" && scene === "exam") { const o = ray.intersectObjects(podBox.filter(o => o.visible), false)[0]; if (o) return {pod: o.object.userData.pod}; }
    const o = ray.intersectObjects([...hits, me3], false)[0]?.object.userData; return o && o.id !== spot ? o : null; };
  const cv = gl.domElement; cv.style.touchAction = "none"; const tip = $("#tip");
  cv.addEventListener("pointerdown", e => { grab = {x: e.clientX, y: e.clientY, X: e.clientX, Y: e.clientY}; dragged = false; try { cv.setPointerCapture(e.pointerId); } catch {} });
  cv.addEventListener("pointermove", e => { if (grab) { const dx = e.clientX-grab.x, dy = e.clientY-grab.y; if (Math.hypot(e.clientX-grab.X, e.clientY-grab.Y) > 6) dragged = true; if (dragged) { yaw -= dx*(phone1 ? .16 : .09); tilt = Math.max(-6, Math.min(24, tilt+dy*.08)); tip.hidden = true; } grab.x = e.clientX; grab.y = e.clientY; if (calm) redraw(); return; }
    if (e.pointerType === "mouse") { if (!calm) { px = Math.max(-.5, Math.min(.5, e.clientX/W0-.5-now.side)); py = e.clientY/H0-.4; } const o = under3(e); cv.style.cursor = o ? "pointer" : "grab"; tip.hidden = !o?.id; if (o?.id) { tip.textContent = title(o.id); tip.style.transform = `translate(${Math.min(W0-150, e.clientX+16)}px,${e.clientY+18}px)`; } } });
  cv.addEventListener("pointerleave", () => tip.hidden = true);
  cv.addEventListener("pointerup", e => { if (grab && !dragged) { const o = under3(e); tip.hidden = true; if (o) { if (o.bit) { me.jump = 1; speak(say3(...GUIDE[spot || "top"]), "happy"); } else if (o.pod !== undefined) killPod(o.pod); else location.hash = o.id; } } grab = null; }); cv.addEventListener("pointercancel", () => grab = null);
  cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(.7, Math.min(1.15, zoom*Math.exp(e.deltaY*.0009))); if (calm) redraw(); }, {passive: false});

  const redraw = () => body.classList.contains("list") || frame(performance.now(), true);
  const size = () => { const h = sky.clientHeight, w = sky.clientWidth; if (!w || (w === W0 && h === H0)) return; W0 = w; H0 = h; phone1 = matchMedia("(max-width:860px) and (orientation:portrait),(max-width:560px)").matches; gl.setSize(w, h, false); cam.fov = phone1 ? 50 : 40; cam.aspect = w/h; cam.updateProjectionMatrix(); redraw(); };
  depart(true); sky.append(cv); size(); new ResizeObserver(size).observe(sky);
  const api = {go: () => { yaw = ((yaw+180) % 360 + 360) % 360 - 180; now.a !== undefined && (now.a = near(now.a, me.a)); depart(); yaw = tilt = 0; zoom = 1; if (calm) redraw(); }, talk: (sec, mood) => { me.talkT = sec + (me.u < 1 ? me.T*(1-me.u) : 0); me.mood = mood || ""; me.moodT = mood ? (me.u < 1 ? me.T : 0) + 3.4 : 0; if (calm) redraw(); }};
  if (calm) { tick(() => !document.hidden && redraw()); return api; }
  let sum = 0, cnt = 0, prev = 0; // máy yếu: hạ độ nét từng nấc
  const loop = ms => { requestAnimationFrame(loop); if (body.classList.contains("list")) { step(Math.max(0, Math.min(.05, (ms-prev)/1000))); prev = live = ms; return; } const d = ms-prev; prev = ms;
    if (d > 0 && d < 200) { sum += d; if (++cnt === 40) { const slow = sum/cnt > 22; sum = cnt = 0; if (slow && ratio > .8) { ratio = Math.max(.8, ratio-.3); gl.setPixelRatio(ratio); gl.setSize(W0, H0, false); } else if (slow && key.castShadow && key.shadow.mapSize.x > 512) { key.shadow.mapSize.set(512, 512); key.shadow.map?.dispose(); key.shadow.map = null; } } }
    frame(ms); };
  requestAnimationFrame(loop); return api; };

const plain = err => { if (err) console.warn("3D:", err); $("#sky canvas")?.remove(); body.classList.remove("live", "wait"); $("#mode").hidden = $("#as-list").hidden = true; setMode(true); tick(); };
const start3d = () => { body.classList.remove("list"); body.classList.add("wait"); label3(); route(); guide(spot ? "point" : "wave"); const lib = document.createElement("script"); lib.src = new URL("three.min.js", here).href; lib.onerror = () => plain("three");
  lib.onload = async () => { try { try { await document.fonts.load("700 40px Geologica"); } catch {} world3 = await world(k => $("#load").style.transform = `scaleX(${k})`); body.classList.add("live"); body.classList.remove("wait"); guide(!spot || spot === "contact" ? "wave" : "point"); } catch (e) { plain(e); } }; document.head.append(lib); };
const gl0 = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
gl0 ? start3d() : plain();
}
