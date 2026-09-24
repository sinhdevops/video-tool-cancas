# @emsinhkay/canvas-proxy

Local forwarding proxy for Infinite Canvas. Browsers can be blocked by CORS when calling third-party AI endpoints directly; this proxy lets the web app send the request to the local machine, which forwards it to the target endpoint.

The proxy only forwards traffic. It does not rewrite request bodies, validate credentials, or persist logs.

## Usage

```bash
node canvas-proxy/index.js
```

The default address is `http://127.0.0.1:23210`. Enter it in Infinite Canvas under **Settings → Local proxy** and enable the proxy.

Optional arguments:

```bash
node canvas-proxy/index.js --port 23210 --host 127.0.0.1
```

`PORT` and `HOST` environment variables are also supported.

## Forwarding format

Append the complete target URL after the proxy address:

```
http://127.0.0.1:23210/https://api.openai.com/v1/models
```

The request method, headers except hop-by-hop headers, and body are forwarded unchanged. The upstream status, headers, and body are returned with permissive CORS headers added. SSE responses stream through without buffering.

Requesting `/` returns proxy version information for connectivity checks and is not counted as a forwarded request.

## Forwarding logs

Each forwarded request prints one terminal line with time, method, full target URL, upstream status, and duration:

```
4:05:42 PM GET https://api.openai.com/v1/models -> 200 0.9s
4:05:43 PM POST https://api.openai.com/v1/images/generations -> 200 26.4s
4:05:45 PM GET https://api.example.com/v1/models -> failed (fetch failed) 1.6s
```

The line is printed when upstream response headers arrive, so streaming requests appear immediately. Logs are terminal-only and exclude request headers and bodies.

## Security

The proxy listens only on `127.0.0.1` by default. It can forward requests to arbitrary targets, so do not expose it publicly with `--host 0.0.0.0`. Credentials remain in the browser request and are forwarded, but the proxy does not store them.

## Requirements

Node.js 18 or newer.
