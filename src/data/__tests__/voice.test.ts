import { describe, expect, it } from 'vitest';
import { clientVoice } from '../../lib/format';
import { plainReason } from '../../lib/export';
import { CATALOG } from '../catalog';
import { ISSUES } from '../issues';
import { generateProduction } from '../generate';

// Support tickets are written by the client to Leegality, so no "you/your" may survive.
describe('support ticket voice', () => {
  const texts = [
    ...ISSUES.map((i) => i.whatHappened),
    ...Object.values(CATALOG).map((c) => c.explanation),
    ...generateProduction().rows.filter((r) => !r.issueId).slice(0, 200).map(plainReason),
  ];
  it.each(texts.map((t) => [t.slice(0, 50), t]))('%s', (_, t) => {
    const out = clientVoice(t);
    expect(out).not.toMatch(/\byou(r)?\b/i);
    expect(out).not.toMatch(/\bwe tried\b/);
  });
  it('ISS-1 reads as the client', () => {
    const out = clientVoice(ISSUES.find((i) => i.id === 'ISS-1')!.whatHappened);
    expect(out).toContain('rejected by our server');
    expect(out).toContain('our loan system');
  });
});
