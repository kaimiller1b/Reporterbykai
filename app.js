var $=function(i){return document.getElementById(i)},tr=function(x){return (x||"").trim()},ROWS=[];

function switchTab(t){
  document.querySelectorAll(".tabs button").forEach(function(x){x.className=x.dataset.t===t?"on":""});
  document.querySelectorAll("section").forEach(function(s){s.hidden=s.id!==t});
  if(t==="db"||t==="c") refreshDbUI();
}
document.querySelectorAll(".tabs button").forEach(function(b){b.onclick=function(){switchTab(b.dataset.t)}});

function parse(t){var rows=[],row=[],f="",q=false,ln=1,st=1;
  for(var i=0;i<t.length;i++){var c=t[i];
    if(q){if(c=='"'){if(t[i+1]=='"'){f+='"';i++}else q=false}else{if(c=="\n")ln++;f+=c}}
    else if(c=='"')q=true;
    else if(c=="\t"){row.push(f);f=""}
    else if(c=="\n"||c=="\r"){if(c=="\r"&&t[i+1]=="\n")i++;row.push(f);row.line=st;rows.push(row);row=[];f="";ln++;st=ln}
    else f+=c}
  row.push(f);row.line=st;rows.push(row);
  return rows.filter(function(r){return r.some(function(x){return tr(x)})})}
function toDate(s){
  if(!s)return null;
  if(s instanceof Date)return isNaN(s.getTime())?null:s;
  if(typeof s==="number"||(!isNaN(s)&&!isNaN(parseFloat(s))&&String(s).trim().length<=8&&!/[\/\-:]/.test(s))){
    var num=parseFloat(s);
    if(num>30000&&num<60000){
      var ms=Math.round((num-25569)*86400*1000);
      var d=new Date(ms);
      return new Date(d.getTime()+d.getTimezoneOffset()*60000);
    }
  }
  var str=String(s).trim();
  // ISO / Big-endian format: YYYY/MM/DD or YYYY-MM-DD
  var isoMatch=/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i.exec(str);
  if(isoMatch){
    var y=+isoMatch[1],m=+isoMatch[2]-1,d=+isoMatch[3];
    var hr=isoMatch[4]?+isoMatch[4]:0,min=isoMatch[5]?+isoMatch[5]:0;
    var ap=isoMatch[7];
    if(ap){
      if(ap.toUpperCase()==="PM"&&hr<12)hr+=12;
      if(ap.toUpperCase()==="AM"&&hr===12)hr=0;
    }
    return new Date(y,m,d,hr,min);
  }
  // US format: MM/DD/YYYY or MM/DD/YY
  var usMatch=/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i.exec(str);
  if(usMatch){
    var m=+usMatch[1]-1,d=+usMatch[2],y=+usMatch[3];
    if(y<100)y+=2000;
    var hr=usMatch[4]?+usMatch[4]:0,min=usMatch[5]?+usMatch[5]:0;
    var ap=usMatch[7];
    if(ap){
      if(ap.toUpperCase()==="PM"&&hr<12)hr+=12;
      if(ap.toUpperCase()==="AM"&&hr===12)hr=0;
    }
    return new Date(y,m,d,hr,min);
  }
  var parsed=new Date(str);
  if(!isNaN(parsed.getTime()))return parsed;
  return null;
}
function fmt(d){var h=d.getHours(),ap=h>=12?"PM":"AM";h=h%12;if(!h)h=12;
  return (d.getMonth()+1)+"/"+d.getDate()+"/"+d.getFullYear()+" "+h+":"+String(d.getMinutes()).padStart(2,"0")+" "+ap}
function lines(s){return s.split(/[\r\n]+/).map(tr).filter(Boolean)}
var FMT="font-family:Arial;font-size:10pt;text-align:center;vertical-align:middle";
function cpH(rows,plain){var e=function(x){return String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;")};
  var h="<table>"+rows.map(function(r){return"<tr>"+r.map(function(c){return'<td style="'+FMT+'">'+e(c)+"</td>"}).join("")+"</tr>"}).join("")+"</table>";
  var b=window.event&&window.event.target;
  function done(ok){if(!b||b.tagName!="BUTTON")return;var t=b.dataset.l||b.textContent;b.dataset.l=t;b.textContent=ok?"Copied!":"Copy failed";
    clearTimeout(b._t);b._t=setTimeout(function(){b.textContent=t},1500)}
  function legacy(){var d=document.createElement("div");d.innerHTML=h;d.style.cssText="position:fixed;left:-9999px;top:0";document.body.appendChild(d);
    var r=document.createRange(),sel=getSelection();r.selectNodeContents(d);sel.removeAllRanges();sel.addRange(r);
    var ok=false;try{ok=document.execCommand("copy")}catch(x){}sel.removeAllRanges();d.remove();return ok}
  function text(){return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(plain):Promise.reject()}
  if(!plain){done(false);return}
  if(navigator.clipboard&&navigator.clipboard.write&&window.ClipboardItem){
    try{navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([h],{type:"text/html"}),"text/plain":new Blob([plain],{type:"text/plain"})})])
      .then(function(){done(true)},function(){done(legacy())})}catch(x){done(legacy())}}
  else if(legacy())done(true);
  else text().then(function(){done(true)},function(){done(false)})}
function cpT(id){var e=$(id),t=e.tagName=="TEXTAREA"?e.value:e.textContent;cpH(t.split("\n").map(function(l){return[l]}),t)}

/* ========================================================
   LOCAL DATABASE LAYER (IndexedDB with localStorage Fallback)
   ======================================================== */
var DB_NAME="FreightToolsDB",DB_VERSION=1,dbInstance=null;
function getDB(){
  if(dbInstance)return Promise.resolve(dbInstance);
  return new Promise(function(resolve){
    if(!window.indexedDB){resolve(null);return}
    var req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=function(e){
      var db=e.target.result;
      if(!db.objectStoreNames.contains("master_trips"))db.createObjectStore("master_trips",{keyPath:"tripId"});
      if(!db.objectStoreNames.contains("facilities"))db.createObjectStore("facilities",{keyPath:"nassCode"});
      if(!db.objectStoreNames.contains("daily_loads")){
        var ds=db.createObjectStore("daily_loads",{keyPath:"id"});
        ds.createIndex("date","date",{unique:false});
      }
      if(!db.objectStoreNames.contains("meta"))db.createObjectStore("meta",{keyPath:"key"});
    };
    req.onsuccess=function(e){dbInstance=e.target.result;resolve(dbInstance)};
    req.onerror=function(){resolve(null)};
  });
}
function dbPut(storeName,item){
  return getDB().then(function(db){
    if(!db){
      localStorage.setItem("ft_"+storeName+"_"+(item.tripId||item.id||item.nassCode||item.key),JSON.stringify(item));
      return item;
    }
    return new Promise(function(res,rej){
      var tx=db.transaction(storeName,"readwrite");
      var req=tx.objectStore(storeName).put(item);
      req.onsuccess=function(){res(item)};
      req.onerror=function(e){rej(e)};
    });
  });
}
function dbBulkPut(storeName,items){
  return getDB().then(function(db){
    if(!db){
      items.forEach(function(it){localStorage.setItem("ft_"+storeName+"_"+(it.tripId||it.id||it.nassCode||it.key),JSON.stringify(it))});
      return items.length;
    }
    return new Promise(function(res,rej){
      var tx=db.transaction(storeName,"readwrite");
      var store=tx.objectStore(storeName);
      items.forEach(function(it){store.put(it)});
      tx.oncomplete=function(){res(items.length)};
      tx.onerror=function(e){rej(e)};
    });
  });
}
function dbGetAll(storeName){
  return getDB().then(function(db){
    if(!db){
      var prefix="ft_"+storeName+"_",out=[];
      for(var k in localStorage){
        if(k.indexOf(prefix)===0){
          try{out.push(JSON.parse(localStorage.getItem(k)))}catch(x){}
        }
      }
      return out;
    }
    return new Promise(function(res,rej){
      var tx=db.transaction(storeName,"readonly");
      var req=tx.objectStore(storeName).getAll();
      req.onsuccess=function(){res(req.result||[])};
      req.onerror=function(e){rej(e)};
    });
  });
}
function dbClear(storeName){
  return getDB().then(function(db){
    if(!db){
      var prefix="ft_"+storeName+"_",toRem=[];
      for(var k in localStorage){if(k.indexOf(prefix)===0)toRem.push(k)}
      toRem.forEach(function(k){localStorage.removeItem(k)});
      return;
    }
    return new Promise(function(res,rej){
      var tx=db.transaction(storeName,"readwrite");
      var req=tx.objectStore(storeName).clear();
      req.onsuccess=function(){res()};
      req.onerror=function(e){rej(e)};
    });
  });
}
function getDailyLoadsForDate(date){
  return getDB().then(function(db){
    if(!db){
      return dbGetAll("daily_loads").then(function(all){return all.filter(function(x){return x.date===date})});
    }
    return new Promise(function(res,rej){
      var tx=db.transaction("daily_loads","readonly");
      var store=tx.objectStore("daily_loads");
      var idx=store.index("date");
      var req=idx.getAll(date);
      req.onsuccess=function(){res(req.result||[])};
      req.onerror=function(e){rej(e)};
    });
  });
}
function deleteDailyLoadsForDate(date){
  return getDB().then(function(db){
    if(!db){
      return getDailyLoadsForDate(date).then(function(items){
        items.forEach(function(it){localStorage.removeItem("ft_daily_loads_"+it.id)});
      });
    }
    return new Promise(function(res,rej){
      var tx=db.transaction("daily_loads","readwrite");
      var store=tx.objectStore("daily_loads");
      var idx=store.index("date");
      var req=idx.openCursor(IDBKeyRange.only(date));
      req.onsuccess=function(e){
        var cursor=e.target.result;
        if(cursor){cursor.delete();cursor.continue()}else res();
      };
      req.onerror=function(e){rej(e)};
    });
  });
}

