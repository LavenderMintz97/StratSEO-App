export type AssessmentFactor={key:string;label:string;impact:number;weight:number;points:number;detail:string;severity:'info'|'low'|'medium'|'high'};
export type Assessment={score:number;verdict:'unscored'|'clean'|'watch'|'risky'|'toxic';factors:AssessmentFactor[];recommendations:string[]};
/** Only a real page scan with explainable observations receives a review score. */
export function assessEvidence(raw:unknown):Assessment {
 const live=raw&&typeof raw==='object'?raw as {ok?:unknown;evidence?:unknown}:null;
 if(!live?.ok||!Array.isArray(live.evidence)||!live.evidence.length)return {score:0,verdict:'unscored',factors:[],recommendations:['Insufficient observed page evidence. Run a fresh page check and review the source manually.']};
 const factors:AssessmentFactor[]=[];
 for(const item of live.evidence){if(!item||typeof item!=='object')continue;const e=item as Record<string,unknown>;if(typeof e.id!=='string'||typeof e.title!=='string'||typeof e.detail!=='string'||!['pass','review','info'].includes(String(e.status)))continue;
  // Shared infrastructure is context, not a risk score. Other page indicators are uncalibrated review prompts.
  const points=e.id==='network'?0:Math.min(25,Math.max(0,Number(e.points)||0));
  factors.push({key:e.id,label:e.title,impact:points?100:0,weight:points,points,detail:e.id==='network'?'Shared hosting or infrastructure is context for investigation; it does not establish common ownership.':e.detail,severity:e.status==='review'?'medium':e.status==='pass'?'low':'info'});
 }
 if(!factors.length)return {score:0,verdict:'unscored',factors:[],recommendations:['No usable observed page evidence. Run a fresh page check.']};
 const score=Math.min(100,Math.round(factors.reduce((n,f)=>n+f.points,0)));
 const verdict=score<=24?'clean':score<=49?'watch':score<=74?'risky':'toxic';
 const recommendations=factors.filter(f=>f.severity==='medium').map(f=>f.detail);
 recommendations.push('These are uncalibrated page-level review indicators, not a probability or a disavow recommendation. Verify relevance, history and link context manually.');
 return {score,verdict,factors,recommendations};
}
