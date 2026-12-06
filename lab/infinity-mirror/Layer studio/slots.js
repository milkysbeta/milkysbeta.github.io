import {plates} from './catalog.js';
export const channels=Object.fromEntries(plates.map(([key,group,,,z,stage])=>[key,[group,z,stage]]));
export const signal='infinity-mirror-slot-update';
const db=new Promise((ok,fail)=>{const r=indexedDB.open('mirror-applied-art',1);r.onupgradeneeded=()=>r.result.createObjectStore('slots',{keyPath:'slot'});r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
export async function slots(action,mode='readonly'){const con=await db;return new Promise((ok,fail)=>{const tx=con.transaction('slots',mode),r=action(tx.objectStore('slots'));tx.oncomplete=()=>ok(r.result);tx.onerror=tx.onabort=()=>fail(tx.error)})}