/* ========================================================
   DATE & TIME HELPERS
   ======================================================== */
function parseTimeComponents(timeStr){
  var m=/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(timeStr||"");
  if(!m)return{h:0,mn:0};
  var h=+m[1],mn=+m[2],ap=m[4];
  if(ap){
    if(ap.toUpperCase()==="PM"&&h<12)h+=12;
    if(ap.toUpperCase()==="AM"&&h===12)h=0;
  }
  return{h:h,mn:mn};
}
function buildDateFromTime(dateStr,timeStr){
  var p=(dateStr||"").split("-");
  if(p.length<3)return new Date();
  var tm=parseTimeComponents(timeStr);
  return new Date(+p[0],+p[1]-1,+p[2],tm.h,tm.mn);
}
function buildDelDate(puDate,tripHrs,delTimeStr){
  var tm=parseTimeComponents(delTimeStr);
  if(tripHrs&&tripHrs>0){
    var approxMs=puDate.getTime()+Math.round(tripHrs*36e5);
    var approxDate=new Date(approxMs);
    return new Date(approxDate.getFullYear(),approxDate.getMonth(),approxDate.getDate(),tm.h,tm.mn);
  }else{
    var puM=puDate.getHours()*60+puDate.getMinutes();
    var delM=tm.h*60+tm.mn;
    var dayOffset=delM<puM?1:0;
    return new Date(puDate.getFullYear(),puDate.getMonth(),puDate.getDate()+dayOffset,tm.h,tm.mn);
  }
}
function parseCityState(str){
  if(!str)return"";
  var m=/([A-Za-z\s.'-]+),\s*([A-Z]{2})\b/.exec(str);
  if(m){
    var city=m[1].split(",").pop().trim();
    return city+", "+m[2];
  }
  return str.trim();
}

/* ========================================================
   FA2H2 MASTER PDF PARSER
   ======================================================== */
async function parseMasterPdfFile(file){
  var arrayBuffer=await file.arrayBuffer();
  var pdf=await pdfjsLib.getDocument({data:arrayBuffer}).promise;
  var allLines=[];
  for(var pageNum=1;pageNum<=pdf.numPages;pageNum++){
    var page=await pdf.getPage(pageNum);
    var content=await page.getTextContent();
    var items=content.items;
    if(!items||!items.length)continue;
    var linesMap={};
    for(var i=0;i<items.length;i++){
      var it=items[i];
      if(!it.str||!it.str.trim())continue;
      var y=Math.round(it.transform[5]/3.5)*3.5;
      if(!linesMap[y])linesMap[y]=[];
      linesMap[y].push({x:it.transform[4],str:it.str});
    }
    var ySorted=Object.keys(linesMap).map(Number).sort(function(a,b){return b-a});
    for(var j=0;j<ySorted.length;j++){
      var lineItems=linesMap[ySorted[j]].sort(function(a,b){return a.x-b.x});
      var lineStr=lineItems.map(function(item){return item.str}).join(" ").replace(/\s+/g," ").trim();
      if(lineStr)allLines.push(lineStr);
    }
  }
  return processMasterLines(allLines);
}

function processMasterLines(linesList){
  var facRe=/^(\S+)\s+(.+?)\s+(\d{5,10})\s+([A-Za-z\s.'-]+?)\s+([A-Z]{2})(?:\s+[\d\-() ]+)?$/;
  var stopRe=/^(\S+)\s+(\d+)\s+(\S+)\s+(.+?)\s+(\d{2}:\d{2}(?::\d{2})?\s+[A-Z]{2})(?:\s+(\d+\s+min))?(?:\s+(\d{2}:\d{2}(?::\d{2})?\s+[A-Z]{2}))?.*$/;
  var sumRe=/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)$/;

  var facilities={};
  var rawTrips={};
  var currentTripId=null;
  var expectSummary=false;

  // Pass 1: Extract facilities directory
  for(var i=0;i<linesList.length;i++){
    var mf=facRe.exec(linesList[i]);
    if(mf){
      var code=mf[1],facAddr=mf[2],zip=mf[3],city=mf[4],state=mf[5];
      var cityTitle=city.trim().split(/\s+/).map(function(w){return w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()}).join(" ");
      facilities[code]={nassCode:code,cityState:cityTitle+", "+state,facility:facAddr,zip:zip,city:cityTitle,state:state};
    }
  }

  // Pass 2: Extract trips and stops
  for(var j=0;j<linesList.length;j++){
    var line=linesList[j];
    if(line.indexOf("Trip Miles Trip Hrs")>=0){
      expectSummary=true;
      var sameLineMatch=/(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)/.exec(line);
      if(sameLineMatch&&currentTripId&&rawTrips[currentTripId]){
        rawTrips[currentTripId].tripMiles=parseFloat(sameLineMatch[1]);
        rawTrips[currentTripId].tripHrs=parseFloat(sameLineMatch[2]);
        expectSummary=false;
      }
      continue;
    }
    if(expectSummary){
      var ms=sumRe.exec(line);
      if(ms&&currentTripId&&rawTrips[currentTripId]){
        rawTrips[currentTripId].tripMiles=parseFloat(ms[1]);
        rawTrips[currentTripId].tripHrs=parseFloat(ms[2]);
      }
      expectSummary=false;
      continue;
    }
    var mStop=stopRe.exec(line);
    if(mStop){
      var tid=mStop[1],snum=+mStop[2],nass=mStop[3],fac=mStop[4],t1=mStop[5],lu=mStop[6],t2=mStop[7];
      if(!rawTrips[tid])rawTrips[tid]={tripId:tid,stops:[]};
      currentTripId=tid;
      rawTrips[tid].stops.push({
        stopNum:snum,
        nassCode:nass,
        facility:fac,
        time1:t1,
        time2:t2,
        loadUnload:lu
      });
    }
  }

  // Format finalized trips
  var finalTrips={};
  for(var id in rawTrips){
    var t=rawTrips[id];
    if(!t.stops||!t.stops.length)continue;
    t.stops.sort(function(a,b){return a.stopNum-b.stopNum});
    var sFirst=t.stops[0];
    var sLast=t.stops[t.stops.length-1];
    var origCode=sFirst.nassCode;
    var destCode=sLast.nassCode;
    var origCity=(facilities[origCode]&&facilities[origCode].cityState)||sFirst.facility;
    var destCity=(facilities[destCode]&&facilities[destCode].cityState)||sLast.facility;
    finalTrips[id]={
      tripId:id,
      stops:t.stops,
      originCityState:origCity,
      destCityState:destCity,
      lane:origCity+"-"+destCity,
      puTimeStr:sFirst.time1,
      departTimeStr:sFirst.time2||sFirst.time1,
      delTimeStr:sLast.time1,
      tripHrs:t.tripHrs||0,
      tripMiles:t.tripMiles||0
    };
  }
  return{trips:finalTrips,facilities:facilities};
}

/* ========================================================
   ONE-TIME DAILY XLSX PARSER
   ======================================================== */
async function parseDailyXlsxFile(file){
  var arrayBuffer=await file.arrayBuffer();
  var wb=XLSX.read(arrayBuffer,{type:'array',cellDates:true});
  var firstSheetName=wb.SheetNames[0];
  var sheet=wb.Sheets[firstSheetName];
  var rawRows=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,dateNF:'yyyy-mm-dd hh:mm'});
  if(!rawRows||rawRows.length<2)throw new Error("File has no data rows.");

  var headers=rawRows[0].map(function(h){return String(h||"").trim()});
  var findCol=function(candidates){
    for(var i=0;i<headers.length;i++){
      var h=headers[i].toLowerCase();
      if(candidates.some(function(c){return h===c.toLowerCase()||h.indexOf(c.toLowerCase())>=0}))return i;
    }
    return -1;
  };

  var loadCol=findCol(["load #","load#","load id","load_id","load"]);
  var tripCol=findCol(["work order#","work order","trip #","trip id","trip"]);
  var statusCol=findCol(["status"]);
  var shipDateCol=findCol(["ship date","pu date","pickup date"]);
  var delDateCol=findCol(["del date","delivery date"]);
  var sCityCol=findCol(["s. city","s city","shipper city","origin city"]);
  var sStateCol=findCol(["s. state","s state","shipper state","origin state"]);
  var dCityCol=findCol(["d. city","d city","del city","dest city"]);
  var dStateCol=findCol(["d. state","d state","del state","dest state"]);
  var sLocCol=findCol(["ship location","shipper location","origin"]);
  var dLocCol=findCol(["del location","consignee location","destination"]);

  if(loadCol<0)throw new Error("Could not find 'Load #' column in file.");

  var rowsByDate={};
  for(var r=1;r<rawRows.length;r++){
    var row=rawRows[r];
    if(!row||!row[loadCol])continue;
    var loadId=String(row[loadCol]).trim();
    if(!loadId)continue;

    var shipDateRaw=shipDateCol>=0?row[shipDateCol]:"";
    var puDate=toDate(shipDateRaw);
    if(!puDate)continue;

    var dateKey=puDate.getFullYear()+"-"+String(puDate.getMonth()+1).padStart(2,"0")+"-"+String(puDate.getDate()).padStart(2,"0");
    if(!rowsByDate[dateKey])rowsByDate[dateKey]=[];

    var tripId=tripCol>=0?String(row[tripCol]||"").trim():"";
    if(/-LOT$/i.test(tripId))continue;
    var status=statusCol>=0?String(row[statusCol]||"").trim():"";
    var delDateRaw=delDateCol>=0?row[delDateCol]:"";
    var delDate=toDate(delDateRaw)||puDate;

    var origin="";
    if(sCityCol>=0&&sStateCol>=0&&row[sCityCol]&&row[sStateCol]){
      origin=String(row[sCityCol]).trim()+", "+String(row[sStateCol]).trim();
    }else if(sLocCol>=0&&row[sLocCol]){
      origin=parseCityState(String(row[sLocCol]));
    }

    var dest="";
    if(dCityCol>=0&&dStateCol>=0&&row[dCityCol]&&row[dStateCol]){
      dest=String(row[dCityCol]).trim()+", "+String(row[dStateCol]).trim();
    }else if(dLocCol>=0&&row[dLocCol]){
      dest=parseCityState(String(row[dLocCol]));
    }

    var lane=(origin&&dest)?(origin+"-"+dest):"";

    rowsByDate[dateKey].push({
      id:dateKey+"_"+loadId,
      date:dateKey,
      loadId:loadId,
      tripId:tripId,
      status:status,
      origin:origin,
      dest:dest,
      lane:lane,
      puDate:puDate.toISOString(),
      delDate:delDate.toISOString()
    });
  }
  return rowsByDate;
}

/* ========================================================
   MODAL & UI MANAGEMENT
   ======================================================== */
function promptDateSelection(rowsByDate){
  return new Promise(function(resolve){
    var dates=Object.keys(rowsByDate).sort();
    var currCDate=$("c-date").value;
    var defaultDate=dates.indexOf(currCDate)>=0?currCDate:dates[dates.length-1];

    var html='<div class="modal-backdrop">'+
      '<div class="modal-box">'+
        '<div class="modal-header"><h3>Select Date for One-Time Load List</h3><button type="button" class="btn-xs btn-secondary" onclick="closeModal(null)">&times;</button></div>'+
        '<div class="modal-body">'+
          '<p class="s">This file contains loads across multiple dates. Please select which date to import for one-time use:</p>'+
          '<div style="margin:12px 0;">'+
            dates.map(function(d){
              var count=rowsByDate[d].length;
              var checked=d===defaultDate?'checked':'';
              return '<label style="display:block;margin:10px 0;font-size:14px;cursor:pointer;">'+
                '<input type="radio" name="opt-date" value="'+d+'" '+checked+'> '+
                '<strong>'+d+'</strong> ('+count+' loads)'+
              '</label>';
            }).join('')+
          '</div>'+
        '</div>'+
        '<div class="modal-footer">'+
          '<button type="button" class="btn-secondary" onclick="closeModal(null)">Cancel</button>'+
          '<button type="button" onclick="confirmDateSelection()">Import Selected Date</button>'+
        '</div>'+
      '</div>'+
    '</div>';

    $("modal-container").innerHTML=html;
    $("modal-container").style.display="block";
    window._dateModalResolve=resolve;
  });
}

function closeModal(val){
  $("modal-container").style.display="none";
  $("modal-container").innerHTML="";
  if(window._dateModalResolve){
    window._dateModalResolve(val);
    window._dateModalResolve=null;
  }
}

function confirmDateSelection(){
  var radios=document.getElementsByName("opt-date");
  var sel=null;
  for(var i=0;i<radios.length;i++){if(radios[i].checked){sel=radios[i].value;break}}
  closeModal(sel);
}

async function viewMasterScheduleModal(){
  var trips=await dbGetAll("master_trips");
  if(!trips||!trips.length){
    alert("No master schedule loaded yet. Please upload a FA2H2 PDF schedule first.");
    return;
  }
  trips.sort(function(a,b){
    var x=parseFloat(a.tripId),y=parseFloat(b.tripId);
    return(isNaN(x)||isNaN(y))?String(a.tripId).localeCompare(String(b.tripId),undefined,{numeric:true}):x-y;
  });

  var rowsHtml=trips.map(function(t){
    return '<tr>'+
      '<td><strong>'+t.tripId+'</strong></td>'+
      '<td>'+(t.lane||'-')+'</td>'+
      '<td>'+(t.puTimeStr||'-')+'</td>'+
      '<td>'+(t.departTimeStr||'-')+'</td>'+
      '<td>'+(t.delTimeStr||'-')+'</td>'+
      '<td>'+(t.tripHrs?t.tripHrs+' hrs':'-')+'</td>'+
    '</tr>';
  }).join('');

  var html='<div class="modal-backdrop">'+
    '<div class="modal-box" style="max-width:800px;">'+
      '<div class="modal-header"><h3>FA2H2 Master Schedule ('+trips.length+' Trips)</h3><button type="button" class="btn-xs btn-secondary" onclick="closeModal()">&times;</button></div>'+
      '<div class="modal-body" style="max-height:60vh;">'+
        '<table class="db-table">'+
          '<thead><tr><th>Trip ID</th><th>Lane</th><th>PU Time</th><th>Depart Time</th><th>Del Time</th><th>Duration</th></tr></thead>'+
          '<tbody>'+rowsHtml+'</tbody>'+
        '</table>'+
      '</div>'+
      '<div class="modal-footer">'+
        '<button type="button" onclick="closeModal()">Close</button>'+
      '</div>'+
    '</div>'+
  '</div>';

  $("modal-container").innerHTML=html;
  $("modal-container").style.display="block";
}

async function refreshDbUI(){
  var masterTrips=await dbGetAll("master_trips");
  var masterCount=masterTrips?masterTrips.length:0;
  var metaArr=await dbGetAll("meta");
  var masterMeta=metaArr.find(function(m){return m.key==="master_info"});

  var masterStatusEl=$("c-master-status");
  var masterDetailEl=$("db-master-detail");
  if(masterCount>0){
    if(masterStatusEl){
      masterStatusEl.className="badge badge-ok";
      masterStatusEl.textContent=masterCount+" Trips Loaded";
    }
    if(masterDetailEl){
      var updatedStr=masterMeta&&masterMeta.updated?new Date(masterMeta.updated).toLocaleString():"Active";
      masterDetailEl.innerHTML="<strong>Schedule loaded:</strong> "+masterCount+" trips ("+(masterMeta&&masterMeta.facilitiesCount?masterMeta.facilitiesCount:0)+" facilities). Last updated: "+updatedStr;
    }
  }else{
    if(masterStatusEl){
      masterStatusEl.className="badge badge-none";
      masterStatusEl.textContent="None (Click Manage)";
    }
    if(masterDetailEl){
      masterDetailEl.innerHTML="<em>No FA2H2 master schedule loaded. Click Upload FA2H2 PDF above to load.</em>";
    }
  }

  var selDate=$("c-date")?$("c-date").value:"";
  var dailyStatusEl=$("c-daily-status");
  var dailyDelBtn=$("c-daily-del-btn");
  if(selDate){
    var forDate=await getDailyLoadsForDate(selDate);
    if(forDate&&forDate.length>0){
      if(dailyStatusEl){
        dailyStatusEl.className="badge badge-active";
        dailyStatusEl.textContent=forDate.length+" Loads for "+selDate;
      }
      if(dailyDelBtn)dailyDelBtn.style.display="inline-block";
    }else{
      if(dailyStatusEl){
        dailyStatusEl.className="badge badge-none";
        dailyStatusEl.textContent="None for "+selDate;
      }
      if(dailyDelBtn)dailyDelBtn.style.display="none";
    }
  }else{
    if(dailyStatusEl){
      dailyStatusEl.className="badge badge-none";
      dailyStatusEl.textContent="Choose date";
    }
    if(dailyDelBtn)dailyDelBtn.style.display="none";
  }

  var allDaily=await dbGetAll("daily_loads");
  var dailyListEl=$("db-daily-list");
  if(dailyListEl){
    if(!allDaily||!allDaily.length){
      dailyListEl.innerHTML="<p class='s'><em>No one-time daily load lists loaded.</em></p>";
    }else{
      var dateCounts={};
      allDaily.forEach(function(d){dateCounts[d.date]=(dateCounts[d.date]||0)+1});
      var sortedDates=Object.keys(dateCounts).sort().reverse();
      var listHtml='<table class="db-table"><thead><tr><th>Date</th><th>Loads Count</th><th>Action</th></tr></thead><tbody>'+
        sortedDates.map(function(d){
          return '<tr>'+
            '<td><strong>'+d+'</strong></td>'+
            '<td>'+dateCounts[d]+' loads</td>'+
            '<td><button type="button" class="btn-xs btn-danger" onclick="deleteDailyDate(\''+d+'\')">Delete Date</button></td>'+
          '</tr>';
        }).join('')+
      '</tbody></table>';
      dailyListEl.innerHTML=listHtml;
    }
  }
}

function onCDateChange(){
  refreshDbUI();
}

async function handleMasterUpload(input){
  var file=input.files&&input.files[0];
  if(!file)return;
  if(!window.pdfjsLib){
    alert("PDF library is not loaded. Please check lib/pdf.min.js.");
    return;
  }
  var statusDetail=$("db-master-detail");
  if(statusDetail)statusDetail.textContent="Parsing FA2H2 PDF schedule... Please wait.";

  try{
    var result=await parseMasterPdfFile(file);
    await dbBulkPut("facilities",Object.values(result.facilities));
    await dbBulkPut("master_trips",Object.values(result.trips));
    await dbPut("meta",{
      key:"master_info",
      tripsCount:Object.keys(result.trips).length,
      facilitiesCount:Object.keys(result.facilities).length,
      updated:new Date().toISOString()
    });
    alert("Successfully loaded FA2H2 Master Schedule: "+Object.keys(result.trips).length+" trips, "+Object.keys(result.facilities).length+" facilities!");
    refreshDbUI();
  }catch(err){
    console.error("PDF parse error",err);
    alert("Error parsing PDF: "+err.message);
    if(statusDetail)statusDetail.textContent="Error parsing PDF: "+err.message;
  }finally{
    input.value="";
  }
}

async function handleDailyUpload(input){
  var file=input.files&&input.files[0];
  if(!file)return;
  if(!window.XLSX){
    alert("Excel (XLSX) library is not loaded.");
    return;
  }
  try{
    var rowsByDate=await parseDailyXlsxFile(file);
    var dates=Object.keys(rowsByDate);
    if(!dates.length){
      alert("No valid load rows with ship dates found in file.");
      return;
    }
    var chosenDate=dates[0];
    if(dates.length>1){
      chosenDate=await promptDateSelection(rowsByDate);
      if(!chosenDate)return;
    }
    var loadsToSave=rowsByDate[chosenDate];
    await dbBulkPut("daily_loads",loadsToSave);
    if($("c-date"))$("c-date").value=chosenDate;
    alert("Successfully loaded "+loadsToSave.length+" daily loads for "+chosenDate+"!");
    refreshDbUI();
  }catch(err){
    console.error("XLSX parse error",err);
    alert("Error parsing load list: "+err.message);
  }finally{
    input.value="";
  }
}

async function deleteDailyForCurrentDate(){
  var selDate=$("c-date")?$("c-date").value:"";
  if(!selDate)return;
  if(!confirm("Are you sure you want to delete one-time daily load data for "+selDate+"?"))return;
  await deleteDailyLoadsForDate(selDate);
  refreshDbUI();
  alert("One-time data for "+selDate+" deleted.");
}

async function deleteDailyDate(date){
  if(!confirm("Delete all one-time loads for date "+date+"?"))return;
  await deleteDailyLoadsForDate(date);
  refreshDbUI();
}

async function clearAllDailyConfirm(){
  if(!confirm("Are you sure you want to clear ALL one-time daily load data?"))return;
  await dbClear("daily_loads");
  refreshDbUI();
  alert("All one-time daily load data cleared.");
}

async function clearMasterScheduleConfirm(){
  if(!confirm("Are you sure you want to clear the FA2H2 master schedule database?"))return;
  await dbClear("master_trips");
  await dbClear("facilities");
  await dbClear("meta");
  refreshDbUI();
  alert("Master schedule cleared.");
}

/* ---------- Delivery dates ---------- */
var DELIVERY_CARRIERS=["SALEM TRUCK RENTAL LLC","WRNR LLC","Lucky Freight LLC"];
function stopDestinations(s){var a=[],re=/([A-Za-z0-9.' -]+,\s*[A-Z]{2})(?=\s|$)/g,m;
  while((m=re.exec(s||""))!==null)a.push(tr(m[1]));
  return a}
function stopDates(s){var a=[],re=/\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}/g,m;
  while((m=re.exec(s||""))!==null){var d=toDate(m[0]);if(d)a.push(d)}
  return a}
function dateOnly(d){return(d.getMonth()+1)+"/"+d.getDate()+"/"+d.getFullYear()}
function samePlace(a,b){return a.toLowerCase().replace(/\s*,\s*/g,", ").replace(/\s+/g," ")===b.toLowerCase().replace(/\s*,\s*/g,", ").replace(/\s+/g," ")}
function cpD(){var e=$("d-out"),text=e.value,b=window.event&&window.event.target;
  function done(ok){if(!b||b.tagName!="BUTTON")return;var label=b.dataset.l||b.textContent;b.dataset.l=label;b.textContent=ok?"Copied!":"Copy failed";clearTimeout(b._t);b._t=setTimeout(function(){b.textContent=label},1500)}
  function fallback(){e.focus();e.select();var ok=false;try{ok=document.execCommand("copy")}catch(x){}done(ok)}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(function(){done(true)},fallback);
  else fallback()}
function runD(){var out=[],warn=[];
  parse($("d-in").value).forEach(function(r){var f=r.map(tr),ci=-1;
    for(var i=f.length-1;i>=0;i--)if(f[i]){ci=i;break}
    if(ci<0||!DELIVERY_CARRIERS.some(function(c){return f[ci].toLowerCase()===c.toLowerCase()}))return;
    var trip=f[0],load=f[1],origin=f[2],dests=stopDestinations(f[9]),dates=stopDates(f[10]),date;
    if(dests.length!==dates.length)warn.push("Line "+r.line+" (trip "+trip+"): destination/date counts differ.");
    var hubs=["Allen Park, MI","Irving, TX"],isRoundTrip=dests.length>2&&hubs.some(function(h){return samePlace(origin,h)&&samePlace(dests[dests.length-1],h)});
    var deliveryIndex=isRoundTrip?dests.length-2:dests.length-1,deliveryLocation=dests[deliveryIndex];
    if(isRoundTrip){if(dates.length<dests.length-1)date=null;else date=dates[deliveryIndex]}
    else date=toDate(f[12]);
    var driver=ci>=2?tr(f[ci-2]).replace(/\s+/g," "):"";
    if(!deliveryLocation){warn.push("Line "+r.line+" (trip "+trip+"): delivery location is missing or unreadable; skipped.");return}
    if(!date){warn.push("Line "+r.line+" (trip "+trip+"): delivery date is missing or unreadable; skipped.");return}
    if(!trip||!load||!driver){warn.push("Line "+r.line+": trip number, load ID, or driver name is missing; skipped.");return}
    out.push([trip,load,deliveryLocation,dateOnly(date),driver].join(" "))});
  $("d-out").value=out.join("; ");$("d-w").textContent=warn.join("\n")}

/* ========================================================
   TABLE-MAKER CONVERTER (DB + FALLBACK)
   ======================================================== */
function toggleCTime(hours){var id=hours>0?"c-add-hour":"c-minus-hour",on=$(id).getAttribute("aria-pressed")!=="true";
  ["c-add-hour","c-minus-hour"].forEach(function(i){var b=$(i),active=i===id&&on;
    b.setAttribute("aria-pressed",String(active));
    b.textContent=(i==="c-add-hour"?"Add":"Subtract")+" 1 hour: "+(active?"On":"Off")})}
function shiftCDate(d){var h=$("c-add-hour").getAttribute("aria-pressed")==="true"?1:$("c-minus-hour").getAttribute("aria-pressed")==="true"?-1:0;
  return d&&h?new Date(d.getTime()+h*36e5):d}

function normLoc(s){return tr(s).toLowerCase().replace(/[.,]/g," ").replace(/\s+/g," ").trim()}
var HUB_LOCS={"allen park mi":"Allen Park, MI","irving tx":"Irving, TX","jersey city nj":"Jersey City, NJ","austin tx":"Austin, TX"};
function getHubName(s){return HUB_LOCS[normLoc(s)]||""}
function diffTimeMinutes(a,b){if(!a||!b)return 0;var d=Math.abs((a.getHours()*60+a.getMinutes())-(b.getHours()*60+b.getMinutes()));return Math.min(d,1440-d)}
function fmtTime(d){var h=d.getHours(),ap=h>=12?"PM":"AM";h=h%12;if(!h)h=12;return h+":"+String(d.getMinutes()).padStart(2,"0")+" "+ap}
function parseBoardRowData(r){
  var ne=r.map(tr).filter(Boolean);
  var pick=tr(r[2]||"");
  var bPU=shiftCDate(toDate(r[3]));
  var bDest="",bDel=null,destCountDiffers=false,onlyDestEqualsPickup=false,allDatesValid=false;
  if(ne.length>=5){
    var dests=lines(ne[ne.length-2]);
    var dates=lines(ne[ne.length-1]).map(function(s){return shiftCDate(toDate(s))});
    if(dests.length&&dates.length){
      allDatesValid=!dates.some(function(d){return !d});
      var k=Math.min(dests.length,dates.length)-1;
      destCountDiffers=dests.length!==dates.length;
      if(normLoc(dests[k])===normLoc(pick)){
        if(k>0)k--;
        else onlyDestEqualsPickup=true;
      }
      bDest=dests[k];
      bDel=dates[k];
    }else if(dests.length){
      bDest=dests[dests.length-1];
    }
  }
  return{hasBoardCols:ne.length>=5,pick:pick,bPU:bPU,bDest:bDest,bDel:bDel,allDatesValid:allDatesValid,destCountDiffers:destCountDiffers,onlyDestEqualsPickup:onlyDestEqualsPickup};
}

async function runC(){
  var warn=[],pureDestWarn=[],hubWarn=[],apptWarn=[],boardMistakes=[];ROWS=[];
  var selectedDate=$("c-date").value;
  if(!selectedDate){$("c-out").value="";$("c-w").textContent="Choose a day to include (same date used in GEGW).";return}

  var dailyLoadsArr=await getDailyLoadsForDate(selectedDate);
  var dailyMap={};
  dailyLoadsArr.forEach(function(d){
    if(d.tripId&&/-LOT$/i.test(tr(d.tripId)))return;
    dailyMap[d.loadId]=d;
  });

  var masterTripsArr=await dbGetAll("master_trips");
  var masterMap={};
  masterTripsArr.forEach(function(m){masterMap[m.tripId]=m});
  if(!masterTripsArr.length)warn.push("FA2H2 Master schedule is empty. Upload it in the Database tab.");

  var stats={master:0,board:0,removed:0,tmsChecked:0};
  var seenLoads={};
  var rawRows=parse($("c-in").value);

  rawRows.forEach(function(r){
    var rowStatus=tr(r[4]||"");
    var isCancelled=r.some(function(cell){return/cancelled|tonu/i.test(cell)});
    var trip=tr(r[0]||"");
    var load=tr(r[1]||"");

    if(isCancelled||/cancelled|tonu/i.test(rowStatus)){
      warn.push("load "+(load||trip)+" was removed : "+(rowStatus||"Cancelled/TONU"));
      stats.removed++;
      return;
    }

    var bd=parseBoardRowData(r);
    if(bd.bPU){
      var boardShipKey=bd.bPU.getFullYear()+"-"+String(bd.bPU.getMonth()+1).padStart(2,"0")+"-"+String(bd.bPU.getDate()).padStart(2,"0");
      if(boardShipKey!==selectedDate)return;
    }

    if(load){
      if(seenLoads[load])return;
      seenLoads[load]=true;
    }

    var m=trip?masterMap[trip]:null;
    var ot=load?dailyMap[load]:null;
    if(ot)stats.tmsChecked++;

    var lane="",schedPU=null,schedDepart=null,schedDel=null;
    var mOrigin="",mDest="";

    if(!load)warn.push("Line "+r.line+" (trip "+(trip||"?")+"): missing Load ID.");

    // 1. FA2H2 Master Schedule (mandatory source of truth by Trip ID; last stop = dest)
    if(m){
      mOrigin=m.originCityState||"";
      mDest=m.destCityState||"";
      lane=mOrigin+"-"+mDest;
      schedPU=shiftCDate(buildDateFromTime(selectedDate,m.puTimeStr));
      schedDepart=new Date(schedPU.getTime()+18e5);
      schedDel=shiftCDate(buildDelDate(schedPU,m.tripHrs,m.delTimeStr));
      stats.master++;

      if(m.stops&&m.stops.length>=4){
        hubWarn.push("Line "+r.line+" (Trip "+trip+", Load "+(load||"?")+"): Master has "+(m.stops.length-1)+" delivery stops ("+m.stops.length+" total stops; using last stop: "+mDest+") [Manual Check]");
      }
    }else{
      // 2. Fallback to Board Data (Master trip missing)
      boardMistakes.push("Line "+r.line+" (Trip "+(trip||"?")+", Load "+(load||"?")+"): missing from FA2H2 Master.");
      if(!bd.hasBoardCols)return;
      if(!bd.bPU){warn.push("Line "+r.line+" (trip "+trip+"): couldn't parse, skipped.");return}
      if(!bd.bDest||!bd.bDel||!bd.allDatesValid){warn.push("Line "+r.line+" (trip "+trip+"): couldn't parse, skipped.");return}
      if(bd.destCountDiffers)warn.push("Line "+r.line+" (trip "+trip+"): destination/date counts differ. Check it.");
      if(bd.onlyDestEqualsPickup)warn.push("Line "+r.line+" (trip "+trip+"): only destination equals pickup. Verify.");

      lane=bd.pick+"-"+bd.bDest;
      schedPU=bd.bPU;
      schedDepart=new Date(bd.bPU.getTime()+18e5);
      schedDel=bd.bDel;
      stats.board++;
      warn.push("Line "+r.line+" (trip "+trip+", load "+load+"): not in DB, used board data.");
    }

    // Cross-checks (TMS is cross-check only; never edits output rows)
    var tmsPU=ot?shiftCDate(new Date(ot.puDate)):null;
    var tmsDel=ot?shiftCDate(new Date(ot.delDate)):null;

    // Load / Trip mismatch (Board vs TMS)
    if(ot&&ot.tripId&&trip&&tr(ot.tripId).toUpperCase()!==trip.toUpperCase()){
      boardMistakes.push("Line "+r.line+" (Load "+load+"): Board Trip \""+trip+"\" != TMS Work Order# \""+ot.tripId+"\".");
    }

    // Hub/Return & Del dest mismatches across Master/Board/TMS
    // Origin: flag when Allen Park, MI / Irving, TX / Jersey City, NJ / Austin, TX is involved and sources disagree
    // Dest: pure mismatches (not involving those 4 cities) go to pureDestWarn; 4-city mismatches go to hubWarn
    var checkHubSide=function(sideLabel,vals,anyCity){
      var present=vals.filter(function(v){return tr(v.val)});
      if(present.length<2)return{mismatch:false,isPure:false};
      var hubHit=present.map(function(v){return getHubName(v.val)}).find(Boolean);
      if(!anyCity&&!hubHit)return{mismatch:false,isPure:false};
      var firstNorm=normLoc(present[0].val);
      var disagrees=present.some(function(v){return normLoc(v.val)!==firstNorm});
      if(disagrees){
        var detail=present.map(function(v){return v.src+": \""+v.val+"\""}).join(" vs ");
        if(hubHit){
          hubWarn.push("Line "+r.line+" (Trip "+(trip||"?")+", Load "+(load||"?")+") "+sideLabel+" ["+hubHit+"] [Manual Check]: "+detail);
        }else{
          pureDestWarn.push("Line "+r.line+" (Trip "+(trip||"?")+", Load "+(load||"?")+") "+sideLabel+": "+detail);
        }
        return{mismatch:true,isPure:!hubHit};
      }
      return{mismatch:false,isPure:false};
    };
    checkHubSide("Origin",[
      {src:"Master",val:mOrigin},
      {src:"Board",val:bd.pick},
      {src:"TMS",val:ot?ot.origin:""}
    ],false);
    var delRes=checkHubSide("Dest",[
      {src:"Master",val:mDest},
      {src:"Board",val:bd.bDest},
      {src:"TMS",val:ot?ot.dest:""}
    ],true);
    var hasDelDestMismatch=delRes.mismatch;
    if(delRes.mismatch&&delRes.isPure&&ot&&tr(ot.dest)){
      lane=(m?mOrigin:bd.pick)+"-"+tr(ot.dest);
    }

    // Master vs Board dest checks & Master vs TMS appt time-of-day checks (Master vs Board time = auto-win for Master)
    if(m){
      if(bd.pick&&mOrigin&&normLoc(bd.pick)!==normLoc(mOrigin)){
        boardMistakes.push("Line "+r.line+" (Trip "+trip+", Load "+(load||"?")+"): Board origin \""+bd.pick+"\" != Master \""+mOrigin+"\".");
      }
      if(bd.bDest&&mDest&&normLoc(bd.bDest)!==normLoc(mDest)){
        boardMistakes.push("Line "+r.line+" (Trip "+trip+", Load "+(load||"?")+"): Board dest \""+bd.bDest+"\" != Master \""+mDest+"\".");
      }
      if(ot){
        if(tmsPU&&diffTimeMinutes(schedPU,tmsPU)>=1){
          apptWarn.push("Line "+r.line+" (Trip "+trip+", Load "+load+"): PU Master "+fmtTime(schedPU)+" vs TMS "+fmtTime(tmsPU)+" ("+diffTimeMinutes(schedPU,tmsPU)+"m)");
        }
        if(!hasDelDestMismatch&&tmsDel&&diffTimeMinutes(schedDel,tmsDel)>=1){
          apptWarn.push("Line "+r.line+" (Trip "+trip+", Load "+load+"): Del Master "+fmtTime(schedDel)+" vs TMS "+fmtTime(tmsDel)+" ("+diffTimeMinutes(schedDel,tmsDel)+"m)");
        }
      }
    }

    if(lane&&schedPU&&schedDepart&&schedDel){
      ROWS.push(["One Brokerage LLC","FA2H2",trip,load,lane,fmt(schedPU),"","YES","",fmt(schedDepart),"YES","",fmt(schedDel),"YES"]);
    }
  });

  ROWS.sort(function(a,b){var x=parseFloat(a[2]),y=parseFloat(b[2]);return(isNaN(x)||isNaN(y))?String(a[2]).localeCompare(String(b[2]),undefined,{numeric:true}):x-y});
  $("c-out").value=ROWS.map(function(r){return r.join("\t")}).join("\n");

  var summaryMsg="Converted "+ROWS.length+" load(s) for "+selectedDate+" ("+
    stats.master+" from FA2H2 Master"+
    (stats.board?", "+stats.board+" from board fallback":"")+
    (stats.tmsChecked?", "+stats.tmsChecked+" cross-checked w/ TMS":"")+
    (stats.removed?", "+stats.removed+" removed":"")+").";

  var sections=[
    "--- Pure Del Dest mismatches ---\n"+(pureDestWarn.length?pureDestWarn.join("\n"):"None"),
    "--- Hub/Return mismatches (Allen Park, MI / Jersey City, NJ / Irving, TX / Austin, TX / 3+ del stops) ---\n"+(hubWarn.length?hubWarn.join("\n"):"None"),
    "--- Appt time mismatches ---\n"+(apptWarn.length?apptWarn.join("\n"):"None"),
    "--- Board mistakes ---\n"+(boardMistakes.length?boardMistakes.join("\n"):"None")
  ];

  $("c-w").textContent=summaryMsg+(warn.length?"\n"+warn.join("\n"):"")+"\n\n"+sections.join("\n\n");
}
function cpC(){cpH(ROWS,$("c-out").value)}

/* ---------- GEGW report ---------- */
function runReport(monthly){var prefix=monthly?"mf":"f",rows=parse($(prefix+"-in").value),warn=[],date="";
  if(rows.length){var ne=rows[0].map(tr).filter(Boolean);if(ne.length==1&&/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(ne[0])){var p=ne[0].split("/");date=p[0].padStart(2,"0")+"/"+p[1].padStart(2,"0")+"/"+p[2];rows.shift()}}
  if(monthly){
    var month=$("mf-month").value;
    if(month){var mp=month.split("-");date=new Date(+mp[0],+mp[1]-1,1).toLocaleString("en-US",{month:"long",year:"numeric"})}
    else if(date){var dp=date.split("/");date=new Date(+dp[2],+dp[0]-1,1).toLocaleString("en-US",{month:"long",year:"numeric"})}
  }else if(!date&&$("f-date").value){var q=$("f-date").value.split("-");date=q[1]+"/"+q[2]+"/"+q[0]}
  if(!date){$(prefix+"-out").value="";$(prefix+"-w").textContent=monthly?"Report month missing: paste a date as the first line or fill the month field.":"Report date missing: paste it as the first line or fill the date field.";return}
  var N=0,y=[0,0,0],buckets=[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]],seen={},nm=["pickup","departure","delivery"];
  rows.forEach(function(r){var f=r.map(tr),fl=f.filter(function(x){return x==="YES"||x==="NO"});
    if(fl.length!==3){warn.push("Line "+r.line+": bad row, "+fl.length+" flags found (need exactly 3).");return}
    N++;fl.forEach(function(x,i){if(x==="YES")y[i]++});
    var id=f.filter(function(x){return/^\d{8,}$/.test(x)})[0];
    if(id){if(seen[id])warn.push("Line "+r.line+": duplicate load number "+id+" (also line "+seen[id]+").");else seen[id]=r.line}
    var pr=[];f.forEach(function(x,i){if(x!=="YES"&&x!=="NO")return;
      var rawA=f[i-2]||"",rawB=f[i-1]||"";
      if(/\b1[89]\d\d\b/.test(rawA)||/\b1[89]\d\d\b/.test(rawB)){
        var bad=/\b1[89]\d\d\b/.test(rawA)?rawA:rawB;
        warn.push("Line "+r.line+": "+nm[pr.length]+" date looks like a bare time with no date ("+bad+"). Fix in Excel.")}
      var a=toDate(rawA),b=toDate(rawB);
      if(i>=2&&a&&b){pr.push([a,b])}else pr.push(null)});
    [0,1,2].forEach(function(stage){
      if(fl[stage]!=="NO")return;
      var times=pr[stage];
      if(!times){warn.push("Line "+r.line+": "+nm[stage]+" flagged NO but times are missing/unreadable; excluded from lateness buckets.");return}
      var d=Math.round((stage?times[0]-times[1]:times[1]-times[0])/6e4);
      if(d<=0){warn.push("Line "+r.line+": "+nm[stage]+" flagged NO but delay is on time or early; excluded from lateness buckets.");return}
      buckets[stage][d<=15?0:d<=30?1:d<60?2:d<180?3:4]++});
    if(pr[0]&&pr[2]&&Math.max(pr[2][0],pr[2][1])<Math.min(pr[0][0],pr[0][1]))warn.push("Line "+r.line+": delivery is earlier than pickup.")});
  $(prefix+"-w").textContent=warn.join("\n");
  if(!N){$(prefix+"-out").value="";return}
  var pc=function(n){return(n/N*100).toFixed(2)+"%"};
  var labels=["0-15 min late","15-30 min late","30-1hr late","1+ hr late","3hr + late"];
  var sections=[["PU:",0],["Departure:",1],["Delivery:",2]];
  var linesOut=["**GEGW loads "+(monthly?"monthly report ":"report ")+date+"**",
    y[0]+" out of "+N+" loads picked up on time **"+pc(y[0])+"**",
    y[1]+" out of "+N+" loads departed on time **"+pc(y[1])+"**",
    y[2]+" out of "+N+" loads delivered on time **"+pc(y[2])+"**"];
  sections.forEach(function(sec){
    linesOut.push("",sec[0]);
    labels.forEach(function(label,i){linesOut.push(label+": "+buckets[sec[1]][i])});
  });
  $(prefix+"-out").value=linesOut.join("\n")}
function runF(){runReport(false)}
function runMF(){runReport(true)}

/* ---------- Reporter ---------- */
var COMPOUND=["Dock/Yard operations","Traffic/Construction"];
var ROUTE=/^[^,]+,\s*[A-Z]{2}\s*-\s*[^,]+,\s*[A-Z]{2}$/;
function dly(m){var h=Math.floor(m/60),n=m%60,p=[];if(h)p.push(h+(h==1?"hr":"hrs"));if(n)p.push(n+(n==1?"min":"mins"));return p.join(" ")}
function runR(){var car={},P=[],D=[],ck=[],hasTracker=!!tr($("r-in2").value);
  parse($("r-in2").value).forEach(function(r){var f=r.map(tr),e=f.length;
    while(e>0&&(!f[e-1]||/^tracking/i.test(f[e-1])))e--;
    var c=e>0?f[e-1]:"";if(/^[\d\s()+.\-]+$/.test(c))c="";
    f.forEach(function(x){if(/^\d{6,}$/.test(x))car[x]=c})});
  parse($("r-in1").value).forEach(function(r){var f=r.map(tr),ri=-1;
    for(var i=0;i<f.length;i++)if(ROUTE.test(f[i])){ri=i;break}
    if(ri<2){ck.push("Line "+r.line+": no route/REF#/truck# found, row skipped.");return}
    var truck=f[ri-2],ref=f[ri-1],route=f[ri].replace(/\s*-\s*/g,"-").replace(/\s+/g," "),g=f.slice(ri+1);
    while(g.length<10)g.push("");
    var st=[{n:"pickup",p:g[0],a:g[1],fl:g[2]},{n:"pickup",p:g[4],a:g[3],fl:g[5]},{n:"delivery",p:g[7],a:g[6],fl:g[8]}];
    var nt=g[9];COMPOUND.forEach(function(c){nt=nt.replace(new RegExp(c.split("/").join("\\s*\\/\\s*"),"ig"),c.replace(/\//g,"\u0001"))});
    var R=nt.split("/").map(function(x){return tr(x).replace(/\u0001/g,"/")}).filter(function(x){return x&&!/^(tracking|eta) on time$/i.test(x)});
    var nos=st.filter(function(s){return s.fl==="NO"}),tag="Trip "+truck+" (REF "+ref+")";
    var used=0;
    nos.forEach(function(s){
      if(!R.length){s.r="(none in data)";return}
      var k=Math.min(used,R.length-1);
      if(s.n==="pickup"&&k>0&&/^late\s+departure$/i.test(R[k])){s.r=R[0];return}
      s.r=R[k];
      if(used>=R.length&&s.n==="delivery")ck.push(tag+": reason reused for "+s.n+" ("+s.r+").");
      used++});
    if(nos.length&&R.length>used)ck.push(tag+": unused reason(s) "+R.slice(used).join("/")+". Is that part of one reason?");
    var late={pickup:[],delivery:[]};
    st.forEach(function(s,i){var a=toDate(s.a),p=toDate(s.p),d=a&&p?Math.round((a-p)/6e4):null,l="S"+(i+1);
      if(s.fl!=="YES"&&s.fl!=="NO"){ck.push(tag+": "+l+" flag is not YES/NO.");return}
      if(s.fl==="YES"){if(d>0)ck.push(tag+": "+l+" flagged YES but actual is "+dly(d)+" after planned.");return}
      if(d===null){ck.push(tag+": "+l+" flagged NO but times are missing/unreadable.");return}
      if(d<=0){ck.push(tag+": "+l+" flagged NO but delay is "+d+" min, skipped.");return}
      if(d>=720)ck.push(tag+": "+l+" delay is "+dly(d)+", looks like a typo?");
      s.d=d;late[s.n].push(s)});
    [["pickup",P],["delivery",D]].forEach(function(z){var a=late[z[0]];if(!a.length)return;
      var mx=Math.max.apply(null,a.map(function(s){return s.d})),rs=[];
      a.forEach(function(s){if(rs.indexOf(s.r)<0)rs.push(s.r)});
      var c=car[ref];if(!c&&hasTracker){c="[CARRIER]";ck.push(tag+": carrier blank or REF# not in tracker.")}
      if(rs.indexOf("(none in data)")>=0)ck.push(tag+": no reason in data ("+z[0]+").");
      var report=["REF# "+ref+" // "+truck+" => "+route,"REASON: "+rs.join("/"),"DELAY: "+dly(mx)];
      if(c)report.push(c);z[1].push(report.join("\n"))})});
  $("r-pk").textContent=P.join("\n\n");$("r-dl").textContent=D.join("\n\n");
  $("r-n").textContent=P.length+" pickup entries and "+D.length+" delivery entries";
  $("r-w").textContent=ck.length?ck.join("\n"):"Nothing to check."}

/* ---------- Late reason filler ---------- */
function reasonParts(text){var marked=String(text||"");
  COMPOUND.forEach(function(c){marked=marked.replace(new RegExp(c.split("/").join("\\s*\\/\\s*"),"ig"),c.replace(/\//g,"\u0001"))});
  return marked.split("/").map(function(x){return tr(x).replace(/\u0001/g,"/")}).filter(Boolean)}
function hasReasonForStage(reasons,lateStages,stageIndex){var ordinal=lateStages.slice(0,stageIndex+1).filter(Boolean).length-1;
  return ordinal>=0&&!!reasons[ordinal]}
function addReason(reasons,reason){if(reasons.some(function(x){return x.toLowerCase()===reason.toLowerCase()}))return false;
  reasons.push(reason);return true}
function stageDelay(actualText,plannedText){var actual=toDate(actualText),planned=toDate(plannedText);
  return actual&&planned?Math.round((actual-planned)/6e4):null}
function deliveryReason(delay){return delay<=120?"traffic":delay<=300?"mechanical issue":null}
function runLR(){var rows=parse($("lr-in").value),messages=[];
  rows.forEach(function(row){var trip=tr(row[2]||"")||"(unknown trip)",note=row[14]||"";
    if(/tracking\s+on\s+time|eta\s+on\s+time/i.test(note))return;
    if(row.length<15){messages.push("Trip "+trip+": check: Pu not updated");return}
    var reasons=reasonParts(note),flags=[tr(row[7]||""),tr(row[10]||""),tr(row[13]||"")];
    var delays=[stageDelay(row[6],row[5]),stageDelay(row[8],row[9]),stageDelay(row[11],row[12])];
    var invalid=false,invalidPickup=false;
    flags.forEach(function(flag,i){var bad=(flag!=="YES"&&flag!=="NO")||
        (flag==="NO"&&(delays[i]===null||delays[i]<=0))||(flag==="YES"&&delays[i]>0);
      if(bad){invalid=true;if(i<2)invalidPickup=true}});
    if(invalid){messages.push("Trip "+trip+": "+(invalidPickup?"check: Pu not updated":"Big delay"));return}
    var late=flags.map(function(flag,i){return flag==="NO"&&delays[i]>0});
    var originalReasons=reasons.slice(),changed=false;
    if(late[0]){
      if(!hasReasonForStage(originalReasons,late,0))changed=addReason(reasons,"Stuck at the previous load.")||changed;
      if(late[2]&&!hasReasonForStage(originalReasons,late,2))changed=addReason(reasons,"late departure")||changed;
    }else if(late[1]){
      if(!hasReasonForStage(originalReasons,late,1))messages.push("Trip "+trip+": check: Pu not updated");
      if(late[2]&&!hasReasonForStage(originalReasons,late,2)){
        var netDelay=delays[1]-delays[2];
        if(netDelay>=0)changed=addReason(reasons,"late departure")||changed;
        else{
          var reason=deliveryReason(-netDelay);
          if(reason)changed=addReason(reasons,reason)||changed;
          else messages.push("Trip "+trip+": Big delay");
        }
      }
    }else if(late[2]&&!hasReasonForStage(originalReasons,late,2)){
      var reason=deliveryReason(delays[2]);
      if(reason)changed=addReason(reasons,reason)||changed;
      else messages.push("Trip "+trip+": Big delay");
    }
    if(changed)row[14]=reasons.join("/");
  });
  $("lr-out").value=rows.map(function(row){return row.join("\t")}).join("\n");
  $("lr-w").textContent=messages.filter(function(message,index){return messages.indexOf(message)===index}).join("\n")||"Nothing to check."}
function cpLR(){var text=$("lr-out").value;cpH(parse(text).map(function(row){return row}),text)}

/* ---------- Flagger ---------- */
var GRID=[];
function qt(x){return/[\t\n"]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}
function runG(){var warn=[],ch=0;GRID=[];
  parse($("g-in").value).forEach(function(r){var f=r.map(tr),ix=[];
    f.forEach(function(x,i){if(x==="YES"||x==="NO")ix.push(i)});
    if(ix.length!==3){warn.push("Line "+r.line+": found "+ix.length+" flags (need 3), left unchanged.");GRID.push(f);return}
    ix.forEach(function(i,s){var A=toDate(f[i-2]),B=toDate(f[i-1]);
      if(i<2||!A||!B){warn.push("Line "+r.line+": stage "+(s+1)+" times unreadable, flag left as is.");return}
      var d=Math.round((s?A-B:B-A)/6e4),n=d>0?"NO":"YES";
      if(n!==f[i]){ch++;f[i]=n}});
    GRID.push(f)});
  $("g-out").value=GRID.map(function(f){return f.map(qt).join("\t")}).join("\n");
  $("g-w").textContent=(GRID.length?ch+" flag(s) changed.\n":"")+warn.join("\n")}
function cpG(){cpH(GRID,$("g-out").value)}

/* ---------- 5 min minuer ---------- */
var MGRID=[];
function runM(){var warn=[],ch=0;MGRID=[];
  parse($("m-in").value).forEach(function(r){var f=r.map(tr),ix=[];
    f.forEach(function(x,i){if(x==="YES"||x==="NO")ix.push(i)});
    if(ix.length!==3){warn.push("Line "+r.line+": found "+ix.length+" flags (need 3), left unchanged.");MGRID.push(f);return}
    ix.forEach(function(i,s){
      if(f[i]!=="YES")return;
      var pi=s?i-1:i-2,ai=s?i-2:i-1;
      if(i<2||!toDate(f[pi])||!toDate(f[ai])){warn.push("Line "+r.line+": stage "+(s+1)+" times unreadable, actual time left unchanged.");return}
      var p=toDate(f[pi]),a=toDate(f[ai]),d=Math.round((a-p)/6e4);
      if(d>0&&d<=5){f[ai]=fmt(new Date(a.getTime()-3e5));ch++}});
    MGRID.push(f)});
  $("m-out").value=MGRID.map(function(f){return f.map(qt).join("\t")}).join("\n");
  $("m-w").textContent=(MGRID.length?ch+" actual time(s) adjusted.\n":"")+warn.join("\n")}
function cpM(){cpH(MGRID,$("m-out").value)}

/* ========================================================
   PRIOR PU TOOL
   ======================================================== */
var DEFAULT_UPDATERS = "Mack/Steve/Dior\n@Bryan_Update1\n\nDaniel/Aaron/Oscar/Anthony\n@russell_stone1 @Winters_Eth\n\nTeo, Jacky, Vincent\n@Lucas_morgaan\n\nMike, Simon, Ozzy\n@Richard_Johnsonnn\n\nZack/Thomas, Zachary\n@Floyd_upd\n\nAlan/Ace/Hunter\n@Walterdispatch";
var INSIDE_CARRIERS = ["salem truck rental llc", "wrnr llc", "lucky freight llc"];
var PHONE_RE = /(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}/;
var CARRIER_SUFFIX_RE = /\b(LLC|INC|CORP|CO|TRANS|LOGISTICS|TRANSPORT|SERVICES|EXPRESS|TRUCKING|FREIGHT|CARRIER|LINES)\b/i;

function isInvalidCarrier(s){
  if(!s || !tr(s)) return true;
  var val = tr(s);
  if(/\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/.test(val)) return true;
  if(/\b\d{1,2}:\d{2}\b/.test(val)) return true;
  if(/^\d+\s*mi(?:les)?$/i.test(val)) return true;
  if(/^(open|open\s*-\s*spot|available|uncovered|covered|delayed|delivered|cancelled|tonu|rc sent|on time eta|late)\b/i.test(val)) return true;
  if(/^[A-Za-z\s.'-]+,\s*[A-Z]{2}$/.test(val)) return true;
  if(/^\d+$/.test(val)) return true;
  if(/^(driver|none|n\/a|na|tbd|pending|null)$/i.test(val)) return true;
  return false;
}

function escapeHtml(s){
  return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function parseUpdatersText(text){
  var lines = (text||"").split(/[\r\n]+/);
  var mapping = {};
  var currentDispatchers = [];
  for(var i=0; i<lines.length; i++){
    var l = tr(lines[i]);
    if(!l) continue;
    if(l.indexOf("@") >= 0){
      var tags = l.split(/\s+/).filter(function(w){ return w.indexOf("@") >= 0; }).join(" ");
      if(currentDispatchers.length && tags){
        for(var j=0; j<currentDispatchers.length; j++){
          mapping[currentDispatchers[j].toLowerCase()] = tags;
        }
        currentDispatchers = [];
      }
    }else{
      var raw = l.split(/[/,]/);
      for(var k=0; k<raw.length; k++){
        var name = tr(raw[k]);
        if(name) currentDispatchers.push(name);
      }
    }
  }
  return mapping;
}

function findUpdaterTag(dispatcherStr, updaterMap){
  if(!dispatcherStr || !updaterMap) return null;
  var dClean = tr(dispatcherStr).toLowerCase();
  if(!dClean) return null;

  // 1. Direct exact match
  if(updaterMap[dClean]) return updaterMap[dClean];

  // 2. Split by slash, comma, &, and (e.g. "Zack / Thomas" -> ["zack", "thomas"])
  var parts = dClean.split(/[/,&]|\band\b/);
  for(var i=0; i<parts.length; i++){
    var p = tr(parts[i]);
    if(p && updaterMap[p]) return updaterMap[p];
  }

  // 3. Word boundary regex match (e.g. any mapped name inside the string)
  for(var name in updaterMap){
    var regex = new RegExp('\\b' + name.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b', 'i');
    if(regex.test(dClean)) return updaterMap[name];
  }

  return null;
}

function formatCarrierName(c){
  var clean = tr(c).replace(/\s+/g, " ");
  var noSuffix = clean.replace(/,?\s*\b(LLC|INC|CORP|CO)\b\.?/gi, "").trim();
  if(noSuffix){
    return noSuffix.split(" ").map(function(w){
      if(/^[A-Z0-9]{2,4}$/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join(" ");
  }
  return clean;
}

function initPriorPU(){
  var saved = localStorage.getItem("ft_updater_list");
  var el = $("pu-updaters");
  if(el){
    el.value = saved || DEFAULT_UPDATERS;
    el.oninput = function(){ localStorage.setItem("ft_updater_list", el.value); };
  }
}

function resetDefaultUpdaters(){
  var el = $("pu-updaters");
  if(el){
    el.value = DEFAULT_UPDATERS;
    localStorage.setItem("ft_updater_list", DEFAULT_UPDATERS);
  }
}

function runPU(){
  var rawText = $("pu-in").value;
  var rows = parse(rawText);
  var updaterText = $("pu-updaters").value;
  localStorage.setItem("ft_updater_list", updaterText);
  var updaterMap = parseUpdatersText(updaterText);

  var laneDeptLoads = [];
  var insideByUpdater = {};
  var insideUnassigned = [];
  var outsideByCarrier = {};

  rows.forEach(function(r){
    var loadId = null;
    if(r.length > 1 && /^\d{8,9}$/.test(tr(r[1]))){
      loadId = tr(r[1]);
    }else{
      for(var i=0; i<r.length; i++){
        var m = /\b\d{8,9}\b/.exec(tr(r[i]));
        if(m){ loadId = m[0]; break; }
      }
    }
    if(!loadId && r.length > 1 && tr(r[1])) loadId = tr(r[1]);
    if(!loadId) return;

    // Check if the row explicitly has an unsold / open status
    var isUnsoldStatus = r.some(function(c){
      var cl = tr(c).toLowerCase();
      return cl === "open" || cl === "open - spot" || cl === "available" || cl === "uncovered";
    });
    if(isUnsoldStatus) return;

    var isLaneDept = r.some(function(c){ return /lane\s*department/i.test(c); });

    var phoneIdx = -1;
    for(var j=0; j<r.length; j++){
      if(PHONE_RE.test(r[j])){
        phoneIdx = j;
        break;
      }
    }

    var carrier = "";
    var dispatcher = "";

    // 1. Check if any cell matches an inside carrier
    for(var k=0; k<r.length; k++){
      var cellK = tr(r[k]);
      if(INSIDE_CARRIERS.some(function(ic){ return cellK.toLowerCase().indexOf(ic) >= 0; })){
        carrier = cellK;
        break;
      }
    }

    // 2. Carrier resolution if not already found as inside carrier
    if(!carrier){
      if(phoneIdx >= 0 && phoneIdx + 1 < r.length){
        var cand = tr(r[phoneIdx + 1]);
        if(cand && !isInvalidCarrier(cand)){
          carrier = cand;
        }
      }else{
        // No phone found: search backwards for a valid carrier name with suffix
        for(var k = r.length - 1; k >= 2; k--){
          var cell = tr(r[k]);
          if(cell && CARRIER_SUFFIX_RE.test(cell) && !isInvalidCarrier(cell)){
            carrier = cell;
            break;
          }
        }
      }
    }

    // 3. Dispatcher / note extraction
    if(phoneIdx >= 0){
      var trailing = r.slice(phoneIdx + 1).map(tr).filter(Boolean);
      for(var t=0; t<trailing.length; t++){
        if(/lane\s*department/i.test(trailing[t])) isLaneDept = true;
      }
      if(trailing.length){
        var last = trailing[trailing.length - 1];
        if(!/lane\s*department/i.test(last) && last !== carrier && !isInvalidCarrier(last)){
          dispatcher = last;
        }
      }
    }else{
      var nonBlank = r.map(tr).filter(Boolean);
      if(nonBlank.length){
        var lastEl = nonBlank[nonBlank.length - 1];
        if(/lane\s*department/i.test(lastEl)){
          isLaneDept = true;
        }else if(lastEl !== carrier && !isInvalidCarrier(lastEl)){
          dispatcher = lastEl;
        }
      }
    }

    var isInside = carrier && INSIDE_CARRIERS.some(function(ic){ return carrier.toLowerCase().indexOf(ic) >= 0; });

    // If no carrier was identified and not a lane department load, it is unsold - leave it!
    if(!carrier && !isLaneDept) return;
    if(carrier && isInvalidCarrier(carrier) && !isLaneDept) return;

    if(isLaneDept){
      laneDeptLoads.push(loadId);
    }else if(isInside){
      var tag = findUpdaterTag(dispatcher, updaterMap);
      if(tag){
        if(!insideByUpdater[tag]) insideByUpdater[tag] = [];
        insideByUpdater[tag].push(loadId);
      }else{
        insideUnassigned.push({ loadId: loadId, dispatcher: dispatcher });
      }
    }else{
      var cName = formatCarrierName(carrier);
      if(cName && !isInvalidCarrier(cName)){
        if(!outsideByCarrier[cName]) outsideByCarrier[cName] = [];
        outsideByCarrier[cName].push(loadId);
      }
    }
  });

  var cards = [];

  // 1. Lane department
  if(laneDeptLoads.length){
    var laneMsg = "Lane department:\n" + laneDeptLoads.join("\n") + "\nHow far from PU? @justcallme_kevin @NathanCohen03";
    cards.push({
      title: "Lane Department (" + laneDeptLoads.length + " load" + (laneDeptLoads.length>1?"s":"") + ")",
      text: laneMsg,
      tag: "@justcallme_kevin @NathanCohen03"
    });
  }

  // 2. Inside by updater
  var updaterTags = Object.keys(insideByUpdater);
  updaterTags.forEach(function(tag){
    var lds = insideByUpdater[tag];
    var insideMsg = "Inside:\n" + lds.join("\n") + "\nHow far from PU? " + tag;
    cards.push({
      title: "Inside: " + tag + " (" + lds.length + " load" + (lds.length>1?"s":"") + ")",
      text: insideMsg,
      tag: tag
    });
  });

  // 3. Inside unassigned
  if(insideUnassigned.length){
    var unassignedIds = insideUnassigned.map(function(u){ return u.loadId; });
    var unassignedDetails = insideUnassigned.map(function(u){ return u.loadId + (u.dispatcher ? " (" + u.dispatcher + ")" : ""); }).join(", ");
    var unassignedMsg = "Inside:\n" + unassignedIds.join("\n") + "\nHow far from PU?";
    cards.push({
      title: "Inside: Unassigned (" + insideUnassigned.length + " load" + (insideUnassigned.length>1?"s":"") + " - " + unassignedDetails + ")",
      text: unassignedMsg,
      tag: "Unassigned"
    });
  }

  // 4. Outside carriers
  var outsideCarriers = Object.keys(outsideByCarrier);
  outsideCarriers.forEach(function(cName){
    var lds = outsideByCarrier[cName];
    var outsideMsg = cName + ":\n" + lds.join("\n") + "\nHow far from PU?";
    cards.push({
      title: "Outside: " + cName + " (" + lds.length + " load" + (lds.length>1?"s":"") + ")",
      text: outsideMsg,
      tag: ""
    });
  });

  var container = $("pu-out-container");
  if(!cards.length){
    container.innerHTML = "<p class='s'><em>No loads recognized. Make sure rows are pasted in standard board format.</em></p>";
    $("pu-w").textContent = "";
    $("pu-cp-all").style.display = "none";
    return;
  }

  window._lastPuCards = cards;
  $("pu-cp-all").style.display = "inline-block";
  $("pu-w").textContent = "Generated " + cards.length + " message box(es) across " + rows.length + " row(s).";

  var html = cards.map(function(card, idx){
    return '<div class="pu-card">' +
      '<div class="pu-card-header">' +
        '<span>' + escapeHtml(card.title) + '</span>' +
        '<button type="button" class="btn-xs" onclick="copyCardText(this, ' + idx + ')">Copy Message</button>' +
      '</div>' +
      '<pre class="pu-card-text">' + escapeHtml(card.text) + '</pre>' +
    '</div>';
  }).join('');

  container.innerHTML = html;
}

function copyCardText(btn, idx){
  var card = window._lastPuCards && window._lastPuCards[idx];
  var text = card ? card.text : (btn.closest(".pu-card") ? btn.closest(".pu-card").querySelector(".pu-card-text").textContent : "");
  if(!text) return;
  function markCopied(){
    var orig = btn.dataset.l || btn.textContent;
    btn.dataset.l = orig;
    btn.textContent = "Copied!";
    btn.style.background = "#15803d";
    clearTimeout(btn._t);
    btn._t = setTimeout(function(){ btn.textContent = orig; btn.style.background = ""; }, 1500);
  }
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(markCopied, function(){
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      markCopied();
    });
  }else{
    var ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    markCopied();
  }
}

function copyAllPUMessages(){
  if(!window._lastPuCards || !window._lastPuCards.length) return;
  var allText = window._lastPuCards.map(function(c){ return c.text; }).join("\n\n--------------------\n\n");
  var btn = $("pu-cp-all");
  function markAllCopied(){
    var orig = btn.dataset.l || btn.textContent;
    btn.dataset.l = orig;
    btn.textContent = "Copied All!";
    btn.style.background = "#15803d";
    clearTimeout(btn._t);
    btn._t = setTimeout(function(){ btn.textContent = orig; btn.style.background = ""; }, 1500);
  }
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(allText).then(markAllCopied);
  }
}

/* ========================================================
   INITIALIZATION
   ======================================================== */
if(window.pdfjsLib){
  pdfjsLib.GlobalWorkerOptions.workerSrc="lib/pdf.worker.min.js";
}
getDB().then(function(){
  refreshDbUI();
  initPriorPU();
});
