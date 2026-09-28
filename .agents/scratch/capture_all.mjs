import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const USER_DATA = "D:\\QLDA\\qr-attendance-system\\.edge_temp_capture";
const PORT = 9224;
const OUTPUT_DIR = "D:\\QLDA\\qr-attendance-system\\.agents\\bao-cao-antigravity\\assets\\visual-redesign-v2";

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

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
  console.log(`✅ Đã lưu ${filename} (${Math.round(screenshot.data.length / 1024)} KB)`);
}

async function closeTab(client, targetId) {
  client.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${targetId}`);
}

try {
  console.log("=== 1. CHỤP CLIENT ADMIN ===");
  const adminTab = await createTab("http://localhost:5173", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));
  
  // Chụp Login Screen (1440px)
  await capture(adminTab.client, "admin-login-1440.png");

  // Click Quick Fill admin button & submit
  console.log("Đăng nhập demo Admin...");
  await adminTab.client.eval(`
    (() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const adminBtn = btns.find(b => b.textContent.includes('Quản trị viên') || b.textContent.includes('admin'));
      if (adminBtn) adminBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  await adminTab.client.eval(`
    (() => {
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    })()
  `);
  // Chờ login xong vào Dashboard
  await new Promise(r => setTimeout(r, 3000));
  await capture(adminTab.client, "admin-dashboard-1440.png");

  // Chuyển sang màn hình Attendees
  console.log("Chuyển sang màn hình Attendees...");
  await adminTab.client.eval(`
    (() => {
      const navBtns = Array.from(document.querySelectorAll('nav button, aside button'));
      const attenBtn = navBtns.find(b => b.textContent.includes('Danh sách vé') || b.textContent.includes('Vé'));
      if (attenBtn) attenBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2500));
  // Chụp Attendees 1440px (Desktop)
  await capture(adminTab.client, "admin-attendees-1440.png", 1440, 900);
  // Chụp Attendees 1024px (Tablet)
  await capture(adminTab.client, "admin-attendees-1024.png", 1024, 768);
  await closeTab(adminTab.client, adminTab.targetId);

  console.log("=== 2. CHỤP CLIENT ATTENDEE ===");
  const attenTab = await createTab("http://localhost:8443", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));
  // Chụp Attendee Home 1440px
  await capture(attenTab.client, "atten-home-1440.png");
  // Chụp Attendee Home 375px
  await capture(attenTab.client, "atten-home-375.png", 375, 812);

  // Mở màn hình Tra cứu vé
  console.log("Mở màn hình Tra cứu vé...");
  await attenTab.client.eval(`
    (() => {
      const lookupBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Tra cứu vé') || b.textContent.includes('Mã QR'));
      if (lookupBtn) lookupBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  await capture(attenTab.client, "atten-lookup-1440.png", 1440, 900);
  await capture(attenTab.client, "atten-lookup-375.png", 375, 812);
  await closeTab(attenTab.client, attenTab.targetId);

  console.log("=== 3. CHỤP CLIENT SCANNER ===");
  const scannerTab = await createTab("http://localhost:5174", 375, 812);
  await new Promise(r => setTimeout(r, 2000));
  // Chụp Scanner Login 375px
  await capture(scannerTab.client, "scanner-login-375.png");

  // Đăng nhập Staff 1
  console.log("Đăng nhập demo Scanner Staff 1...");
  await scannerTab.client.eval(`
    (() => {
      const quickBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Staff 1') || b.textContent.includes('staff1'));
      if (quickBtn) quickBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  await scannerTab.client.eval(`
    (() => {
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 3000));
  // Chụp màn hình Scanner Console / Home (375px)
  await capture(scannerTab.client, "scanner-console-375.png", 375, 812);

  // Chuyển sang Sync Queue tab
  console.log("Mở hàng đợi đồng bộ ngoại tuyến...");
  await scannerTab.client.eval(`
    (() => {
      const syncBtn = Array.from(document.querySelectorAll('button, a')).find(b => b.textContent.includes('Đồng bộ') || b.textContent.includes('Hàng đợi') || b.textContent.includes('Sync'));
      if (syncBtn) syncBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));
  await capture(scannerTab.client, "scanner-sync-375.png", 375, 812);
  await closeTab(scannerTab.client, scannerTab.targetId);

  console.log("🎉 Hoàn tất 100% chụp toàn bộ bộ ảnh nghiệm thu Venue Signal V2!");
} catch (err) {
  console.error("Lỗi trong quá trình chụp:", err);
} finally {
  edgeProcess.kill();
  process.exit(0);
}
