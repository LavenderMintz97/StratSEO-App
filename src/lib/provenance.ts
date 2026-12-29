export type MetricEvidence={source:'manual'|'ahrefs-api'|'ahrefs-import';observedAt:string;scope:string};
export type MetricProvenance=Record<string,MetricEvidence>;
export const METRIC_FIELDS=['dr','ur','referringDomains','monthlyTraffic'] as const;
export function mergeMetricProvenance(raw:unknown,patch:Record<string,unknown>,source:MetricEvidence['source'],scope:string,observedAt=new Date().toISOString(),previous?:Record<string,unknown>):MetricProvenance {
 const result:MetricProvenance=raw&&typeof raw==='object'&&!Array.isArray(raw)?{...raw as MetricProvenance}:{};
 for(const key of METRIC_FIELDS){if(!Object.prototype.hasOwnProperty.call(patch,key)||patch[key]===undefined)continue;if(previous && String(previous[key]??'')===String(patch[key]??''))continue;if(patch[key]===null||patch[key]==='')delete result[key];else result[key]={source,scope,observedAt};}
 return result;
}
