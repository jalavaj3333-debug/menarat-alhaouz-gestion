/* Independent Cloudflare edition. API is expected on the same host under /api.
   It does not load Firebase SDKs or read Firebase data. */
const API = "/api";
const state = { user:null, data:{ produits:[], employes:[], zones:[], fournisseurs:[], customers:[], operations:[], expenses:[], debts:[], cashTransactions:[], inventoryMovements:[], auditLogs:[] } };
const $ = id => document.getElementById(id);
const THEME_STORAGE_KEY = "menarat-theme";
function applyTheme(theme){
  const dark=theme==="dark";
  document.documentElement.dataset.theme=dark?"dark":"light";
  const button=$("themeToggle");
  if(button){
    button.textContent=dark?"☀️ الوضع العادي":"🌙 الوضع الليلي";
    button.setAttribute("aria-pressed",String(dark));
    button.setAttribute("aria-label",dark?"التبديل إلى الوضع العادي":"التبديل إلى الوضع الليلي");
  }
}
function initTheme(){
  let saved="light";
  try{saved=localStorage.getItem(THEME_STORAGE_KEY)==="dark"?"dark":"light"}catch{}
  applyTheme(saved);
  $("themeToggle")?.addEventListener("click",()=>{
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    applyTheme(next);
    try{localStorage.setItem(THEME_STORAGE_KEY,next)}catch{}
  });
}

const money = n => (Number(n)||0).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" DH";
const parseDecimalInput = value => { const normalized=String(value??"").trim().replace(/\s/g,"").replace(",","."); return normalized===""?NaN:Number(normalized); };
const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(path, options={}) {
  const response = await fetch(API+path,{credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})},...options});
  const payload = await response.json().catch(()=>({error:"Réponse serveur invalide"}));
  if(!response.ok) throw new Error((payload.error || "حدث خطأ في الاتصال") + (payload.requestId ? " — رقم التتبع: " + payload.requestId : ""));
  return payload;
}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),10000)}
function isAdmin(){return state.user?.role==="admin"}
function setRoleUI(){document.querySelectorAll(".admin-only").forEach(el=>el.classList.toggle("hidden",!isAdmin()));$("userName").textContent=state.user?.displayName||"";$("userRole").textContent=isAdmin()?"مدير النظام":"موظف";$("saleType").querySelector('option[value="achat"]').hidden=!isAdmin()}
function showLogin(){ $("loginView").classList.remove("hidden");$("appView").classList.add("hidden") }
function showApp(){ $("loginView").classList.add("hidden");$("appView").classList.remove("hidden");setRoleUI();go("overview");loadState() }
async function loadState(){try{state.data=await api("/state");state.data.auditLogs=[];if(isAdmin()){try{const audit=await api("/audit-logs?limit=500");state.data.auditLogs=audit.logs||[]}catch(e){console.warn("Audit log unavailable",e)}}await syncNotificationState();renderAll();updateSaleType()}catch(e){toast(e.message)}}
function go(page){document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));$("page-"+page)?.classList.remove("hidden");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const names={overview:"الرئيسية",bilan:"الحصيلة Bilan",expenses:"المصاريف",debts:"الديون",cash:"الصندوق النقدي",notifications:"مركز الإشعارات",backups:"النسخ الاحتياطي",customers:"إدارة الزبائن",products:"المنتجات والمخزون","stock-alerts":"تنبيهات المخزون",sales:"تسجيل عملية",history:"الفواتير والعمليات",employees:"الموظفون",zones:"المناطق",suppliers:"الموردون","audit-logs":"سجل المراقبة"};$("pageTitle").textContent=names[page]||"الرئيسية"}
function table(headers,rows){if(!rows.length)return '<p class="muted">لا توجد بيانات مسجلة حالياً.</p>';return '<table class="data-table"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table>'}

const NOTIFICATION_STORAGE_KEY="menarat-notifications-v1";
let notificationFilter="all";
let notificationSyncReady=false;
function readNotificationState(){
 try{return JSON.parse(localStorage.getItem(NOTIFICATION_STORAGE_KEY+":"+(state.user?.id||"guest"))||'{"read":[],"dismissed":[]}')}
 catch{return {read:[],dismissed:[]}}
}
function saveNotificationState(value){
 try{localStorage.setItem(NOTIFICATION_STORAGE_KEY+":"+(state.user?.id||"guest"),JSON.stringify(value))}
 catch{}
 if(notificationSyncReady)api("/notifications",{method:"POST",body:JSON.stringify(value)}).catch(()=>{});
}
async function syncNotificationState(){
 notificationSyncReady=false;
 try{
  const remote=await api("/notifications"),local=readNotificationState();
  const merged={read:[...new Set([...(remote.read||[]),...(local.read||[])])].slice(-1000),dismissed:[...new Set([...(remote.dismissed||[]),...(local.dismissed||[])])].slice(-1000)};
  try{localStorage.setItem(NOTIFICATION_STORAGE_KEY+":"+(state.user?.id||"guest"),JSON.stringify(merged))}catch{}
  notificationSyncReady=true;
  await api("/notifications",{method:"POST",body:JSON.stringify(merged)});
 }catch{notificationSyncReady=false;}
}
function buildNotifications(){
 const data=state.data||{},items=[],now=new Date(),todayKey=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
 const limit=Math.max(0,Number($("stockAlertLimit")?.value??5)||0);
 for(const p of data.produits||[]){
  const stock=Number(p.stock)||0;
  if(stock<=0)items.push({id:"stock-out:"+p.id,type:"stock",level:"danger",title:"نفاد المخزون",message:"المنتج "+p.nom+" نفد من المخزون.",date:todayKey,action:"stock-alerts"});
  else if(stock<=limit)items.push({id:"stock-low:"+p.id,type:"stock",level:"warning",title:"مخزون منخفض",message:"المنتج "+p.nom+" — الكمية المتبقية: "+stock, date:todayKey,action:"stock-alerts"});
 }
 if(isAdmin()){
  for(const d of data.debts||[]){
   const remaining=Math.max(0,Number(d.total_amount)-Number(d.paid_amount));
   if(remaining<=0||!d.due_date)continue;
   const days=Math.ceil((new Date(d.due_date+"T00:00:00").getTime()-new Date(todayKey+"T00:00:00").getTime())/86400000);
   if(days<0||days<=7)items.push({id:"debt-due:"+d.id,type:"debt",level:days<0?"danger":"warning",title:days<0?"دين متجاوز تاريخ الاستحقاق":"دين اقترب موعد استحقاقه",message:d.person+" — المتبقي "+money(remaining)+(days<0?" — متأخر بـ "+Math.abs(days)+" يوم":" — باقي "+days+" يوم"),date:d.due_date,action:"debts"});
  }
  for(const x of (data.expenses||[]).filter(x=>x.date>=todayKey).slice(0,8)){
   items.push({id:"expense:"+x.id,type:"expense",level:"info",title:"مصروف مسجل حديثاً",message:(x.category||"مصروف")+" — "+money(x.amount),date:x.date,action:"expenses"});
  }
 }
 const grouped=new Map();
 for(const op of data.operations||[]){
  const key=op.factureId||op.id;if(!key)continue;
  const date=String(op.date||"");
  if(date<todayKey)continue;
  if(!grouped.has(key))grouped.set(key,{id:"operation:"+key,type:"operation",level:"info",title:op.type==="achat"?"عملية شراء جديدة":"عملية بيع جديدة",message:(op.invoiceRef||key)+" — "+(op.customer||op.fournisseur||op.employe||"")+" — "+money(op.total),date,action:"history"});
 }
 items.push(...grouped.values());
 return items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function renderNotifications(){
 const stored=readNotificationState(),all=buildNotifications().filter(x=>!stored.dismissed.includes(x.id));
 const unread=all.filter(x=>!stored.read.includes(x.id)).length;
 const badge=$("notificationCount"),navBadge=$("navNotificationCount");
 [badge,navBadge].forEach(el=>{if(!el)return;el.textContent=unread>99?"99+":String(unread);el.classList.toggle("hidden",unread===0)});
 if($("unreadNotificationsCount"))$("unreadNotificationsCount").textContent=unread;
 if($("allNotificationsCount"))$("allNotificationsCount").textContent=all.length;
 const visible=notificationFilter==="unread"?all.filter(x=>!stored.read.includes(x.id)):all;
 const target=$("notificationsList");if(!target)return;
 target.innerHTML=visible.length?visible.map(x=>'<article class="notification-card '+(stored.read.includes(x.id)?"is-read":"is-unread")+'"><span class="notification-symbol '+x.level+'">'+(x.type==="stock"?"▦":x.type==="debt"?"د.ي":x.type==="expense"?"د.م":"↗")+'</span><div class="notification-copy"><div class="notification-title-row"><strong>'+esc(x.title)+'</strong><small>'+esc(x.date||"")+'</small></div><p>'+esc(x.message)+'</p><div class="notification-actions"><button type="button" class="outline" data-notification-go="'+esc(x.action)+'">عرض التفاصيل</button>'+(stored.read.includes(x.id)?'<span class="notification-read-label">مقروء</span>':'<button type="button" class="ghost" data-notification-read="'+esc(x.id)+'">تعليم كمقروء</button>')+'<button type="button" class="ghost notification-dismiss" data-notification-dismiss="'+esc(x.id)+'">حذف</button></div></div></article>').join(""):'<div class="panel notification-empty"><strong>لا توجد إشعارات هنا</strong><p class="muted">كل شيء هادئ حالياً، أو لا توجد تنبيهات مطابقة لهذا الفلتر.</p></div>';
}
function updateNotificationState(id,kind){
 const stored=readNotificationState();
 if(kind==="read"&&!stored.read.includes(id))stored.read.push(id);
 if(kind==="dismiss"&&!stored.dismissed.includes(id))stored.dismissed.push(id);
 saveNotificationState(stored);renderNotifications();
}

function renderAll(){const d=state.data;const sales=d.operations.filter(x=>x.type==="vente"),buys=d.operations.filter(x=>x.type==="achat");const now=new Date();const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");const month=today.slice(0,7);const sumFor=list=>list.reduce((sum,x)=>sum+(Number(x.total)||0),0);$("statProducts").textContent=d.produits.length;$("statStock").textContent=d.produits.reduce((s,p)=>s+(Number(p.stock)||0),0).toLocaleString("fr-FR");$("statSales").textContent=new Set(sales.map(x=>x.factureId)).size;$("statPurchases").textContent=new Set(buys.map(x=>x.factureId)).size;$("statSalesToday").textContent=money(sumFor(sales.filter(x=>x.date===today)));$("statSalesMonth").textContent=money(sumFor(sales.filter(x=>String(x.date||"").startsWith(month))));const dateLabel=new Intl.DateTimeFormat("ar-MA",{weekday:"long",year:"numeric",month:"long",day:"numeric"}).format(now);if($("overviewDate"))$("overviewDate").textContent=dateLabel;
const recent=[...d.operations].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,7);$("recentList").innerHTML=table(["التاريخ","النوع","المنتج","الكمية","المجموع"],recent.map(x=>'<tr><td>'+esc(x.date)+'</td><td><span class="pill '+(x.type==="achat"?"buy":"")+'">'+(x.type==="achat"?"شراء":"بيع")+'</span></td><td>'+esc(x.produit)+'</td><td>'+esc(x.quantite)+'</td><td>'+money(x.total)+'</td></tr>'));
renderProducts();renderHistory();renderInventoryMovements();renderAuditLogs();renderNamedLists();renderCustomers();renderBilan();renderStockAlerts();renderExpenses();renderDebts();renderCash();renderNotifications();refreshSaleOptions()}

