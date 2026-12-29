import test from 'node:test';
import assert from 'node:assert/strict';
import { assessEvidence } from '../src/lib/assessment';
import { mergeMetricProvenance } from '../src/lib/provenance';
import { compareObservation } from '../src/lib/monitoring';
import type { CheckerResult } from '../src/lib/checker-types';

test('unavailable or failed page checks cannot produce a score',()=>{for(const x of [null,{}, {ok:false,evidence:[{id:'a',title:'a',detail:'x',status:'review',points:100}]}])assert.equal(assessEvidence(x).verdict,'unscored');});
test('shared network context carries no risk points',()=>{const r=assessEvidence({ok:true,evidence:[{id:'network',title:'Shared hosting',detail:'shared',status:'review',points:25}]});assert.equal(r.score,0);assert.match(r.factors[0].detail,/does not establish common ownership/);});
test('metric provenance preserves unchanged values and clears removed metrics',()=>{const prev={dr:{source:'ahrefs-api' as const,observedAt:'2026-01-01',scope:'domain'}};assert.deepEqual(mergeMetricProvenance(prev,{dr:20},'manual','domain','2026-02-01',{dr:20}),prev);assert.deepEqual(mergeMetricProvenance(prev,{dr:null},'manual','domain'),{});assert.equal(mergeMetricProvenance(prev,{dr:30},'manual','domain','2026-02-01',{dr:20}).dr.source,'manual');});
test('a missing link is reported as not observed, not proven removed',()=>{const result={checkedAt:'2026-01-01',backlink:{found:false,matches:[]},links:[]} as unknown as CheckerResult;const previous={checkedAt:'2025-01-01',found:true,rels:[],anchors:['example'],candidateDestinations:[]};const m=compareObservation(result,previous,'example');assert.match(m.changes[0],/not found in this static HTML check/);});
