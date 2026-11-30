import {city} from './cities/alicante.js';import{applyTheme,densityStyle}from './theme.js';
import {illustration} from './assets/illustrations.js';
const $=id=>document.getElementById(id), themes={all:"全部",shopping:"购物",food:"美食",art:"艺术",history:"历史",leisure:"休闲",nature:"自然"};let theme="all",markers=[],selected=null,watch=null,gps=null,position=null;
const map=new maplibregl.Map({container:"map",style:"https://tiles.openfreemap.org/styles/liberty",center:city.center,zoom:city.zoom,attributionControl:true});map.addControl(new maplibregl.NavigationControl(),"top-right");map.on("error",()=>{if(!map.loaded())$("status").textContent="地图服务加载失败，请检查网络。"});
function render(){
  const n=Number($("density").value),q=$("search").value.trim().toLowerCase(),z=map.getZoom();
  const size=Math.round(Math.max(34,Math.min(88,48+(z-14)*13+(n-2)*6)));
  markers.forEach(m=>m.remove());markers=[];
  const used=[], candidates=city.places.filter(p=>(theme==="all"||p[2]===theme)&&(q?p.slice(0,2).join(" ").toLowerCase().includes(q):p[5]<=n)).sort((a,b)=>Number(b===selected)-Number(a===selected)||a[5]-b[5]);
  for(const p of candidates){
    const pt=map.project([p[3],p[4]]),w=Math.max(size,p[1].length*12+12),h=size+24;
    const box={x:pt.x-w/2,y:pt.y-h,w,h};
    if(!q&&p!==selected&&used.some(r=>box.x<r.x+r.w+5&&box.x+box.w+5>r.x&&box.y<r.y+r.h+5&&box.y+box.h+5>r.y))continue;
    used.push(box);
    const b=document.createElement("button");b.className="landmark";b.style.setProperty("--art-size",size+"px");b.setAttribute("aria-label",p[0]);b.innerHTML=illustration(p[6]);
    const label=document.createElement("span");label.textContent=p[1];b.append(label);b.onclick=()=>choose(p);
    markers.push(new maplibregl.Marker({element:b,anchor:"bottom"}).setLngLat([p[3],p[4]]).addTo(map));
  }
}
function refreshDensity(){if(map.isStyleLoaded())densityStyle(map,Number($("density").value));render()}
function choose(p){selected=p;map.easeTo({center:[p[3],p[4]],zoom:Math.max(map.getZoom(),15)});const d=$("selection");d.replaceChildren();const h=document.createElement("h2");h.textContent=p[1]+" · "+p[0];const a=document.createElement("a");a.textContent="Google Maps 步行路线 ↗";a.target="_blank";a.rel="noopener";a.href="https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(p[0]+", Alicante, Spain")+"&travelmode=walking";d.append(h,a)}
for(const [k,v] of Object.entries(themes)){const b=document.createElement("button");b.textContent=v;b.classList.toggle("active",k==="all");b.onclick=()=>{theme=k;for(const x of $("themes").children)x.classList.toggle("active",x===b);render()};$("themes").append(b)}
$("density").onchange=refreshDensity;$("search").oninput=render;map.on("load",()=>{applyTheme(map);refreshDensity();$("status").textContent="地图已加载 · 地标位置为初始近似坐标"});$("locate").onclick=()=>{if(!navigator.geolocation){$("status").textContent="浏览器不支持定位";return}if(watch!==null)return;let first=true;$("stop").hidden=false;watch=navigator.geolocation.watchPosition(({coords:c})=>{position=[c.longitude,c.latitude];if(!gps){const el=document.createElement("div");el.className="gps";el.append(document.createElement("i"));gps=new maplibregl.Marker({element:el,rotationAlignment:"map"}).setLngLat(position).addTo(map)}gps.setLngLat(position);const arrow=gps.getElement().firstChild;arrow.hidden=c.heading===null||!Number.isFinite(c.heading);if(!arrow.hidden)arrow.style.transform="rotate("+c.heading+"deg)";if(first){map.easeTo({center:position,zoom:16});first=false}$("status").textContent="GPS 精度约 "+Math.round(c.accuracy)+" 米"},e=>{$("status").textContent="定位不可用："+e.message},{enableHighAccuracy:true,maximumAge:3000,timeout:15000})};$("stop").onclick=()=>{if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;gps?.remove();gps=null;$("stop").hidden=true;$("status").textContent="已停止定位"};
map.on("moveend",render);map.on("resize",render);
