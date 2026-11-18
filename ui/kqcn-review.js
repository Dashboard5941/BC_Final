/* Daily losses (I/J) are counts; cumulative losses (M/N) are percentage points. */
(()=>{
'use strict';
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase().trim();
const count=v=>isN(v)?calc(v,Number.isInteger(v)?0:2):'—';
function percentPoints(raw,formatted){
 const value=asNum(raw);if(value===null)return null;
 const text=String(formatted??'').trim(),display=asNum(text.replace(/%/g,''));
 // Read the actual displayed unit, never guess from a small numeric value alone.
 if(text.includes('%')&&isN(display)&&Math.abs(value*100-display)<Math.abs(value-display))return value*100;
 return value;
}
function dailyLoss(row){
 const daily=isN(row.lossDay)?row.lossDay:isN(row.loss)?row.loss:null;
 const raw=isN(row.lossStdRaw)?row.lossStdRaw:isN(row.stdLossDaily)?row.stdLossDaily:null;
 const unit=row.lossStdUnit||'percent';
 const standard=isN(row.lossStdDay)?row.lossStdDay:isN(raw)?unit==='count'?raw:row.start>0?row.start*raw/100:null:null;
 return {daily,standard,raw,unit};
}
function enrichLoss(row,formatted){
 const x={...row};x.lossDay=isN(x.loss)?x.loss:null;x.lossStdRaw=isN(x.stdLossDaily)?x.stdLossDaily:null;
 if(x.lossStdUnit==='count')x.lossStdDay=x.lossStdRaw;
 else if(x.lossStdRaw!==null&&x.start>0){const rate=percentPoints(x.lossStdRaw,formatted?.[1]);x.lossStdDay=x.start*rate/100;}
 else x.lossStdDay=null;
 x.lossPct=percentPoints(x.lossPct,formatted?.[4]);x.lossStd=percentPoints(x.lossStd,formatted?.[5]);
 return x;
}
const originalRows=sheetsRows;
sheetsRows=function(values,branch){
 const header=values.find(r=>normalize(r[0])==='ngay'&&normalize(r[1])==='trai');
 const unit=header&&!String(header[9]||'').includes('%')&&normalize(header[9]).includes('hao hut')?'count':'percent';
 const source=new Map();for(let i=1;i<values.length;i++){const r=values[i],d=fixDate(r[0]);if(!d||!r[1]||!r[2]||![6,7,17,25,33].some(j=>r[j]!==undefined&&r[j]!==null&&r[j]!==''))continue;const key=[d,String(r[1]).trim(),String(r[2]).trim()].join('|');if(!source.has(key))source.set(key,[]);source.get(key).push(i+1);}
 return originalRows(values,branch).map(row=>enrichLoss({...row,lossStdUnit:unit,sourceRow:source.get([row.date,row.farm,row.lot].join('|'))?.shift()}));
};
const originalPull=pullBranch;
pullBranch=async function(branch,url,key){
 const data=await originalPull(branch,url,key);
 try{
  const rendered=await sheetsGet(getSheetID(url),key,[quoted('NHẬP HẰNG NGÀY')+'!I1:N'],'FORMATTED_VALUE');
  data.rows=data.rows.map(row=>enrichLoss(row,rendered[0]?.values?.[row.sourceRow-1]));
 }catch(error){
  data.lossFormatError='Không đọc được định dạng hao hụt: '+error.message;
  data.rows=data.rows.map(row=>{const std=(data.std||[]).find(s=>s.sex===(row.sex||'Mix')&&s.age===row.age);let lossStd=row.lossStd;if(std&&isN(std.loss)&&isN(lossStd)&&Math.abs(lossStd*100-std.loss)<1e-8)lossStd*=100;return {...row,lossStd};});
 }
 return data;
};
const originalNorm=normRow;
normRow=function(row){const normalized=originalNorm(row),pair=dailyLoss(normalized);return {...normalized,lossDay:pair.daily,lossStdDay:pair.standard};};
const originalFormat=fmtMetric;
fmtMetric=function(key,value){return ['lossDay','lossStdDay','stdLossDaily'].includes(key)?count(value):originalFormat(key,value);};
const originalDiagnose=diagnose;
diagnose=function(row){
 const notes=originalDiagnose(row).filter(note=>note.field!=='loss'),pair=dailyLoss(row);
 if(row.date===state.asOf){if(isN(pair.daily)&&isN(pair.standard)){if(pair.daily>pair.standard)notes.push({type:'r',field:'loss',label:`Hao hụt ngày I: ${count(pair.daily)} con vượt STD ngày J: ${count(pair.standard)} con`});}else notes.push({type:'n',field:'loss',label:'Chưa đủ cặp hao hụt ngày I / STD ngày J để đánh giá'});}
 return notes;
};
const originalRowHtml=rowHtml;
rowHtml=function(row){const pair=dailyLoss(row);return originalRowHtml(row).replace(/<td data-tip="Hao hụt thực tế lũy kế:[\s\S]*?<\/td>/,`<td data-tip="${esc('Hao hụt ngày: cột I '+count(pair.daily)+' con / STD cột J '+count(pair.standard)+' con. '+(pair.unit==='percent'?'J nguồn là %, đã quy đổi theo gà đầu lứa. ':'')+'Lũy kế M/N hiển thị riêng, không dùng để đánh giá hao hụt ngày.')}"><b>${count(pair.daily)} con</b><div class="mini">STD ngày ${count(pair.standard)} con</div><div class="mini">LK M/N: ${pct(row.lossPct)} / ${pct(row.lossStd)}</div></td>`);};
const originalTable=tableFarms;
tableFarms=function(rows){return originalTable(rows).replace('Hao hụt TT / STD','Hao hụt ngày I / J (con)');};
// One row at the exact age, with the selected house excluded from its reference group.
cmp3AtAge=function(groups,age){return groups.flatMap(group=>{const rows=group.rows.filter(r=>Number(r.age)===Number(age));return rows.length?[rows.at(-1)]:[];});};
CMP3_METRICS.lossDay=['Hao hụt ngày','con','lossStdDay'];
CMP3_METRICS.lossStdDay=['STD hao hụt ngày','con',null];
const peer={branch:'Tây Ninh',site:'',zone:'C',lot:'Lứa 1',farm:'TNC8',age:'28'};
cmp3.level='peers';cmp3.metric='lossDay';
const levels=[['peers','Một chuồng ↔ phần còn lại cùng khu/lứa'],['site','Cấp 1 · Trại / chi nhánh'],['zone','Cấp 2 · Khu A/B/C'],['lot','Cấp 3 · Lứa theo trại và khu']];
const metrics=[['lossDay','Hao hụt ngày I','con'],['lossStdDay','STD hao hụt ngày J','con'],['feedG','Cám ăn/ngày','g/con/ngày'],['feedStdG','Cám STD/ngày','g/con/ngày'],['bwG','BW cân thực tế','g'],['bwStdG','BW STD','g'],['lossPct','Hao hụt lũy kế M','%'],['lossStd','STD lũy kế N','%'],['live','Gà còn/chuồng','con'],['start','Gà đầu lứa/chuồng','con']];
function peerCohorts(){
 const groups=cmp3Cohorts(cmp3All()),byID=new Map(groups.map(g=>[g.id,g]));
 for(const branch of BRANCHES)for(const c of state.cache[branch]?.catalog||[]){if(!c.farm||!c.lot||!c.arrival||c.arrival>state.asOf)continue;const id=JSON.stringify([branch,c.farm,c.lot]);if(byID.has(id))continue;const last=attachDim({branch,farm:c.farm,lot:c.lot,date:c.arrival});byID.set(id,{id,last,rows:[],arrival:c.arrival});}
 return [...byID.values()].filter(g=>g.last.dimMapped);
}
function choose(value,values){return values.includes(value)?value:values[0]||'';}
function unique(groups,key){return [...new Set(groups.map(g=>g.last[key]).filter(Boolean))].sort(cmp3Sort);}
function peerData(){
 const all=peerCohorts(),branches=unique(all,'branch');peer.branch=choose(peer.branch,branches);
 let subset=all.filter(g=>g.last.branch===peer.branch),sites=unique(subset,'site');peer.site=choose(peer.site,sites);
 subset=subset.filter(g=>g.last.site===peer.site);const zones=unique(subset,'zone');peer.zone=choose(peer.zone,zones);
 subset=subset.filter(g=>g.last.zone===peer.zone);const lots=unique(subset,'lot');peer.lot=choose(peer.lot,lots);
 const cohort=subset.filter(g=>g.last.lot===peer.lot),farms=unique(cohort,'farm');peer.farm=choose(peer.farm,farms);
 const a=cohort.filter(g=>g.last.farm===peer.farm),b=cohort.filter(g=>g.last.farm!==peer.farm);
 const ages=[...new Set([...a,...b].flatMap(g=>g.rows.map(r=>r.age)).filter(n=>isN(n)&&Number.isInteger(n)).concat(Number(peer.age)||28))].sort((a,b)=>a-b);
 cmp3.age=peer.age;cmp3.method='age';
 return {all,branches,sites,zones,lots,farms,a,b,ages,rowsA:cmp3AtAge(a,peer.age),rowsB:cmp3AtAge(b,peer.age)};
}
function peerStats(rows){
 const result={count:rows.length,coverage:{}};
 for(const [key]of metrics){const values=rows.map(r=>key==='lossDay'?dailyLoss(r).daily:key==='lossStdDay'?dailyLoss(r).standard:r[key]).filter(isN);result[key]=values.length?values.reduce((sum,v)=>sum+v,0)/values.length:null;result.coverage[key]=values.length;}
 return result;
}
const originalAgeStats=cmp3AgeStats;
cmp3AgeStats=function(rows){if(cmp3.level==='peers')return peerStats(rows);const result=originalAgeStats(rows);result.lossDay=cmp3SumComplete(rows.map(r=>({...r,lossDay:dailyLoss(r).daily})),'lossDay');result.lossStdDay=cmp3SumComplete(rows.map(r=>({...r,lossStdDay:dailyLoss(r).standard})),'lossStdDay');return result;};
const originalLabel=cmp3Label;
cmp3Label=function(key){if(key==='peer-house')return `${peer.branch} · ${peer.farm} · ${peer.lot}`;if(key==='peer-rest')return `TB các chuồng khác · Khu ${peer.zone} · ${peer.lot} · loại ${peer.farm}`;return originalLabel(key);};
for(const [key,label,unit]of metrics)if(!CMP3_METRICS[key])CMP3_METRICS[key]=[label,unit,null];
function select(id,label,values,value){return cmp3Select(id,label,values.map(v=>Array.isArray(v)?v:[v,v]),value);}
function cutoffControls(){const branches=cmp3.level==='peers'?[peer.branch]:BRANCHES;const sources=branches.filter(Boolean).map(branch=>branch+': '+(state.sources[branch]?.ok?'Google Sheets đã đồng bộ':'Excel mẫu / chưa đồng bộ')).join(' · ');return `<div class="cmp3-grid">${select('compareSpecies','Loại gà',[['broiler','Gà thịt'],['layer','Gà đẻ']],'broiler')}<label class="field"><span>Dữ liệu đến ngày</span><input type="date" id="compareCutoff" value="${esc(state.asOf)}"></label></div><p class="note">${esc(sources)}. Chỉ dùng dữ liệu đến ngày đã chọn.</p>`;}
function peerPanel(){
 const data=peerData(),a=peerStats(data.rowsA),b=peerStats(data.rowsB);
 if(!metrics.some(m=>m[0]===cmp3.metric))cmp3.metric='lossDay';
 cmp3.left='peer-house';cmp3.right='peer-rest';
 const names=data.b.map(g=>g.last.farm).sort(cmp3Sort),missing=data.b.filter(g=>!cmp3AtAge([g],peer.age).length).map(g=>g.last.farm);
 let html=`<section class="panel cmp3-shell"><div class="panelhead"><div><h3>So một chuồng với phần còn lại cùng khu / lứa</h3><p class="note">Bình quân theo chuồng, đúng ngày tuổi. Chuồng được chọn không nằm trong nhóm tham chiếu.</p></div><button id="peerExample" class="secondary">Mẫu C8 Tây Ninh · Lứa 1 · 28 ngày</button></div>${cutoffControls()}<div class="cmp3-grid">${select('cmp3Level','Cấp độ so sánh',levels,'peers')}${select('peerBranch','Chi nhánh',data.branches,peer.branch)}${select('peerSite','Trại quản lý',data.sites,peer.site)}${select('peerZone','Khu',data.zones,peer.zone)}${select('peerLot','Lứa',data.lots,peer.lot)}${select('peerFarm','Chuồng cần so sánh',data.farms.map(f=>{const row=data.a.find(g=>g.last.farm===f)?.last||data.b.find(g=>g.last.farm===f)?.last;return[f,row?.house&&row.house!==f?row.house+' ('+f+')':f]}),peer.farm)}${select('peerAge','Ngày tuổi',data.ages.map(age=>[String(age),age+' ngày']),peer.age)}</div>`;
 html+=`<div class="cmp3-pair"><div><small>CHUỒNG ĐƯỢC CHỌN</small><b>${esc(peer.farm)} · ${esc(peer.branch)} · Khu ${esc(peer.zone)} · ${esc(peer.lot)}</b><span>${data.rowsA.length}/${data.a.length} chuồng có đúng tuổi ${esc(peer.age)}</span></div><div><small>TRUNG BÌNH PHẦN CÒN LẠI</small><b>${data.rowsB.length}/${data.b.length} chuồng có đúng tuổi ${esc(peer.age)}</b><span>${esc(names.join(', ')||'Chưa có chuồng khác trong cùng khu/lứa')} · Không gồm ${esc(peer.farm)}</span></div></div>`;
 if(!data.rowsA.length||missing.length)html+=`<div class="cmp3-empty">${!data.rowsA.length?'Chuồng '+esc(peer.farm)+' chưa có bản ghi đúng tuổi '+esc(peer.age)+'. ':''}${missing.length?'Các chuồng chưa có bản ghi đúng tuổi: '+esc(missing.join(', '))+'. ':''}Không dùng tuổi gần nhất và không coi dữ liệu thiếu là 0.</div>`;
 html+=`<div class="tablewrap"><table class="datatable cmp3-table" style="min-width:710px"><thead><tr><th>Chỉ tiêu tại ${esc(peer.age)} ngày tuổi</th><th>${esc(peer.farm)}</th><th>TB ${data.b.length} chuồng còn lại</th><th>Chuồng − TB nhóm</th></tr></thead><tbody>${metrics.map(([key,label,unit])=>{const v=a[key],w=b[key],diff=isN(v)&&isN(w)?v-w:null;const format=n=>unit==='%'?pct(n):isN(n)?calc(n,key==='lossDay'||key==='lossStdDay'?2:1):'—';return `<tr><td>${label} (${unit})</td><td>${format(v)}<div class="mini">${a.coverage[key]}/${data.a.length} có số liệu</div></td><td>${format(w)}<div class="mini">${b.coverage[key]}/${data.b.length} có số liệu</div></td><td>${isN(diff)?(diff>0?'+':'')+format(diff):'—'}</td></tr>`;}).join('')}</tbody></table></div><p class="note">Nhóm B là trung bình số học các chuồng có số liệu của từng chỉ tiêu, mỗi chuồng–lứa lấy một bản ghi đúng tuổi. Số mẫu hiển thị riêng; không tính FCR/BPI cả lứa từ một ngày tuổi. Cột I/J là số con hao hụt ngày; M/N là % lũy kế, không dùng thay nhau.</p>`;
 html+=`<div class="cmp3-block"><div class="panelhead"><h3>Diễn biến cùng ngày tuổi</h3>${select('peerMetric','Chỉ tiêu biểu đồ',metrics.map(m=>[m[0],m[1]]),cmp3.metric)}<label class="cmp3-check"><input id="cmp3STD" type="checkbox" ${cmp3.std?'checked':''}> Hiện STD</label></div>${cmp3Chart(data)}</div>`;
 const chosen=[...data.rowsA.map(r=>({...r,role:'Chuồng chọn'})),...data.rowsB.map(r=>({...r,role:'Tham chiếu'}))];
 html+=`<h3>Bản ghi dùng để đối chiếu tuổi ${esc(peer.age)}</h3><div class="tablewrap"><table class="datatable" style="min-width:800px">${tableHeader(['Nhóm','Chuồng','Lứa','Ngày ghi nhận','Tuổi','Hao hụt ngày I (con)','STD ngày J (con)','BW thực tế (g)'])}<tbody>${chosen.map(r=>`<tr><td>${r.role}</td><td>${esc(r.farm)}</td><td>${esc(r.lot)}</td><td>${shortDate(r.date)}</td><td>${r.age}</td><td>${count(dailyLoss(r).daily)}</td><td>${count(dailyLoss(r).standard)}</td><td>${fmtMetric('bwG',r.bwG)}</td></tr>`).join('')||'<tr><td colspan="8">Chưa có bản ghi đúng tuổi.</td></tr>'}</tbody></table></div></section>`;
 return html;
}
const originalPanel=cmp3Panel;
cmp3Panel=function(){if(cmp3.level==='peers')return peerPanel();return originalPanel().replace('<div class="cmp3-grid">',cutoffControls()+'<div class="cmp3-grid">');};
const originalRender=render;
render=function(){originalRender();const focused=state.animal==='broiler'&&state.page==='branches';document.body.classList.toggle('hng-comparison-focused',focused);};
const originalBind=bindView;
bindView=function(){
 originalBind();
 const date=$('#compareCutoff');if(date)date.onchange=e=>{if(e.target.value){state.asOf=e.target.value;render();}};
 const species=$('#compareSpecies');if(species)species.onchange=e=>setAnimalCategory(e.target.value);
 for(const [id,key]of [['peerBranch','branch'],['peerSite','site'],['peerZone','zone'],['peerLot','lot'],['peerFarm','farm'],['peerAge','age']]){const input=$('#'+id);if(!input)continue;input.onchange=e=>{peer[key]=e.target.value;const children={branch:['site','zone','lot','farm'],site:['zone','lot','farm'],zone:['lot','farm'],lot:['farm']}[key]||[];children.forEach(k=>peer[k]='');render();};}
 const metric=$('#peerMetric');if(metric)metric.onchange=e=>{cmp3.metric=e.target.value;render();};
 const example=$('#peerExample');if(example)example.onclick=()=>{const all=peerCohorts(),row=all.find(g=>g.last.branch==='Tây Ninh'&&g.last.farm==='TNC8'&&g.last.lot==='Lứa 1');if(!row){toast('Nguồn đang tải chưa có TNC8 / Lứa 1 để áp dụng mẫu.');return;}Object.assign(peer,{branch:row.last.branch,site:row.last.site,zone:row.last.zone,lot:row.last.lot,farm:row.last.farm,age:'28'});cmp3.metric='lossDay';render();};
};
const css=document.createElement('style');css.id='hng-review-layout';css.textContent='.hng-comparison-focused .filterbar,.hng-comparison-focused .pageheading{display:none!important}.cmp3-table .mini{font-size:10px;color:#718b97;margin-top:5px}';document.head.append(css);
window.countLossDetail=row=>{const pair=dailyLoss(row);return count(pair.daily)+' / '+count(pair.standard);};
window.__HNG_KQCN_REVIEW__={percentPoints,dailyLoss,enrichLoss,peerData,peerStats,peer,peerCohorts};
})();