function getBilanOperations(){
 const from=$("bilanFrom")?.value||"",to=$("bilanTo")?.value||"";
 return (state.data.operations||[]).filter(op=>{
  const date=String(op.date||"");
  return (!from||date>=from)&&(!to||date<=to);
 });
}
function renderBilanCharts(ops){
  const monthly={},products={},zones={},employees={};
  const from=$("bilanFrom")?.value||"",to=$("bilanTo")?.value||"";
  const expenses=(state.data.expenses||[]).filter(x=>{const date=String(x.date||"");return (!from||date>=from)&&(!to||date<=to)});
  const ensureMonth=m=>{if(/^\d{4}-\d{2}$/.test(m)){if(!monthly[m])monthly[m]={sales:0,purchases:0,expenses:0};return monthly[m]}return null};
  for(const op of ops){
   const amount=Number(op.total)||0,month=String(op.date||"").slice(0,7),bucket=ensureMonth(month);
   if(bucket){if(op.type==="vente")bucket.sales+=amount;if(op.type==="achat")bucket.purchases+=amount}
   if(op.type==="vente"){
    const product=String(op.produit||"غير محدد");products[product]=(products[product]||0)+amount;
    const zone=String(op.zone||"غير محددة");zones[zone]=(zones[zone]||0)+amount;
    const employee=String(op.employe||"غير محدد");employees[employee]=(employees[employee]||0)+amount;
   }
  }
  for(const expense of expenses){const bucket=ensureMonth(String(expense.date||"").slice(0,7));if(bucket)bucket.expenses+=Number(expense.amount)||0}
  const months=Object.entries(monthly).sort((a,b)=>a[0].localeCompare(b[0])).slice(-8);
  const maxMonth=Math.max(1,...months.flatMap(([,v])=>[v.sales,v.purchases]));
  const monthChart=$("bilanMonthlyChart");
  if(monthChart)monthChart.innerHTML=months.length?'<div class="chart-legend"><span><i class="chart-dot" style="background:#239b75"></i>المبيعات</span><span><i class="chart-dot" style="background:#d69b35"></i>المشتريات</span></div>'+months.map(([m,v])=>'<div class="chart-row"><span class="chart-label">'+esc(m)+'</span><div class="chart-bars"><div class="chart-bar-track"><div class="chart-bar sales" style="width:'+v.sales/maxMonth*100+'%"></div></div><div class="chart-value">بيع: '+money(v.sales)+'</div><div class="chart-bar-track"><div class="chart-bar purchases" style="width:'+v.purchases/maxMonth*100+'%"></div></div><div class="chart-value">شراء: '+money(v.purchases)+'</div></div></div>').join(""):'<div class="chart-empty">لا توجد بيانات شهرية ضمن الفترة المحددة</div>';
  const vertical=(id,items,series,color)=>{const target=$(id);if(!target)return;if(!items.length){target.innerHTML='<div class="chart-empty">لا توجد بيانات ضمن الفترة المحددة</div>';return}
   const max=Math.max(1,...items.flatMap(x=>series.map(s=>Math.abs(Number(x[s.key])||0))));
   target.innerHTML='<div class="pro-chart-legend">'+series.map(s=>'<span><i style="background:'+s.color+'"></i>'+s.label+'</span>').join("")+'</div><div class="pro-column-chart">'+items.map(item=>'<div class="pro-column-group"><div class="pro-columns">'+series.map(s=>{const value=Number(item[s.key])||0,height=Math.abs(value)/max*100;return '<div class="pro-column-wrap" title="'+esc(s.label)+': '+esc(money(value))+'"><div class="pro-column-value">'+(value?esc(money(value)):"")+'</div><div class="pro-column '+s.className+(value<0?' negative':'')+'" style="height:'+Math.max(value?3:0,height)+'%"></div></div>'}).join("")+'</div><span class="pro-column-label">'+esc(item.label)+'</span></div>').join("")+'</div>'};
  vertical("bilanExpensesChart",months.map(([label,v])=>({label,expenses:v.expenses})),[{key:"expenses",label:"المصاريف",color:"#e18a58",className:"expense"}]);
  vertical("bilanProfitChart",months.map(([label,v])=>({label,profit:v.sales-v.purchases-v.expenses})),[{key:"profit",label:"الصافي التقديري",color:"#3989c9",className:"profit"}]);
  const stockItems=(state.data.produits||[]).map(p=>({label:p.nom||"منتج",value:Math.max(0,Number(p.stock)||0)*Math.max(0,Number(p.prix)||0),quantity:Math.max(0,Number(p.stock)||0)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value).slice(0,8);
  vertical("bilanStockChart",stockItems.map(x=>({label:x.label,value:x.value})),[{key:"value",label:"قيمة المخزون",color:"#8b72c8",className:"stock"}]);
  const draw=(id,values)=>{const target=$(id),items=Object.entries(values).sort((a,b)=>b[1]-a[1]).slice(0,5),max=Math.max(1,...items.map(x=>x[1]));if(target)target.innerHTML=items.length?items.map(([name,value])=>'<div class="chart-row"><span class="chart-label" title="'+esc(name)+'">'+esc(name)+'</span><div class="chart-bars"><div class="chart-bar-track"><div class="chart-bar sales" style="width:'+value/max*100+'%"></div></div><div class="chart-value">'+money(value)+'</div></div></div>').join(""):'<div class="chart-empty">لا توجد مبيعات ضمن الفترة المحددة</div>'};
  draw("bilanProductsChart",products);draw("bilanZonesChart",zones);draw("bilanEmployeesChart",employees);
  const ranked=Object.entries(monthly).sort((a,b)=>a[1].sales-b[1].sales),best=ranked.length?ranked[ranked.length-1]:null,worst=ranked.length?ranked[0]:null,summary=$("bilanMonthHighlights");
  if(summary)summary.innerHTML=ranked.length?'<div class="highlight-item"><span>أحسن شهر من حيث المبيعات</span><strong>'+esc(best[0])+' — '+money(best[1].sales)+'</strong></div><div class="highlight-item"><span>أضعف شهر من حيث المبيعات</span><strong>'+esc(worst[0])+' — '+money(worst[1].sales)+'</strong></div>':'<p class="muted">لا توجد بيانات شهرية كافية للمقارنة.</p>';
}
function renderBilan(){
 const d=state.data,ops=getBilanOperations();
 renderBilanCharts(ops);
 const ventes=ops.filter(x=>x.type==="vente"),achats=ops.filter(x=>x.type==="achat");
 const total=list=>list.reduce((s,x)=>s+(Number(x.total)||0),0);
 const totalV=total(ventes),totalA=total(achats);
 const expenses=(d.expenses||[]).filter(x=>{const date=String(x.date||"");const from=$("bilanFrom")?.value||"",to=$("bilanTo")?.value||"";return (!from||date>=from)&&(!to||date<=to)});
 const totalE=expenses.reduce((s,x)=>s+(Number(x.amount)||0),0);
 const stockValue=(d.produits||[]).reduce((s,p)=>s+Math.max(0,Number(p.stock)||0)*(Number(p.prix)||0),0);
 $("bilanTotalVentes").textContent=money(totalV);$("bilanTotalAchats").textContent=money(totalA);
 $("bilanBenefice").textContent=money(totalV-totalA-totalE);$("bilanValeurStock").textContent=money(stockValue);
 const type=$("bilanType")?.value||"global";
 if(type==="global"){
  $("bilanTable").innerHTML=table(["البيان","القيمة"],[
   "<tr><td>مجموع المبيعات خلال الفترة</td><td><strong>"+money(totalV)+"</strong></td></tr>",
   "<tr><td>مجموع المشتريات خلال الفترة</td><td><strong>"+money(totalA)+"</strong></td></tr>",
   "<tr><td>الفرق بين المبيعات والمشتريات (قبل المصاريف)</td><td><strong>"+money(totalV-totalA)+"</strong></td></tr>",
   "<tr><td>المصاريف خلال الفترة</td><td><strong>"+money(totalE)+"</strong></td></tr>",
   "<tr><td>الصافي التقديري بعد المصاريف</td><td><strong>"+money(totalV-totalA-totalE)+"</strong></td></tr>",
   "<tr><td>القيمة التقديرية الحالية للمخزون</td><td><strong>"+money(stockValue)+"</strong></td></tr>",
   "<tr><td>عدد عمليات البيع</td><td>"+ventes.length+"</td></tr>",
   "<tr><td>عدد عمليات الشراء</td><td>"+achats.length+"</td></tr>"
  ]);
  return;
 }
 const labels={mois:"الشهر",employe:"الموظف",zone:"المنطقة",produit:"المنتج",fournisseur:"المورد"};
 const groups={};
 for(const op of ops){
  const key=type==="mois"?(String(op.date||"").slice(0,7)||"غير محدد"):(op[type]||"غير محدد");
  if(!groups[key])groups[key]={count:0,qty:0,total:0,sales:0,purchases:0};
  groups[key].count++;groups[key].qty+=Number(op.quantite)||0;groups[key].total+=Number(op.total)||0;
  if(op.type==="vente")groups[key].sales+=Number(op.total)||0;else if(op.type==="achat")groups[key].purchases+=Number(op.total)||0;
 }
 const rows=Object.entries(groups).sort((a,b)=>b[1].sales-a[1].sales).map(([key,v])=>"<tr><td>"+esc(key)+"</td><td>"+v.count+"</td><td>"+v.qty.toLocaleString("fr-FR")+"</td><td>"+money(v.sales)+"</td><td>"+money(v.purchases)+"</td><td><strong>"+money(v.total)+"</strong></td></tr>");
 $("bilanTable").innerHTML=rows.length?table([labels[type],"عدد العمليات","الكمية","المبيعات","المشتريات","المجموع"],rows):'<p class="muted">لا توجد بيانات ضمن الفترة المحددة.</p>';
}
function exportBilanCSV(){
 const ops=getBilanOperations(),rows=[["التاريخ","النوع","الموظف","المورد","المنطقة","المنتج","الكمية","المجموع"]];
 for(const x of ops)rows.push([x.date,x.type==="achat"?"شراء":"بيع",x.employe||"",x.fournisseur||"",x.zone||"",x.produit,x.quantite,x.total]);
 const csv="\uFEFF"+rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
 const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download="menarat-bilan-"+new Date().toISOString().slice(0,10)+".csv";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
 toast("تم تجهيز ملف الحصيلة بصيغة CSV المتوافقة مع Excel");
}
function printBilan(){document.body.classList.add("printing-bilan");window.print();setTimeout(()=>document.body.classList.remove("printing-bilan"),800)}

function renderExpenses(){
 const list=state.data.expenses||[];
 const total=list.reduce((s,x)=>s+(Number(x.amount)||0),0);
 $("expensesTotal").textContent=money(total);$("expensesCount").textContent=list.length;
 $("expensesTable").innerHTML=table(["التاريخ","التصنيف","التفاصيل","المبلغ","سجل بواسطة","إجراء"],list.map(x=>'<tr><td>'+esc(x.date)+'</td><td>'+esc(x.category)+'</td><td>'+esc(x.description||"—")+'</td><td>'+money(x.amount)+'</td><td>'+esc(x.created_by)+'</td><td><button class="danger" data-delete-expense="'+esc(x.id)+'">حذف</button></td></tr>'));
}
function renderDebts(){
 const list=state.data.debts||[];
 const receivable=list.filter(x=>x.type==="receivable").reduce((sum,x)=>sum+Math.max(0,Number(x.total_amount)-Number(x.paid_amount)),0);
 const payable=list.filter(x=>x.type==="payable").reduce((sum,x)=>sum+Math.max(0,Number(x.total_amount)-Number(x.paid_amount)),0);
 const open=list.filter(x=>Number(x.total_amount)>Number(x.paid_amount));
 $("debtsReceivable").textContent=money(receivable);$("debtsPayable").textContent=money(payable);$("debtsOpenCount").textContent=open.length;
 $("debtsTable").innerHTML=table(["النوع","الاسم","الإجمالي","المؤدى","المتبقي","الاستحقاق","ملاحظات","الإجراء"],list.map(x=>{
  const remaining=Math.max(0,Number(x.total_amount)-Number(x.paid_amount));
  const type=x.type==="receivable"?"لنا عنده":"علينا له";
  const actions=(remaining>0?'<button class="outline" data-debt-pay="'+esc(x.id)+'">تسجيل أداء</button> ':'<span class="pill">مكتمل</span> ')+'<button class="danger" data-debt-delete="'+esc(x.id)+'">حذف</button>';
  return '<tr><td>'+type+'</td><td>'+esc(x.person)+'</td><td>'+money(x.total_amount)+'</td><td>'+money(x.paid_amount)+'</td><td><strong>'+money(remaining)+'</strong></td><td>'+esc(x.due_date||"—")+'</td><td>'+esc(x.notes||"—")+'</td><td>'+actions+'</td></tr>';
 }));
}

function renderCash(){
 const list=state.data.cashTransactions||[];
 const balance=list.reduce((sum,x)=>sum+(x.type==="income"||x.type==="opening"?Number(x.amount):-Number(x.amount)),0);
 const today=new Date(),todayKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
 const todayIn=list.filter(x=>x.date===todayKey&&(x.type==="income"||x.type==="opening")).reduce((s,x)=>s+Number(x.amount),0);
 const todayOut=list.filter(x=>x.date===todayKey&&x.type==="expense").reduce((s,x)=>s+Number(x.amount),0);
 $("cashBalance").textContent=money(balance);$("cashTodayIn").textContent=money(todayIn);$("cashTodayOut").textContent=money(todayOut);
 $("cashTable").innerHTML=table(["التاريخ","نوع الحركة","التصنيف","التفاصيل","المبلغ","سجل بواسطة","إجراء"],list.map(x=>{
  const label=x.type==="opening"?"رصيد افتتاحي":x.type==="income"?"إيداع / مداخيل":"سحب / مصروف";
  const amount=(x.type==="expense"?"−":"+")+money(x.amount);
  return '<tr><td>'+esc(x.date)+'</td><td>'+label+'</td><td>'+esc(x.category||"—")+'</td><td>'+esc(x.description||"—")+'</td><td><strong>'+amount+'</strong></td><td>'+esc(x.created_by)+'</td><td><button class="danger" data-delete-cash="'+esc(x.id)+'">حذف</button></td></tr>';
 }));
}

function initBulkInvoiceExport(){
 const history=$("page-history"),filters=history?.querySelector(".history-filters");
 if(!history||!filters)return;
 const panel=document.createElement("div");
 panel.className="panel toolbar";
 panel.style.cssText="display:flex;flex-wrap:wrap;align-items:end;gap:12px;margin:12px 0";
 panel.innerHTML='<div><label for="bulkInvoiceFrom">من تاريخ</label><input id="bulkInvoiceFrom" type="date"></div><div><label for="bulkInvoiceTo">إلى تاريخ</label><input id="bulkInvoiceTo" type="date"></div><div><label for="bulkInvoiceType">نوع العمليات</label><select id="bulkInvoiceType"><option value="">البيع والشراء</option><option value="vente">البيع فقط</option><option value="achat">الشراء فقط</option></select></div><div><label for="bulkInvoiceSupplier">المورد (للمشتريات)</label><select id="bulkInvoiceSupplier"><option value="">جميع الموردين</option></select></div><button id="bulkInvoicePdfBtn" class="primary" type="button">استخراج PDF مجمّع</button><span id="bulkInvoiceStatus" class="muted" aria-live="polite">اختار الفترة ونوع العمليات والمورد.</span>';
 filters.before(panel);
 const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
 const monthStart=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),"01"].join("-");
 $("bulkInvoiceFrom").value=monthStart;$("bulkInvoiceTo").value=today;
 const supplierSelect=$("bulkInvoiceSupplier");
 const refreshSupplierOptions=()=>{
  const previous=supplierSelect.value;
  const supplierNames=new Set([...(state.data.fournisseurs||[]).map(x=>typeof x==="string"?x:(x.nom||x.name||x.fournisseur||"")),...(state.data.operations||[]).filter(x=>x.type==="achat").map(x=>x.fournisseur||"")].map(x=>String(x||"").trim()).filter(Boolean));
  supplierSelect.replaceChildren(new Option("جميع الموردين",""));
  [...supplierNames].sort((a,b)=>a.localeCompare(b,"ar")).forEach(name=>supplierSelect.add(new Option(name,name)));
  if([...supplierSelect.options].some(option=>option.value===previous))supplierSelect.value=previous;
 };
 supplierSelect.addEventListener("focus",refreshSupplierOptions);
 const update=()=>{
  refreshSupplierOptions();
  const from=$("bulkInvoiceFrom").value,to=$("bulkInvoiceTo").value,type=$("bulkInvoiceType").value,supplier=supplierSelect.value;
  supplierSelect.disabled=type==="vente";
  if(from&&to&&from>to){$("bulkInvoiceStatus").textContent="تاريخ البداية يجب أن يكون قبل تاريخ النهاية.";return}
  const selected=(state.data.operations||[]).filter(x=>(!from||String(x.date||"").slice(0,10)>=from)&&(!to||String(x.date||"").slice(0,10)<=to)&&(!type||x.type===type)&&(type!=="achat"||!supplier||String(x.fournisseur||"")===supplier));
  const ids=new Set(selected.map(x=>String(x.factureId||x.id)));
  const total=selected.reduce((s,x)=>s+(Number(x.total)||0),0);
  $("bulkInvoiceStatus").textContent=ids.size+" فاتورة / عملية — "+selected.length+" سطر — "+money(total);
 };
 ["bulkInvoiceFrom","bulkInvoiceTo","bulkInvoiceType","bulkInvoiceSupplier"].forEach(id=>$(id).addEventListener("change",update));
 $("bulkInvoicePdfBtn").addEventListener("click",printInvoicesByPeriod);
 update();
}
function printInvoicesByPeriod(){
 const from=$("bulkInvoiceFrom")?.value||"",to=$("bulkInvoiceTo")?.value||"",type=$("bulkInvoiceType")?.value||"",supplier=$("bulkInvoiceSupplier")?.value||"";
 if(!from||!to)return toast("اختار تاريخ البداية والنهاية أولاً");
 if(from>to)return toast("تاريخ البداية يجب أن يكون قبل تاريخ النهاية");
 const filtered=(state.data.operations||[]).filter(x=>String(x.date||"").slice(0,10)>=from&&String(x.date||"").slice(0,10)<=to&&(!type||x.type===type)&&(type!=="achat"||!supplier||String(x.fournisseur||"")===supplier));
 const grouped=new Map();
 for(const row of filtered){
  const id=String(row.factureId||row.id);
  if(!grouped.has(id))grouped.set(id,[]);
  grouped.get(id).push(row);
 }
 if(!grouped.size)return toast("ما كايناش عمليات فهاد الفترة المحددة");
 const invoices=[...grouped.entries()].map(([id,rows])=>({id,rows,first:rows[0],total:rows.reduce((s,x)=>s+(Number(x.total)||0),0)})).sort((a,b)=>String(a.first.date||"").localeCompare(String(b.first.date||"")));
 const sales=invoices.filter(x=>x.first.type==="vente"),purchases=invoices.filter(x=>x.first.type==="achat");
 const sum=list=>list.reduce((s,x)=>s+x.total,0),grandTotal=sum(invoices);
 const typeLabel=type==="vente"?"فواتير البيع":type==="achat"?"فواتير الشراء":"فواتير البيع والشراء";
 const supplierLabel=type==="achat"&&supplier?" — المورد: "+supplier:"";
 const pages=invoices.map((invoice,index)=>{
  const first=invoice.first,isPurchase=first.type==="achat",ref=first.invoiceRef||invoice.id;
  const lines=invoice.rows.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.produit)+'</td><td>'+esc(x.unite||"—")+'</td><td>'+esc(x.quantite)+'</td><td>'+money(x.prix)+'</td><td>'+money(x.total)+'</td></tr>').join("");
  return '<section class="invoice-page"><header class="head"><div class="brand-lockup"><img class="company-logo" src="https://raw.githubusercontent.com/jalavaj3333-debug/menarat-alhaouz-gestion/cloudflare-migration/logo.png" alt="شعار منارة الحوز"><div><div class="brand">منارة الحوز</div><div class="muted">وثيقة تفاصيل العملية التجارية</div></div></div><div class="tag">'+(isPurchase?"فاتورة شراء":"فاتورة بيع")+'</div></header><div class="meta"><div><strong>رقم الفاتورة:</strong> '+esc(ref)+'</div><div><strong>التاريخ:</strong> '+esc(first.date||"—")+'</div><div><strong>'+(isPurchase?"المورد:":"الزبون:")+'</strong> '+esc(isPurchase?(first.fournisseur||"—"):(first.customer||"—"))+'</div><div><strong>الموظف:</strong> '+esc(first.employe||"—")+'</div><div><strong>المنطقة:</strong> '+esc(first.zone||"—")+'</div><div><strong>حالة الأداء:</strong> '+esc(first.paiement||"—")+'</div></div><table><thead><tr><th>#</th><th>المنتج</th><th>الوحدة</th><th>الكمية</th><th>ثمن الوحدة</th><th>المجموع</th></tr></thead><tbody>'+lines+'</tbody></table><div class="total"><span>المجموع النهائي</span><span>'+money(invoice.total)+'</span></div><footer class="foot"><span>'+esc(typeLabel)+'</span><span>الفاتورة '+(index+1)+' من '+invoices.length+'</span></footer></section>';
 }).join("");
 const w=window.open("","_blank","width=1000,height=750");
 if(!w)return toast("السماح بالنوافذ المنبثقة ضروري لإنشاء PDF");
 const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>فواتير مجمعة '+esc(from)+' - '+esc(to)+'</title><style>*{box-sizing:border-box}body{font-family:Arial,Tahoma,sans-serif;color:#17202a;margin:0;padding:24px;direction:rtl}.actions{margin-bottom:18px;text-align:left}button{padding:10px 20px;background:#17202a;color:#fff;border:0;border-radius:6px;cursor:pointer}.summary{padding:18px;border:2px solid #b58a35;border-radius:10px;margin-bottom:24px}.summary h1{margin:0 0 12px;font-size:24px}.summary-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.summary-grid div{padding:10px;background:#f4f5f7;border-radius:6px}.head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #b58a35;padding-bottom:18px;margin-bottom:22px}.brand-lockup{display:flex;align-items:center;gap:14px}.company-logo{width:72px;height:72px;object-fit:contain}.brand{font-size:25px;font-weight:700}.muted{color:#667085;font-size:13px}.tag{border:1px solid #b58a35;padding:8px 14px;border-radius:8px;font-weight:bold}.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;margin:20px 0}.meta div{padding:8px 0;border-bottom:1px solid #e5e7eb}table{width:100%;border-collapse:collapse;margin-top:22px}th,td{border:1px solid #d7dce2;padding:10px 8px;text-align:right;font-size:12px}th{background:#f2f4f7}.total{margin:20px 0 0 auto;width:300px;border:2px solid #b58a35;border-radius:8px;padding:14px;font-size:18px;font-weight:bold;display:flex;justify-content:space-between}.foot{margin-top:40px;display:flex;justify-content:space-between;color:#667085;font-size:12px}.invoice-page{break-before:page;page-break-before:always}.invoice-page:first-of-type{break-before:auto;page-break-before:auto}@page{size:A4;margin:14mm}@media print{body{padding:0}.actions{display:none}.summary{break-after:page;page-break-after:always}}</style></head><body><div class="actions"><button onclick="window.print()">طباعة / حفظ PDF</button></div><section class="summary"><h1>منارة الحوز — '+esc(typeLabel)+esc(supplierLabel)+'</h1><p>الفترة: '+esc(from)+' إلى '+esc(to)+'</p><div class="summary-grid"><div>عدد الفواتير: <strong>'+invoices.length+'</strong></div><div>عدد فواتير البيع: <strong>'+sales.length+'</strong></div><div>مجموع البيع: <strong>'+money(sum(sales))+'</strong></div><div>عدد فواتير الشراء: <strong>'+purchases.length+'</strong></div><div>مجموع الشراء: <strong>'+money(sum(purchases))+'</strong></div><div>المجموع الإجمالي للعمليات: <strong>'+money(grandTotal)+'</strong></div></div></section>'+pages+'<script>window.addEventListener("load",()=>{const imgs=[...document.images];Promise.all(imgs.map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=i.onerror=r}))).then(()=>setTimeout(()=>window.print(),250))})<\/script></body></html>';
 w.document.open();w.document.write(html);w.document.close();
}

