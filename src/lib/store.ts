import { useState } from 'react';
import { queueSave } from './session.ts';
function matchesShape(value:unknown, template:unknown):boolean {
 if(template===null)return value===null;
 if(Array.isArray(template))return Array.isArray(value)&&(template.length===0||value.every(item=>matchesShape(item,template[0])));
 if(typeof template==='object')return typeof value==='object'&&value!==null&&!Array.isArray(value)&&Object.entries(template).every(([key,example])=>matchesShape((value as Record<string,unknown>)[key],example));
 return typeof value===typeof template&&(typeof value!=='number'||Number.isFinite(value));
}
/**
 * Local state with a schema guard. `migrate` gets the parsed stored value and returns a repaired
 * value (e.g. an older record shape upgraded in place), or undefined when it cannot repair it.
 * Only when both migration and shape-matching fail does the fallback replace the stored data.
 */
/**
 * Migration for record collections (documents, transfers, leave, candidates, audit).
 * Keeps every stored object row and fills any field added since the row was saved from the
 * seed example, so a new field never discards the user's existing records. Non-object rows
 * are dropped. Returns undefined when the stored value is not an array of objects at all.
 */
export function recordMigration<T extends Record<string, unknown>>(example: T[]) {
  const sample = example[0];
  return (raw: unknown): T[] | undefined => {
    if (!Array.isArray(raw)) return undefined;
    const rows = raw.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null && !Array.isArray(r));
    if (rows.length === 0 && raw.length > 0) return undefined;
    if (!sample) return rows as T[];
    return rows.map(row => ({ ...sample, ...row }) as T);
  };
}
export function useStoredState<T>(key:string, fallback:T, migrate?:(raw:unknown)=>T|undefined) {
 const [value,setValue] = useState<T>(()=>{try {const raw=localStorage.getItem(key);if(!raw)return fallback;const parsed:unknown=JSON.parse(raw);const migrated=migrate?.(parsed);if(migrated!==undefined)return migrated;return matchesShape(parsed,fallback)?parsed as T:fallback;}catch{return fallback;}});
 const update = (next:T|((prev:T)=>T)) => setValue(prev=>{const result=typeof next==='function'?(next as (prev:T)=>T)(prev):next;try{localStorage.setItem(key,JSON.stringify(result));}catch{console.warn('Local persistence is unavailable in this browser.');}queueSave(key,result);return result;});
 return [value,update] as const;
}
