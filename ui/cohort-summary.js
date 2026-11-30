/* One whole-flock calculation path for overview, areas and cross-object comparisons. */
(()=>{
'use strict';
const api=window.__HNG_ZONE_PERFORMANCE__;
selectedCohortSummary=function(rows){return rows.map(row=>{const result=api.cohortResult(row);return {...result,status:flockStatusAt(row.branch,row.farm,row.lot,state.asOf)};});};
renderCohortSummary=function(rows){
 const list=selectedCohortSummary(rows),status=state.lotStatus==='all'?'Tất cả lứa':flockStatusText(state.lotStatus);
 const columns=[['Chuồng / Chi nhánh',r=>`<b>${esc(r.farm)}</b><div class="mini">${esc(r.branch)}</div>`],['Khu',r=>esc(r.zone||'—')],['Lứa',r=>esc(r.lot)],['Ngày nhập',r=>shortDate(r.arrival)],['Ngày cuối KQCN',r=>shortDate(r.lastDay)],['Tuổi xuất TB (ngày)',r=>calc(r.saleAge,2)],['Gà đầu lứa',r=>n0(r.initial)],['Gà xuất (con)',r=>n0(r.soldTotal)],['Hao hụt TT (%)',r=>pct(r.lossPct)],['STD hao hụt (%)',r=>pct(r.lossStd)],['Tổng cám (kg)',r=>n0(r.feedTotal)],['Trọng lượng xuất (kg)',r=>n0(r.soldWeight)],['BW xuất (kg/con)',r=>calc(r.bwExport,2)],['FCR cả lứa',r=>calc(r.fcrLot,3)],['BPI cả lứa',r=>n0(r.bpiLot)],['Nguồn / Ngày nguồn',r=>`${esc(r.source)}<div class="mini">${r.sourceDate?shortDate(r.sourceDate):'Toàn lịch sử nguồn'}${r.provisional?' · Tạm tính':''}</div>`]];
 const errors=[...new Set(rows.map(r=>state.cache[r.branch]?.summaryError).filter(Boolean))];
 return `<section class="panel" id="cohortSummary"><div class="panelhead"><h3>Tổng kết KQCN theo chuồng – lứa</h3><span class="badge">${n0(list.length)} chuồng/lứa · ${esc(status)}</span></div><p class="note">Đến ${shortDate(state.asOf)}. Ưu tiên bảng TỔNG QUAN từ Google Sheets khi đúng thời điểm, hoặc lứa không phát sinh thêm giữa hai ngày. Khi cần tính lại ngày khác: hao hụt và cám cộng từ NHẬP HẰNG NGÀY; gà xuất và kg xuất từ XUẤT BÁN. Tuổi xuất TB = ∑(số gà từng đợt × tuổi xuất đợt đó) / tổng gà xuất. FCR hiển thị 3 chữ số thập phân. — là chưa đủ dữ liệu; lứa chưa kết thúc là tạm tính.</p>${errors.length?`<p class="note">${esc(errors.join(' · '))}</p>`:''}<div class="tablewrap"><table class="datatable" style="min-width:1860px">${tableHeader(columns.map(c=>c[0]))}<tbody>${list.map(r=>`<tr data-cohort="${esc(r.branch+'|'+r.farm+'|'+r.lot)}">${columns.map(([,cell],i)=>`<td${i===0||i===15?' style="text-align:left"':''}>${cell(r)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="16">Không có lứa phù hợp trạng thái và ngày xem.</td></tr>'}</tbody></table></div></section>`;
};
// Use the same age/feeding/loss definition in the generic whole-flock comparison.
cmp3WholeCohort=function(cohort){const result=api.cohortResult(cohort.last);return {id:cohort.id,final:cohort.status==='completed'&&isN(cohort.last.live)&&cohort.last.live===0,arrival:result.arrival,start:result.initial,live:cohort.last.live,lossPct:result.lossPct,lossStd:result.lossStd,sold:result.soldTotal,saleWeight:result.soldWeight,feedTotal:result.feedTotal,ageWeighted:result.saleAge,officialFcr:result.fcrLot,officialBpi:result.bpiLot,feedSource:result.source,salesCoverage:(state.cache[cohort.last.branch]?.sales||[]).filter(r=>r.farm===cohort.last.farm&&r.lot===cohort.last.lot&&r.date<=state.asOf).length,hasSales:result.soldTotal>0&&result.soldWeight>0,cohort};};
const oldWholeStats=cmp3WholeStats;
cmp3WholeStats=function(groups){const result=oldWholeStats(groups);if(result.records.length===1){const record=result.records[0];if(isN(record.officialFcr))result.fcr=record.officialFcr;if(isN(record.officialBpi))result.bpi=record.officialBpi;}return result;};
const oldNumber=cmp3Num;
cmp3Num=function(value,unit=''){if(unit==='fcr')return isN(value)?calc(value,3):'—';return oldNumber(value,unit);};
state.trendMetric='lossDay';
function lossSeries(){
 const all=matchingRows(true).filter(r=>r.date<=state.asOf),chosen=state.stdFocus==='all'?all:all.filter(r=>stdKey(r)===state.stdFocus);
 const unique=new Map();for(const row of chosen)unique.set([row.branch,row.farm,row.lot,row.date].join('|'),row);
 const rows=[...unique.values()],recordedDates=[...new Set(rows.map(r=>r.date))].sort();
 const span=recordedDates.length?dayDiff(recordedDates.at(-1),recordedDates[0]):0;
 const dates=recordedDates.length&&span<=3660?Array.from({length:span+1},(_,i)=>dateShift(recordedDates[0],i)):recordedDates;
 const groups=state.stdFocus==='all'?(state.branch==='all'?BRANCHES:[state.branch]).map(branch=>({name:branch,rows:rows.filter(r=>r.branch===branch),color:branch==='Tây Ninh'?C.tn:C.bp})):[{name:rows.length?`${rows[0].branch} · ${rows[0].farm} · ${rows[0].lot}`:'Chuồng đã chọn',rows,color:C.bp}];
 const series=[];
 for(const group of groups){if(!group.rows.length)continue;const byDate=new Map();for(const row of group.rows){if(!byDate.has(row.date))byDate.set(row.date,[]);byDate.get(row.date).push(row);}
  for(const [kind,field]of [['Thực tế ngày I (con)','lossDay'],['STD ngày J (con)','lossStdDay']]){
   series.push({name:kind+' · '+group.name,color:field==='lossDay'?group.color:'#e39a1e',dash:field==='lossStdDay',points:dates.map(date=>{
    const daily=byDate.get(date)||[],values=daily.filter(r=>isN(r[field]));
    return {date,v:values.length?values.reduce((sum,r)=>sum+r[field],0):null,coverage:values.length,total:daily.length,age:state.stdFocus!=='all'?daily[0]?.age:null};
   })});
  }
 }
 return series;
}
const oldTrend=buildTrend;
buildTrend=function(metric){return metric==='lossDay'?chartSvg(lossSeries(),{metric:'lossDay',zero:true,title:'Số con hao hụt thực tế / STD trong ngày (I/J)'}):oldTrend(metric);};
const oldOverview=renderOverview;
renderOverview=function(){let html=oldOverview();if(state.trendMetric==='lossDay')html=html.replace(/<p class="std-chart-caption">[\s\S]*?<\/p>/,`<p class="std-chart-caption">Đường liền: <b>số con hao hụt trong ngày, cột I (chết + loại)</b>. Đường cam nét đứt: <b>số con STD ngày, cột J</b>. ${state.stdFocus==='all'?'Đang cộng số con của các chuồng trong bộ lọc theo từng ngày.':'Đang xem số con của đúng một chuồng/lứa theo từng ngày.'} Rê chuột để xem giá trị và số chuồng có số liệu; phần thiếu giữ khoảng trống, không quy thành 0. Không dùng % lũy kế M/N cho biểu đồ này.</p>`);return html;};
window.__HNG_COHORT_SUMMARY__={lossSeries,rows:selectedCohortSummary};
})();
