#!/usr/bin/env python3
"""Sync recent public Telegram channel posts into the existing static site."""
import html
import re
import sys
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from html.parser import HTMLParser

FEED = "https://t.me/s/aya_app_tool"
PAGE = "index.html"
START = "<!-- TELEGRAM_AUTO_RESOURCES_START -->"
END = "<!-- TELEGRAM_AUTO_RESOURCES_END -->"
BLOCKED = re.compile(r"vpn|代理|翻墙|科学上网|机场|节点订阅", re.I)

class Node:
    def __init__(self, tag="", attrs=None, parent=None):
        self.tag, self.attrs, self.parent = tag, dict(attrs or []), parent
        self.children = []
        self.data = ""
    def text(self):
        return self.data + "".join(c.text() if isinstance(c, Node) else c for c in self.children)

class TreeParser(HTMLParser):
    VOID={"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}
    def __init__(self):
        super().__init__(convert_charrefs=True); self.root=Node("root"); self.stack=[self.root]
    def handle_starttag(self, tag, attrs):
        n=Node(tag,attrs,self.stack[-1]); self.stack[-1].children.append(n)
        if tag not in self.VOID: self.stack.append(n)
    def handle_startendtag(self, tag, attrs): self.handle_starttag(tag,attrs); self.handle_endtag(tag)
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1,0,-1):
            if self.stack[i].tag==tag:
                del self.stack[i:]; break
    def handle_data(self,data): self.stack[-1].children.append(data)

def walk(node):
    for c in node.children:
        if isinstance(c,Node):
            yield c
            yield from walk(c)

def cls(n, name): return name in n.attrs.get("class","").split()

def main():
    req=Request(FEED,headers={"User-Agent":"Mozilla/5.0 (compatible; ResourceSync/1.0)"})
    with urlopen(req,timeout=30) as r: page=r.read().decode("utf-8","replace")
    p=TreeParser(); p.feed(page)
    messages=[]
    for n in walk(p.root):
        if n.tag!="div" or not cls(n,"tgme_widget_message_wrap"): continue
        inner=next((x for x in walk(n) if x.tag=="div" and cls(x,"tgme_widget_message")),None)
        if not inner: continue
        date_node=next((x for x in walk(inner) if x.tag=="time" and x.attrs.get("datetime")),None)
        if not date_node: continue
        try: dt=datetime.fromisoformat(date_node.attrs["datetime"].replace("Z","+00:00")).astimezone(ZoneInfo("Asia/Shanghai"))
        except Exception: continue
        text_node=next((x for x in walk(inner) if x.tag=="div" and cls(x,"tgme_widget_message_text")),None)
        body=re.sub(r"\s+"," ",html.unescape(text_node.text() if text_node else "")).strip()
        link_node=next((x for x in walk(inner) if x.tag=="a" and "tgme_widget_message_date" in x.attrs.get("class","")),None)
        url=link_node.attrs.get("href","") if link_node else ""
        if not url:
            post_id=inner.attrs.get("data-post","")
            url=("https://t.me/"+post_id) if post_id else ""
        docs=[x for x in walk(inner) if cls(x,"tgme_widget_message_document_name")]
        files=[re.sub(r"\s+"," ",x.text()).strip() for x in docs]
        title=files[0] if files else (body[:70] if body else "")
        if not title or not url or BLOCKED.search(title+" "+body): continue
        # Keep only posts with an identifiable resource/file or a substantive resource description.
        if not files and len(body)<8: continue
        desc=body if body else title
        messages.append((dt,title,desc,url))
    # De-duplicate by original post URL; Python's stable sort preserves source order within a day.
    seen=set(); unique=[]
    for m in messages:
        if m[3] not in seen: seen.add(m[3]); unique.append(m)
    unique.sort(key=lambda x:x[0].date(), reverse=True)
    cards=[]
    for dt,title,desc,url in unique[:80]:
        day=dt.strftime("%Y-%m-%d")
        cards.append(f'<article class="rounded-xl p-4 mb-3 bg-white border border-gray-200"><div class="text-xs text-gray-500 mb-2">{day}</div><div class="font-semibold text-gray-900">{html.escape(title)}</div><p class="text-sm text-gray-700 mt-2">{html.escape(desc)}</p><a class="text-blue-600 text-sm break-all mt-2 inline-block" href="{html.escape(url, quote=True)}" target="_blank" rel="noopener">查看原始资源</a></article>')
    if not cards:
        print("No eligible Telegram resources found; leaving site unchanged.")
        return
    section=START+'\n<section class="my-6">\n<h2 class="text-xl font-semibold border-l-4 border-blue-500 pl-3 mb-4">Telegram 最新资源</h2>\n'+'\n'.join(cards)+'\n</section>\n'+END
    with open(PAGE,encoding="utf-8") as f: source=f.read()
    pattern=re.escape(START)+r".*?"+re.escape(END)
    if re.search(pattern,source,re.S): updated=re.sub(pattern,lambda _:section,source,count=1,flags=re.S)
    else:
        anchor='<div id="lower-content-area"'
        pos=source.find(anchor)
        if pos<0: raise SystemExit("Could not locate existing resource area; refusing to modify page.")
        end=source.find(">",pos)
        updated=source[:end+1]+'\n'+section+'\n'+source[end+1:]
    if updated==source: print("No changes."); return
    with open(PAGE,"w",encoding="utf-8") as f: f.write(updated)
    print(f"Updated {PAGE} with {len(cards)} Telegram resource posts.")

if __name__=="__main__": main()
