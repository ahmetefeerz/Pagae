#!/usr/bin/env node
/* Writes the book shaders the web engine really runs (shaders.js plus the patches other modules apply at load time) as GLSL
 * files for the Kotlin renderer: android/app/src/main/res/raw/sh_<name>.glsl. The web sources stay the single source of truth.
 * WebGL2 shaders are GLSL ES 3.00, the same language OpenGL ES 3.0 on Android compiles.   Run: node tools/export_shaders.js */
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const noop = () => {}, chain = new Proxy(function () {}, { get: () => chain, apply: () => chain, construct: () => chain });
global.window = { Lumen: { Reader: function () {}, Engine: function () {}, i18n: { t: (a) => a }, PROFILES: { high: {} }, app: {} }, addEventListener: noop, devicePixelRatio: 1 };
global.document = { addEventListener: noop, createElement: () => chain, getElementById: () => null, documentElement: { style: {} }, readyState: 'loading' };
global.localStorage = { getItem: () => null, setItem: noop }; global.screen = { width: 1, height: 1 };
const load = (f) => { try { require(path.join(root, 'web/js', f)); } catch (e) { if (e instanceof SyntaxError) throw e; /* otherwise only the shader patches at the top of these files matter here */ } };
load('shaders.js'); load('shaders_ext.js'); load('bookcover.js'); load('gfx.js');
const S = global.window.LUMEN_SHADERS, out = path.join(root, 'android/app/src/main/res/raw'); fs.mkdirSync(out, { recursive: true });
const want = ['flat_v', 'flat_f', 'decor_v', 'decor_f', 'stack_v', 'stack_f', 'curl_low_v', 'curl_low_f', 'curl_normal_v', 'curl_normal_f', 'curl_high_v', 'curl_high_f'];
for (const k of want) { if (!S[k]) throw new Error('missing shader ' + k); fs.writeFileSync(path.join(out, 'sh_' + k + '.glsl'), S[k].replace(/^\s+#version/, '#version')); }
// the cover shader lives inside bookcover.js as two template strings
{ const src = fs.readFileSync(path.join(root, 'web/js/bookcover.js'), 'utf8'), grab = (n) => { const m = new RegExp('const ' + n + ' = `([\\s\\S]*?)`;').exec(src); if (!m) throw new Error('cover shader ' + n + ' not found'); return m[1]; };
  fs.writeFileSync(path.join(out, 'sh_cover_v.glsl'), grab('VS')); fs.writeFileSync(path.join(out, 'sh_cover_f.glsl'), grab('FS')); }
if (!S.flat_f.includes('u_tla') || !S.decor_f.includes('u_tla') || !S.curl_high_f.includes('u_tla')) throw new Error('the lamp patch (gfx.js) did not apply - does gfx.js still load?');
console.log('wrote', want.length, 'shaders; patches present (board shift, stack tint, movable key light):', S.decor_f.includes('u_shift'), S.stack_f.includes('u_tint'), S.flat_f.includes('u_key'));
process.exit(0);