function printInvoice(id){
 const rows=(state.data.operations||[]).filter(x=>String(x.factureId)===String(id));
 if(!rows.length)return toast("العملية غير موجودة");
 const first=rows[0],isPurchase=first.type==="achat",ref=first.invoiceRef||id;
 const total=rows.reduce((sum,x)=>sum+(Number(x.total)||0),0);
 const lines=rows.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.produit)+'</td><td>'+esc(x.unite||"—")+'</td><td>'+esc(x.quantite)+'</td><td>'+money(x.prix)+'</td><td>'+money(x.total)+'</td></tr>').join("");
 const w=window.open("","_blank","width=900,height=700");
 if(!w)return toast("السماح بالنوافذ المنبثقة ضروري لطباعة الفاتورة");
 const title=isPurchase?"فاتورة شراء":"فاتورة بيع";
 const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' '+esc(ref)+'</title><style>*{box-sizing:border-box}body{font-family:Arial,Tahoma,sans-serif;color:#17202a;margin:0;padding:28px;direction:rtl}.head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #b58a35;padding-bottom:18px;margin-bottom:22px}.brand-lockup{display:flex;align-items:center;gap:14px}.company-logo{width:72px;height:72px;object-fit:contain}.brand{font-size:25px;font-weight:700}.muted{color:#667085;font-size:13px}.tag{border:1px solid #b58a35;padding:8px 14px;border-radius:8px;font-weight:bold}.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;margin:20px 0}.meta div{padding:8px 0;border-bottom:1px solid #e5e7eb}table{width:100%;border-collapse:collapse;margin-top:22px}th,td{border:1px solid #d7dce2;padding:11px 9px;text-align:right;font-size:13px}th{background:#f2f4f7}.total{margin:20px 0 0 auto;width:300px;border:2px solid #b58a35;border-radius:8px;padding:14px;font-size:19px;font-weight:bold;display:flex;justify-content:space-between}.foot{margin-top:55px;display:flex;justify-content:space-between;color:#667085;font-size:12px}.actions{margin-bottom:18px;text-align:left}button{padding:9px 18px;background:#17202a;color:white;border:0;border-radius:6px;cursor:pointer}@page{size:A4;margin:14mm}@media print{body{padding:0}.actions{display:none}}</style></head><body><div class="actions"><button onclick="window.print()">طباعة / حفظ PDF</button></div><header class="head"><div class="brand-lockup"><img class="company-logo" src="https://raw.githubusercontent.com/jalavaj3333-debug/menarat-alhaouz-gestion/cloudflare-migration/logo.png" alt="شعار منارة الحوز"><div><div class="brand">منارة الحوز</div><div class="muted">وثيقة تفاصيل العملية التجارية</div></div></div><div class="tag">'+title+'</div></header><section class="meta"><div><strong>رقم الفاتورة:</strong> '+esc(ref)+'</div><div><strong>التاريخ:</strong> '+esc(first.date||"—")+'</div><div><strong>'+(isPurchase?"المورد:":"الزبون:")+'</strong> '+esc(isPurchase?(first.fournisseur||"—"):(first.customer||"—"))+'</div><div><strong>الموظف:</strong> '+esc(first.employe||"—")+'</div><div><strong>المنطقة:</strong> '+esc(first.zone||"—")+'</div><div><strong>حالة الأداء:</strong> '+esc(first.paiement||"—")+'</div></section><table><thead><tr><th>#</th><th>المنتج</th><th>الوحدة</th><th>الكمية</th><th>ثمن الوحدة</th><th>المجموع</th></tr></thead><tbody>'+lines+'</tbody></table><div class="total"><span>المجموع النهائي</span><span>'+money(total)+'</span></div><footer class="foot"><span>شكراً على ثقتكم</span><span>تم إنشاء هذه الوثيقة من نظام منارة الحوز</span></footer><script>window.addEventListener("load",()=>{const imgs=[...document.images];Promise.all(imgs.map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=i.onerror=r}))).then(()=>setTimeout(()=>window.print(),250))})<\/script></body></html>';
 w.document.open();w.document.write(html);w.document.close();
}
async function editInvoice(id){
 if(!isAdmin())return toast("التعديل متاح للمدير فقط");
 const rows=(state.data.operations||[]).filter(x=>String(x.factureId)===String(id));
 if(!rows.length)return toast("العملية غير موجودة");
 const first=rows[0], ref=first.invoiceRef||id, type=first.type==="achat"?"الشراء":"البيع";
 const ask=(label,value)=>prompt(label,value??"");
 const date=ask("تاريخ "+type,first.date);if(date===null)return;
 const zone=ask("المنطقة",first.zone||"");if(zone===null)return;
 const employeeName=ask("اسم الموظف",first.employe||"");if(employeeName===null)return;
 const supplier=first.type==="achat"?ask("اسم المورد",first.fournisseur||""):(first.fournisseur||"");
 if(supplier===null)return;
 const customer=first.type==="vente"?ask("اسم الزبون",first.customer||""):(first.customer||"");
 if(customer===null)return;
 const payment=ask("حالة الأداء",first.paiement||"-");if(payment===null)return;
 const lines=[];
 for(let i=0;i<rows.length;i++){
  const row=rows[i];
  const product=ask("المنتج في السطر "+(i+1),row.produit);if(product===null)return;
  const quantityText=ask("الكمية — "+product,row.quantite);if(quantityText===null)return;
  const priceText=ask("ثمن الوحدة — "+product,row.prix);if(priceText===null)return;
  lines.push({product,quantity:Number(quantityText),price:Number(priceText)});
 }
 if(!confirm("تأكيد تعديل العملية "+ref+"؟ سيتم إعادة حساب المخزون تلقائياً وتسجيل التعديل في سجل المراجعة."))return;
 try{
  await api("/invoices/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({date,zone,employeeName,supplier,customer,payment,lines})});
  await loadState();toast("تم تعديل العملية وتصحيح المخزون بنجاح");
 }catch(e){toast(e.message)}
}
async function deleteInvoice(id){
 const invoice=(state.data.operations||[]).find(x=>String(x.factureId)===String(id));
 if(!invoice)return toast("العملية غير موجودة");
 const ref=invoice.invoiceRef||invoice.factureId;
 const type=invoice.type==="achat"?"الشراء":"البيع";
 if(!confirm("واش متأكد من حذف "+type+" رقم "+ref+"؟\\nسيتم تعديل المخزون تلقائياً حسب نوع العملية."))return;
 try{
  await api("/invoices/"+encodeURIComponent(id),{method:"DELETE"});
  await loadState();
  toast("تم حذف العملية وتعديل المخزون بنجاح");
 }catch(e){toast(e.message)}
}
async function deleteCashMovement(id){
 if(!confirm("واش متأكد من حذف هاد الحركة من سجل الصندوق؟"))return;
 try{await api("/cash-transactions/"+encodeURIComponent(id),{method:"DELETE"});await loadState();toast("تم حذف حركة الصندوق")}catch(e){toast(e.message)}
}

async function addDebtPayment(id){
 const amountText=prompt("مبلغ الأداء (DH)");if(amountText===null)return;
 const amount=Number(amountText);if(!Number.isFinite(amount)||amount<=0)return toast("أدخل مبلغاً صحيحاً");
 const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
 const note=prompt("ملاحظة حول الأداء (اختياري)")||"";
 try{await api("/debts/"+encodeURIComponent(id)+"/payment",{method:"POST",body:JSON.stringify({amount,date,note})});await loadState();toast("تم تسجيل الأداء")}catch(e){toast(e.message)}
}
async function deleteDebt(id){
 if(!confirm("واش متأكد من حذف سجل الدين؟"))return;
 try{await api("/debts/"+encodeURIComponent(id),{method:"DELETE"});await loadState();toast("تم حذف الدين")}catch(e){toast(e.message)}
}
function renderStockAlerts(){
 const limit=Math.max(0,Number($("stockAlertLimit")?.value??5)||0);
 const products=(state.data.produits||[]).map(p=>({...p,stockNumber:Number(p.stock)||0})).filter(p=>p.stockNumber<=limit).sort((a,b)=>a.stockNumber-b.stockNumber||String(a.nom).localeCompare(String(b.nom)));
 const out=products.filter(p=>p.stockNumber<=0).length;
 const low=products.length-out;
 $("stockOutCount").textContent=out;
 $("stockLowCount").textContent=low;
 $("stockAlertCount").textContent=products.length;
 $("stockAlertsTable").innerHTML=table(["المنتج","الوحدة","المخزون الحالي","الحالة","المورد"],products.map(p=>'<tr><td>'+esc(p.nom)+'</td><td>'+esc(p.unite||"—")+'</td><td><strong>'+esc(p.stockNumber)+'</strong></td><td><span class="pill '+(p.stockNumber<=0?'buy':'')+'">'+(p.stockNumber<=0?'نفد المخزون':'مخزون منخفض')+'</span></td><td>'+esc(p.fournisseur||"—")+'</td></tr>'));
}
function renderAuditLogs(){
 const rows=state.data.auditLogs||[],q=($("auditSearch")?.value||"").trim().toLocaleLowerCase(),action=$("auditAction")?.value||"",from=$("auditFrom")?.value||"",to=$("auditTo")?.value||"";
 const labels={create:"إضافة",edit:"تعديل",delete:"حذف",deactivate:"تعطيل",payment:"أداء",adjust:"جرد",import:"استيراد"};
 const entityLabels={invoice:"فاتورة",expense:"مصروف",debt:"دين",cash:"الصندوق",inventory:"المخزون",products:"منتج",employees:"موظف",zones:"منطقة",suppliers:"مورد",customers:"زبون"};
 const filtered=rows.filter(x=>{if(action&&x.action!==action)return false;const date=String(x.createdAt||"").slice(0,10);if(from&&date<from)return false;if(to&&date>to)return false;return !q||[x.actorName,x.summary,x.entityId,x.entityType].join(" ").toLocaleLowerCase().includes(q)});
 $("auditLogCount").textContent=filtered.length+" / "+rows.length;
 $("auditLogsTable").innerHTML=table(["التاريخ والوقت","المستخدم","العملية","القسم","التفاصيل","المعرف"],filtered.map(x=>'<tr><td>'+esc(String(x.createdAt||"").replace("T"," ").slice(0,19))+'</td><td>'+esc(x.actorName||"—")+'</td><td><span class="pill">'+esc(labels[x.action]||x.action)+'</span></td><td>'+esc(entityLabels[x.entityType]||x.entityType)+'</td><td>'+esc(x.summary||"—")+'</td><td><small>'+esc(x.entityId||"—")+'</small></td></tr>'));
}
function renderInventoryMovements(){
 const rows=state.data.inventoryMovements||[];
 const q=($("inventorySearch")?.value||"").trim().toLocaleLowerCase();
 const type=$("inventoryType")?.value||"";
 const from=$("inventoryFrom")?.value||"",to=$("inventoryTo")?.value||"";
 const filtered=rows.filter(x=>{
  if(type&&x.type!==type)return false;
  const date=String(x.date||"").slice(0,10);
  if(from&&date<from)return false;if(to&&date>to)return false;
  return !q||[x.productName,x.reference,x.reason,x.createdBy].join(" ").toLocaleLowerCase().includes(q);
 });
 const inbound=filtered.filter(x=>x.type==="achat").reduce((n,x)=>n+Number(x.quantity||0),0);
 const outbound=filtered.filter(x=>x.type==="vente").reduce((n,x)=>n+Number(x.quantity||0),0);
 $("inventoryMovementCount").textContent=filtered.length;
 $("inventoryInbound").textContent=inbound.toLocaleString("fr-FR");
 $("inventoryOutbound").textContent=outbound.toLocaleString("fr-FR");
 $("inventoryMovementsTable").innerHTML=table(["التاريخ","المنتج","نوع الحركة","الكمية","قبل","بعد","المرجع / السبب","المستخدم"],filtered.map(x=>{
  const label=x.type==="achat"?"دخول شراء":x.type==="vente"?"خروج بيع":"تعديل جرد";
  const pill=x.type==="vente"?"":"buy";
  return '<tr><td>'+esc(x.date)+'</td><td><strong>'+esc(x.productName)+'</strong></td><td><span class="pill '+pill+'">'+label+'</span></td><td>'+esc(x.quantity)+'</td><td>'+esc(x.stockBefore)+'</td><td>'+esc(x.stockAfter)+'</td><td>'+esc(x.reference||"—")+(x.reason?'<small class="muted inventory-reason">'+esc(x.reason)+'</small>':"")+'</td><td>'+esc(x.createdBy)+'</td></tr>';
 }));
}
function renderProducts(){const q=($("productSearch")?.value||"").toLowerCase();const list=state.data.produits.filter(p=>p.nom.toLowerCase().includes(q));$("productsTable").innerHTML=table(["المنتج","الوحدة","الثمن","المخزون","المورد",...(isAdmin()?["إجراء"]:[])],list.map(p=>'<tr><td>'+esc(p.nom)+'</td><td>'+esc(p.unite)+'</td><td>'+money(p.prix)+'</td><td>'+esc(p.stock)+'</td><td>'+esc(p.fournisseur||"—")+'</td>'+(isAdmin()?'<td><button class="outline" data-edit-product="'+esc(p.id)+'">تعديل</button> <button class="danger" data-delete="products" data-id="'+esc(p.id)+'">حذف</button></td>':"")+'</tr>'))}
function getFilteredOperations(){
  const q=($("historySearch")?.value||"").trim().toLocaleLowerCase();
  const type=$("historyType")?.value||"";
  const from=$("historyFrom")?.value||"";
  const to=$("historyTo")?.value||"";
  return [...state.data.operations].filter(x=>{
    if(type&&x.type!==type)return false;
    const date=String(x.date||"");
    if(from&&date<from)return false;
    if(to&&date>to)return false;
    const haystack=[x.invoiceRef,x.factureId,x.produit,x.employe,x.fournisseur,x.zone].join(" ").toLocaleLowerCase();
    return !q||haystack.includes(q);
  }).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function renderHistory(){
  const ops=getFilteredOperations();
  const total=ops.reduce((sum,x)=>sum+(Number(x.total)||0),0);
  $("historySummary").textContent=ops.length+" سطر من العمليات — المجموع: "+money(total);
  const shownInvoices=new Set();
  $("historyTable").innerHTML=table(["التاريخ","رقم الفاتورة","النوع","الزبون","الموظف / المورد","المنطقة","المنتج","الكمية","المجموع",...(isAdmin()?["الإجراء"]:[])],ops.map(x=>{
    const first=!shownInvoices.has(String(x.factureId));
    shownInvoices.add(String(x.factureId));
    const action=first?'<button class="outline" data-print-invoice="'+esc(x.factureId)+'">PDF</button> '+(isAdmin()?'<button class="outline" data-edit-invoice="'+esc(x.factureId)+'">تعديل</button> <button class="danger" data-delete-invoice="'+esc(x.factureId)+'">حذف العملية</button>':""):(isAdmin()?"—":"");
    return '<tr><td>'+esc(x.date)+'</td><td>'+esc(x.invoiceRef||x.factureId)+'</td><td><span class="pill '+(x.type==="achat"?"buy":"")+'">'+(x.type==="achat"?"شراء":"بيع")+'</span></td><td>'+esc(x.customer||"—")+'</td><td>'+esc(x.employe||x.fournisseur||"—")+'</td><td>'+esc(x.zone||"—")+'</td><td>'+esc(x.produit)+'</td><td>'+esc(x.quantite)+'</td><td>'+money(x.total)+'</td>'+(isAdmin()?'<td>'+action+'</td>':"")+'</tr>';
  }));
}
function renderCustomers(){
 const list=state.data.customers||[];
 const q=($("customerSearch")?.value||"").trim().toLocaleLowerCase();
 const filtered=list.filter(x=>[x.name,x.phone,x.address].join(" ").toLocaleLowerCase().includes(q));
 $("customersCount").textContent=list.length;
 $("customersTable").innerHTML=table(["الاسم","الهاتف","العنوان","ملاحظات","الإجراء"],filtered.map(x=>'<tr><td><strong>'+esc(x.name)+'</strong></td><td>'+esc(x.phone||"—")+'</td><td>'+esc(x.address||"—")+'</td><td>'+esc(x.notes||"—")+'</td><td><button class="outline" data-edit-customer="'+esc(x.id)+'">تعديل</button> <button class="danger" data-delete="customers" data-id="'+esc(x.id)+'">تعطيل</button></td></tr>'));
}
async function editCustomer(id){
 const customer=(state.data.customers||[]).find(x=>String(x.id)===String(id));if(!customer)return;
 const name=prompt("اسم الزبون",customer.name||"");if(name===null)return;
 const phone=prompt("رقم الهاتف",customer.phone||"");if(phone===null)return;
 const address=prompt("العنوان",customer.address||"");if(address===null)return;
 const notes=prompt("ملاحظات",customer.notes||"");if(notes===null)return;
 if(!name.trim())return toast("اسم الزبون مطلوب");
 try{await api("/admin/customers/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({name:name.trim(),phone,address,notes})});await loadState();toast("تم تحديث بيانات الزبون")}catch(e){toast(e.message)}
}
function renderNamedLists(){
 const cfg=[["employeesTable",state.data.employes,"employees"],["zonesTable",state.data.zones,"zones"],["suppliersTable",state.data.fournisseurs,"suppliers"]];
 for(const [id,items,resource] of cfg){
  const rows=items.map(x=>{
   const name=x.nom||x.name||x,itemId=typeof x==="object"?x.id:"";
   const edit=resource==="employees"?'<button class="outline" data-edit-employee="'+esc(itemId)+'">تعديل</button> ':resource==="suppliers"?'<button class="outline" data-edit-supplier="'+esc(itemId)+'">تعديل</button> ':"";
   const actions=isAdmin()?'<td>'+edit+'<button class="danger" data-delete="'+resource+'" data-id="'+esc(itemId)+'">تعطيل</button></td>':"";
   return resource==="suppliers"?'<tr><td>'+esc(name)+'</td><td>'+esc(x.tel||x.phone||"—")+'</td>'+actions+'</tr>':'<tr><td>'+esc(name)+'</td>'+actions+'</tr>';
  });
  $(id).innerHTML=table(resource==="suppliers"?(isAdmin()?["الاسم","الهاتف","إجراء"]:["الاسم","الهاتف"]):(isAdmin()?["الاسم","إجراء"]:["الاسم"]),rows);
 }
}
async function editNamed(resource,id){
 const item=(resource==="employees"?state.data.employes:state.data.fournisseurs).find(x=>String(x.id)===String(id));
 if(!item)return toast("العنصر غير موجود");
 const currentName=item.name||item.nom||"";
 const name=prompt(resource==="employees"?"اسم الموظف":"اسم المورد",currentName);
 if(name===null)return;
 if(!name.trim())return toast("الاسم مطلوب");
 const payload={name:name.trim()};
 if(resource==="suppliers"){
  const phone=prompt("رقم الهاتف",item.phone||item.tel||"");
  if(phone===null)return;
  payload.phone=phone.trim();
 }
 try{
  await api("/admin/"+resource+"/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify(payload)});
  await loadState();
  toast(resource==="employees"?"تم تحديث اسم الموظف بنجاح":"تم تحديث بيانات المورد بنجاح");
 }catch(e){toast(e.message)}
}
function refreshSaleOptions(){const fill=(id,items,field)=>$(id).innerHTML=items.map(x=>{const v=typeof x==="string"?x:(x[field]||x.name||x.nom);return '<option value="'+esc(v)+'">'+esc(v)+'</option>'}).join("");fill("saleZone",state.data.zones);fill("saleSupplier",state.data.fournisseurs,"nom");fill("saleEmployee",state.data.employes);$("inventoryAdjustProduct").innerHTML='<option value="">اختر المنتج</option>'+(state.data.produits||[]).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom)+' — '+esc(p.stock)+' متوفر</option>').join("");$("saleCustomer").innerHTML='<option value="">زبون غير محدد</option>'+(state.data.customers||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.phone?' — '+esc(x.phone):'')+'</option>').join("");if(!$("saleLines").children.length)addSaleLine()}
function addSaleLine(){const row=document.createElement("div");row.className="sale-line";row.innerHTML='<select class="line-product" required>'+state.data.produits.map(p=>'<option value="'+esc(p.nom)+'" data-price="'+Number(p.prix||0)+'">'+esc(p.nom)+' — '+esc(p.stock)+' متوفر</option>').join("")+'</select><input class="line-qty" type="number" min="0.01" step="0.01" placeholder="الكمية" required><input class="line-price" type="number" min="0" step="0.01" placeholder="الثمن" '+(isAdmin()?'':'readonly')+'><button type="button" class="danger remove-line">×</button>';row.querySelector(".line-product").addEventListener("change",()=>{row.querySelector(".line-price").value=row.querySelector(".line-product").selectedOptions[0]?.dataset.price||0;calcTotal()});row.querySelector(".line-qty").addEventListener("input",calcTotal);row.querySelector(".line-price").addEventListener("input",calcTotal);row.querySelector(".remove-line").onclick=()=>{row.remove();calcTotal()};$("saleLines").append(row);row.querySelector(".line-product").dispatchEvent(new Event("change"))}
function calcTotal(){let total=0;document.querySelectorAll(".sale-line").forEach(r=>total+=(Number(r.querySelector(".line-qty").value)||0)*(Number(r.querySelector(".line-price").value)||0));$("saleTotal").textContent=money(total)}
function updateSaleType(){const buy=$("saleType").value==="achat";$("zoneField").classList.toggle("hidden",buy);$("saleCustomerField").classList.toggle("hidden",buy);$("supplierField").classList.toggle("hidden",!buy);$("employeeField").classList.toggle("hidden",buy||!isAdmin());$("salePayment").parentElement.classList.toggle("hidden",buy);document.querySelectorAll(".sale-line").forEach(row=>{const price=row.querySelector(".line-price");price.readOnly=!buy;if(!buy)price.value=row.querySelector(".line-product").selectedOptions[0]?.dataset.price||0});calcTotal();$("saleMessage").textContent=buy?"الشراء متاح لحساب المدير فقط.":"ثمن البيع يؤخذ من سعر المنتج المسجل في النظام."}
async function editProduct(id){
  const product=state.data.produits.find(p=>String(p.id)===String(id));
  if(!product)return toast("المنتج غير موجود");
  const name=prompt("اسم المنتج",product.nom||"");
  if(name===null)return;
  const unit=prompt("الوحدة",product.unite||"");
  if(unit===null)return;
  const priceText=prompt("ثمن البيع",String(product.prix??0));
  if(priceText===null)return;
  const stockText=prompt("الكمية الحالية بالمخزون",String(product.stock??0));
  if(stockText===null)return;
  const supplier=prompt("المورد (اختياري)",product.fournisseur||"");
  if(supplier===null)return;
  const price=parseDecimalInput(priceText), stock=parseDecimalInput(stockText);
  if(!name.trim()||!Number.isFinite(price)||price<0||!Number.isFinite(stock)||stock<0)return toast("تأكد من الاسم والثمن والكمية؛ المخزون لا يمكن أن يكون سالباً");
  try{
    await api("/admin/products/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({name:name.trim(),unit,price,stock,supplier_name:supplier})});
    await loadState();
    toast("تم تعديل المنتج بنجاح");
  }catch(err){toast(err.message)}
}
async function addNamed(resource){const label={employees:"اسم الموظف",zones:"اسم المنطقة",suppliers:"اسم المورد"}[resource];const name=prompt(label);if(!name?.trim())return;const data={name:name.trim()};if(resource==="employees"){data.email=prompt("البريد الإلكتروني الخاص بالموظف")||"";data.password=prompt("كلمة مرور جديدة (12 حرفاً على الأقل)")||"";if(data.password.length<12)return toast("كلمة المرور خاصها تكون 12 حرفاً على الأقل")}if(resource==="suppliers"){data.phone=prompt("رقم الهاتف (اختياري)")||""}try{await api("/admin/"+resource,{method:"POST",body:JSON.stringify(data)});await loadState();toast(resource==="employees"?"تم إنشاء حساب الموظف بنجاح":"تمت الإضافة بنجاح")}catch(e){toast(e.message)}}
async function deleteItem(button){if(!confirm("واش متأكد من تعطيل هاد العنصر؟"))return;try{let url="/admin/"+button.dataset.delete;if(button.dataset.id)url+="/"+encodeURIComponent(button.dataset.id);else{toast("تعطيل هذا العنصر بالاسم غير مدعوم حالياً.");return}await api(url,{method:"DELETE"});await loadState();toast("تم التعطيل")}catch(e){toast(e.message)}}
$("customerForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const payload={name:$("customerName").value.trim(),phone:$("customerPhone").value.trim(),address:$("customerAddress").value.trim(),notes:$("customerNotes").value.trim()};
 if(!payload.name)return toast("اسم الزبون مطلوب");
 try{await api("/admin/customers",{method:"POST",body:JSON.stringify(payload)});$("customerForm").reset();await loadState();toast("تمت إضافة الزبون بنجاح")}catch(err){toast(err.message)}
});
$("customerSearch").addEventListener("input",renderCustomers);
$("debtForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const payload={type:$("debtType").value,person:$("debtPerson").value.trim(),total:Number($("debtTotal").value),paid:Number($("debtPaid").value||0),dueDate:$("debtDueDate").value,notes:$("debtNotes").value.trim()};
 if(!payload.person||!Number.isFinite(payload.total)||payload.total<=0||!Number.isFinite(payload.paid)||payload.paid<0||payload.paid>payload.total)return toast("تأكد من الاسم والمبالغ");
 try{await api("/debts",{method:"POST",body:JSON.stringify(payload)});$("debtForm").reset();$("debtPaid").value="0";await loadState();toast("تم تسجيل الدين")}catch(err){toast(err.message)}
});

$("cashForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const payload={type:$("cashType").value,date:$("cashDate").value,category:$("cashCategory").value.trim(),description:$("cashDescription").value.trim(),amount:Number($("cashAmount").value)};
 if(!payload.date||!Number.isFinite(payload.amount)||payload.amount<=0)return toast("تأكد من التاريخ والمبلغ");
 try{await api("/cash-transactions",{method:"POST",body:JSON.stringify(payload)});$("cashForm").reset();$("cashDate").value=new Date().toISOString().slice(0,10);$("cashType").value="income";await loadState();toast("تسجلت حركة الصندوق بنجاح")}catch(err){toast(err.message)}
});

