// Builds index.html for the thinking pysanky preview: node build.mjs (needs esbuild on the path given by ESBUILD).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const esbuild = createRequire(import.meta.url)(process.env.ESBUILD ?? 'esbuild');
const here = new URL('.', import.meta.url).pathname;
const out = await esbuild.build({ entryPoints: [`${here}main.ts`], bundle: true, write: false, format: 'iife', target: 'es2020', charset: 'utf8' });
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
writeFileSync(`${here}index.html`, readFileSync(`${here}page.html`, 'utf8').replace('/*BUNDLE*/', () => js));
console.log('index.html', js.length, 'bytes of script');
