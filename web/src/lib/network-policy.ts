const OPENAI_DOMAINS = ["openai.com", "chatgpt.com", "oaistatic.com", "oaiusercontent.com"];

function normalizeHostname(hostname: string) {
    return hostname.trim().toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
}

export function isLoopbackHostname(hostname: string) {
    const value = normalizeHostname(hostname);
    return value === "localhost" || value === "127.0.0.1" || value === "::1" || value.endsWith(".localhost");
}

function isOpenAiHostname(hostname: string) {
    const value = normalizeHostname(hostname);
    return OPENAI_DOMAINS.some((domain) => value === domain || value.endsWith(`.${domain}`));
}

function parseUrl(value: string) {
    const base = typeof window !== "undefined" ? window.location.href : "http://localhost/";
    return new URL(value, base);
}

export function isLoopbackUrl(value: string) {
    try {
        const url = parseUrl(value);
        return (url.protocol === "http:" || url.protocol === "https:") && isLoopbackHostname(url.hostname);
    } catch {
        return false;
    }
}

export function isAllowedOutboundUrl(value: string) {
    try {
        const url = parseUrl(value);
        if (url.protocol === "data:" || url.protocol === "blob:") return true;
        if (url.protocol !== "http:" && url.protocol !== "https:") return false;
        if (isLoopbackHostname(url.hostname) || isOpenAiHostname(url.hostname)) return true;
        if (typeof window !== "undefined" && url.origin === window.location.origin) return true;
        return false;
    } catch {
        return false;
    }
}

export function isLocalResourceUrl(value: string) {
    try {
        const url = parseUrl(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") return false;
        if (isLoopbackHostname(url.hostname)) return true;
        return typeof window !== "undefined" && url.origin === window.location.origin;
    } catch {
        return false;
    }
}

export function assertLocalResourceUrl(value: string, label = "Local resource") {
    if (!isLocalResourceUrl(value)) throw new Error(`${label} must be served by this app or a loopback address.`);
    return value;
}

export function assertAllowedOutboundUrl(value: string, label = "Network request") {
    if (!isAllowedOutboundUrl(value)) throw new Error(`${label} blocked by local-only network policy: ${value}`);
    return value;
}

export function assertLoopbackUrl(value: string, label = "Local service") {
    if (!isLoopbackUrl(value)) throw new Error(`${label} must use localhost, 127.0.0.1, or ::1.`);
    return value;
}
