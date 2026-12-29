# Ikony Úkolixu. Zdroj je tady, obrázky vzniknou spuštěním: python3 ikony/kresli.py
import cairosvg, io, sys
from PIL import Image
RED, INK = '#D23A20', '#17181C'
S = 'fill="none" stroke-linecap="round" stroke-linejoin="round"'
V = {  # pozadí a motiv v poli 108 x 108, důležité je uvnitř kruhu o poloměru 33
  'A': (INK, f'<path d="M37 47v13.500a17 17 0 0 0 34 0V47" {S} stroke="#fff" stroke-width="11"/><path d="M54 40l8.500-9.500" {S} stroke="#FF5A3C" stroke-width="11"/>'),
  'B': (RED, f'<path d="M66 33A24 24 0 1 0 78 54" {S} stroke="#fff" stroke-width="8"/><path d="M43.500 54l9 9L77 35" {S} stroke="#fff" stroke-width="8"/>'),
  'C': ('#FFFFFF', f'<circle cx="54" cy="54" r="25" fill="none" stroke="#E4E5EA" stroke-width="8"/><path d="M54 29a25 25 0 1 1-24.500 30" {S} stroke="{RED}" stroke-width="8"/><path d="M44 54.500l7.500 7.500L65 47" {S} stroke="{INK}" stroke-width="8"/>'),
  'D': ('#FFFFFF', f'<g transform="translate(54 54) scale(.15) translate(-256 -262)"><path d="M136 216v52a120 120 0 0 0 240 0v-52" {S} stroke="{INK}" stroke-width="56"/><path d="M256 392v40M200 436h112" {S} stroke="{INK}" stroke-width="40"/><g transform="rotate(24 256 268)"><rect x="206" y="66" width="100" height="216" rx="50" fill="{RED}"/><path d="M234 128h44M234 164h44" {S} stroke="#fff" stroke-width="13"/></g></g>'),
}
def png(k, size, bg=True, shape='square', zoom=1.0):
    b, m = V[k]; w = 108 / zoom; o = (108 - w) / 2; r = {'square': 0, 'round': w * .225, 'circle': w / 2}[shape]
    back = (f'<circle cx="54" cy="54" r="{w / 2}" fill="{b}"/>' if shape == 'circle' else f'<rect x="{o}" y="{o}" width="{w}" height="{w}" rx="{r}" fill="{b}"/>') if bg else ''
    return Image.open(io.BytesIO(cairosvg.svg2png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{o} {o} {w} {w}">{back}{m}</svg>'.encode(), output_width=size, output_height=size))).convert('RGBA')
def all_files(k):
    z = 1.4
    for n in (192, 512): png(k, n, shape='round', zoom=z).save(f'public/icon-{n}.png')
    png(k, 180, zoom=z).convert('RGB').save('public/icon-180.png'); png(k, 512, zoom=1.15).convert('RGB').save('public/icon-mask.png')
    big = png(k, 512, shape='round', zoom=z); big.save('electron/icon.png'); big.save('build/icon.ico', sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
    for d, q in (('m', 1), ('h', 1.5), ('xh', 2), ('xxh', 3), ('xxxh', 4)):
        r = f'android/app/src/main/res/mipmap-{d}dpi/ic_launcher'
        png(k, int(48 * q), shape='round', zoom=z).save(r + '.png'); png(k, int(48 * q), shape='circle', zoom=z).save(r + '_round.png'); png(k, int(108 * q), bg=False).save(r + '_foreground.png')
    open('android/app/src/main/res/values/ic_launcher_background.xml', 'w').write(f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{V[k][0]}</color>\n</resources>\n')
if __name__ == '__main__': all_files(sys.argv[1] if len(sys.argv) > 1 else 'D')
