{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

// Song ngữ: mỗi thẻ mang cả hai bản. Trang /en/ được build.py tạo sẵn bằng tiếng Anh cho công cụ tìm kiếm
const tr = $$("[data-en]");
tr.forEach(e => e.dataset.vi ??= e.textContent);
let lang = document.documentElement.lang;
try { if (lang === "vi" && localStorage.getItem("lang") === "en") lang = "en"; } catch {}
const show = l => {
  const en = l === "en";
  document.documentElement.lang = l;
  tr.forEach(e => e.textContent = e.dataset[l]);
  $("#cv").setAttribute("href", $("#cv").getAttribute("href").replace(/CV(-EN)?\.pdf/, en ? "CV-EN.pdf" : "CV.pdf"));
  $("#lang").textContent = en ? "VI" : "EN";
  $("#lang").setAttribute("aria-label", en ? "VI: Chuyển sang tiếng Việt" : "EN: Switch to English");
};
show(lang);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
$("#lang").onclick = () => {
  lang = lang === "vi" ? "en" : "vi";
  const swap = () => { show(lang); mark(); };
  document.startViewTransition && !calm.matches ? document.startViewTransition(swap) : swap();
  try { localStorage.setItem("lang", lang); } catch {}
};

$("#copy").onclick = async e => {
  const b = e.currentTarget, en = lang === "en";
  try { await navigator.clipboard.writeText("dclong2504@gmail.com"); b.textContent = en ? "Copied" : "Đã sao chép"; }
  catch { b.textContent = en ? "Select the address to copy" : "Hãy chọn địa chỉ để sao chép"; }
  setTimeout(() => b.textContent = b.dataset[lang], 2000);
};

// Vạch dưới menu trượt tới mục đang xem. Vị trí các mục chỉ đo lại khi bố cục đổi, nên lúc cuộn không phải tính bố cục
const links = $$(".top nav a"), bar = $("#mark");
let tops = [], end = 0, now, wait = 0;
const place = () => { bar.style.transform = `translateX(${now.offsetLeft}px) scaleX(${now.offsetWidth/100})`; };
const pick = () => {
  wait = 0;
  const y = scrollY, next = y >= end - 4 ? links.at(-1) : links[Math.max(0, tops.findLastIndex(t => t < y + innerHeight*.4))];
  if (next === now) return;
  now?.removeAttribute("aria-current"); now = next; now.setAttribute("aria-current", "true"); place();
};
function mark() {
  tops = links.map(a => $(a.hash).getBoundingClientRect().top + scrollY);
  end = document.documentElement.scrollHeight - innerHeight;
  pick(); place();
}
addEventListener("scroll", () => wait ||= requestAnimationFrame(pick), {passive: true});
new ResizeObserver(mark).observe(document.body);
document.fonts?.ready.then(mark); mark();
requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("on")));
}
