// Кладёт шрифты рядом с сайтом, чтобы телефон не ходил за ними к Google.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';

const FONTS = [
  ['Geologica', 'geologica', [600, 800]],
  ['Golos Text', 'golos-text', [400, 600, 700]],
];
const RANGE = {
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
const out = new URL('../public/fonts/', import.meta.url);
mkdirSync(out, { recursive: true });

let css = '';
for (const [family, id, weights] of FONTS)
  for (const weight of weights)
    for (const [subset, range] of Object.entries(RANGE)) {
      const file = `${id}-${subset}-${weight}-normal.woff2`;
      copyFileSync(new URL(`../node_modules/@fontsource/${id}/files/${file}`, import.meta.url), new URL(file, out));
      css += `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(${file}) format("woff2");unicode-range:${range}}\n`;
    }
writeFileSync(new URL('fonts.css', out), css);
console.log('fonts ready');
