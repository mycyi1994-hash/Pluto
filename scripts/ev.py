import sys,json,urllib.request
rpc,pkg,expr=sys.argv[1],sys.argv[2],sys.argv[3]
import base64
data=(pkg+"."+expr).encode().hex()
u=f"{rpc}/abci_query?path=%22vm/qeval%22&data=0x{data}"
r=json.load(urllib.request.urlopen(u,timeout=30))["result"]["response"]["ResponseBase"]
print("ERR" if r.get("Error") else "", r.get("Log") or "", base64.b64decode(r["Data"]).decode() if r.get("Data") else "")
