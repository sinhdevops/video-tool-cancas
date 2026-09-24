from __future__ import annotations
import time
from services.account_service import account_service
from services.openai_backend_api import OpenAIBackendAPI

def timed(label, fn):
    start = time.monotonic()
    try:
        result = fn()
        print(f"{label}=OK {time.monotonic()-start:.2f}s")
        return result
    except Exception as exc:
        print(f"{label}=FAIL {time.monotonic()-start:.2f}s {type(exc).__name__}: {exc}")
        raise

token = account_service.get_text_access_token(model="auto")
print(f"TOKEN_PRESENT={bool(token)} LEN={len(token)}")
backend = OpenAIBackendAPI(token)
try:
    timed("BOOTSTRAP", backend._bootstrap)
    req = timed("CHAT_REQUIREMENTS", backend._get_chat_requirements)
    print(f"REQ_TOKEN_PRESENT={bool(req.token)}")
    print(f"CHAT_TARGET={backend._chat_target()[0]}")
finally:
    backend.close()

