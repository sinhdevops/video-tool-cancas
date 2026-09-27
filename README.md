<p align="center">
  <img src="web/public/logo.svg" width="96" alt="Infinite Canvas logo">
</p>

<h1 align="center">Infinite Canvas · emsinhkay local</h1>

<p align="center">
  MIT · Vite 7 · React 19
</p>

Bản local của **Infinite Canvas** được duy trì cho nhu cầu cá nhân bởi **emsinhkay**. Repo này được cấu hình để chạy độc lập trên máy local, không phụ thuộc website hay hạ tầng vận hành bên ngoài.

## Chạy local

### Frontend

~~~bash
cd web
bun install
bun run dev
~~~

Mở `http://localhost:3333`.

### Canvas Agent

Mở terminal ở thư mục gốc repo:

~~~bash
npm --prefix canvas-agent install
npm --prefix canvas-agent run dev
~~~

Agent mặc định chạy ở `http://127.0.0.1:17371` và in `Connect token` ra terminal.

Chạy MCP local:

~~~bash
npm --prefix canvas-agent run dev -- mcp
~~~

### Local proxy

~~~bash
node canvas-proxy/index.js
~~~

Proxy mặc định chạy ở `http://127.0.0.1:23210`.

### Documentation

~~~bash
cd docs
npm install
npm run dev
~~~

Mở `http://localhost:3001`.

## Dữ liệu

Canvas, assets, lịch sử tạo ảnh/video và API config được lưu phía trình duyệt. Media lớn được lưu trong IndexedDB bằng `storageKey`. WebDAV là tùy chọn và không bắt buộc để chạy local.

## Cấu trúc chính

- `web/`: React/Vite frontend và Infinite Canvas.
- `canvas-agent/`: local Agent/MCP bridge cho Codex.
- `canvas-proxy/`: proxy local để tránh CORS khi gọi provider.
- `plugins/`: plugin system và SDK node.
- `docs/`: tài liệu.
- `CHANGELOG.md`: lịch sử thay đổi.
- `VERSION`: phiên bản hiện tại.

## Local image models

Use the optional [local image pipeline](model-ai/README.md) to connect ComfyUI and SDXL-Lightning to the existing image workbench and canvas. Installation, model downloads, hardware guidance, and startup commands are documented there.

## Git

Metadata và tài liệu của bản local này dùng namespace **emsinhkay**. Nếu muốn đẩy lên GitHub riêng:

~~~bash
git remote add origin https://github.com/emsinhkay/infinite-canvas.git
git push -u origin main
~~~

## License

Dự án sử dụng MIT License. File `LICENSE` giữ nguyên copyright notice theo điều kiện của giấy phép; branding, metadata, liên kết vận hành và cấu hình local của bản này dùng namespace **emsinhkay**.
