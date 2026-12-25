// فلاتر القراءة. css يطبق على الصفحة، و tint لون يضرب فوقها، و dark يعني أن الصور تبقى بألوانها
export const FILTERS = [
  ['normal', 'عادي', '', ''],
  ['cream', 'ورق كريمي', '', '#fbf0d6'],
  ['sepia', 'سيبيا', 'sepia(.55) contrast(.95)', '#f6e3bf'],
  ['old', 'كتاب عتيق', 'sepia(.75) contrast(.88)', '#e9cf9c', 0, 1],
  ['news', 'جريدة', 'grayscale(1) contrast(1.15)', '#dedcd4'],
  ['eye', 'حماية العين', 'contrast(.92)', '#ffdca8'],
  ['green', 'أخضر مريح', 'contrast(.92)', '#cfe8c9'],
  ['blue', 'أزرق هادئ', 'contrast(.92)', '#d3e4f5'],
  ['rose', 'وردي ناعم', 'contrast(.92)', '#f9dce0'],
  ['lavender', 'لافندر', 'contrast(.92)', '#e3dcf5'],
  ['mint', 'نعناعي', 'contrast(.92)', '#d2f0e6'],
  ['gray', 'رمادي', 'grayscale(1) contrast(.85)', '#d4d4d4'],
  ['vivid', 'ألوان زاهية', 'saturate(1.7) contrast(1.08)', ''],
  ['contrast', 'تباين عالي', 'grayscale(1) contrast(1.9)', ''],
  ['night', 'ليلي', 'invert(.88) hue-rotate(180deg)', '', 1],
  ['amoled', 'أسود كامل', 'invert(1) hue-rotate(180deg)', '#d8d8d8', 1],
  ['amber', 'كهرماني ليلي', 'grayscale(1) invert(1)', '#ffb547', 1],
  ['forest', 'غابة ليلية', 'grayscale(1) invert(.9)', '#a8d8a0', 1],
  ['ocean', 'منتصف الليل', 'grayscale(1) invert(.86)', '#9cc4f5', 1],
  ['red', 'أحمر ليلي', 'grayscale(1) invert(1)', '#ff6b5b', 1],
].map(([id, name, css, tint, dark, vig]) => ({ id, name, css, tint, dark: !!dark, vig: !!vig }));
export const filterOf = id => FILTERS.find(f => f.id === id) || FILTERS[0];

// مؤثرات الانتقال. p من 0 (الصفحة مستوية) إلى 1 (اختفت). s = ‎1 إذا الصفحة تخرج لليمين (عربي) و ‎-1 لليسار
const tf = (e, t, o = 1) => { e.style.transform = t; e.style.opacity = o; };
export const EFFECTS = [
  ['curl', 'كتاب', null],
  ['hard', 'غلاف صلب', (a, b, p, s) => { a.style.transformOrigin = s > 0 ? '100% 50%' : '0 50%'; a.style.transform = `perspective(1600px) rotateY(${s * p * 100}deg)`; a.style.opacity = p > .92 ? (1 - p) / .08 : 1; a.shade(p * .45); b.shade((1 - p) * .35); }],
  ['slide', 'انزلاق', (a, b, p, s, w) => { tf(a, `translateX(${s * p * w}px)`); tf(b, `translateX(${-s * (1 - p) * w}px)`); }],
  ['cover', 'سحب ورقة', (a, b, p, s, w) => { tf(a, `translateX(${s * p * w * 1.05}px) rotate(${s * p * 5}deg)`); b.shade((1 - p) * .3); }],
  ['push', 'عمق', (a, b, p, s, w) => { tf(a, `translateX(${s * p * w}px)`); tf(b, `scale(${.86 + .14 * p})`, .3 + .7 * p); }],
  ['cube', 'مكعب', (a, b, p, s, w) => { a.style.transformOrigin = s > 0 ? '0 50%' : '100% 50%'; b.style.transformOrigin = s > 0 ? '100% 50%' : '0 50%'; tf(a, `perspective(1400px) translateX(${s * p * w}px) rotateY(${s * p * 90}deg)`); tf(b, `perspective(1400px) translateX(${-s * (1 - p) * w}px) rotateY(${-s * (1 - p) * 90}deg)`); a.shade(p * .5); b.shade((1 - p) * .5); }],
  ['fade', 'تلاشي', (a, b, p) => tf(a, '', 1 - p)],
  ['zoom', 'تكبير', (a, b, p) => { tf(a, `scale(${1 + p * .5})`, 1 - p); tf(b, `scale(${.8 + .2 * p})`); }],
  ['rise', 'رفع للأعلى', (a, b, p, s, w, h) => { tf(a, `translateY(${-p * h * 1.03}px)`); b.shade((1 - p) * .3); }],
  ['circle', 'دائرة', (a, b, p, s, w, h) => { a.style.clipPath = `circle(${(1 - p) * Math.hypot(w, h) / 2}px at 50% 50%)`; }],
  ['wipe', 'ستارة', (a, b, p, s) => { a.style.clipPath = s > 0 ? `inset(0 0 0 ${p * 100}%)` : `inset(0 ${p * 100}% 0 0)`; }],
  ['blinds', 'شرائح', (a, b, p) => { const m = `repeating-linear-gradient(90deg,#000 0 ${(1 - p) * 12.5}%,transparent ${(1 - p) * 12.5}% 12.5%)`; a.style.webkitMaskImage = m; a.style.maskImage = m; }],
  ['none', 'بدون حركة', (a, b, p) => tf(a, '', p > 0 ? 0 : 1)],
].map(([id, name, fn]) => ({ id, name, fn }));
export const effectOf = id => EFFECTS.find(e => e.id === id) || EFFECTS[0];
