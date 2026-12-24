import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefusalMessages } from './refusals';

describe('RefusalMessages', () => {
  let visible: string[];
  let refusals: RefusalMessages;

  beforeEach(() => {
    vi.useFakeTimers();
    visible = [];
    refusals = new RefusalMessages((message) => {
      visible.push(message);
      return {
        dispose: () => {
          visible = visible.filter((m) => m !== message);
        },
      };
    }, 1000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a document's message when another one is formatted", () => {
    refusals.update('a', 'a refused');
    refusals.update('b', undefined);
    expect(visible).toEqual(['a refused']);
  });

  it('clears the message once the same document is formatted', () => {
    refusals.update('a', 'a refused');
    refusals.update('b', 'b refused');
    refusals.update('a', undefined);
    expect(visible).toEqual(['b refused']);
  });

  it('replaces the message and restarts its time on a repeated refusal', () => {
    refusals.update('a', 'first');
    vi.advanceTimersByTime(900);
    refusals.update('a', 'second');
    expect(visible).toEqual(['second']);
    vi.advanceTimersByTime(900);
    expect(visible).toEqual(['second']);
    vi.advanceTimersByTime(100);
    expect(visible).toEqual([]);
  });

  it('takes down every message on dispose', () => {
    refusals.update('a', 'a refused');
    refusals.update('b', 'b refused');
    refusals.dispose();
    expect(visible).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