$("expenseForm").addEventListener("submit",async e=>{e.preventDefault();const payload={date:$("expenseDate").value,category:$("expenseCategory").value,description:$("expenseDescription").value,amount:Number($("expenseAmount").value)};if(!payload.date||!Number.isFinite(payload.amount)||payload.amount<=0)return toast("تأكد من التاريخ والمبلغ");try{await api("/expenses",{method:"POST",body:JSON.stringify(payload)});$("expenseAmount").value="";$("expenseDescription").value="";await loadState();toast("تسجل المصروف بنجاح")}catch(err){toast(err.message)}});
async function deleteExpense(id){if(!confirm("واش متأكد من حذف هاد المصروف؟"))return;try{await api("/expenses/"+encodeURIComponent(id),{method:"DELETE"});await loadState();toast("تحذف المصروف")}catch(err){toast(err.message)}}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();$("loginError").textContent="";try{const result=await api("/login",{method:"POST",body:JSON.stringify({email:$("email").value,password:$("password").value})});state.user=result.user;showApp()}catch(err){$("loginError").textContent=err.message}});
$("logoutBtn").onclick=async()=>{try{await api("/logout",{method:"POST",body:"{}"})}catch{}state.user=null;notificationSyncReady=false;showLogin()};
$("mainNav").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b)go(b.dataset.page)});
$("downloadBackupBtn")?.addEventListener("click",async()=>{
 const button=$("downloadBackupBtn"),status=$("backupStatus");
 button.disabled=true;status.textContent="جارٍ تجهيز النسخة الاحتياطية…";
 try{
  const backup=await api("/backup");
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  const stamp=new Date().toISOString().slice(0,10);
  link.href=url;link.download="menarat-backup-"+stamp+".json";
  document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
  status.textContent="تم تنزيل النسخة بتاريخ "+new Date().toLocaleString("ar-MA");
  toast("تم تحميل النسخة الاحتياطية");
 }catch(err){status.textContent="تعذر إنشاء النسخة: "+err.message;toast(err.message)}
 finally{button.disabled=false}
});
$("refreshAutomatedBackupBtn")?.addEventListener("click",async()=>{
 const button=$("refreshAutomatedBackupBtn"),status=$("automatedBackupStatus"),link=$("backupRunLink");
 button.disabled=true;status.textContent="جارٍ جلب آخر حالة من GitHub Actions…";link.hidden=true;
 try{
  const endpoint="https://api.github.com/repos/jalavaj3333-debug/menarat-alhaouz-gestion/actions/workflows/manual-d1-backup.yml/runs?branch=cloudflare-migration&per_page=1";
  const response=await fetch(endpoint,{headers:{Accept:"application/vnd.github+json"},cache:"no-store"});
  if(!response.ok)throw new Error(response.status===403?"وصلنا إلى حد طلبات GitHub المؤقت؛ حاول لاحقاً.":"تعذر قراءة حالة GitHub Actions ("+response.status+")");
  const payload=await response.json(),run=payload.workflow_runs?.[0];
  if(!run){status.textContent="ما كاين حتى تشغيل مسجل لهذا الـ workflow.";return}
  const date=run.updated_at||run.created_at;
  const stamp=date?new Date(date).toLocaleString("ar-MA"):"تاريخ غير متوفر";
  const trigger=run.event==="schedule"?"تشغيل مجدول":run.event==="workflow_dispatch"?"تشغيل يدوي":run.event==="push"?"تشغيل بعد تحديث مخصص":"تشغيل ("+(run.event||"غير معروف")+")";
  let label=trigger+" — الحالة: "+(run.status||"غير معروفة");
  if(run.status==="completed")label=trigger+" — "+(run.conclusion==="success"?"اكتمل بنجاح":"انتهى دون نجاح: "+(run.conclusion||"بدون نتيجة"));
  else if(run.status==="in_progress")label=trigger+" — قيد التنفيذ حالياً";
  else if(run.status==="queued")label=trigger+" — في قائمة الانتظار";
  status.textContent=label+" — "+stamp+" — Run #"+run.run_number;
  if(typeof run.html_url==="string"&&run.html_url.startsWith("https://github.com/")){
   link.href=run.html_url;link.hidden=false;
  }
 }catch(err){status.textContent="تعذر تحديث الحالة: "+err.message}
 finally{button.disabled=false}
});
$("markAllNotificationsRead")?.addEventListener("click",()=>{const stored=readNotificationState();for(const item of buildNotifications())if(!stored.read.includes(item.id))stored.read.push(item.id);saveNotificationState(stored);renderNotifications();toast("تم تعليم جميع الإشعارات كمقروءة")});
document.querySelectorAll("[data-notification-filter]").forEach(btn=>btn.addEventListener("click",()=>{notificationFilter=btn.dataset.notificationFilter;document.querySelectorAll("[data-notification-filter]").forEach(x=>x.classList.toggle("active",x===btn));renderNotifications()}));
document.addEventListener("click",e=>{const notifRead=e.target.closest("[data-notification-read]");if(notifRead)updateNotificationState(notifRead.dataset.notificationRead,"read");const notifDismiss=e.target.closest("[data-notification-dismiss]");if(notifDismiss)updateNotificationState(notifDismiss.dataset.notificationDismiss,"dismiss");const notifGo=e.target.closest("[data-notification-go]");if(notifGo){const item=buildNotifications().find(x=>x.action===notifGo.dataset.notificationGo&&x.id);if(item)updateNotificationState(item.id,"read");go(notifGo.dataset.notificationGo)}const customerEdit=e.target.closest("[data-edit-customer]");if(customerEdit)editCustomer(customerEdit.dataset.editCustomer);const employeeEdit=e.target.closest("[data-edit-employee]");if(employeeEdit)editNamed("employees",employeeEdit.dataset.editEmployee);const supplierEdit=e.target.closest("[data-edit-supplier]");if(supplierEdit)editNamed("suppliers",supplierEdit.dataset.editSupplier);const pay=e.target.closest("[data-debt-pay]");if(pay)addDebtPayment(pay.dataset.debtPay);const debt=e.target.closest("[data-debt-delete]");if(debt)deleteDebt(debt.dataset.debtDelete);const invoicePrint=e.target.closest("[data-print-invoice]");if(invoicePrint)printInvoice(invoicePrint.dataset.printInvoice);const invoiceEdit=e.target.closest("[data-edit-invoice]");if(invoiceEdit)editInvoice(invoiceEdit.dataset.editInvoice);const invoiceDelete=e.target.closest("[data-delete-invoice]");if(invoiceDelete)deleteInvoice(invoiceDelete.dataset.deleteInvoice);const expense=e.target.closest("[data-delete-expense]");if(expense)deleteExpense(expense.dataset.deleteExpense);const cash=e.target.closest("[data-delete-cash]");if(cash)deleteCashMovement(cash.dataset.deleteCash);const b=e.target.closest("[data-go]");if(b)go(b.dataset.go);const edit=e.target.closest("[data-edit-product]");if(edit)editProduct(edit.dataset.editProduct);const del=e.target.closest("[data-delete]");if(del)deleteItem(del)});
function exportHistoryCSV(){
  const rows=[["التاريخ","رقم الفاتورة","النوع","الموظف","المورد","المنطقة","المنتج","الوحدة","الكمية","ثمن الوحدة","المجموع","الأداء"]];
  const operations=[...getFilteredOperations()].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  for(const x of operations)rows.push([
    x.date,x.invoiceRef||x.factureId,x.type==="achat"?"شراء":"بيع",x.employe||"",x.fournisseur||"",x.zone||"",
    x.produit,x.unite||"",x.quantite,x.prix,x.total,x.paiement||""
  ]);
  const csv="\uFEFF"+rows.map(row=>row.map(value=>'"'+String(value??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  const now=new Date();
  const stamp=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
  link.href=url;link.download="menarat-operations-"+stamp+".csv";
  document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
  toast("تم تجهيز ملف العمليات");
}
$("bilanType").addEventListener("change",renderBilan);["bilanFrom","bilanTo"].forEach(id=>$(id).addEventListener("change",renderBilan));$("exportBilanBtn").addEventListener("click",exportBilanCSV);$("printBilanBtn").addEventListener("click",printBilan);$("exportHistoryBtn").addEventListener("click",exportHistoryCSV);["historySearch","historyType","historyFrom","historyTo"].forEach(id=>$(id).addEventListener("input",renderHistory));$("clearHistoryFilters").addEventListener("click",()=>{["historySearch","historyType","historyFrom","historyTo"].forEach(id=>$(id).value="");renderHistory()});$("stockAlertLimit").addEventListener("input",renderStockAlerts);["inventorySearch","inventoryType","inventoryFrom","inventoryTo"].forEach(id=>$(id).addEventListener("input",renderInventoryMovements));
$("inventoryClearFilters").addEventListener("click",()=>{["inventorySearch","inventoryType","inventoryFrom","inventoryTo"].forEach(id=>$(id).value="");renderInventoryMovements()});["auditSearch","auditAction","auditFrom","auditTo"].forEach(id=>$(id).addEventListener("input",renderAuditLogs));
$("inventoryAdjustForm").addEventListener("submit",async e=>{e.preventDefault();const productId=$("inventoryAdjustProduct").value,reason=$("inventoryAdjustReason").value.trim(),countedStock=Number($("inventoryCountedStock").value),date=$("inventoryAdjustDate").value;if(!productId||!reason||!Number.isFinite(countedStock)||countedStock<0)return toast("تأكد من اختيار المنتج والكمية وسبب التعديل");if(!confirm("سيتم تحديث المخزون المسجل إلى الكمية الفعلية وإضافة سجل تدقيق. هل تريد المتابعة؟"))return;try{const result=await api("/inventory/adjust",{method:"POST",body:JSON.stringify({productId,reason,countedStock,date})});$("inventoryAdjustForm").reset();$("inventoryAdjustDate").value=new Date().toISOString().slice(0,10);await loadState();toast("تم تحديث مخزون "+result.product+" وتسجيل حركة الجرد")}catch(err){toast(err.message)}});$("productSearch").addEventListener("input",renderProducts);$("addSaleLine").onclick=addSaleLine;$("saleType").onchange=updateSaleType;
$("addProductBtn").onclick=async()=>{const name=prompt("اسم المنتج");if(name===null||!name.trim())return;const unit=prompt("الوحدة (مثلاً kg, pièce)")??"";const priceText=prompt("ثمن البيع (مثال: 15,95)","0");if(priceText===null)return;const stockText=prompt("المخزون الأولي (مثال: 2,5)","0");if(stockText===null)return;const price=parseDecimalInput(priceText),stock=parseDecimalInput(stockText);if(!Number.isFinite(price)||price<0||!Number.isFinite(stock)||stock<0)return toast("المعطيات غير صحيحة؛ استعمل فاصلة أو نقطة للأعداد العشرية");try{await api("/admin/products",{method:"POST",body:JSON.stringify({name:name.trim(),unit,price,stock})});await loadState();toast("تمت إضافة المنتج")}catch(e){toast(e.message)}};
$("addEmployeeBtn").onclick=()=>addNamed("employees");$("addZoneBtn").onclick=()=>addNamed("zones");$("addSupplierBtn").onclick=()=>addNamed("suppliers");
$("saleForm").addEventListener("submit",async e=>{e.preventDefault();const type=$("saleType").value;const rows=[...document.querySelectorAll(".sale-line")];const lines=rows.map(r=>({product:r.querySelector(".line-product").value,quantity:Number(r.querySelector(".line-qty").value),price:Number(r.querySelector(".line-price").value)}));if(!lines.length||lines.some(x=>!x.product||!Number.isFinite(x.quantity)||x.quantity<=0))return toast("تأكد من تفاصيل المنتجات");const payload={type,date:$("saleDate").value,lines,zone:$("saleZone").value,supplier:$("saleSupplier").value,employeeName:$("saleEmployee").value,customerId:type==="vente"?$("saleCustomer").value:"",payment:$("salePayment").value};try{await api("/sales",{method:"POST",body:JSON.stringify(payload)});$("saleLines").innerHTML="";addSaleLine();await loadState();toast("تسجلات العملية بنجاح");go("history")}catch(err){toast(err.message)}});

let invoiceOcrWorker=null,invoiceDraft=[],invoiceOcrStatusTarget="invoiceScanStatus";
function invoiceLoadScript(src,key){return new Promise((resolve,reject)=>{if(window[key])return resolve(window[key]);let s=document.querySelector('script[data-invoice-lib="'+key+'"]');if(s){s.addEventListener("load",()=>resolve(window[key]),{once:true});s.addEventListener("error",reject,{once:true});return} s=document.createElement("script");s.src=src;s.async=true;s.dataset.invoiceLib=key;s.onload=()=>window[key]?resolve(window[key]):reject(new Error("تعذر تحميل مكتبة القراءة"));s.onerror=()=>reject(new Error("تعذر تحميل المكتبة؛ تحقق من الإنترنت"));document.head.append(s)})}
async function invoiceWorker(statusId="invoiceScanStatus"){invoiceOcrStatusTarget=statusId;if(invoiceOcrWorker)return invoiceOcrWorker;await invoiceLoadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js","Tesseract");invoiceOcrWorker=await Tesseract.createWorker("ara+fra+eng",1,{logger:m=>{if(m.status==="recognizing text"&&$(invoiceOcrStatusTarget))$(invoiceOcrStatusTarget).textContent="جاري قراءة الملف... "+Math.round((m.progress||0)*100)+"%"}});return invoiceOcrWorker}

let productImportDraft=[];
let productImportOcrLines=[];
let productImportColumnCenters=[];
function productImportLineSegments(line,gap){
 const words=(line.words||[]).map((w,index)=>({w,index,x0:Number(w.bbox?.x0),x1:Number(w.bbox?.x1)})).filter(x=>x.w.text&&Number.isFinite(x.x0)&&Number.isFinite(x.x1)).sort((a,b)=>a.x0-b.x0);
 const segments=[];
 for(const item of words){
  let segment=segments[segments.length-1];
  if(!segment||item.x0-segment.right>gap){segment={items:[],left:item.x0,right:item.x1};segments.push(segment)}
  segment.items.push(item);segment.right=Math.max(segment.right,item.x1);
 }
 return segments.map(segment=>({center:segment.items.reduce((sum,x)=>sum+(x.x0+x.x1)/2,0)/segment.items.length,words:segment.items.sort((a,b)=>a.index-b.index).map(x=>x.w)}));
}
function productImportBuildColumns(lines){
 const all=(lines||[]).flatMap(line=>productImportLineSegments(line,Math.max(16,Number(line.words?.[0]?.bbox?.x1||0)*.018)));
 if(all.length<2)return [];
 const maxX=Math.max(1,...all.map(x=>x.center)),gap=Math.max(28,maxX*.075),sorted=[...all].sort((a,b)=>a.center-b.center),clusters=[];
 for(const segment of sorted){
  let c=clusters[clusters.length-1];
  if(!c||segment.center-c.last>gap){c={sum:0,n:0,last:segment.center};clusters.push(c)}
  c.sum+=segment.center;c.n++;c.last=segment.center;
 }
 return clusters.filter(c=>c.n>=1).map(c=>c.sum/c.n);
}
function productImportApplyColumns(){
 const nameCol=Number($("productImportNameColumn").value),priceCol=Number($("productImportPriceColumn").value);
 if(!Number.isInteger(nameCol)||!Number.isInteger(priceCol)||nameCol===priceCol){$("productImportStatus").textContent="اختار عمود الاسم وعمود الثمن بشكل مختلف.";toast("اختار عمودين مختلفين للاسم والثمن");return}
 const toLatin=s=>String(s||"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d));
 const clean=s=>String(s||"").replace(/\s+/g," ").trim();
 const priceOf=s=>{const m=toLatin(s).replace(/[٬،]/g,"").match(/(?:^|[^\d])(\d{1,8}(?:[.,٫]\d{1,3})?)(?:\s*(?:dh|dhs|mad|د\.?م\.?)?\s*$)/i);if(!m)return null;const n=Number(m[1].replace(",",".").replace("٫","."));return Number.isFinite(n)?n:null};
 const centers=productImportColumnCenters;productImportDraft=[];
 for(const line of productImportOcrLines){
  const cells=centers.map(()=>[]);
  for(const segment of productImportLineSegments(line,Math.max(16,Math.max(...centers)*.018))){
   let best=0,dist=Infinity;centers.forEach((center,i)=>{const d=Math.abs(center-segment.center);if(d<dist){dist=d;best=i}});
   cells[best].push(segment.words.map(w=>w.text).join(" "));
  }
  const name=clean(cells[nameCol].join(" ")),raw=clean(line.text||(line.words||[]).map(w=>w.text).join(" ")),price=priceOf(cells[priceCol].join(" "));
  if(name.length>1&&/[A-Za-zÀ-ÿ\u0600-\u06FF]/u.test(name)&&price!==null&&!/^(?:designation|produit|product|article|اسم|المنتج|الثمن|السعر|prix|price)$/i.test(name))productImportDraft.push({name,unit:"",price,stock:0,raw});
 }
 renderProductImport();
 $("productImportStatus").textContent=productImportDraft.length?"نجح الاختبار: تم استخراج "+productImportDraft.length+" سطر. صحح الاسم والثمن قبل الحفظ.":"لم تظهر نتائج صالحة. بدّل اختيار الأعمدة وجرب من جديد؛ لم يتم حفظ أي منتج.";
 if(!productImportDraft.length)toast("الاختبار لم يعثر على نتائج؛ بدّل الأعمدة");
 else $("productImportReview").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function productImportSetupColumns(lines){
 productImportOcrLines=(lines||[]).filter(x=>x&&Array.isArray(x.words)&&x.words.length);
 productImportColumnCenters=productImportBuildColumns(productImportOcrLines);
 const panel=$("productImportColumnMapping"),name=$("productImportNameColumn"),price=$("productImportPriceColumn");name.innerHTML="";price.innerHTML="";
 if(productImportColumnCenters.length<2){panel.classList.add("hidden");return false}
 productImportColumnCenters.forEach((x,i)=>{const label="العمود "+(i+1);name.add(new Option(label,String(i)));price.add(new Option(label,String(i)))});
 name.value="0";price.value=String(productImportColumnCenters.length-1);panel.classList.remove("hidden");
 $("productImportStatus").textContent="تم تحديد "+productImportColumnCenters.length+" أعمدة تقريبية. اختار عمود الاسم والثمن ثم اضغط اختبار النتائج.";
 return true;
}
function productImportParse(text,ocrLines=[]){
 const out=[],seen=new Set();
 const toLatin=s=>String(s||"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d));
 const clean=s=>String(s||"").replace(/\s+/g," ").replace(/^[\s|؛;,:•\-–—]+|[\s|؛;,:•\-–—]+$/g,"").trim();
 const keyOf=s=>clean(s).toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]/gu,"");
 const priceOf=s=>{const v=toLatin(s).replace(/[٬،]/g,"").match(/(?:^|[^\d])(\d{1,8}(?:[.,٫]\d{1,3})?)(?:\s*(?:dh|dhs|mad|د\.م)?\s*$)/i);if(!v)return null;const n=Number(v[1].replace(",",".").replace("٫","."));return Number.isFinite(n)&&n>=0?n:null};
 const add=(name,price,raw)=>{
  name=clean(name);if(name.length<2||!/[A-Za-zÀ-ÿ\u0600-\u06FF]/u.test(name))return;
  const key=keyOf(name);if(!key||seen.has(key))return;seen.add(key);
  out.push({name,unit:"",price:Number.isFinite(price)&&price!==null?price:0,stock:0,raw:clean(raw)||name});
 };
 // Prefer OCR geometry: use the table's own header to locate the name and price columns.
 const lines=(ocrLines||[]).filter(x=>x&&Array.isArray(x.words)&&x.words.length);
 const normHead=s=>keyOf(toLatin(s));
 const isNameHead=s=>/(designation|designe|produit|product|article|item|libelle|nom|اسم|المنتج|السلعة|الصنف)/i.test(keyOf(s));
 const isPriceHead=s=>/(prix|price|tarif|vente|achat|ثمن|السعر|الثمن|دراهم|dh)/i.test(keyOf(s));
 let header=null;
 for(const line of lines){
  const words=line.words.filter(w=>w.text&&w.bbox&&Number.isFinite(w.bbox.x0)&&Number.isFinite(w.bbox.x1));
  const joined=words.map(w=>w.text).join(" ");
  if(words.length>=2&&isNameHead(joined)&&isPriceHead(joined)){
   const nameWords=words.filter(w=>isNameHead(w.text)),priceWords=words.filter(w=>isPriceHead(w.text));
   if(nameWords.length&&priceWords.length){
    const center=ws=>ws.reduce((a,w)=>a+(w.bbox.x0+w.bbox.x1)/2,0)/ws.length;
    const nameX=center(nameWords),priceX=center(priceWords);
    if(Math.abs(nameX-priceX)>12){header={y:line.bbox?.y1??Math.max(...words.map(w=>w.bbox.y1)),nameX,priceX};break}
   }
  }
 }
 if(header){
  for(const line of lines){
   const y=line.bbox?(line.bbox.y0+line.bbox.y1)/2:0;
   if(y<=header.y)continue;
   const words=line.words.filter(w=>w.text&&w.bbox&&Number.isFinite(w.bbox.x0)&&Number.isFinite(w.bbox.x1));
   if(!words.length)continue;
   const nameWords=[],priceWords=[];
   for(const w of words){
    const x=(w.bbox.x0+w.bbox.x1)/2;
    (Math.abs(x-header.nameX)<=Math.abs(x-header.priceX)?nameWords:priceWords).push(w.text);
   }
   const name=nameWords.join(" "),price=priceOf(priceWords.join(" "));
   if(nameWords.length&&/[A-Za-zÀ-ÿ\u0600-\u06FF]/u.test(name))add(name,price,line.text||words.map(w=>w.text).join(" "));
  }
  if(out.length)return out;
 }
 // Text fallback: accept explicit separators or a clearly trailing price; never strip every number
 // from the product name, since model numbers and sizes may be part of a real product name.
 const ignored=/^(?:اسم|الاسم|المنتج|المنتجات|الثمن|السعر|prix|price|product|products|designation|désignation|total|المجموع|رقم|no|n°|ref|réf|code|الوحدة|الكمية|quantite|quantity)$/i;
 const rawLines=String(text||"").split(/\r?\n/).map(clean).filter(x=>x.length>2);
 for(const raw of rawLines){
  if(/(?:اسم المنتج|لائحة المنتجات|جدول المنتجات|liste des produits|product list|total général|المجموع العام)/i.test(raw))continue;
  const cells=raw.split(/\s{2,}|\t+|[|;؛]/).map(clean).filter(Boolean);
  let name="",price=null;
  if(cells.length>=2){
   const priceIndex=cells.findIndex((c,i)=>i>0&&priceOf(c)!==null);
   if(priceIndex>0){name=cells.slice(0,priceIndex).join(" ");price=priceOf(cells[priceIndex]);}
  }
  if(!name){
   const m=toLatin(raw).match(/^(.+?)\s+(\d{1,8}(?:[.,٫]\d{1,3})?\s*(?:dh|dhs|mad|د\.م))\s*$/i);
   if(m){name=clean(m[1]);price=priceOf(m[2]);}
  }
  if(!name)continue;
  if(ignored.test(name))continue;
  add(name,price,raw);
 }
 return out;
}
function renderProductImport(){
 const target=$("productImportRows");target.innerHTML="";
 productImportDraft.forEach((x,i)=>{
  const row=document.createElement("div");row.className="product-import-row";
  row.innerHTML='<div class="product-import-detected"><span>المنتج رقم '+(i+1)+' · ثقة القراءة: '+Math.round((Number(x.confidence)||0.5)*100)+'%</span><strong>'+esc(x.name)+'</strong><small>النص المقروء: '+esc(x.raw)+'</small></div><label>اسم المنتج<input data-pname="'+i+'" value="'+esc(x.name)+'" maxlength="120"></label><label>الثمن (قابل للتصحيح)<input data-pprice="'+i+'" type="number" min="0" step=".01" value="'+esc(x.price)+'"></label><button type="button" class="outline product-import-remove" data-premove="'+i+'">حذف هذا السطر</button><p class="muted product-import-stock-note">المخزون سيُسجّل بصفر، ويمكنك إدخال الكمية يدوياً بعد الاستيراد.</p>';
  target.append(row);
 });
 $("productImportCount").textContent=productImportDraft.length+" منتج للمراجعة";
 $("productImportReview").classList.toggle("hidden",!productImportDraft.length);
 target.querySelectorAll("[data-premove]").forEach(btn=>btn.addEventListener("click",()=>{productImportDraft.splice(Number(btn.dataset.premove),1);renderProductImport()}));
}
function productImportAutoExtract(lines){
 const normalize=s=>String(s||"").toLocaleLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^\\p{L}\\p{N}]/gu,"");
 const toLatin=s=>String(s||"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d));
 const clean=s=>String(s||"").replace(/\\s+/g," ").trim();
 const numberFrom=s=>{const v=toLatin(s).replace(/[٬،]/g,"").match(/\\d{1,8}(?:[.,٫]\\d{1,3})?/);if(!v)return null;const n=Number(v[0].replace(",",".").replace("٫","."));return Number.isFinite(n)?n:null};
 const valid=(lines||[]).filter(line=>Array.isArray(line.words)&&line.words.length);
 let header=null;
 for(const line of valid){
  const words=line.words.filter(w=>w.text&&w.bbox&&Number.isFinite(w.bbox.x0)&&Number.isFinite(w.bbox.x1));
  const tokens=words.map(w=>({w,t:normalize(w.text),x:(w.bbox.x0+w.bbox.x1)/2}));
  const names=tokens.filter(x=>/(designation|designe|libelle|produit|product|article)/.test(x.t));
  const qty=tokens.filter(x=>/(quantite|quantity|qte)/.test(x.t));
  const unit=tokens.filter(x=>/(unitaire|unitair)/.test(x.t));
  const prix=tokens.filter(x=>/^prix$/.test(x.t)||/prixunitaire/.test(x.t));
  const totals=tokens.filter(x=>/total/.test(x.t));
  if(!names.length||!unit.length||!prix.length)continue;
  let pair=null;
  for(const p of prix)for(const u of unit){const d=Math.abs(p.x-u.x);if(!pair||d<pair.d)pair={x:(p.x+u.x)/2,d};}
  if(!pair)pair={x:prix.find(x=>/prixunitaire/.test(x.t))?.x,d:0};
  if(!Number.isFinite(pair?.x))continue;
  const nameX=names.reduce((n,x)=>n+x.x,0)/names.length;
  const qtyX=qty.length?qty.reduce((n,x)=>n+x.x,0)/qty.length:null;
  const totalX=totals.length?totals.reduce((n,x)=>n+x.x,0)/totals.length:null;
  if(nameX>=pair.x)continue;
  header={y:line.bbox?.y1??Math.max(...words.map(w=>w.bbox.y1)),nameX,priceX:pair.x,qtyX,totalX};break;
 }
 if(!header)return [];
 const nameRight=header.qtyX===null?(header.nameX+header.priceX)/2:(header.nameX+header.qtyX)/2;
 const priceLeft=header.qtyX===null?(header.nameX+header.priceX)/2:(header.qtyX+header.priceX)/2;
 const priceRight=header.totalX===null?header.priceX+(header.priceX-priceLeft):(header.priceX+header.totalX)/2;
 const rows=[];
 for(const line of valid){
  const y=line.bbox?(line.bbox.y0+line.bbox.y1)/2:0;if(y<=header.y)continue;
  const words=line.words.filter(w=>w.text&&w.bbox&&Number.isFinite(w.bbox.x0)&&Number.isFinite(w.bbox.x1));
  const nameWords=words.filter(w=>(w.bbox.x0+w.bbox.x1)/2<nameRight).sort((a,b)=>a.bbox.x0-b.bbox.x0);
  const priceWords=words.filter(w=>{const x=(w.bbox.x0+w.bbox.x1)/2;return x>=priceLeft&&x<=priceRight}).sort((a,b)=>a.bbox.x0-b.bbox.x0);
  const name=clean(nameWords.map(w=>w.text).join(" ")),price=numberFrom(priceWords.map(w=>w.text).join(" "));
  if(name.length>1&&/[A-Za-zÀ-ÿ\\u0600-\\u06FF]/u.test(name)&&price!==null&&!/^(designation|designe|produit|product|article|total|montant)$/i.test(normalize(name)))rows.push({name,unit:"",price,stock:0,raw:clean(line.text||line.words.map(w=>w.text).join(" "))});
 }
 const seen=new Set();return rows.filter(x=>{const key=normalize(x.name);if(!key||seen.has(key))return false;seen.add(key);return true});
}
function productImportPreprocess(source){
 const sw=source.width||source.videoWidth||source.naturalWidth,sh=source.height||source.videoHeight||source.naturalHeight;
 if(!sw||!sh)return source;
 const scale=Math.min(2,2400/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);
 const image=ctx.getImageData(0,0,w,h),data=image.data,stride=w+1,integral=new Float64Array((w+1)*(h+1));
 for(let y=1;y<=h;y++){let row=0;for(let x=1;x<=w;x++){const i=((y-1)*w+x-1)*4,g=.299*data[i]+.587*data[i+1]+.114*data[i+2];row+=g;integral[y*stride+x]=integral[(y-1)*stride+x]+row;}}
 const radius=Math.max(12,Math.round(Math.min(w,h)*.018));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.max(0,x-radius),x1=Math.min(w,x+radius),y0=Math.max(0,y-radius),y1=Math.min(h,y+radius),area=(x1-x0+1)*(y1-y0+1),sum=integral[(y1+1)*stride+x1+1]-integral[y0*stride+x1+1]-integral[(y1+1)*stride+x0]+integral[y0*stride+x0],i=(y*w+x)*4,g=.299*data[i]+.587*data[i+1]+.114*data[i+2],v=g>sum/area-9?255:0;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}
 ctx.putImageData(image,0,0);return canvas;
}
async function productImportRecognize(worker,source){
 const results=[];
 for(const mode of ["6","11"]){
  await worker.setParameters({tessedit_pageseg_mode:mode});
  const r=await worker.recognize(source);results.push({mode,data:r.data||{}});
 }
 return results;
}
async function scanProductTable(){
 const btn=$("scanProductsBtn"),status=$("productImportStatus"),file=$("productImportFile").files[0];
 if(!file){status.textContent="اختار ملفاً أولاً.";return toast("اختار ملفاً أولاً")}
 if(file.size>20*1024*1024){status.textContent="الحد الأقصى 20 MB.";return toast("الحد الأقصى 20 MB")}
 btn.disabled=true;btn.textContent="جاري التحليل...";
 try{
  productImportDraft=[];let rows=[],source=file.name.toLowerCase().split(".").pop();
  const ext=source;
  if(["xlsx","xls","ods","csv","docx"].includes(ext)){
   status.textContent="قراءة بنية الملف واكتشاف أعمدة الاسم والثمن...";
   const matrix=await productImportReadOffice(file);
   rows=productImportRowsFromMatrix(matrix,ext.toUpperCase());
  }else if(ext==="pdf"||file.type==="application/pdf"){
   status.textContent="فحص النص الأصلي داخل PDF...";
   await invoiceLoadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js","pdfjsLib");
   const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer(),disableWorker:true}).promise;
   const matrix=[];
   for(let n=1;n<=Math.min(pdf.numPages,20);n++){
    status.textContent="تحليل الصفحة "+n+" من "+Math.min(pdf.numPages,20);
    const page=await pdf.getPage(n),content=await page.getTextContent(),items=content.items.filter(x=>x.str&&x.str.trim());
    const lines=new Map();
    for(const item of items){const y=Math.round(item.transform?.[5]||0),key=String(y);if(!lines.has(key))lines.set(key,[]);lines.get(key).push({x:item.transform?.[4]||0,text:item.str})}
    for(const line of [...lines.values()].sort((a,b)=>b[0].x-a[0].x)){line.sort((a,b)=>a.x-b.x);matrix.push(line.map(x=>x.text))}
   }
   rows=productImportRowsFromMatrix(matrix,"PDF text");
   if(!rows.length){
    status.textContent="PDF مصوّر: تشغيل OCR على الصفحات...";
    const worker=await invoiceWorker("productImportStatus"),ocrLines=[],textParts=[];
    for(let n=1;n<=Math.min(pdf.numPages,10);n++){
     const page=await pdf.getPage(n),vp=page.getViewport({scale:2}),canvas=document.createElement("canvas");canvas.width=vp.width;canvas.height=vp.height;
     await page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise;
     const result=await worker.recognize(productImportPreprocess(canvas)),d=result.data||{};textParts.push(d.text||"");if(Array.isArray(d.lines))ocrLines.push(...d.lines);canvas.width=canvas.height=1;
    }
    rows=productImportAutoExtract(ocrLines).map(x=>({...x,confidence:.55,source:"PDF OCR"}));
    if(!rows.length)rows=productImportParse(textParts.join("\n"),ocrLines).map(x=>({...x,confidence:.4,source:"PDF OCR"}));
   }
  }else if(file.type.startsWith("image/")||/\.(png|jpe?g|webp|bmp|tiff?)$/i.test(file.name)){
   status.textContent="تحسين الصورة وتشغيل OCR...";
   const worker=await invoiceWorker("productImportStatus"),bitmap=await createImageBitmap(file);
   const result=await worker.recognize(productImportPreprocess(bitmap));bitmap.close?.();
   const d=result.data||{},ocrLines=Array.isArray(d.lines)?d.lines:[];
   rows=productImportAutoExtract(ocrLines).map(x=>({...x,confidence:.58,source:"OCR"}));
   if(!rows.length)rows=productImportParse(d.text||"",ocrLines).map(x=>({...x,confidence:.4,source:"OCR"}));
   if(!rows.length&&productImportSetupColumns(ocrLines))return;
  }else throw new Error("هذا النوع غير مدعوم حالياً. استعمل صورة أو PDF أو Excel أو CSV أو DOCX.");
  productImportDraft=rows.slice(0,300);
  renderProductImport();
  const uncertain=rows.filter(x=>(x.confidence||0)<.7).length;
  status.textContent=rows.length?"تم استخراج "+rows.length+" منتجاً. "+(uncertain?uncertain+" سطر يحتاج مراجعة دقيقة. ":"")+"راجع وصحح الأسماء والأثمنة قبل الحفظ؛ المخزون سيبقى صفراً.":"لم يتم العثور على صفوف مؤكدة. لم يتم حفظ أي شيء؛ جرّب ملفاً أوضح أو استخدم تحديد الأعمدة اليدوي.";
 }catch(e){status.textContent="تعذرت قراءة الملف: "+(e.message||"خطأ غير معروف");console.error("Smart product import:",e)}
 finally{btn.disabled=false;btn.textContent="تحليل الملف من جديد"}
}
$("productImportFile").addEventListener("change",()=>{$("productImportStatus").textContent=$("productImportFile").files[0]?"تم اختيار الملف: "+$("productImportFile").files[0].name+" — اضغط على قراءة الجدول.":"لم يتم اختيار ملف."});
$("scanProductsBtn").addEventListener("click",scanProductTable);
document.addEventListener("click",e=>{const button=e.target.closest("#applyProductImportColumns");if(button){e.preventDefault();productImportApplyColumns()}});
$("saveImportedProducts").addEventListener("click",async()=>{
 const rows=[...$("productImportRows").querySelectorAll(".product-import-row")];
 const items=rows.map(r=>({name:r.querySelector("[data-pname]").value.trim(),unit:"",price:Number(r.querySelector("[data-pprice]").value),stock:0}));
 if(!items.length||items.some(x=>!x.name||!Number.isFinite(x.price)||x.price<0))return toast("راجع أسماء المنتجات والأثمنة");
 const btn=$("saveImportedProducts");btn.disabled=true;btn.textContent="جاري الإضافة...";
 try{const result=await api("/admin/products/import",{method:"POST",body:JSON.stringify({items})});productImportDraft=[];$("productImportReview").classList.add("hidden");$("productImportStatus").textContent="تمت إضافة "+result.added+" منتج؛ تم تجاوز "+result.skipped+" منتج مكرر. المخزون مضبوط على صفر.";await loadState();toast("اكتمل استيراد المنتجات")}
 catch(e){$("productImportStatus").textContent="تعذر حفظ المنتجات: "+e.message;toast(e.message)}
 finally{btn.disabled=false;btn.textContent="إضافة المنتجات إلى اللائحة"}
});

function invoiceParse(text){
 const out=[],lines=text.split(/\r?\n/).map(x=>x.replace(/\s+/g," ").trim()).filter(x=>x.length>3);
 const norm=s=>String(s||"").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu,"");
 for(const line of lines){const ms=[...line.matchAll(/\d+(?:[.,]\d{1,3})?/g)];if(ms.length<2)continue;const nums=ms.map(m=>Number(m[0].replace(",","."))),last=nums.slice(-3);let q,p;
 if(last.length===3&&Math.abs(last[0]*last[1]-last[2])<Math.max(2,last[2]*.04)){q=last[0];p=last[1]}else{q=last[last.length-2];p=last[last.length-1]}
 if(!(q>0&&q<=100000&&p>=0&&p<=100000000))continue;
 const name=line.slice(0,ms[ms.length-last.length].index).replace(/[.,،:;\-]+$/,"").trim();if(name.length<2)continue;
 const product=state.data.produits.find(x=>norm(x.nom)===norm(name))||state.data.produits.find(x=>norm(name).includes(norm(x.nom))||norm(x.nom).includes(norm(name)));
 out.push({raw:line,detectedName:name,product:product?.nom||"",quantity:q,price:p});
 }return out
}
function invoiceRenderReview(){
 const target=$("invoiceReviewRows");target.innerHTML="";
 invoiceDraft.forEach((x,i)=>{const row=document.createElement("div");row.className="invoice-review-row";row.innerHTML='<div class="invoice-detected-name"><span>اسم المنتج المقروء من الفاتورة</span><strong>'+esc(x.detectedName||"لم يتم التعرف على الاسم")+'</strong></div><label>ربط مع منتج المخزون</label><select data-ip="'+i+'"><option value="">— اختر المنتج الصحيح —</option>'+state.data.produits.map(p=>'<option value="'+esc(p.nom)+'" '+(p.nom===x.product?'selected':'')+'>'+esc(p.nom)+'</option>').join("")+'</select><input type="number" min=".01" step=".01" aria-label="الكمية" data-iq="'+i+'" value="'+esc(x.quantity)+'"><input type="number" min="0" step=".01" aria-label="ثمن الوحدة" data-iv="'+i+'" value="'+esc(x.price)+'"><small>النص الأصلي: '+esc(x.raw)+'</small>';target.append(row)});
 $("invoiceReview").classList.toggle("hidden",!invoiceDraft.length)
}
async function invoiceScan(){
 const btn=$("scanInvoiceBtn"),status=$("invoiceScanStatus");
 status.textContent="بدأت قراءة الفاتورة... المرجو الانتظار.";
 const file=$("invoiceFile").files[0];
 if(!file){status.textContent="اختار صورة أو ملف PDF أولاً.";toast("اختار صورة أو PDF أولاً");return}
 if(file.size>12*1024*1024){status.textContent="الملف كبير؛ الحد الأقصى 12 MB.";toast("الحد الأقصى لحجم الملف هو 12 MB");return}
 btn.disabled=true;btn.textContent="جاري التحميل والقراءة...";
 try{
  status.textContent="المرحلة 1/3: تحميل محرك قراءة الفاتورة لأول مرة...";
  const worker=await invoiceWorker();let text="";
 if(file.type==="application/pdf"||file.name.toLowerCase().endsWith(".pdf")){
  await invoiceLoadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js","pdfjsLib");
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer(),disableWorker:true}).promise,pages=Math.min(pdf.numPages,5);
  for(let n=1;n<=pages;n++){$("invoiceScanStatus").textContent="قراءة الصفحة "+n+" من "+pages;const page=await pdf.getPage(n),vp=page.getViewport({scale:1.5}),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");canvas.width=vp.width;canvas.height=vp.height;await page.render({canvasContext:ctx,viewport:vp}).promise;text+="\n"+(await worker.recognize(canvas)).data.text;canvas.width=canvas.height=1}
  if(pdf.numPages>5)toast("تمت قراءة أول 5 صفحات فقط");
 }else{status.textContent="المرحلة 2/3: قراءة الصورة...";text=(await worker.recognize(file)).data.text}
 status.textContent="المرحلة 3/3: تحليل السطور...";
 invoiceDraft=invoiceParse(text);invoiceRenderReview();status.textContent=invoiceDraft.length?"تم استخراج "+invoiceDraft.length+" سطر محتمل. راجعها قبل الاعتماد.":"لم نتعرف على سطور واضحة؛ جرب صورة أوضح أو أدخل العملية يدوياً.";
 }catch(e){status.textContent="تعذر الاستخراج: "+(e.message||"خطأ غير معروف");console.error("Invoice OCR error:",e)}finally{btn.disabled=false;btn.textContent="استخراج بيانات الفاتورة"}
}
$("invoiceFile").addEventListener("change",()=>{$("invoiceScanStatus").textContent=$("invoiceFile").files[0]?"تم اختيار الملف: "+$("invoiceFile").files[0].name+" — اضغط استخراج بيانات الفاتورة.":"لم يتم اختيار ملف."});
$("scanInvoiceBtn").addEventListener("click",invoiceScan);
$("applyInvoiceLines").addEventListener("click",()=>{
 const rows=[...$("invoiceReviewRows").querySelectorAll(".invoice-review-row")],items=rows.map(r=>({product:r.querySelector("[data-ip]").value,quantity:Number(r.querySelector("[data-iq]").value),price:Number(r.querySelector("[data-iv]").value)}));
 if(!items.length||items.some(x=>!x.product||!Number.isFinite(x.quantity)||x.quantity<=0||!Number.isFinite(x.price)||x.price<0))return toast("راجع المنتج والكمية والثمن في كل سطر");
 $("saleLines").innerHTML="";items.forEach(x=>{addSaleLine();const r=$("saleLines").lastElementChild;r.querySelector(".line-product").value=x.product;r.querySelector(".line-product").dispatchEvent(new Event("change"));r.querySelector(".line-qty").value=x.quantity;r.querySelector(".line-price").value=x.price});
 $("saleType").value="achat";updateSaleType();calcTotal();$("invoiceReview").classList.add("hidden");toast("تضافو السطور للنموذج. راجع المورد والتاريخ ثم اضغط حفظ العملية.")
});
$("saleType").addEventListener("change",()=>{$("invoiceImport").classList.toggle("hidden",$("saleType").value!=="achat"||!isAdmin())});

const today=new Date();$("expenseDate").value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");$("saleDate").value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
$("inventoryAdjustDate").value=new Date().toISOString().slice(0,10);
initBulkInvoiceExport();
initTheme();
(async()=>{try{const me=await api("/me");state.user=me.user;if(state.user)showApp();else showLogin()}catch{showLogin()}})();
