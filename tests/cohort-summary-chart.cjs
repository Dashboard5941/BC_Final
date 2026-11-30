const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function sample(){
 const header=['Chuồng','Khu','Lứa','Ngày nhập','Ngày cuối (đến ngày xem)','Ngày tuổi gà xuất TB','Tổng gà đầu lứa (con)','Tổng gà xuất (con)','Hao hụt TT (%)','STD hao hụt (%)','Tổng cám ăn (kg)','Tổng trọng lượng xuất (kg)','BW xuất BQ (kg/con)','FCR cả lứa','BPI cả lứa'];
 const summary=rows=>[['Tổng kết'],[],[],[],[],['NGÀY XEM DỮ LIỆU',null,null,'2026-11-30'],[],header,...rows];
 const rows=Array.from({length:8},(_,i)=>['TNC'+(i+1),'Khu C','Lứa 1','2026-10-04','2026-11-13',39.45,22000,21353,2.940909090909091,4.31,83709,56587,56587/21353,i===4?1.440:1.479,441]);
 const bp=[['A1','Khu A','Lứa 41','2025-02-06','2025-03-19',39.38,21000,20478,2.571428571428571,4.4,77622,53445,53445/20478,77622/53445,444.5825560924364]];
 const rawHeader=['Ngày','Trại','Lứa','Tuổi ngày','Nhóm STD','Đầu con lứa','Chết ngày','Loại ngày','Hao hụt ngày','STD hao hụt ngày','Bán (con)','Gà còn lại','Hao hụt thực tế lũy kế (%)','STD hao hụt lũy kế (%)'];
 const day=(date,farm,lot,age,loss,std,bw=null)=>[date,farm,lot,age,'Mix',22000,loss,0,loss,std,0,21500,.02940909090909091,.0431,'','','',1000,1400,100,140,30000,31000,1400,1450,bw,1616];
 const raw=[rawHeader,...rows.map(r=>day(r[4],r[0],r[2],41,11,20)),...['2026-11-27','2026-11-28','2026-11-29'].flatMap((date,i)=>[day(date,'TNB1','Lứa 2',37+i,22,20),day(date,'TNB2','Lứa 2',36+i,25,18),day(date,'TNB3','Lứa 2',35+i,15+i*7.5,18)])];
 const catalog=rs=>[['Trại','Lứa'],...rs.map(r=>[r[0],r[2],'','','','Mix',r[3],r[6],43,'Đã xuất bán','','Khu '+r[1].replace('Khu ',''),r[0]])];
 const cat=catalog(rows);for(let i=1;i<=3;i++)cat.push(['TNB'+i,'Lứa 2','','','','Mix','2026-10-24',22000,43,'Đang nuôi','','Khu B','B'+i]);
 return {tnSummary:summary(rows),bpSummary:summary(bp),tnSales:[['Ngày'],...rows.map(r=>[r[4],r[0],r[2],r[0],null,null,r[7],null,null,r[11]])],bpSales:[['Ngày'],...bp.map(r=>[r[4],r[0],r[2],r[0],null,null,r[7],null,null,r[11]])],tnCatalog:cat,bpCatalog:catalog(bp),tnRaw:raw,tnFormatted:raw.map((r,i)=>i?[...r.slice(8,12),'0,03%','4,31%']:r.slice(8,14)),tnStd:[['Khóa'],['Mix|41','Mix',41,4.31,140,1616,1.2,300]]};
}
const data=process.env.COHORT_FIXTURE?JSON.parse(fs.readFileSync(process.env.COHORT_FIXTURE,'utf8')):sample();
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
 const page=await browser.newPage({viewport:{width:1900,height:1150},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const ids={tn:'1e8ANAz9yHth2WYdWa099d1dywPO3woc0YVMGL9MFjcQ',bp:'1YT_fg_BZKHJZvQQx5jHjynTqeFKkg4wkQ0pR4oRm4yM'};
 await page.route('https://sheets.googleapis.com/**',route=>{
  const u=new URL(route.request().url()),key=Object.keys(ids).find(k=>u.pathname.includes(ids[k]));if(!key)return route.fulfill({status:403,json:{error:{message:'Offline fixture'}}});
  const summary=data[key+'Summary'];
  const summaryRows=summary.filter(r=>r[0]&&r[2]&&typeof r[6]==='number');
  const bpRaw=[['Ngày','Trại','Lứa','Tuổi ngày','Nhóm STD','Đầu con lứa','Chết ngày','Loại ngày','Hao hụt ngày','STD hao hụt ngày (%)'],...summaryRows.map(r=>[r[4],r[0],r[2],43,'Mix',r[6],1,0,1,.14,0,0,.03,r[9],'','','',1000])];
  const raw=key==='tn'?data.tnRaw:bpRaw;
  const formatted=key==='tn'?data.tnFormatted:raw.map(r=>r.slice(8,14));
  if(!u.pathname.endsWith('values:batchGet'))return route.fulfill({json:{sheets:['NHẬP HẰNG NGÀY','STD','DANH MỤC TRẠI','NHẬP CÁM','TỔNG QUAN','XUẤT BÁN'].map(title=>({properties:{title}}))}});
  const source={'NHẬP HẰNG NGÀY':u.searchParams.get('valueRenderOption')==='FORMATTED_VALUE'?formatted:raw,STD:data.tnStd,'DANH MỤC TRẠI':data[key+'Catalog'],'NHẬP CÁM':[['Ngày'],['2026-11-01','TNC3','Lứa 1','TEST',999999,0,0,0,0]],'TỔNG QUAN':summary,'XUẤT BÁN':data[key+'Sales']};
  return route.fulfill({json:{valueRanges:u.searchParams.getAll('ranges').map(range=>({range,values:source[range.split('!')[0].replaceAll("'",'')]||[]}))}});
 });
 await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../HNG_Reporting_Center.html')).href);
 await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentWindow.__HNG_COHORT_SUMMARY__));
 const frame=await (await page.locator('iframe:visible').elementHandle()).contentFrame();
 await frame.waitForFunction(()=>state.sources['Tây Ninh']?.ok&&state.sources['Bình Phước']?.ok);
 assert.equal(await frame.locator('#trendMetric').inputValue(),'lossDay');
 await frame.locator('#fBranch').selectOption('Tây Ninh');await frame.locator('#fZone').selectOption('C');await frame.locator('#fLot').selectOption('Lứa 1');await frame.locator('#fLotStatus').selectOption('all');
 const sourceResult=await frame.evaluate(()=>{state.asOf='2026-11-23';render();const rows=selectedCohortSummary(snapshot());const expected=state.cache['Tây Ninh'].wholeSummary.records.filter(r=>r.farm.startsWith('TNC')&&r.lot==='Lứa 1');for(const row of rows){const src=expected.find(r=>r.farm===row.farm);for(const key of ['saleAge','lossPct','lossStd','feedTotal','soldWeight','soldTotal','bwExport','fcrLot','bpiLot'])if(row[key]!==src[key])throw Error(row.farm+' '+key+' differs from source');if(row.source!=='TỔNG QUAN')throw Error('Summary not using correct source');}return rows.map(r=>({farm:r.farm,age:r.saleAge,loss:r.lossPct,feed:r.feedTotal,fcr:r.fcrLot,bpi:r.bpiLot,source:r.source}));});
 assert.equal(sourceResult.length,8);console.log('PASS all 8 TN C-house summaries match source',sourceResult.find(r=>r.farm==='TNC3'));
 const c3=frame.locator('#cohortSummary tr[data-cohort="Tây Ninh|TNC3|Lứa 1"]');
 assert.equal(await c3.locator('td').nth(5).textContent(),'39,45');assert.equal(await c3.locator('td').nth(8).textContent(),'2,94%');assert.equal(await c3.locator('td').nth(13).textContent(),'1,479');
 const c5=frame.locator('#cohortSummary tr[data-cohort="Tây Ninh|TNC5|Lứa 1"]');assert.equal(await c5.locator('td').nth(13).textContent(),'1,440');
 await frame.locator('#cohortSummary').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/hng-corrected-summary.png'});
 await frame.locator('#fBranch').selectOption('Bình Phước');await frame.locator('#fZone').selectOption('A');await frame.locator('#fFarm').selectOption('A1');await frame.locator('#fLot').selectOption('Lứa 41');
 assert.equal(await frame.locator('#cohortSummary tbody tr').count(),1);
 assert.equal(await frame.locator('#cohortSummary tbody td').nth(5).textContent(),'39,38');assert.equal(await frame.locator('#cohortSummary tbody td').nth(13).textContent(),'1,452');
 // A historical cutoff uses weighted sale ages, not the last sale age, without future leakage.
 await frame.evaluate(()=>{const saved=state.cache['Bình Phước'],day=state.asOf;try{state.cache['Bình Phước']={catalog:[{farm:'TEST',lot:'Lứa 1',arrival:'2026-11-01',start:100}],rows:[{farm:'TEST',lot:'Lứa 1',date:'2026-11-10',loss:2,feedKg:200},{farm:'TEST',lot:'Lứa 1',date:'2026-11-20',loss:3,feedKg:300}],sales:[{farm:'TEST',lot:'Lứa 1',date:'2026-11-10',birds:10,weight:20},{farm:'TEST',lot:'Lứa 1',date:'2026-11-20',birds:30,weight:90}]};state.asOf='2026-11-20';const result=__HNG_ZONE_PERFORMANCE__.cohortResult({branch:'Bình Phước',farm:'TEST',lot:'Lứa 1'});if(result.saleAge!==17.5||result.feedTotal!==500)throw Error('Weighted age / daily feed source incorrect');state.asOf='2026-11-10';const previous=__HNG_ZONE_PERFORMANCE__.cohortResult({branch:'Bình Phước',farm:'TEST',lot:'Lứa 1'});if(previous.saleAge!==10||previous.soldTotal!==10||previous.feedTotal!==200)throw Error('Future sale or feed leaked');}finally{state.cache['Bình Phước']=saved;state.asOf=day;}});
 await frame.locator('#fBranch').selectOption('Tây Ninh');await frame.locator('#fZone').selectOption('B');await frame.locator('#fLot').selectOption('Lứa 2');
 await frame.evaluate(()=>{state.asOf='2026-11-29';render();});
 await frame.locator('#trendStdFocus').selectOption('Tây Ninh|TNB3|Lứa 2');
 const graph=await frame.evaluate(()=>{const series=__HNG_COHORT_SUMMARY__.lossSeries();return series.map(s=>({name:s.name,last:s.points.at(-1),dash:s.dash}));});
 assert.equal(graph[0].last.v,30);assert.equal(graph[1].last.v,18);assert(!graph[0].dash&&graph[1].dash);console.log('PASS daily actual/STD count chart',graph);
 assert((await frame.locator('.std-chart-caption').textContent()).includes('cột I (chết + loại)'));
 await frame.evaluate(()=>{const focus=state.stdFocus;try{state.stdFocus='all';const rows=matchingRows(true).filter(r=>r.date==='2026-11-29'),sum=rows.filter(r=>isN(r.lossDay)).reduce((s,r)=>s+r.lossDay,0);const series=__HNG_COHORT_SUMMARY__.lossSeries();if(series[0].points.find(p=>p.date==='2026-11-29').v!==sum)throw Error('Daily branch chart used an average instead of a sum');}finally{state.stdFocus=focus;}});
 await frame.evaluate(()=>{const saved=state.cache['Tây Ninh'].rows;try{const selected=saved.filter(r=>r.farm==='TNB3'&&r.lot==='Lứa 2').map(r=>r.date).sort();const missing=selected[1];state.cache['Tây Ninh'].rows=saved.filter(r=>!(r.farm==='TNB3'&&r.lot==='Lứa 2'&&r.date===missing));const series=__HNG_COHORT_SUMMARY__.lossSeries();if(series[0].points.find(p=>p.date===missing)?.v!==null)throw Error('Missing day was not kept as a gap');}finally{state.cache['Tây Ninh'].rows=saved;}});
 await frame.locator('#trendMetric').selectOption('feedG');await frame.locator('#trendMetric').selectOption('bwG');await frame.locator('#trendMetric').selectOption('lossDay');
 await frame.locator('#trendChart').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/hng-daily-loss-count-chart.png'});
 assert.deepEqual(errors,[]);console.log('PASS source/age/precision/chart browser checks; no JS errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
