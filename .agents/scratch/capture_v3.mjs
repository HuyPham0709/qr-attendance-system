import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const USER_DATA = "D:\\QLDA\\qr-attendance-system\\.edge_temp_capture_v3";
const PORT = 9235;
const OUTPUT_DIR = "D:\\QLDA\\qr-attendance-system\\.agents\\bao-cao-antigravity\\assets\\inner-ui-v3";

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Ensure clean user data
try {
  if (fs.existsSync(USER_DATA)) {
    fs.rmSync(USER_DATA, { recursive: true, force: true });
  }
} catch (e) {}

console.log("🚀 Khởi chạy Edge Headless trên port", PORT);
const edgeProcess = spawn(EDGE_PATH, [
  `--remote-debugging-port=${PORT}`,
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${USER_DATA}`,
  'about:blank'
]);

await new Promise(r => setTimeout(r, 2000));

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.callbacks = new Map();

    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.id && this.callbacks.has(data.id)) {
        const { resolve, reject } = this.callbacks.get(data.id);
        this.callbacks.delete(data.id);
        if (data.error) reject(new Error(JSON.stringify(data.error)));
        else resolve(data.result);
      }
    };
  }

  async ready() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    return new Promise((resolve) => {
      this.ws.onopen = () => resolve();
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function createTab(url, width, height) {
  const newTargetRes = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  const target = await newTargetRes.json();
  const client = new CDPClient(target.webSocketDebuggerUrl);
  await client.ready();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: width,
    height: height,
    deviceScaleFactor: 1,
    mobile: width <= 500,
    fitWindow: false
  });
  return { client, targetId: target.id };
}

async function capture(client, filename, width, height) {
  if (width && height) {
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: width,
      height: height,
      deviceScaleFactor: 1,
      mobile: width <= 500,
      fitWindow: false
    });
    await new Promise(r => setTimeout(r, 600));
  }
  const screenshot = await client.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false
  });
  const filePath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filePath, Buffer.from(screenshot.data, 'base64'));
  console.log(`📸 Đã lưu ${filename} (${Math.round(screenshot.data.length / 1024)} KB)`);
}

async function closeTab(client, targetId) {
  client.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${targetId}`);
}

