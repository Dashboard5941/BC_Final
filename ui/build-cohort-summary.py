"""Embed the shared cohort summary and daily count chart into the standalone report."""
from pathlib import Path
import re,json,gzip,base64
root=Path(__file__).resolve().parent
p=root.parent/'HNG_Reporting_Center.html';s=p.read_text();m=re.search(r'const BLOBS=(.*);',s);blobs=json.loads(m[1]);doc=gzip.decompress(base64.b64decode(blobs['kqcn'])).decode()
block='/* HNG COHORT SUMMARY START */\n'+(root/'cohort-summary.js').read_text()+'\n/* HNG COHORT SUMMARY END */'
pattern=r'/\* HNG COHORT SUMMARY START \*/[\s\S]*?/\* HNG COHORT SUMMARY END \*/'
if re.search(pattern,doc):doc=re.sub(pattern,lambda _:block,doc,count=1)
else:
 i=doc.rfind('init();',0,doc.index('window.__HNG_GET_LIVE_SOURCE_CONFIG__'));assert i>=0
 doc=doc[:i]+block+'\n'+doc[i:]
doc=doc.replace("if(state.page==='overview'&&!['lossPct','feedG','bwG'].includes(state.trendMetric))state.trendMetric='lossPct';", "if(state.page==='overview'&&!['lossDay','lossPct','feedG','bwG'].includes(state.trendMetric))state.trendMetric='lossDay';",1)
if '<option value="lossDay" ${state.trendMetric' not in doc:
 doc=doc.replace('<select id="trendMetric"><option value="lossPct"', '<select id="trendMetric"><option value="lossDay" ${state.trendMetric===\'lossDay\'?\'selected\':\'\'}>Hao hụt ngày TT / STD (con)</option><option value="lossPct"',1)
doc=doc.replace("['FCR tính từ cám / trọng lượng xuất','fcr','']", "['FCR tính từ cám / trọng lượng xuất','fcr','fcr']",1)
doc=doc.replace("const unit=CMP3_METRICS[metric][1];const stdKey", "const unit=metric==='fcr'?'fcr':CMP3_METRICS[metric][1];const stdKey",1)
doc=doc.replace("let min=0;if(opt.zero!==true", "let min=0;if(opt.metric==='lossDay')max=Math.max(4,Math.ceil(max/4)*4);if(opt.zero!==true",1)
doc=doc.replace("calc(v,v>100?0:1)", "calc(v,opt.metric==='lossDay'?0:v>100?0:1)",1)
# FCR is a formatting unit only; never print the internal formatting tag as a physical unit.
doc=doc.replace("cmp3Num(p.v,unit)+' '+unit", "cmp3Num(p.v,unit)+' '+(unit==='fcr'?'':unit)")
blobs['kqcn']=base64.b64encode(gzip.compress(doc.encode(),mtime=0)).decode();s=s[:m.start(1)]+json.dumps(blobs,ensure_ascii=False,separators=(',',':'))+s[m.end(1):];p.write_text(s)
print('Shared cohort summary and daily count chart embedded.')
