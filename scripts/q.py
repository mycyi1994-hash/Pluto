import sys,json,base64,urllib.request,urllib.parse
rpc,path,data=sys.argv[1],sys.argv[2],sys.argv[3]
u=f"{rpc}/abci_query?path=%22{path}%22&data=0x{data.encode().hex()}"
r=json.load(urllib.request.urlopen(u,timeout=30))["result"]["response"]["ResponseBase"]
if r.get("Error"): print("ERR",r["Error"], r.get("Log"))
d=r.get("Data"); print(base64.b64decode(d).decode() if d else "")
