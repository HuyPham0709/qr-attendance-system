import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const USER_DATA = "D:\\QLDA\\qr-attendance-system\\.edge_temp_capture_v4";
const PORT = 9240;
const OUTPUT_DIR = "D:\\QLDA\\qr-attendance-system\\.agents\\bao-cao-antigravity\\assets\\frontend-v4";

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

try {
  if (fs.existsSync(USER_DATA)) {
    fs.rmSync(USER_DATA, { recursive: true, force: true });
  }
} catch (e) {}

console.log("🚀 Khởi chạy Edge Headless V4 trên port", PORT);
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
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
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
  // 1. CLIENT ATTENDEE: HOME & EVENT DETAIL (RASTER IMAGES)
  // ==========================================
  console.log("\n=== 1. CHỤP CLIENT ATTENDEE (HOME & EVENT DETAIL VỚI ẢNH RASTER THẬT) ===");
  const attenTab = await createTab("http://localhost:8443", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));

  // 1.1 Home Desktop 1440x900
  console.log("Chụp Home Desktop 1440...");
  await capture(attenTab.client, "atten-home-raster-hero-1440.png", 1440, 900);

  // 1.2 Home Mobile 375x812
  console.log("Chụp Home Mobile 375...");
  await capture(attenTab.client, "atten-home-mobile-375.png", 375, 812);

  // Chuyển lại desktop và click vào event đầu tiên
  await attenTab.client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
    fitWindow: false
  });
  await new Promise(r => setTimeout(r, 500));

  console.log("Click vào sự kiện đầu tiên để vào EventDetail...");
  await attenTab.client.eval(`
    (() => {
      const card = document.querySelector('.group.relative.bg-\\\\[\\\\#FFFDF7\\\\]') || document.querySelector('main div[class*="cursor-pointer"]');
      if (card) card.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  // 1.3 Event Detail Hero 1440x900
  console.log("Chụp Event Detail Hero 1440...");
  await capture(attenTab.client, "atten-event-detail-raster-hero-1440.png", 1440, 900);

  // 1.4 Event Detail Mobile 375x812
  console.log("Chụp Event Detail Mobile 375...");
  await capture(attenTab.client, "atten-event-detail-mobile-375.png", 375, 812);

  // Chuyển lại desktop và scroll xuống gallery
  await attenTab.client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
    fitWindow: false
  });
  await new Promise(r => setTimeout(r, 500));

  console.log("Scroll xuống khu vực Gallery tư liệu...");
  await attenTab.client.eval(`
    (() => {
      const heading = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('Tư liệu hình ảnh'));
      if (heading) {
        heading.scrollIntoView({ behavior: 'instant', block: 'start' });
      } else {
        window.scrollBy(0, 700);
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 1000));
  await capture(attenTab.client, "atten-event-detail-raster-gallery-1440.png", 1440, 900);

  // ==========================================
  // 2. CLIENT ATTENDEE: CHECKOUT MODAL (EDITORIAL TICKET)
  // ==========================================
  console.log("\n=== 2. CHỤP CLIENT ATTENDEE CHECKOUT MODAL ===");
  // Scroll lên lại phần chọn vé
  await attenTab.client.eval(`window.scrollTo({ top: 350, behavior: 'instant' })`);
  await new Promise(r => setTimeout(r, 500));

  // Tăng 1 vé Standard
  console.log("Tăng 1 vé Standard...");
  await attenTab.client.eval(`
    (() => {
      const plusBtn = document.querySelector('button[aria-label*="Tăng số lượng"]');
      if (plusBtn) plusBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 600));

  // Mở modal checkout
  console.log("Bấm nút mở modal checkout...");
  await attenTab.client.eval(`
    (() => {
      const buyBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('ĐĂNG KÝ VÉ NGAY'));
      if (buyBtn) buyBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));

  // 2.1 Checkout Step 1 Desktop 1440x900
  console.log("Chụp Checkout Step 1 1440...");
  await capture(attenTab.client, "atten-checkout-step1-1440.png", 1440, 900);

  // 2.2 Chuyển sang Step 2
  console.log("Chuyển sang Step 2...");
  await attenTab.client.eval(`
    (() => {
      const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Tiếp Tục') || b.textContent.includes('Tiếp theo'));
      if (nextBtn) nextBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 800));

  // 2.3 Bấm Xác Nhận khi chưa nhập thông tin để kích hoạt validation lỗi inline
  console.log("Bấm Xác Nhận để hiển thị validation lỗi...");
  await attenTab.client.eval(`
    (() => {
      const confirmBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Xác Nhận'));
      if (confirmBtn) confirmBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  await capture(attenTab.client, "atten-checkout-step2-validation.png", 1440, 900);

  // 2.4 Điền thông tin người tham dự cá nhân
  console.log("Điền thông tin người tham dự hợp lệ...");
  await attenTab.client.eval(`
    (() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const nameInput = document.querySelector('#single-name');
      const emailInput = document.querySelector('#single-email');
      const phoneInput = document.querySelector('#single-phone');
      if (nameInput) {
        nativeSetter.call(nameInput, 'Nguyễn Hoàng Nam');
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (emailInput) {
        nativeSetter.call(emailInput, 'hoangnam.ai@techcorp.vn');
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (phoneInput) {
        nativeSetter.call(phoneInput, '0909 888 999');
        phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      // Click checkbox agreement
      const cb = document.querySelector('#checkout-agreement');
      if (cb && cb.getAttribute('data-state') !== 'checked') {
        cb.click();
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  await capture(attenTab.client, "atten-checkout-step2-single-1440.png", 1440, 900);

  // 2.5 Checkout Mobile 375x812
  console.log("Chụp Checkout Mobile 375...");
  await capture(attenTab.client, "atten-checkout-mobile-375.png", 375, 812);

  // Đóng modal cá nhân
  console.log("Đóng modal cá nhân...");
  await attenTab.client.eval(`
    (() => {
      window.confirm = () => true;
      const closeBtn = document.querySelector('button[aria-label*="Đóng"]');
      if (closeBtn) closeBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 600));

  // Chuyển lại desktop
  await attenTab.client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
    fitWindow: false
  });
  await new Promise(r => setTimeout(r, 500));

  // Tăng thêm vé để test Đăng ký nhóm (Group registration)
  console.log("Tăng thêm vé để kích hoạt đăng ký nhóm...");
  await attenTab.client.eval(`
    (() => {
      const plusBtns = document.querySelectorAll('button[aria-label*="Tăng số lượng"]');
      if (plusBtns.length > 0) {
        plusBtns[0].click();
        plusBtns[0].click();
      }
      const buyBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('ĐĂNG KÝ VÉ NGAY'));
      if (buyBtn) buyBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1200));

  // Chuyển sang Step 2 Group
  await attenTab.client.eval(`
    (() => {
      const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Tiếp Tục') || b.textContent.includes('Tiếp theo'));
      if (nextBtn) nextBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 800));

  // Điền mẫu cho người #1 để thấy rõ section
  await attenTab.client.eval(`
    (() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const n1 = document.querySelector('#contact_name_0');
      const e1 = document.querySelector('#contact_email_0');
      if (n1) { nativeSetter.call(n1, 'Lê Thị Thu Thảo'); n1.dispatchEvent(new Event('input', { bubbles: true })); }
      if (e1) { nativeSetter.call(e1, 'thuthao@uit.edu.vn'); e1.dispatchEvent(new Event('input', { bubbles: true })); }
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  console.log("Chụp Checkout Group Registration 1440...");
  await capture(attenTab.client, "atten-checkout-group-1440.png", 1440, 900);

  await closeTab(attenTab.client, attenTab.targetId);

  // ==========================================
  // 3. CLIENT SCANNER: STATS SCREEN (NEW BALANCED UX)
  // ==========================================
  console.log("\n=== 3. CHỤP CLIENT SCANNER STATS SCREEN ===");
  const scannerTab = await createTab("http://localhost:5174", 1440, 900);
  await new Promise(r => setTimeout(r, 2000));

  // Đăng nhập demo scanner@demo.com
  console.log("Đăng nhập demo Scanner...");
  await scannerTab.client.eval(`
    (() => {
      const emailInput = document.querySelector('input[type="email"]');
      const passInput = document.querySelector('input[type="password"]');
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      if (emailInput) {
        nativeSetter.call(emailInput, 'scanner@demo.com');
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (passInput) {
        nativeSetter.call(passInput, '123456');
        passInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  await scannerTab.client.eval(`
    (() => {
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Bắt Đầu Ca Trực'));
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 3000));

  // Chọn sự kiện và cổng
  console.log("Chọn sự kiện và cổng vào...");
  await scannerTab.client.eval(`
    (() => {
      const card = document.querySelector('.animate-card-in, [class*="EventCard"]') || document.querySelector('button');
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

  // Điều hướng đến Tab Thống Kê
  console.log("Chuyển sang màn hình Thống Kê...");
  await scannerTab.client.eval(`
    (() => {
      const statsBtn = Array.from(document.querySelectorAll('button, nav a')).find(b => b.textContent.includes('Thống kê') || b.textContent.includes('Thống Kê'));
      if (statsBtn) statsBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));

  // 3.1 Scanner Stats Desktop 1440x900
  console.log("Chụp Scanner Stats Desktop 1440...");
  await capture(scannerTab.client, "scanner-stats-1440.png", 1440, 900);

  // 3.2 Scanner Stats Tablet 1024x768
  console.log("Chụp Scanner Stats Tablet 1024...");
  await capture(scannerTab.client, "scanner-stats-1024.png", 1024, 768);

  // 3.3 Scanner Stats Mobile 375x812
  console.log("Chụp Scanner Stats Mobile 375...");
  await capture(scannerTab.client, "scanner-stats-375.png", 375, 812);

  // ==========================================
  // 4. CLIENT SCANNER: MANUAL CHECK-IN MODAL (RADIX DIALOG)
  // ==========================================
  console.log("\n=== 4. CHỤP CLIENT SCANNER MANUAL CHECK-IN MODAL ===");
  // Chuyển lại desktop
  await scannerTab.client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
    fitWindow: false
  });
  await new Promise(r => setTimeout(r, 500));

  // Chuyển về Tab Quét (Scan console)
  console.log("Chuyển về Tab Quét...");
  await scannerTab.client.eval(`
    (() => {
      const scanBtn = Array.from(document.querySelectorAll('button, nav a')).find(b => b.textContent.includes('Quét') || b.textContent.includes('Soát vé'));
      if (scanBtn) scanBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));

  // Mở modal Kiểm tra thủ công
  console.log("Mở modal Kiểm tra thủ công...");
  await scannerTab.client.eval(`
    (() => {
      const manualBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.toLowerCase().includes('thủ công'));
      if (manualBtn) manualBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1200));

  // 4.1 Manual Modal Initial Desktop 1440x900 (Onboarding guidance, single ring)
  console.log("Chụp Manual Modal Initial Desktop 1440...");
  await capture(scannerTab.client, "scanner-manual-initial-desktop.png", 1440, 900);

  // 4.2 Gõ tìm kiếm "Phương" vào input
  console.log("Gõ tìm kiếm 'Phương'...");
  await scannerTab.client.eval(`
    (() => {
      const input = document.querySelector('#manual-search-input');
      if (input) {
        input.focus();
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeSetter.call(input, 'Phương');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  console.log("Chụp Manual Search Results 1440...");
  await capture(scannerTab.client, "scanner-manual-search-results.png", 1440, 900);

  // 4.3 Chọn người tham dự đầu tiên
  console.log("Chọn người tham dự đầu tiên...");
  await scannerTab.client.eval(`
    (() => {
      const firstRow = document.querySelector('button[class*="min-h-\\\\[56px\\\\]"]');
      if (firstRow) firstRow.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 800));

  // Chọn chip lý do "Quên mang vé QR"
  console.log("Chọn chip lý do 'Quên mang vé QR'...");
  await scannerTab.client.eval(`
    (() => {
      const chip = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Quên mang vé QR'));
      if (chip) chip.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  console.log("Chụp Manual Selected + Reason 1440...");
  await capture(scannerTab.client, "scanner-manual-selected-reason.png", 1440, 900);

  // 4.4 Xóa lý do và bấm Xác Nhận để chụp lỗi validation
  console.log("Xóa lý do để kích hoạt lỗi validation...");
  await scannerTab.client.eval(`
    (() => {
      const textarea = document.querySelector('#manual-reason');
      if (textarea) {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        nativeSetter.call(textarea, '');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Xác Nhận Vào Cổng'));
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 600));
  console.log("Chụp Manual Validation Error 1440...");
  await capture(scannerTab.client, "scanner-manual-validation-error.png", 1440, 900);

  // 4.5 Manual Check-in Mobile 375x812
  console.log("Chụp Manual Check-in Mobile 375...");
  await capture(scannerTab.client, "scanner-manual-mobile-375.png", 375, 812);

  await closeTab(scannerTab.client, scannerTab.targetId);

  console.log("\n🎉 HOÀN TẤT TOÀN BỘ CHỤP ẢNH NGHIỆM THU V4!");

} catch (err) {
  console.error("❌ Lỗi trong quá trình chụp ảnh:", err);
} finally {
  edgeProcess.kill();
  process.exit(0);
}
