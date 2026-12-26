"""Tạo en/index.html từ index.html để công cụ tìm kiếm thấy bản tiếng Anh. Chạy lại sau mỗi lần sửa index.html: python3 build.py"""
import html, pathlib, re

SITE = "https://stop1love1.github.io/"
TITLE = "Do Cao Long – Full-stack Developer | Forward Deployed Engineer"
DESC = "Do Cao Long, Full-stack Developer | Forward Deployed Engineer in Hanoi. Nearly 5 years building web applications with Node.js, NestJS, React and Next.js, from requirements analysis to production operations."
ALT = "Do Cao Long, full-stack developer in Hanoi"

root = pathlib.Path(__file__).parent
s = (root / "index.html").read_text(encoding="utf-8")

# Đổi chữ hiển thị sang tiếng Anh, giữ tiếng Việt trong data-vi cho nút đổi ngôn ngữ
s, n = re.subn(r'<(\w+)([^<>]*?) data-en="([^"]*)"([^<>]*)>([^<]*)</\1>',
               lambda m: f'<{m[1]}{m[2]} data-en="{m[3]}" data-vi="{html.escape(html.unescape(m[5]))}"{m[4]}>{m[3]}</{m[1]}>', s)
assert n == s.count("data-en="), "có thẻ data-en chưa được dịch"

def meta(key, value):
    global s
    s, k = re.subn(rf'(<meta (?:name|property)="{re.escape(key)}" content=")[^"]*', lambda m: m[1] + value, s)
    assert k == 1, key

s = s.replace('<html lang="vi">', '<html lang="en">')
s = s.replace('aria-label="EN: Switch to English">EN<', 'aria-label="VI: Chuyển sang tiếng Việt">VI<')
s = re.sub(r"<title>.*?</title>", f"<title>{TITLE}</title>", s)
s = s.replace(f'rel="canonical" href="{SITE}"', f'rel="canonical" href="{SITE}en/"')
for k, v in {"description": DESC, "og:description": DESC, "og:title": TITLE, "og:locale": "en_US",
             "og:url": SITE + "en/", "og:image:alt": ALT, "author": "Do Cao Long"}.items():
    meta(k, v)
s = s.replace('Do-Cao-Long-CV.pdf', 'Do-Cao-Long-CV-EN.pdf')
s = re.sub(r'(href|src)="(?=(?:fonts/)?[\w-]+\.(?:css|js|svg|ico|png|webp|webmanifest|pdf|woff2)")', r'\1="../', s)

(root / "en").mkdir(exist_ok=True)
(root / "en/index.html").write_text(s, encoding="utf-8")
print("en/index.html:", n, "đoạn")
