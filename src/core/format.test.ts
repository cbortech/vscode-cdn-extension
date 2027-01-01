import { describe, expect, it } from 'vitest';
import { formatCdn, tryFormatCdn, type FormatSettings } from './format';

const defaults: FormatSettings = {
  topLevel: 'item',
  indent: '  ',
  commas: 'comma',
  comments: 'preserve',
  encodingIndicators: 'auto',
  appPrefix: true,
  bstrEncoding: 'hex',
  preserveByteString: true,
  preserveRawString: true,
  preserveNumberFormat: true,
  preserveAppPrefix: true,
  preserveBlankLines: true,
  preserveConcatenation: true,
  splitCdn: true,
  splitNewline: true,
  inlineLeafContainers: true,
  // floatFormat is intentionally left unset: it's the safe default (see
  // FormatSettings.floatFormat) — an explicit 'decimal' here would
  // renormalize every float'…' literal, losing non-canonical bit patterns.
  modernConcat: false,
  modernStreamSyntax: false,
};

describe('formatCdn (item mode)', () => {
  it('pretty-prints nested structures', () => {
    // b is a leaf array (no nested containers) so it inlines by default;
    // the outer map contains a container value, so it stays multi-line.
    const out = formatCdn('{"a":1,"b":[1,2]}', defaults);
    expect(out).toBe('{\n  "a": 1,\n  "b": [1, 2]\n}\n');
  });

  it('is idempotent', () => {
    const once = formatCdn('{"a":1,"b":[1,2]}', defaults);
    expect(once).not.toBeNull();
    expect(formatCdn(once!, defaults)).toBe(once);
  });

  it('preserves comments', () => {
    const out = formatCdn('{ "a": 1 } # note', defaults);
    expect(out).toContain('# note');
  });

  it('preserves byte-string spelling', () => {
    const out = formatCdn("h'dead beef'", defaults);
    expect(out).toBe("h'dead beef'\n");
  });

  it('respects the comma setting', () => {
    const out = formatCdn('[1,2,3]', {
      ...defaults,
      commas: 'none',
      inlineLeafContainers: false,
    });
    expect(out).toBe('[\n  1\n  2\n  3\n]\n');
  });

  it('uses tabs when configured', () => {
    const out = formatCdn('[1]', {
      ...defaults,
      indent: '\t',
      inlineLeafContainers: false,
    });
    expect(out).toBe('[\n\t1\n]\n');
  });

  it('returns null for invalid input', () => {
    expect(formatCdn('{"a": }', defaults)).toBeNull();
    expect(formatCdn('"unterminated', defaults)).toBeNull();
  });

  it('returns null for empty input', () => {
    expect(formatCdn('', defaults)).toBeNull();
  });

  it('returns null when an item document contains trailing items', () => {
    expect(formatCdn('1 2', defaults)).toBeNull();
  });

  it('formats documents containing ellipsis', () => {
    const out = formatCdn('[1, ..., 3]', {
      ...defaults,
      inlineLeafContainers: false,
    });
    expect(out).toBe('[\n  1,\n  ...,\n  3\n]\n');
  });

  it('keeps leaf containers inline when inlineLeafContainers is on', () => {
    const out = formatCdn('{"a":1,"b":[1,2]}', {
      ...defaults,
      inlineLeafContainers: true,
    });
    expect(out).toBe('{\n  "a": 1,\n  "b": [1, 2]\n}\n');
  });

  it('produces single-line output for an empty indent', () => {
    expect(formatCdn('[1,\n2,\n3]', { ...defaults, indent: '' })).toBe(
      '[1,2,3]\n'
    );
  });

  it('refuses to format with an empty indent when comments would be lost', () => {
    // Single-line output strips comments; the round-trip check must reject
    // that rather than drop them, whatever the other settings.
    expect(formatCdn('[1] # note', { ...defaults, indent: '' })).toBeNull();
    expect(
      formatCdn('[1] # note', {
        ...defaults,
        indent: '',
        preserveByteString: false,
      })
    ).toBeNull();
    expect(
      formatCdn('[1] # note', { ...defaults, indent: '', comments: 'c-style' })
    ).toBeNull();
    // With comments explicitly stripped, single-line formatting proceeds.
    expect(
      formatCdn('[1] # note', { ...defaults, indent: '', comments: 'strip' })
    ).toBe('[1]\n');
  });
});

