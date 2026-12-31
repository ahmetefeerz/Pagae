/* Efai 2.0 answer rendering (same rules as EfaiMarkdown.kt on the native screen): an answer is shown as a student reads it,
   never as raw markup. Markdown tables become a grid, "#" headings / "- " lists / "> " quotes / ``` code get their own look
   (code has a copy button), LaTeX becomes readable Unicode (x², (a)/(b), √x, α, ≤ ...), HTML the model wrote (<br>, <sub>,
   <b>) is turned into what it means and other tags dropped, entities decoded. Everything that reaches innerHTML is escaped. */
(function () {
  const L = window.Lumen = window.Lumen || {};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---- LaTeX → readable text -------------------------------------------------------------------------
  const SYM = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼', equiv: '≡',
    propto: '∝', infty: '∞', to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔',
    sum: 'Σ', prod: '∏', int: '∫', oint: '∮', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅',
    forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨', angle: '∠', perp: '⊥', parallel: '∥', degree: '°', circ: '°', ldots: '…', cdots: '⋯', dots: '…',
    hbar: 'ħ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', prime: '′', langle: '⟨', rangle: '⟩', lvert: '|', rvert: '|', mid: '|', quad: ' ', qquad: '  ' };
  const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵃᵇᶜᵈᵉᶠᵍʰʲᵏˡᵐᵒᵖʳˢᵗᵘᵛʷˣʸᶻ°', SUP_FROM = '0123456789+-=()niabcdefghjklmoprstuvwxyz°';
  const SUBS = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ', SUB_FROM = '0123456789+-=()aehijklmnoprstuvx';
  const script = (s, from, to, mark) => (s && [...s].every((c) => from.includes(c)) ? [...s].map((c) => [...to][from.indexOf(c)]).join('') : s.length === 1 ? mark + s : mark + '(' + s + ')');
  const SIMPLE = /^[\p{L}\p{N}.]+$|^[^\s+\-*/=]$/u, wrap = (x) => (SIMPLE.test(x) ? x : '(' + x + ')');
  const DROP = new Set(['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'limits', 'nolimits']);
  const STYLE = new Set(['text', 'mathrm', 'mathbf', 'mathit', 'textbf', 'textit', 'operatorname', 'mathcal', 'mathbb', 'boldsymbol', 'vec', 'hat', 'bar', 'overline', 'underline', 'mbox']);
  function tex(src) {
    let s = String(src).trim();
    const group = (at) => { if (s[at] !== '{') return null; let d = 0; for (let k = at; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) return [s.slice(at + 1, k), k + 1]; } return null; };
    const arg = (at) => { while (s[at] === ' ') at++; if (at >= s.length) return null; const g = group(at); if (g) return g;
      if (s[at] === '\\') { let e = at + 1; while (e < s.length && /[A-Za-z]/.test(s[e])) e++; if (e === at + 1 && e < s.length) e++; return [s.slice(at, e), e]; } return [s[at], at + 1]; };
    for (let pass = 0; pass < 8; pass++) {
      let b = '', k = 0, changed = false;
      while (k < s.length) {
        const c = s[k];
        if (c === '\\' && k + 1 < s.length) {
          let e = k + 1; while (e < s.length && /[A-Za-z]/.test(s[e])) e++;
          let name; if (e === k + 1) { name = s[k + 1]; e = k + 2; } else name = s.slice(k + 1, e);
          changed = true;
          if (name === 'frac' || name === 'dfrac' || name === 'tfrac') { const a = arg(e), bb = a && arg(a[1]); if (a && bb) { b += wrap(tex(a[0])) + '/' + wrap(tex(bb[0])); k = bb[1]; continue; } }
          if (name === 'sqrt') { let at = e, n = ''; if (s[at] === '[') { const cl = s.indexOf(']', at); if (cl > 0) { n = s.slice(at + 1, cl); at = cl + 1; } } const a = arg(at); if (a) { b += (n ? script(n, SUP_FROM, SUPS, '^') : '') + '√' + wrap(tex(a[0])); k = a[1]; continue; } }
          if (STYLE.has(name)) { const a = arg(e); if (a) { const inner = tex(a[0]); b += name === 'vec' ? inner + '⃗' : name === 'hat' ? inner + '̂' : (name === 'bar' || name === 'overline') ? inner + '̅' : inner; k = a[1]; continue; } }
          if (DROP.has(name)) { k = e; continue; }
          if (',;:! '.includes(name) && name.length === 1) { b += ' '; k = e; continue; }
          if ('{}%$#&_'.includes(name) && name.length === 1) { b += name; k = e; continue; }
          if (name === '\\') { b += '; '; k = e; continue; }
          b += SYM[name] != null ? SYM[name] : name; k = e; continue;
        }
        if ((c === '^' || c === '_') && k + 1 < s.length) {
          const a = arg(k + 1); if (!a) { b += c; k++; continue; }
          const inner = tex(a[0]); b += c === '^' ? script(inner, SUP_FROM, SUPS, '^') : script(inner, SUB_FROM, SUBS, '_'); k = a[1]; changed = true; continue;
        }
        b += c; k++;
      }
      s = b; if (!changed) break;
    }
    return s.replace(/[{}]/g, '').replace(/&/g, ' ').replace(/~/g, ' ').replace(/ {2,}/g, ' ').trim();
  }
  const INLINE_TEX = /\$\$(.+?)\$\$|(?<![\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\w)|\\\((.+?)\\\)|\\\[(.+?)\\\]/g;
  const texInline = (s) => s.replace(INLINE_TEX, (m, a, b, c, d) => { const body = a || b || c || d; return /^\d+([.,]\d+)?$/.test(body.trim()) ? m : tex(body); });

  // ---- HTML the model wrote ---------------------------------------------------------------------------
  function html(s) {
    return String(s).replace(/<br\s*\/?>/gi, '\n')
      .replace(/<sup>(.*?)<\/sup>/gi, (m, x) => tex('^{' + x + '}')).replace(/<sub>(.*?)<\/sub>/gi, (m, x) => tex('_{' + x + '}'))
      .replace(/<(b|strong)>(.*?)<\/\1>/gi, '**$2**').replace(/<(i|em)>(.*?)<\/\1>/gi, '*$2*').replace(/<code>(.*?)<\/code>/gi, '`$1`')
      .replace(/<li>/gi, '\n- ').replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n').replace(/<\/?[a-zA-Z][a-zA-Z0-9]*(\s[^<>]*)?\/?>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  }

  // ---- blocks -----------------------------------------------------------------------------------------
  const FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, BULLET = /^(\s*)([-*+•])\s+(.*)$/, ORDERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
  const QUOTE = /^\s*>\s?(.*)$/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/, DISPLAY_ONE = /^\s*(\$\$|\\\[)(.+?)(\$\$|\\\])\s*$/;
  const isRow = (s) => { const t = s.trim(); return (t.match(/\|/g) || []).length >= 2 || (t.startsWith('|') && t.length > 1); };
  const cells = (s) => { let t = s.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1); return t.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim()); };
  function blocks(text) {
    const lines = html(text).replace(/\r\n/g, '\n').split('\n'), out = []; let para = [];
    const flush = () => { const t = para.join('\n').trim(); if (t) out.push({ t: 'p', text: t }); para = []; };
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i], f = FENCE.exec(ln);
      if (f) { flush(); const body = []; i++; while (i < lines.length && lines[i].trim() !== f[1]) body.push(lines[i++]); out.push({ t: 'code', lang: f[2], text: body.join('\n') }); i++; continue; }
      if (!ln.trim()) { flush(); i++; continue; }
      const one = DISPLAY_ONE.exec(ln); if (one) { flush(); out.push({ t: 'math', text: tex(one[2]) }); i++; continue; }
      const tt = ln.trim();
      if (tt === '$$' || tt === '\\[') { flush(); const close = tt === '$$' ? '$$' : '\\]', body = []; i++; while (i < lines.length && lines[i].trim() !== close) body.push(lines[i++].trim()); out.push({ t: 'math', text: tex(body.join(' ')) }); i++; continue; }
      if (isRow(ln) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
        flush(); const head = cells(ln), rows = []; i += 2;
        while (i < lines.length && isRow(lines[i])) { const r = cells(lines[i++]); rows.push(r.length < head.length ? r.concat(Array(head.length - r.length).fill('')) : r.slice(0, head.length)); }
        out.push({ t: 'table', head, rows }); continue;
      }
      let m;
      if (RULE.test(ln) && !para.length) { out.push({ t: 'hr' }); i++; continue; }
      if ((m = HEAD.exec(ln))) { flush(); out.push({ t: 'h', level: m[1].length, text: m[2] }); i++; continue; }
      if ((m = BULLET.exec(ln))) { flush(); out.push({ t: 'li', marker: '•', depth: m[1].length >> 1, text: m[3] }); i++; continue; }
      if ((m = ORDERED.exec(ln))) { flush(); out.push({ t: 'li', marker: m[2] + '.', depth: m[1].length >> 1, text: m[3] }); i++; continue; }
      if ((m = QUOTE.exec(ln))) { flush(); out.push({ t: 'q', text: m[1] }); i++; continue; }
      para.push(tt); i++;
    }
    flush(); return out;
  }

  // ---- inline -----------------------------------------------------------------------------------------
  /** a line as safe HTML: `code` kept as typed, formulas as text, citations through cite(), then **bold** / *italic* */
  function inline(s, cite) {
    const codes = [];
    let t = String(s).replace(/`([^`]+)`/g, (m, c) => '\u0000' + (codes.push(c) - 1) + '\u0000');
    t = esc(texInline(t)); if (cite) t = cite(t);
    t = t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])/g, '<i>$1</i>').replace(/(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])/g, '<i>$1</i>');
    return t.replace(/\u0000(\d+)\u0000/g, (m, n) => '<code>' + esc(codes[+n]) + '</code>').replace(/\n/g, '<br>');
  }
  /** the answer as HTML; cite(escapedText) turns citations into buttons (chat.js passes its page rules) */
  const render = (text, cite) => parts(text, cite).join('');
  /** An answer that is still being written: every block is one element, and only those that have changed are put on the page again.
   *  The finished paragraphs stay what they are, so a long answer costs no more per word than a short one (5.2). */
  function into(box, text, cite) {
    const now = parts(text, cite), was = box._parts || []; let i = 0; while (i < now.length && i < was.length && now[i] === was[i]) i++;
    if (i === now.length && i === was.length) return; if (!was.length || box.children.length !== was.length) { i = 0; box.textContent = ''; }
    while (box.children.length > i) box.lastElementChild.remove(); if (i < now.length) box.insertAdjacentHTML('beforeend', now.slice(i).join('')); box._parts = now;
  }
  /** the text as a list of blocks, each the HTML of one element */
  function parts(text, cite) {
    return blocks(text).map((b) => {
      switch (b.t) {
        case 'h': return `<p class="md-h md-h${Math.min(b.level, 3)}" role="heading" aria-level="${Math.min(b.level + 2, 6)}">${inline(b.text, cite)}</p>`;
        case 'p': return '<p>' + inline(b.text, cite) + '</p>';
        case 'li': return `<p class="md-li" style="--d:${b.depth}"><span class="md-mk">${esc(b.marker)}</span><span>${inline(b.text, cite)}</span></p>`;
        case 'q': return '<blockquote class="md-q">' + inline(b.text, cite) + '</blockquote>';
        case 'math': return '<div class="md-math">' + esc(b.text) + '</div>';
        case 'hr': return '<hr class="md-hr">';
        case 'code': return `<div class="md-code"><div class="md-code-top"><span>${esc(b.lang || 'code')}</span><button class="md-copy" type="button">${esc(L.i18n ? L.i18n.t('Copy') : 'Copy')}</button></div><pre><code>${esc(b.text)}</code></pre></div>`;
        case 'table': return '<div class="md-table"><table><thead><tr>' + b.head.map((c) => '<th>' + inline(c, cite) + '</th>').join('') + '</tr></thead><tbody>' +
          b.rows.map((r) => '<tr>' + r.map((c) => '<td>' + inline(c, cite) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      }
      return '';
    }).filter(Boolean);
  }
  /** the answer as plain readable text (for copying): no markup left */
  function plain(text) {
    const ip = (s) => texInline(s).replace(/\*\*(.+?)\*\*/g, '$1').replace(/(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])/g, '$1').replace(/`([^`]+)`/g, '$1');
    return blocks(text).map((b) => b.t === 'table' ? [b.head].concat(b.rows).map((r) => r.map(ip).join(' · ')).join('\n') : b.t === 'li' ? '  '.repeat(b.depth) + b.marker + ' ' + ip(b.text)
      : b.t === 'q' ? '“' + ip(b.text) + '”' : b.t === 'code' || b.t === 'math' ? b.text : b.t === 'hr' ? '—' : ip(b.text)).join('\n\n');
  }
  L.efaimd = { render, into, plain, blocks, tex, texInline, html };
})();
