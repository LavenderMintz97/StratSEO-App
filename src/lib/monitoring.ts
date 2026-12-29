import type { CheckerResult } from './checker-types';
export type Observation={checkedAt:string;found:boolean;rels:string[];anchors:string[];candidateDestinations:string[]};
export type Monitoring={last:Observation;previous:Observation|null;changes:string[]};
export function compareObservation(result:CheckerResult,previous:Observation|null,previousAnchor:string):Monitoring {
 const matches=result.backlink?.matches??[];
 const norm=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
 const clean=(arr:string[])=>[...new Set(arr.filter(Boolean))].sort();
 const candidates=previousAnchor?result.links.filter(l=>l.external&&!l.matchesTarget&&norm(l.anchor)===norm(previousAnchor)).map(l=>l.href).slice(0,10):[];
 const last:Observation={checkedAt:result.checkedAt,found:Boolean(result.backlink?.found),rels:clean(matches.map(x=>norm(x.rel))),anchors:clean(matches.map(x=>x.anchor.trim())),candidateDestinations:clean(candidates)};
 const changes:string[]=[];
 if(previous){if(previous.found&&!last.found)changes.push('The previously observed target link was not found in this static HTML check.');if(!previous.found&&last.found)changes.push('The target link is now observed in static HTML.');if(previous.found&&last.found&&JSON.stringify(previous.rels)!==JSON.stringify(last.rels))changes.push('The observed rel attributes changed.');if(previous.found&&last.found&&JSON.stringify(previous.anchors)!==JSON.stringify(last.anchors))changes.push('The observed anchor text changed.');}
 if(!last.found&&last.candidateDestinations.length)changes.push('A link with matching anchor text points elsewhere; inspect candidates manually.');
 return {last,previous,changes};
}