describe('formatCdn (extension literals and string options)', () => {
  it('formats extension literals with all extensions enabled by default', () => {
    expect(
      formatCdn("uuid'f81d4fae-7dec-11d0-a765-00a0c91e6bf6'", defaults)
    ).toBe("uuid'f81d4fae-7dec-11d0-a765-00a0c91e6bf6'\n");
    expect(formatCdn('SET<<[1, 2, 3]>>', defaults)).not.toBeNull();
    expect(formatCdn('MAP<<{1: 2}>>', defaults)).not.toBeNull();
    expect(formatCdn("b32'MZXW6==='", defaults)).not.toBeNull();
  });

  it('keeps + concatenation when preserveConcatenation is on', () => {
    // With indent set, the serializer lays out each part on its own line.
    expect(formatCdn('"a" + "b"', defaults)).toBe('"a" +\n  "b"\n');
  });

  it('joins + concatenation when preserveConcatenation is off', () => {
    expect(
      formatCdn('"a" + "b"', { ...defaults, preserveConcatenation: false })
    ).toBe('"ab"\n');
  });

  it('keeps raw string spelling when preserveRawString is on', () => {
    expect(formatCdn('`a "b" c`', defaults)).toBe('`a "b" c`\n');
  });

  it('converts raw strings to double quotes when preserveRawString is off', () => {
    expect(
      formatCdn('`a "b" c`', { ...defaults, preserveRawString: false })
    ).toBe('"a \\"b\\" c"\n');
  });

  it('keeps number literal spelling when preserveNumberFormat is on', () => {
    expect(formatCdn('0x1A', defaults)).toBe('0x1A\n');
  });

  it('normalizes number literals to decimal when preserveNumberFormat is off', () => {
    expect(
      formatCdn('0x1A', { ...defaults, preserveNumberFormat: false })
    ).toBe('26\n');
  });

  it('keeps app-sequence notation when preserveAppPrefix is on', () => {
    expect(formatCdn("DT<<'1969-07-21T02:56:16Z'>>", defaults)).toBe(
      "DT<<'1969-07-21T02:56:16Z'>>\n"
    );
  });

  it('normalizes app-sequence notation when preserveAppPrefix is off', () => {
    expect(
      formatCdn("DT<<'1969-07-21T02:56:16Z'>>", {
        ...defaults,
        preserveAppPrefix: false,
      })
    ).toBe("DT'1969-07-21T02:56:16Z'\n");
  });

  it('keeps a blank line between entries when preserveBlankLines is on', () => {
    expect(formatCdn('[\n\n1,\n2\n]', defaults)).toBe('[\n\n  1,\n  2\n]\n');
  });

  it('drops the blank line between entries when preserveBlankLines is off', () => {
    // With no blank line to preserve, this leaf container collapses to one
    // line under the default inlineLeafContainers setting.
    expect(
      formatCdn('[\n\n1,\n2\n]', { ...defaults, preserveBlankLines: false })
    ).toBe('[1, 2]\n');
  });

  it('splits strings at newlines when splitNewline is on', () => {
    const out = formatCdn('"line1\\nline2"', {
      ...defaults,
      preserveConcatenation: false,
      splitNewline: true,
    });
    expect(out).toBe('"line1\\n" +\n  "line2"\n');
  });

  it('emits float app-string notation when floatFormat is app-extension', () => {
    // preserveNumberFormat takes precedence over floatFormat for a literal
    // parsed from CDN text, so it must be off to see floatFormat applied.
    expect(
      formatCdn('1.5', {
        ...defaults,
        preserveNumberFormat: false,
        floatFormat: 'app-extension',
      })
    ).toBe("float'3e00'\n");
  });

  it('keeps a float app-string literal byte-for-byte by default (floatFormat unset)', () => {
    // A non-canonical NaN payload has no decimal spelling, so an unwanted
    // 'decimal' default here would silently collapse it to plain `NaN`.
    expect(formatCdn("float'7e01'", defaults)).toBe("float'7e01'\n");
  });

  it('refuses to format when floatFormat: decimal would lose a float app-string NaN payload', () => {
    // 'decimal' has no spelling for a specific NaN payload — every NaN
    // renders as plain `NaN` — so the round-trip guard must catch this and
    // return null (no edit) rather than silently applying a data-changing
    // rewrite.
    expect(
      formatCdn("float'7e01'", { ...defaults, floatFormat: 'decimal' })
    ).toBeNull();
  });

  it('renders preserved concatenation as t1<<…>> when modernConcat is on', () => {
    expect(formatCdn('"a" + "b"', { ...defaults, modernConcat: true })).toBe(
      't1<<"a", "b">>\n'
    );
  });

  it('renders indefinite-length strings as ilbs<<…>> when modernStreamSyntax is on', () => {
    expect(
      formatCdn("(_ h'0102', h'030405')", {
        ...defaults,
        modernStreamSyntax: true,
      })
    ).toBe("ilbs<<h'0102', h'030405'>>\n");
  });

  // @cbortech/cbor 0.27.2: an unresolved app-string (e.g. e'…' without a
  // CDDL schema) counts as a leaf, not as the [prefix, text] array it wraps.
  it('keeps unresolved single-word app-string literals inline', () => {
    expect(formatCdn("[e'alg',1]", defaults)).toBe("[e'alg', 1]\n");
  });
});

