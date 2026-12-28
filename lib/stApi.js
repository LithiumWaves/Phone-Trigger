import { getContext } from './settings.js';

/**
 * SillyTavern's generateRaw / generateQuietPrompt changed from positional arguments to a
 * single options object. Calling the new API with positional arguments silently drops the
 * prompt (the model then writes something unrelated), so pick ONE form by the function's
 * declared arity: the object form declares no parameters (`({ ... } = {})`), the old
 * positional form declares at least one.
 * @param {Function} fn
 * @param {object} objArgs
 * @param {unknown[]} positionalArgs
 */
export function callSt(fn, objArgs, positionalArgs) {
    return fn.length === 0 ? fn(objArgs) : fn(...positionalArgs);
}

/**
 * Raw generation (no chat context) with the main API.
 * @param {string} prompt
 * @param {{ responseLength?: number }} [opts] responseLength = allow a longer answer than the
 *   chat's response length (in tokens)
 * @returns {Promise<string>} '' when unavailable or empty
 */
export async function stGenerateRaw(prompt, opts = {}) {
    const ctx = getContext();
    if (typeof ctx.generateRaw !== 'function') {
        throw new Error('Main API generateRaw unavailable');
    }
    const text = String(prompt || '');
    const len = Number(opts.responseLength) > 0 ? Math.floor(Number(opts.responseLength)) : 0;
    const result = len
        ? await callSt(ctx.generateRaw, { prompt: text, quietToLoud: false, responseLength: len }, [text, null, false, false, null, len])
        : await callSt(ctx.generateRaw, { prompt: text, quietToLoud: false }, [text]);
    return String(result ?? '');
}

/**
 * Quiet generation through the full chat pipeline (preset, lorebooks, card, history),
 * with `prompt` as the final instruction.
 * @param {string} prompt
 * @param {{ forceChId?: number | null }} [opts]
 * @returns {Promise<string>} '' when unavailable or empty
 */
export async function stGenerateQuiet(prompt, opts = {}) {
    const ctx = getContext();
    if (typeof ctx.generateQuietPrompt !== 'function') {
        return '';
    }
    const text = String(prompt || '');
    const forceChId = opts.forceChId ?? null;
    const result = await callSt(
        ctx.generateQuietPrompt,
        { quietPrompt: text, quietToLoud: false, forceChId },
        // Legacy: (quietPrompt, quietToLoud, skipWIAN, …) — later slots changed meaning between
        // versions, so only the first three are passed.
        [text, false, false],
    );
    return String(result ?? '');
}