try {
  // ==========================================
  // 1. CLIENT ATTENDEE: EVENT DETAIL & MEDIA
  // ==========================================
  console.log("\n=== 1. CHỤP CLIENT ATTENDEE (EVENT DETAIL & MEDIA) ===");
  const attenTab = await createTab("http://localhost:8443", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));

  // Click vào event đầu tiên trên màn hình Home để vào EventDetail
  console.log("Click vào sự kiện đầu tiên để vào màn EventDetail...");
  await attenTab.client.eval(`
    (() => {
      const cards = document.querySelectorAll('.group.relative.bg-\\\\[\\\\#FFFDF7\\\\]');
      if (cards.length > 0) {
        cards[0].click();
      } else {
        const anyCard = document.querySelector('main div[class*="cursor-pointer"]');
        if (anyCard) anyCard.click();
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  // 1.1 Event Detail desktop 1440x900
  await capture(attenTab.client, "atten-event-detail-1440.png", 1440, 900);

  // 1.2 Event Detail tablet 1024x768
  await capture(attenTab.client, "atten-event-detail-1024.png", 1024, 768);

  // 1.3 Event Detail mobile 375x812
  await capture(attenTab.client, "atten-event-detail-375.png", 375, 812);

  // 1.4 Banner thành công (desktop view tập trung vào banner)
  await capture(attenTab.client, "atten-event-banner-success.png", 1440, 600);

  // 1.5 Test fallback media: inject một ảnh 404 để SafeImage kích hoạt fallback SVG
  console.log("Kích hoạt test fallback media...");
  await attenTab.client.eval(`
    (() => {
      const img = document.querySelector('img[alt*="Banner"], img');
      if (img) {
        img.src = '/assets/placeholders/non-existent-broken-image.jpg';
        img.dispatchEvent(new Event('error'));
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 800));
  await capture(attenTab.client, "atten-fallback-media-test.png", 1440, 700);

  await closeTab(attenTab.client, attenTab.targetId);

  // ==========================================
  // 2. CLIENT SCANNER: CONSOLE, OVERLAYS & INNER SCREENS
  // ==========================================
  console.log("\n=== 2. CHỤP CLIENT SCANNER ===");
  // Tạo tab scanner mobile 375x812 ngay từ đầu
  const scannerTab = await createTab("http://localhost:5174", 375, 812);
  await new Promise(r => setTimeout(r, 2000));

  // Đăng nhập demo scanner@demo.com
  console.log("Đăng nhập demo Scanner...");
  await scannerTab.client.eval(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('scanner@demo.com'));
      if (btn) btn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  await scannerTab.client.eval(`
    (() => {
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Bắt Đầu Ca Trực'));
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2500));

  // Chọn sự kiện và cổng
  console.log("Chọn sự kiện và cổng vào...");
  await scannerTab.client.eval(`
    (() => {
      const card = document.querySelector('.animate-card-in, [class*="EventCard"]');
      if (card) card.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));

  await scannerTab.client.eval(`
    (() => {
      const gateCard = document.querySelector('.animate-card-in, [class*="GateCard"], button[class*="rounded"]');
      if (gateCard) gateCard.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  // 2.1 Scanner Console Mobile 375x812
  console.log("Chụp Scanner Console Mobile...");
  await capture(scannerTab.client, "scanner-console-375.png", 375, 812);

  // 2.2 Scanner Console Desktop 1440x900
  console.log("Chụp Scanner Console Desktop...");
  await capture(scannerTab.client, "scanner-console-1440.png", 1440, 900);

  // Quay lại mobile cho các overlay và tab
  await scannerTab.client.send('Emulation.setDeviceMetricsOverride', {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    fitWindow: false
  });
  await new Promise(r => setTimeout(r, 600));

  // 2.3 Overlay 1: Thành công (OK)
  console.log("Chụp Overlay: Thành công...");
  await scannerTab.client.eval(`window.__setScanState('success')`);
  await new Promise(r => setTimeout(r, 800));
  await capture(scannerTab.client, "scanner-overlay-success.png", 375, 812);
  await scannerTab.client.eval(`window.__setScanState('idle')`);
  await new Promise(r => setTimeout(r, 500));

  // 2.4 Overlay 2: Offline Pending
  console.log("Chụp Overlay: Offline Pending...");
  await scannerTab.client.eval(`window.__setScanState('offline_pending')`);
  await new Promise(r => setTimeout(r, 800));
  await capture(scannerTab.client, "scanner-overlay-offline.png", 375, 812);
  await scannerTab.client.eval(`window.__setScanState('idle')`);
  await new Promise(r => setTimeout(r, 500));

  // 2.5 Overlay 3: Duplicate (409)
  console.log("Chụp Overlay: Duplicate...");
  await scannerTab.client.eval(`window.__setScanState('duplicate')`);
  await new Promise(r => setTimeout(r, 800));
  await capture(scannerTab.client, "scanner-overlay-duplicate.png", 375, 812);
  await scannerTab.client.eval(`window.__setScanState('idle')`);
  await new Promise(r => setTimeout(r, 500));

  // 2.6 Overlay 4: Invalid (400)
  console.log("Chụp Overlay: Invalid...");
  await scannerTab.client.eval(`window.__setScanState('invalid')`);
  await new Promise(r => setTimeout(r, 800));
  await capture(scannerTab.client, "scanner-overlay-invalid.png", 375, 812);
  await scannerTab.client.eval(`window.__setScanState('idle')`);
  await new Promise(r => setTimeout(r, 500));

  // 2.7 Overlay 5: System Error (500)
  console.log("Chụp Overlay: System Error...");
  await scannerTab.client.eval(`window.__setScanState('system_error')`);
  await new Promise(r => setTimeout(r, 800));
  await capture(scannerTab.client, "scanner-overlay-system-error.png", 375, 812);
  await scannerTab.client.eval(`window.__setScanState('idle')`);
  await new Promise(r => setTimeout(r, 500));

  // 2.8 Tab Thống kê (Stats)
  console.log("Chuyển sang Tab Thống kê...");
  await scannerTab.client.eval(`
    (() => {
      const navBtns = Array.from(document.querySelectorAll('div.fixed.bottom-0 button'));
      if (navBtns[1]) navBtns[1].click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  await capture(scannerTab.client, "scanner-stats-375.png", 375, 812);

  // 2.9 Tab Cài đặt (Settings)
  console.log("Chuyển sang Tab Cài đặt...");
  await scannerTab.client.eval(`
    (() => {
      const navBtns = Array.from(document.querySelectorAll('div.fixed.bottom-0 button'));
      if (navBtns[2]) navBtns[2].click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  await capture(scannerTab.client, "scanner-settings-375.png", 375, 812);

  // 2.10 Màn hình Hàng đợi Đồng bộ Ngoại tuyến (Sync Queue)
  console.log("Mở màn hình Hàng đợi Đồng bộ Ngoại tuyến...");
  await scannerTab.client.eval(`
    (() => {
      const syncBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Hàng đợi'));
      if (syncBtn) syncBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  await capture(scannerTab.client, "scanner-sync-queue-375.png", 375, 812);

  await closeTab(scannerTab.client, scannerTab.targetId);

  // ==========================================
  // 3. CLIENT ADMIN: DASHBOARD & ATTENDEES SMOKE
  // ==========================================
  console.log("\n=== 3. CHỤP CLIENT ADMIN ===");
  const adminTab = await createTab("http://localhost:5173", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));

  // Login Admin với tài khoản organizer@demo.com (không vướng 2FA setup)
  console.log("Đăng nhập demo Admin (organizer@demo.com)...");
  await adminTab.client.eval(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('organizer@demo.com'));
      if (btn) btn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  await adminTab.client.eval(`
    (() => {
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 3000));

  // 3.1 Admin Dashboard 1440x900
  console.log("Chụp Admin Dashboard...");
  await capture(adminTab.client, "admin-dashboard-1440.png", 1440, 900);

  // 3.2 Chuyển sang màn hình Attendees
  console.log("Chuyển sang màn hình Attendees...");
  await adminTab.client.eval(`
    (() => {
      const buttons = Array.from(document.querySelectorAll('button, a'));
      const atten = buttons.find(b => b.textContent.trim() === 'Attendees' || b.textContent.includes('Attendees'));
      if (atten) atten.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  // 3.3 Attendees desktop 1440x900
  console.log("Chụp Admin Attendees 1440px...");
  await capture(adminTab.client, "admin-attendees-1440.png", 1440, 900);

  // 3.4 Attendees tablet 1024x768
  console.log("Chụp Admin Attendees 1024px...");
  await capture(adminTab.client, "admin-attendees-1024.png", 1024, 768);

  await closeTab(adminTab.client, adminTab.targetId);

  console.log("\n🎉 HOÀN TẤT 100% BỘ ẢNH NGHIỆM THU INNER UI V3!");
} catch (err) {
  console.error("❌ Lỗi trong quá trình chụp:", err);
} finally {
  edgeProcess.kill();
  process.exit(0);
}