describe('tryFormatCdn (refusal reasons)', () => {
  it('gives no reason on success', () => {
    expect(tryFormatCdn('[1,2]', defaults)).toEqual({ formatted: '[1, 2]\n' });
  });

  it.each(['', ' \n', '# only a comment\n', '/* a */ // b'])(
    'gives no reason when there is nothing to format: %j',
    (text) => {
      for (const topLevel of ['item', 'sequence'] as const) {
        const result = tryFormatCdn(text, { ...defaults, topLevel });
        expect(result.formatted).toBeNull();
        expect(result.refusal).toBeUndefined();
      }
    }
  );

  it('points at the position of a syntax error', () => {
    for (const topLevel of ['item', 'sequence'] as const) {
      expect(tryFormatCdn('{\n  "a": }', { ...defaults, topLevel })).toEqual({
        formatted: null,
        refusal: 'not valid CDN at line 2, column 8',
      });
    }
  });

  it('reports comments that would be lost', () => {
    expect(tryFormatCdn('[1] # note', { ...defaults, indent: '' })).toEqual({
      formatted: null,
      refusal: 'comments would be lost',
    });
  });

  const notation = { preserveByteString: false, preserveAppPrefix: false };

  it.each<Partial<FormatSettings>>([
    { comments: 'preserve' },
    { comments: 'c-style' },
    { comments: 'cdn-style' },
    { comments: 'preserve', ...notation },
    { comments: 'c-style', ...notation },
  ])('never loses a comment silently with %o', (settings) => {
    const seq: FormatSettings = {
      ...defaults,
      topLevel: 'sequence',
      ...settings,
    };
    // Up to version 0.27.3, the library drops these comments (the last one
    // only with preserveAppPrefix off). Later versions keep them, so either
    // outcome is fine.
    for (const text of [
      '1,\x1e# note\n',
      '1, # note\n2',
      '1(1700000000 /* note */)',
    ]) {
      const { formatted, refusal } = tryFormatCdn(text, seq);
      if (formatted === null) expect(refusal).toBe('comments would be lost');
      else expect(formatted).toContain('note');
    }
    // Comments that the library keeps are no reason to refuse
    expect(formatCdn('[1, /* note */ 2]', seq)).toContain('note');
  });

  it('reports data that would change', () => {
    expect(
      tryFormatCdn("float'7e01'", { ...defaults, floatFormat: 'decimal' })
    ).toEqual({ formatted: null, refusal: 'the data would change' });
  });
});

describe('formatCdn (sequence mode)', () => {
  const seq: FormatSettings = { ...defaults, topLevel: 'sequence' };

  it('formats each item on its own line', () => {
    expect(
      formatCdn('1,  2,[3, 4]', { ...seq, inlineLeafContainers: false })
    ).toBe('1\n2\n[\n  3,\n  4\n]\n');
  });

  it('keeps orphan comments after the last item, once', () => {
    expect(formatCdn('1, 2 # same line\n# orphan\n\n/* x */', seq)).toBe(
      '1\n2 # same line\n# orphan\n/* x */\n'
    );
  });

  describe('with record separators (U+001E)', () => {
    it('keeps the comments after the last item', () => {
      expect(formatCdn('\x1e1\n# a\n\x1e# b\n\x1e/* c */', seq)).toBe(
        '1\n# a\n# b\n/* c */\n'
      );
    });

    it('keeps a record separator inside a comment', () => {
      expect(formatCdn('\x1e1\n\x1e# a\x1eb', seq)).toBe('1\n# a\x1eb\n');
    });

    it('refuses to format when comments would be lost', () => {
      expect(tryFormatCdn('\x1e1 # a', { ...seq, indent: '' })).toEqual({
        formatted: null,
        refusal: 'comments would be lost',
      });
    });

    it('gives no reason when there are only comments', () => {
      expect(tryFormatCdn('\x1e# a\n\x1e# b', seq)).toEqual({
        formatted: null,
        refusal: undefined,
      });
    });
  });

  it('returns null on a syntax error', () => {
    expect(formatCdn('1 [2,', seq)).toBeNull();
  });
});
