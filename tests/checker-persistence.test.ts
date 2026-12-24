import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreParasite, scoreBacklink, type LiveScan } from '../src/lib/scoring';

const live = { ok: true, liveScore: 8, evidence: [{ id: 'content', title: 'Content depth', status: 'review', detail: 'Short page; manual context required.', points: 8 }, { id: 'network', title: 'Network overlap', status: 'info', detail: 'No overlap observed.', points: 0 }] } as LiveScan;
test('saved page evidence survives a metric-free edit without arbitrary extra risk', () => {
  assert.equal(scoreParasite({ category: 'website', live }).score, 8);
  assert.equal(scoreBacklink({ live, anchorType: 'unknown', placement: 'content', rel: 'dofollow' }).score, 8);
});
test('extra known metric evidence is explicit and bounded', () => {
  const result = scoreParasite({ category: 'website', live, dr: 60, monthlyTraffic: 0 });
  assert.equal(result.score, 16);
  assert(result.factors.some(f => f.key === 'metric-demand'));
});
test('network evidence is replaced rather than counted twice', () => {
  const result = scoreBacklink({ live, cluster: { sameIp: 3, sameTemplate: 0, sameCms: 0, sameRegistrar: 0, sharedDomainCount: 3 } });
  assert.equal(result.score, 14);
  assert.equal(result.factors.filter(f => f.key === 'network').length, 1);
});
