import localFont from 'next/font/local';
// 21 Oct 2026: fonts are kept IN the repo (app/fonts/*.woff2, from Google Fonts, SIL Open Font Licence).
// next/font/google downloaded them at every build and GitHub builds started failing inside Google's font
// loader ("Cannot read properties of null (reading '1')"), so the build no longer depends on Google at all.
// Same families, weights and CSS variables as before.
const AnekTamil = localFont({
  src: [
    { path: './fonts/anek-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/anek-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/anek-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/anek-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap', variable: '--font-anek', adjustFontFallback: 'Arial',
});
const Inter = localFont({
  src: [
    { path: './fonts/inter-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/inter-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/inter-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap', variable: '--font-inter', adjustFontFallback: 'Arial',
});
export { Inter as inter, AnekTamil as anek };
