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
$("#lang").onclick = () => { lang = lang === "vi" ? "en" : "vi"; show(lang); try { localStorage.setItem("lang", lang); } catch {} };

$("#copy").onclick = async e => {
  const b = e.currentTarget, en = lang === "en";
  try { await navigator.clipboard.writeText("dclong2504@gmail.com"); b.textContent = en ? "Copied" : "Đã sao chép"; }
  catch { b.textContent = en ? "Select the address to copy" : "Hãy chọn địa chỉ để sao chép"; }
  setTimeout(() => b.textContent = b.dataset[lang], 2000);
};

// Tô đậm mục đang xem trên menu
const links = $$(".top nav a"), mark = () => {
  const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const now = end ? links.at(-1) : links.findLast(a => $(a.hash).getBoundingClientRect().top < innerHeight*.4) || links[0];
  links.forEach(a => a === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
};
addEventListener("scroll", mark, {passive: true}); addEventListener("resize", mark); mark();
}
