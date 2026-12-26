#!/usr/bin/env python3
"""Build a small, searchable GitHub software catalogue for the static site."""
import json, os, time, urllib.parse, urllib.request
from pathlib import Path

TOKEN = os.environ.get("GITHUB_TOKEN", "")
API = "https://api.github.com/search/repositories"
HEADERS = {"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"YHY-Open-Source-Store"}
if TOKEN:
    HEADERS["Authorization"] = "Bearer " + TOKEN

QUERIES = [
    "stars:>20 topic:android archived:false",
    "stars:>20 topic:windows archived:false",
    "stars:>20 topic:linux archived:false",
    "stars:>20 topic:macos archived:false",
    "stars:>20 topic:ai archived:false",
    "stars:>20 topic:productivity archived:false",
    "stars:>20 topic:media archived:false",
    "stars:>20 topic:tools archived:false",
]
items = {}
for query in QUERIES:
    params = urllib.parse.urlencode({"q":query,"sort":"updated","order":"desc","per_page":50})
    req = urllib.request.Request(API+"?"+params, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
        for repo in payload.get("items", []):
            if repo.get("archived") or repo.get("disabled"):
                continue
            items[repo["full_name"]] = {
                "id":repo.get("id"),"name":repo.get("name"),"full_name":repo.get("full_name"),
                "description":repo.get("description"),"html_url":repo.get("html_url"),
                "language":repo.get("language"),"stargazers_count":repo.get("stargazers_count",0),
                "forks_count":repo.get("forks_count",0),"pushed_at":repo.get("pushed_at"),
                "topics":repo.get("topics",[]),"archived":False,
                "owner":{"avatar_url":(repo.get("owner") or {}).get("avatar_url","")}
            }
        time.sleep(1)
    except Exception as exc:
        print("Query failed:", query, str(exc))
        # Preserve other successful query results; the workflow fails only if all queries fail.
if not items:
    raise SystemExit("No catalogue data was retrieved; refusing to overwrite the existing index.")
ordered = sorted(items.values(), key=lambda x:(x.get("stargazers_count",0),x.get("pushed_at") or ""), reverse=True)
out = {"updated_at":time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),"source":"GitHub public repository metadata","count":len(ordered),"items":ordered}
path = Path("data/software-index.json")
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(out, ensure_ascii=False, separators=(",",":"))+"\n", encoding="utf-8")
print("Wrote", len(ordered), "projects to", path)
