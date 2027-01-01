import {
  tokenizeLenient,
  type TokenizeLenientResult,
} from '@cbortech/cbor/cdn';
import type { TopLevelMode } from './diagnostics';

/**
 * Tokenize CDN text the way the parser for `mode` reads it. In a sequence,
 * record separators (U+001E, RFC 7464) are blank space to `CBOR.fromCDNSeq`,
 * but `tokenizeLenient` stops at the first one, hiding all that follows.
 *
 * Offsets are those of `text`, but take the source from `text` itself: record
 * separators are spaces in the text of the tokens and comments.
 */
export function scanCdn(
  text: string,
  mode: TopLevelMode
): TokenizeLenientResult {
  return tokenizeLenient(
    mode === 'sequence' ? text.replaceAll('\x1e', ' ') : text
  );
}
