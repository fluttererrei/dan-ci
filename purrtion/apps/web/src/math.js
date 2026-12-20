import { h } from './dom.js';
import { getLocale } from './i18n.js';
/**
 * Renders trusted, app-built LaTeX to MathML through DOM APIs. User input is never interpolated into LaTeX;
 * only numbers formatted by texNumber() are. Falls back to the LaTeX source in <code> when Temml is unavailable or fails.
 */
export function tex(latex) {
    const temml = globalThis.temml;
    const host = h('div', { class: 'math math-display' });
    try {
        if (!temml)
            throw new Error('Temml is not loaded');
        temml.render(latex, host, { displayMode: true, throwOnError: true, annotate: true });
        if (!host.querySelector('math'))
            throw new Error('No MathML produced');
        return host;
    }
    catch {
        return h('code', { class: 'math-fallback' }, latex);
    }
}
/** A number as a LaTeX literal in the active locale: `4{,}0` in German, `4.0` in English. No digit grouping. */
export function texNumber(value, digits = 1) {
    const text = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits, useGrouping: false })
        .format(value);
    return text.replace('−', '-').replace(',', '{,}');
}
