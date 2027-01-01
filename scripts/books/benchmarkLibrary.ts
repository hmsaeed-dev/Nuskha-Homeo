import assert from 'node:assert/strict';
import { localDirectory } from './localDirectory';
import { toSearchText } from '../../src/utils/bookSearch';
import { searchMedicineText, searchSymptoms, getMedicineProfile } from '../../src/services/medicine.service';

// Standalone process only. Supply warm caches without opening a clinic connection.
const {profiles,kent} = localDirectory();
const sections = new Map(profiles.map(p => [p.code,
  [{title:'Introduction',text:p.introduction},...p.sections]
    .map(({title,text})=>({title,body:text,searchText:toSearchText(text)}))]));
const paths:string[] = [];
const searchTexts = new Map<number,string>();
const byId = new Map();
kent.rubrics.forEach(({chapter,parent,text},id)=>{
  const path = (parent === null ? chapter : paths[parent])+' > '+text;
  paths.push(path);
  byId.set(id,{id,chapter,parentId:parent,path});
  searchTexts.set(id,toSearchText(path));
});
Object.assign(globalThis,{
  __nuskhaKent:Promise.resolve({byId,searchTexts}),
  __nuskhaBoericke:Promise.resolve(sections),
  __nuskhaBoerickeReady:sections
});

async function measure(label:string,run:()=>Promise<number>) {
  const hits = await run();
  assert(hits>0,label);
  const times = [];
  for(let i=0;i<7;i++) {
    const start = performance.now();
    await run();
    times.push(performance.now()-start);
  }
  console.log(label,hits,'hits, median ms',times.sort((a,b)=>a-b)[3].toFixed(3));
}
async function benchmark() {
  for(const query of ['headache','cough','fever']) {
    await measure('Kent '+query,async()=> (await searchSymptoms(query)).symptoms.length);
    await measure('Boericke '+query,async()=> (await searchMedicineText(query)).length);
  }
  await measure('Profile arn',async()=> (await getMedicineProfile('arn')).sections.length);
}
void benchmark();
