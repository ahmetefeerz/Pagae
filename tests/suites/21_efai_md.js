/* Pagae 2.0: Efai answers are shown as a student reads them. A model that answers with a Markdown table, headings, a list, code,
 * LaTeX and HTML tags must not leave a raw "|", "<br>", "#" or "\frac" on the screen (the 1.8 complaint about "|" and "<>"). */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf';
const ANSWER = '## Özet\nKuantum *dolanıklık* **önemlidir** [p.1].<br>Yeni satır.\n\n| Kavram | Anlam |\n|---|---|\n| Süperpozisyon | iki durum aynı anda |\n| Ölçüm | $\\psi$ çöker |\n\n- birinci\n- ikinci\n\n$$E = mc^2$$\n\nOran $\\frac{a+b}{2}$ ve H<sub>2</sub>O, a &lt; b.\n\n```python\nprint("x | y")\n```';
function stub(log) {
  return async (route) => {
    const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    log.push(1); const body = JSON.parse(r.postData() || '{}');
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: ANSWER } }] })}\n\ndata: [DONE]\n\n` });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: ANSWER } }] }) });
  };
}

test('Efai 2.0: a Markdown / LaTeX / HTML answer is rendered, no raw markup left', async ({ boot }) => {
  const log = []; const { ctx, p, errors, open } = await boot({ ai: stub(log) }); await open(PDF);
  await p.evaluate(() => document.querySelector('#v-top .js-efai').click()); await p.waitForTimeout(400);
  await p.click('#ch-quick button[data-a="summary"]'); await p.waitForTimeout(300);
  if (await p.isVisible('#aic-sheet')) await p.click('#aic-yes');
  await p.waitForFunction(() => document.querySelector('#ch-msgs .md table'), null, { timeout: 8000 });
  const r = await p.evaluate(() => { const m = [...document.querySelectorAll('#ch-msgs .msg.bot')].pop(), md = m.querySelector('.md');
    return { text: md.innerText, th: [...md.querySelectorAll('th')].map((x) => x.textContent), tds: md.querySelectorAll('td').length, h: (md.querySelector('.md-h') || {}).textContent,
      li: md.querySelectorAll('.md-li').length, math: (md.querySelector('.md-math') || {}).textContent, code: (md.querySelector('.md-code code') || {}).textContent,
      copy: !!md.querySelector('.md-copy'), cite: md.querySelectorAll('.cite').length, i: (md.querySelector('i') || {}).textContent, b: (md.querySelector('b') || {}).textContent }; });
  assert(r.th.join() === 'Kavram,Anlam' && r.tds === 4, 'table grid ' + JSON.stringify(r));
  assert(r.h === 'Özet' && r.li === 2 && r.i === 'dolanıklık' && r.b === 'önemlidir', 'heading/list/italic/bold ' + JSON.stringify(r));
  assert(r.math === 'E = mc²', 'display formula ' + r.math);
  assert(r.code === 'print("x | y")' && r.copy, 'code kept as typed, with copy');
  assert(r.cite === 1, 'citation is a page button');
  const outside = r.text.replace(r.code, '');   // the code block may hold "|" itself
  assert(!/[|#]|<br|<sub|&lt;|\\frac|\\psi|\$\$/.test(outside), 'no raw markup: ' + outside);
  assert(/ψ çöker/.test(r.text) && /\(a\+b\)\/2/.test(r.text) && /H₂O/.test(r.text) && /a < b/.test(r.text), 'formulas readable: ' + r.text);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Efai 2.0: model HTML cannot inject markup; plain() copies readable text', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  const r = await p.evaluate(() => { const h = Lumen.efaimd.render('Merhaba <img src=x onerror="window.__x=1"> <script>window.__y=1</script> **ok**');
    const d = document.createElement('div'); d.innerHTML = h; document.body.appendChild(d);
    return { img: d.querySelectorAll('img,script').length, text: d.textContent, plain: Lumen.efaimd.plain('| A | B |\n|---|---|\n| $x^2$ | **y** |') }; });
  await p.waitForTimeout(100);
  assert(r.img === 0 && !(await p.evaluate(() => window.__x || window.__y)), 'no element injected');
  assert(r.plain === 'A · B\nx² · y', 'plain copy: ' + JSON.stringify(r.plain));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
