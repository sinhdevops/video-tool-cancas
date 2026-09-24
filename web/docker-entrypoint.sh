#!/bin/sh
set -e

# Keep runtime configuration empty in the local-only edition.
cat > /usr/share/nginx/html/config.js <<'EOF'
window.__RUNTIME_CONFIG__ = {};
EOF
