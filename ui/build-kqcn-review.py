"""Embed exact-age house/peer comparisons and daily loss auditing into KQCN."""
from pathlib import Path
import re,json,gzip,base64
root=Path(__file__).resolve().parent
page=root.parent/'HNG_Reporting_Center.html'
s=page.read_text();m=re.search(r'const BLOBS=(.*);',s);blobs=json.loads(m[1]);doc=gzip.decompress(base64.b64decode(blobs['kqcn'])).decode()
marker='HNG KQCN REVIEW';block='/* '+marker+' START */\n'+(root/'kqcn-review.js').read_text()+'\n/* '+marker+' END */'
pattern=r'/\* '+marker+r' START \*/[\s\S]*?/\* '+marker+r' END \*/'
if re.search(pattern,doc):doc=re.sub(pattern,lambda _:block,doc,count=1)
else:
 index=doc.rfind('init();',0,doc.index('window.__HNG_GET_LIVE_SOURCE_CONFIG__'))
 doc=doc[:index]+block+'\n'+doc[index:]
# Keep all existing callers; loss normalization also reads the actual displayed percentage units.
doc=doc.replace('async function sheetsGet(id,key,ranges){','async function sheetsGet(id,key,ranges,renderOption="UNFORMATTED_VALUE"){',1)
doc=doc.replace("+'&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&key='+encodeURIComponent(key)", "+'&valueRenderOption='+encodeURIComponent(renderOption)+'&dateTimeRenderOption=SERIAL_NUMBER&key='+encodeURIComponent(key)",1)
doc=doc.replace("const modes=[['site','Cấp 1 · Trại / chi nhánh'],['zone','Cấp 2 · Khu A/B/C'],['lot','Cấp 3 · Lứa theo trại và khu']];", "const modes=[['site','Cấp 1 · Trại / chi nhánh'],['zone','Cấp 2 · Khu A/B/C'],['lot','Cấp 3 · Lứa theo trại và khu'],['peers','Một chuồng ↔ phần còn lại cùng khu/lứa']];",1)
doc=doc.replace("const allowedMetrics=availableAge?['lossPct','feedG','bwG','live','start']", "const allowedMetrics=availableAge?['lossDay','lossPct','feedG','bwG','live','start']",1)
doc=doc.replace("['Hao hụt TT','lossPct','%'],['Hao hụt STD','lossStd','%']", "['Hao hụt ngày I (con)','lossDay','con'],['STD hao hụt ngày J (con)','lossStdDay','con'],['Hao hụt lũy kế M','lossPct','%'],['STD lũy kế N','lossStd','%']",1)
doc=doc.replace("metricCard(item,'Hao hụt lũy kế','lossPct','lossStd','%',true)", "metricCard(item,'Hao hụt ngày I/J','lossDay','lossStdDay','con',true)}${metricCard(item,'Hao hụt lũy kế M/N','lossPct','lossStd','%',true)",1)
doc=doc.replace("(b.lossPct-b.lossStd)-(a.lossPct-a.lossStd)", "(b.lossDay-b.lossStdDay)-(a.lossDay-a.lossStdDay)",1)
# Make all remaining cumulative-only columns explicit; do not silently repurpose whole-flock loss measures.
doc=doc.replace("['Hao hụt TT/STD',pct(r.lossPct)+' / '+pct(r.lossStd)]", "['Hao hụt ngày I/J (con)',countLossDetail(r)],['Hao hụt lũy kế M/N',pct(r.lossPct)+' / '+pct(r.lossStd)]",1)
doc=doc.replace("'Hao hụt TT/STD','Cám TT/STD'", "'Hao hụt lũy kế M/N','Cám TT/STD'",1)
blobs['kqcn']=base64.b64encode(gzip.compress(doc.encode(),mtime=0)).decode();s=s[:m.start(1)]+json.dumps(blobs,ensure_ascii=False,separators=(',',':'))+s[m.end(1):];page.write_text(s)
print('KQCN peer comparison and daily loss review embedded.')
