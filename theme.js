// Mediterranean palette: preserve geographic geometry, restyle the provider's vector layers.
const originalVisibility=new Map();
export function applyTheme(map){
for(const l of map.getStyle().layers){
const id=l.id.toLowerCase(),source=String(l["source-layer"]||"").toLowerCase();
originalVisibility.set(l.id,l.layout?.visibility||"visible");
const paint=(k,v)=>map.setPaintProperty(l.id,k,v);
try{
if(l.type==="background")paint("background-color","#f4e3ca");
if(l.type==="fill"){
if(/water|ocean/.test(id+" "+source))paint("fill-color","#78cbdc");
else if(/building/.test(id+" "+source)){paint("fill-color","#edcfaa");paint("fill-outline-color","#e1ba91")}
else if(/park|grass|wood|forest|green|garden|recreation/.test(id))paint("fill-color","#b4cf83");
else if(/sand|beach/.test(id))paint("fill-color","#f8dfa6");
else if(/landuse|landcover|residential/.test(id+" "+source))paint("fill-color","#f2dfc3");
}
if(l.type==="line"&&/road|street|highway|transportation|bridge|tunnel/.test(id)){
paint("line-color",/casing|outline/.test(id)?"#e8d2b3":"#fffdf5");
if(!/casing|outline/.test(id))paint("line-opacity",1);
}
if(l.type==="symbol"){paint("text-color","#38434a");paint("text-halo-color","#fffaf0");paint("text-halo-width",1.3)}
}catch(e){console.debug("Style property skipped",l.id,e)}
}}
export function densityStyle(map,n){
for(const l of map.getStyle().layers){
if(l.type!=="symbol")continue;
const id=l.id.toLowerCase(),src=String(l["source-layer"]||"").toLowerCase();
const secondary=/poi|housenumber|house_number|transit|aeroway/.test(id+" "+src);
const road=/road|street|highway/.test(id);
if(secondary||road)map.setLayoutProperty(l.id,"visibility",(secondary&&n<3)||(road&&n===1)?"none":originalVisibility.get(l.id)||"visible");
}}
