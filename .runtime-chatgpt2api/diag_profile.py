from __future__ import annotations
import time
from services.account_service import account_service
from services.openai_backend_api import OpenAIBackendAPI, iter_sse_payloads

profile = "chrome145"
orig = OpenAIBackendAPI._build_fp
def patched(self):
    fp = orig(self)
    fp["impersonate"] = profile
    fp["user-agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36"
    fp["sec-ch-ua"] = '"Chromium";v="145", "Google Chrome";v="145", "Not_A Brand";v="99"'
    return fp
OpenAIBackendAPI._build_fp = patched

token = account_service.get_text_access_token(model="auto")
b = OpenAIBackendAPI(token)
b.session.headers["Sec-Ch-Ua-Full-Version"] = '"145.0.0.0"'
b.session.headers["Sec-Ch-Ua-Full-Version-List"] = '"Chromium";v="145.0.0.0", "Google Chrome";v="145.0.0.0", "Not_A Brand";v="99.0.0.0"'
try:
    t=time.monotonic(); b._bootstrap(); print("BOOT", round(time.monotonic()-t,2))
    t=time.monotonic(); req=b._get_chat_requirements(); print("REQ", round(time.monotonic()-t,2))
    path,tz=b._chat_target()
    payload=b._conversation_payload([{"role":"user","content":"Reply with exactly: API_OK"}],"auto",tz)
    t=time.monotonic()
    try:
        resp=b.session.post(b.base_url+path, headers=b._conversation_headers(path,req), json=payload, timeout=20, stream=True)
        print("POST_HEADERS", resp.status_code, round(time.monotonic()-t,2))
        count=0
        for evt in iter_sse_payloads(resp):
            print("SSE", evt[:500] if isinstance(evt,str) else str(evt)[:500])
            count += 1
            if count>=10: break
        resp.close()
    except Exception as exc:
        print("POST_FAIL", type(exc).__name__, str(exc), round(time.monotonic()-t,2))
finally:
    b.close()

