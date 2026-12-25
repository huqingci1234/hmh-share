(function(){
  "use strict";
  const root=document.getElementById("yhy-github-store");
  if(!root)return;
  const $=(s)=>root.querySelector(s);
  const api="https://api.github.com";
  const state={query:"",sort:"stars",platform:"all",category:"all",items:[],selected:null,mirror:localStorage.getItem("yhyGithubMirror")||""};
  const platformRules={
    windows:/\.(exe|msi|msix|appx)$/i,
    mac:/\.(dmg|pkg)$/i,
    linux:/\.(appimage|deb|rpm|flatpak)$/i,
    android:/\.(apk|aab)$/i,
    harmony:/\.(hap|app)$/i,
    extension:/\.(crx|xpi)$/i
  };
  const platformNames={windows:"Windows",mac:"macOS",linux:"Linux",android:"Android",harmony:"鸿蒙",extension:"浏览器扩展"};
  const categories={
    ai:["ai","llm","machine-learning","deep-learning","chatbot"],
    media:["video","audio","music","player","media","streaming"],
    tools:["tool","utility","automation"],
    development:["developer-tools","cli","ide","editor","programming"],
    productivity:["productivity","notes","office","knowledge-management"],
    game:["game","gaming","emulator"]
  };
  function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function fmt(n){return new Intl.NumberFormat("zh-CN",{notation:n>=1000?"compact":"standard",maximumFractionDigits:1}).format(n||0);}
  function date(s){if(!s)return"日期未知";const d=new Date(s);return isNaN(d)?"日期未知":d.toLocaleDateString("zh-CN");}
  async function get(url){const r=await fetch(url,{headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});if(!r.ok){let msg="GitHub API 请求失败（"+r.status+"）";if(r.status===403)msg="GitHub API 请求频率已达到限制，请稍后再试";throw new Error(msg);}return r.json();}
  async function cachedGet(url){const key="yhyGitHubCache:"+url;try{const c=JSON.parse(localStorage.getItem(key)||"null");if(c&&Date.now()-c.time<600000)return c.data;}catch(_){}const data=await get(url);try{localStorage.setItem(key,JSON.stringify({time:Date.now(),data}));}catch(_){}return data;}
  function platforms(repo){const t=(repo.topics||[]).join(" ").toLowerCase()+" "+(repo.description||"").toLowerCase()+" "+repo.name.toLowerCase();const out=[];if(/windows|win32|win64/.test(t))out.push("windows");if(/macos|mac os|darwin/.test(t))out.push("mac");if(/linux|ubuntu|debian/.test(t))out.push("linux");if(/android|apk/.test(t))out.push("android");if(/harmony|鸿蒙|huawei/.test(t))out.push("harmony");if(/chrome-extension|firefox-addon|browser-extension|webextension/.test(t))out.push("extension");return out;}
  function category(repo){const t=(repo.topics||[]).join(" ").toLowerCase()+" "+(repo.description||"").toLowerCase();for(const [k,words] of Object.entries(categories)){if(words.some(w=>t.includes(w)))return k;}return"other";}
  function showStatus(msg,cls="gs-empty"){$("#gs-results").innerHTML='<div class="'+cls+'">'+esc(msg)+'</div>';}
  function card(repo){const p=platforms(repo);return '<article class="gs-card" data-repo="'+esc(repo.full_name)+'"><div class="gs-card-head"><img class="gs-avatar" src="'+esc(repo.owner?.avatar_url||"")+'" alt="" loading="lazy"><div style="min-width:0"><div class="gs-name">'+esc(repo.name)+'</div><div class="gs-repo">'+esc(repo.full_name)+'</div></div></div><div class="gs-desc">'+esc(repo.description||"暂无项目简介")+'</div><div class="gs-badges"><span class="gs-badge">'+esc(repo.language||"多语言/未知")+'</span>'+p.slice(0,3).map(x=>'<span class="gs-badge">'+platformNames[x]+'</span>').join("")+'</div><div class="gs-stats"><span>★ '+fmt(repo.stargazers_count)+'</span><span>⑂ '+fmt(repo.forks_count)+'</span><span>更新 '+date(repo.pushed_at)+'</span></div></article>';}
  function filtered(){return state.items.filter(r=>(state.platform==="all"||platforms(r).includes(state.platform))&&(state.category==="all"||category(r)===state.category));}
  function render(){const a=filtered();$("#gs-count").textContent="当前展示 "+a.length+" 个项目 · 平台标签为初步识别，安装包以详情页文件为准";$("#gs-results").innerHTML=a.length?a.map(card).join(""):'<div class="gs-empty">当前筛选没有匹配项目，试试其他平台或分类。</div>';}
  async function search(){state.query=$("#gs-query").value.trim();state.sort=$("#gs-sort").value;state.selected=null;$("#gs-detail").classList.add("gs-hidden");showStatus("正在从 GitHub 获取开源项目…","gs-loading");$("#gs-search").disabled=true;try{let q=(state.query?state.query+" ":"")+"stars:>100 archived:false";let url=api+"/search/repositories?q="+encodeURIComponent(q)+"&sort="+state.sort+"&order=desc&per_page=30";const data=await cachedGet(url);state.items=data.items||[];$("#gs-total").textContent=fmt(data.total_count||0);render();}catch(e){showStatus(e.message+"。请检查网络后重试。");}finally{$("#gs-search").disabled=false;}}
  function assetPlatform(name){for(const [k,re] of Object.entries(platformRules))if(re.test(name))return k;if(/chrome|firefox|extension|webext/i.test(name))return"extension";return"other";}
  function bytes(n){if(!n)return"大小未知";const u=["B","KB","MB","GB"];let i=0,x=n;while(x>=1024&&i<u.length-1){x/=1024;i++;}return x.toFixed(i?1:0)+" "+u[i];}
  function downloadUrl(url){if(!state.mirror)return url;try{if(!/^https?:\/\//i.test(state.mirror)||!state.mirror.includes("{url}"))return url;return state.mirror.replace("{url}",url);}catch(_){return url;}}
  function releaseBlock(rel){const assets=rel.assets||[];return '<div class="gs-release"><div class="gs-release-title"><span>'+esc(rel.name||rel.tag_name||"未命名版本")+'</span><span>'+date(rel.published_at)+'</span></div><div style="margin-top:4px;color:#8193a8;font-size:10px">版本 '+esc(rel.tag_name||"未知")+(rel.prerelease?" · 预发布":"")+'</div><div class="gs-assets">'+(assets.length?assets.map(a=>{const p=assetPlatform(a.name);const digest=a.digest&&a.digest.startsWith("sha256:")?a.digest.slice(7):"";return '<div class="gs-asset"><div class="gs-asset-name">'+esc(a.name)+'<small>'+(p!=="other"?platformNames[p]:"其他文件")+' · '+bytes(a.size)+(digest?" · SHA256: "+digest:" · 上游未提供SHA256")+'</small></div><div class="gs-asset-actions"><a href="'+esc(downloadUrl(a.browser_download_url))+'" target="_blank" rel="noopener noreferrer">下载 ↗</a></div></div>';}).join(""):'<div class="gs-empty">该版本没有附带可下载文件。</div>')+'</div></div>';}
  async function openRepo(full){const repo=state.items.find(x=>x.full_name===full);if(!repo)return;state.selected=repo;$("#gs-detail").classList.remove("gs-hidden");$("#gs-detail").innerHTML='<div class="gs-loading">正在读取 '+esc(full)+' 的 Release 和历史版本…</div>';try{const [releases,detail]=await Promise.all([cachedGet(api+"/repos/"+full+"/releases?per_page=100"),cachedGet(api+"/repos/"+full)]);if(state.selected?.full_name!==full)return;const digestCount=(releases||[]).reduce((n,r)=>n+(r.assets||[]).filter(a=>a.digest&&a.digest.startsWith("sha256:")).length,0);$("#gs-detail").innerHTML='<h3>'+esc(detail.full_name)+'</h3><p>'+esc(detail.description||"暂无项目说明")+'</p><div class="gs-badges"><span class="gs-badge">★ '+fmt(detail.stargazers_count)+'</span><span class="gs-badge">'+esc(detail.license?.spdx_id||"许可证未标注")+'</span><span class="gs-badge">'+(digestCount?"发现 "+digestCount+" 个官方SHA256":"部分项目可能未提供SHA256")+'</span></div><div class="gs-detail-actions"><a class="gs-btn" href="'+esc(detail.html_url)+'" target="_blank" rel="noopener noreferrer">GitHub 源仓库 ↗</a><button type="button" class="gs-btn" id="gs-verify">校验本地文件 SHA256</button><input type="file" id="gs-file" class="gs-hidden"></div><div id="gs-hash-result" class="gs-foot">仅在 GitHub Release 提供 digest 时显示官方摘要；没有提供时不会编造校验值。</div><h4 style="margin:18px 0 8px;color:#244a70;font-size:14px;font-weight:900">Release 历史版本</h4>'+(releases.length?releases.map(releaseBlock).join(""):'<div class="gs-empty">该仓库目前没有公开 Release 记录。</div>')+'<div class="gs-foot">显示最近 '+releases.length+' 个版本。安装包来自仓库作者的 GitHub Release；镜像下载请在顶部设置。</div>';$("#gs-verify").addEventListener("click",()=>$("#gs-file").click());$("#gs-file").addEventListener("change",hashFile);}catch(e){$("#gs-detail").innerHTML='<div class="gs-empty">'+esc(e.message)+'</div>';}}
  async function hashFile(e){const f=e.target.files?.[0];if(!f)return;const box=$("#gs-hash-result");box.textContent="正在计算文件 SHA256…";try{const buf=await f.arrayBuffer();const hash=await crypto.subtle.digest("SHA-256",buf);const hex=Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,"0")).join("");box.textContent=f.name+" 的 SHA256："+hex+"。请与项目作者公布的校验值逐字比较。";}catch(_){box.textContent="当前浏览器无法计算 SHA256，请换用支持 Web Crypto 的安全浏览器。";}}
  $("#gs-results").addEventListener("click",e=>{const c=e.target.closest("[data-repo]");if(c)openRepo(c.dataset.repo);});
  $("#gs-search").addEventListener("click",search);$("#gs-query").addEventListener("keydown",e=>{if(e.key==="Enter")search();});
  $("#gs-sort").addEventListener("change",search);
  root.querySelectorAll("[data-platform]").forEach(b=>b.addEventListener("click",()=>{state.platform=b.dataset.platform;root.querySelectorAll("[data-platform]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));render();}));
  root.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{state.category=b.dataset.category;root.querySelectorAll("[data-category]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));render();}));
  $("#gs-mirror").addEventListener("click",()=>{const v=prompt("输入镜像转换模板，必须包含 {url}，例如 https://你的镜像服务/?url={url}\n留空则恢复 GitHub 原始下载。",state.mirror);if(v===null)return;const val=v.trim();if(val&&(!/^https?:\/\//i.test(val)||!val.includes("{url}"))){alert("模板必须以 http:// 或 https:// 开头，并包含 {url} 占位符。");return;}state.mirror=val;localStorage.setItem("yhyGithubMirror",val);$("#gs-mirror-state").textContent=val?"已启用自定义镜像":"当前使用 GitHub 原始下载";});
  $("#gs-mirror-state").textContent=state.mirror?"已启用自定义镜像":"当前使用 GitHub 原始下载";
  search();
})();