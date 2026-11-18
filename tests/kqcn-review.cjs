const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('fs');
function sample(){
 const headers=['Ngày','Trại','Lứa','Tuổi ngày','Nhóm STD','Đầu con lứa','Chết ngày','Loại ngày','Hao hụt ngày','STD hao hụt ngày','Bán (con)','Gà còn lại','Hao hụt thực tế lũy kế (%)','STD hao hụt lũy kế (%)'];
 const raw=[headers],catalog=[['Trại','Lứa']],std=[['Khóa','Nhóm','Tuổi','Hao hụt STD','Cám','BW','FCR','BPI']];
 const date=(day)=>new Date(Date.UTC(2026,9,day)).toISOString().slice(0,10);
 const row=(day,farm,lot,age,loss,standard,n=.032,m=1.5)=>[day,farm,lot,age,'Mix',22000,loss,0,loss,standard,0,21600,m,n,'','','',2500,2600,115,120,30000,31000,1400,1450,1550,1616,null,null,null,null,null,null,null,null,0];
 for(let i=1;i<=8;i++){const farm='TNC'+i;raw.push(row(date(i),farm,'Lứa 1',1,0,31,.0014,0),row(date(i+27),farm,'Lứa 1',28,i===8?33:14,20));catalog.push([farm,'Lứa 1','','','','Mix',date(i),22000,43,'Đang nuôi','','Khu C','C'+i]);}
 for(const [farm,age,loss,standard,n,m]of [['TNB1',25,7,20,.0293,1.209090909090909],['TNB2',24,26,18,.0284,1.0545454545454545]]){raw.push(row('2026-11-15',farm,'Lứa 2',age,loss,standard,n,m));catalog.push([farm,'Lứa 2','','','','Mix','2026-10-22',22000,43,'Đang nuôi','','Khu B',farm.replace('TN','')]);}
 for(const age of [1,24,25,28])std.push(['Mix|'+age,'Mix',age,age===1?.14:age===24?2.84:age===25?2.93:3.2,147,1616,1.2,300]);
 const formatted=raw.map((r,i)=>i?r.slice(8,14).map((v,j)=>j===4?String(v).replace('.',',')+'%':j===5?String(v*100).replace('.',',')+'%':String(v)):r.slice(8,14));
 return {raw,formatted,std,catalog};
}
const data=process.env.KQCN_REVIEW_FIXTURE?JSON.parse(fs.readFileSync(process.env.KQCN_REVIEW_FIXTURE,'utf8')):sample();
(async()=>{
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
const page=await browser.newPage({viewport:{width:1800,height:1100},reducedMotion:'reduce'}),errors=[];
page.on('pageerror',error=>errors.push(error.message));
await page.route('https://sheets.googleapis.com/**',route=>{
 const url=new URL(route.request().url());if(!url.pathname.includes('1e8ANAz9yHth2WYdWa099d1dywPO3woc0YVMGL9MFjcQ'))return route.fulfill({status:403,json:{error:{message:'Offline fixture'}}});
 if(!url.pathname.endsWith('values:batchGet'))return route.fulfill({json:{sheets:['NHẬP HẰNG NGÀY','STD','DANH MỤC TRẠI','NHẬP CÁM'].map(title=>({properties:{title}}))}});
 const values={'NHẬP HẰNG NGÀY':url.searchParams.get('valueRenderOption')==='FORMATTED_VALUE'?data.formatted:data.raw,STD:data.std,'DANH MỤC TRẠI':data.catalog,'NHẬP CÁM':[[]]};
 return route.fulfill({json:{valueRanges:url.searchParams.getAll('ranges').map(range=>({range,values:values[range.split('!')[0].replaceAll("'",'')]||[]}))}});
});
await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../HNG_Reporting_Center.html')).href);
await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentWindow.__HNG_KQCN_REVIEW__));
const frame=await (await page.locator('iframe:visible').elementHandle()).contentFrame();
await frame.waitForFunction(()=>state.sources['Tây Ninh']?.ok===true);
const loss=await frame.evaluate(()=>{
 const api=__HNG_KQCN_REVIEW__,source=state.cache['Tây Ninh'];
 const get=farm=>normRow({...source.rows.find(r=>r.farm===farm&&r.date==='2026-11-15'),branch:'Tây Ninh'});
 state.asOf='2026-11-15';
 const b1=get('TNB1'),b2=get('TNB2');
 if(b1.lossDay!==7||b1.lossStdDay!==20||Math.abs(b1.lossStd-2.93)>1e-8)throw Error('I/J counts or N percentage normalization wrong');
 if(diagnose(b1).some(n=>n.field==='loss'&&n.type==='r'))throw Error('7/20 incorrectly flagged');
 if(!diagnose(b2).some(n=>n.field==='loss'&&n.type==='r'))throw Error('26/18 missed daily loss alert');
 if(!rowHtml(b2).includes('26 con')||!rowHtml(b2).includes('STD ngày 18 con'))throw Error('Attention table not using I/J');
 if(Math.abs(api.percentPoints(.0293,'2,93%')-2.93)>1e-8||api.percentPoints(2.93,'2,93%')!==2.93)throw Error('Percent normalization repeated');
 const legacyHeader=['Ngày','Trại','Lứa','Tuổi ngày','Nhóm STD','Đầu con lứa','Chết ngày','Loại ngày','Hao hụt ngày','STD hao hụt ngày (%)'];
 const legacy=sheetsRows([legacyHeader,['2026-11-15','C1','Lứa 48',28,'Mix',1000,1,0,1,.14]],'Bình Phước')[0];
 if(Math.abs(legacy.lossStdDay-1.4)>1e-8)throw Error('Legacy percentage STD not converted to birds');
 return {b1:{actual:b1.lossDay,std:b1.lossStdDay,cumulative:b1.lossPct,cumulativeStd:b1.lossStd},b2:{actual:b2.lossDay,std:b2.lossStdDay},rows:source.rows.length};
});console.log('PASS loss mapping and alerts',loss);
await page.locator('[data-sub="branches"]').click();await frame.waitForFunction(()=>state.page==='branches');
assert(!(await frame.locator('.filterbar').isVisible()));assert(!(await frame.locator('.pageheading').isVisible()));
await frame.locator('#peerExample').click();
const comparison=await frame.evaluate(()=>{const api=__HNG_KQCN_REVIEW__,d=api.peerData();return {branch:api.peer.branch,lot:api.peer.lot,age:api.peer.age,subject:d.a.map(g=>g.last.farm),others:d.b.map(g=>g.last.farm),rowsA:d.rowsA.map(r=>({farm:r.farm,age:r.age,date:r.date})),rowsB:d.rowsB.map(r=>({farm:r.farm,age:r.age,date:r.date})),a:api.peerStats(d.rowsA),b:api.peerStats(d.rowsB)};});
assert.deepEqual(comparison.subject,['TNC8']);assert.equal(comparison.others.length,7);assert(!comparison.others.includes('TNC8'));
assert.equal(comparison.rowsA.length,1);assert.equal(comparison.rowsB.length,7);assert(comparison.rowsB.every(r=>r.age===28));
console.log('PASS C8 vs seven peers, exact age, separate calendar dates',comparison.rowsA,comparison.rowsB);
// Every chart option works, including STD and cumulative fields.
for(const key of ['lossDay','lossStdDay','feedG','feedStdG','bwG','bwStdG','lossPct','lossStd','live','start'])await frame.locator('#peerMetric').selectOption(key);
await frame.locator('#peerMetric').selectOption('lossDay');
await frame.evaluate(()=>{
 const api=__HNG_KQCN_REVIEW__,saved=state.cache['Tây Ninh'].rows;
 try{
  state.cache['Tây Ninh'].rows=saved.filter(r=>!(r.farm==='TNC7'&&r.lot==='Lứa 1'&&r.age===28));
  const d=api.peerData();if(d.b.length!==7||d.rowsB.length!==6)throw Error('Missing age was substituted or counted as zero');
  const p=api.peerStats([{lossDay:0,lossStdDay:10},{lossDay:4,lossStdDay:null}]);if(p.lossDay!==2||p.lossStdDay!==10||p.coverage.lossStdDay!==1)throw Error('Mean/missing/zero handling');
  if(cmp3AtAge([{rows:[{age:27.6},{age:29}]}],28).length)throw Error('Rounded age substituted');
 }finally{state.cache['Tây Ninh'].rows=saved;}
});
await page.screenshot({path:'/tmp/hng-peer-review.png'});
// Generic comparison remains available, with a working cutoff inside its own panel.
await frame.locator('#cmp3Level').selectOption('zone');await frame.locator('#cmp3Method').selectOption('whole');
assert(await frame.locator('#compareCutoff').isVisible());assert(!(await frame.locator('.filterbar').isVisible()));
await page.locator('[data-sub="overview"]').click();await frame.waitForFunction(()=>state.page==='overview');
assert(await frame.locator('.filterbar').isVisible());assert(await frame.locator('.pageheading').isVisible());
// Check full daily alert table under real source values, not a manually generated row.
await frame.evaluate(()=>{state.asOf='2026-11-15';state.branch='Tây Ninh';state.lotStatus='active';render();});
assert((await frame.locator('#view').textContent()).includes('Hao hụt ngày I / J (con)'));
await frame.evaluate(()=>showDetail('Tây Ninh|TNB2|Lứa 2'));
assert((await frame.locator('#detailBody').textContent()).includes('Hao hụt ngày I/J (con)'));
assert((await frame.locator('#detailBody').textContent()).includes('26 / 18'));
await frame.locator('#detailClose').click();
await page.locator('[data-sub="standards"]').click();await frame.waitForFunction(()=>state.page==='standards');
assert((await frame.locator('#view').textContent()).includes('Hao hụt ngày I/J'));
assert((await frame.locator('#view').textContent()).includes('Hao hụt lũy kế M/N'));
await page.locator('[data-sub="overview"]').click();await frame.waitForFunction(()=>state.page==='overview');
await page.screenshot({path:'/tmp/hng-loss-review.png'});
assert.deepEqual(errors,[]);console.log('PASS all review browser checks, no JS errors');
}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
