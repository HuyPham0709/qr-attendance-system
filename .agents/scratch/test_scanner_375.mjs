import { spawn } from 'node:child_process';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9233;

const edge = spawn(EDGE_PATH, [
  `--remote-debugging-port=${PORT}`,
  '--headless=new',
  '--disable-gpu',
  'about:blank'
]);

await new Promise(r => setTimeout(r, 1500));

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
    return new Promise(r => this.ws.onopen = r);
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await send(this, 'Runtime.evaluate', { expression, returnByValue: true });
    return res.result?.value;
  }
  close() {
    this.ws.close();
  }
}

function send(client, method, params = {}) {
  return client.send(method, params);
}

try {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?http://localhost:5174`, { method: 'PUT' });
  const target = await res.json();
  const client = new CDPClient(target.webSocketDebuggerUrl);
  await client.ready();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true, fitWindow: false });
  await new Promise(r => setTimeout(r, 2000));

  console.log("1. Login screen:");
  await client.eval(`
    (() => {
      const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('scanner@demo.com'));
      if (b) b.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  await client.eval(`
    (() => {
      const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('Bắt Đầu Ca Trực'));
      if (b) b.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2500));

  console.log("2. After login text:", (await client.eval("document.body.innerText")).substring(0, 150));

  // Select event
  await client.eval(`
    (() => {
      const c = document.querySelector('.animate-card-in, [class*="EventCard"]');
      if (c) c.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));

  console.log("3. After event select text:", (await client.eval("document.body.innerText")).substring(0, 150));

  // Select gate
  await client.eval(`
    (() => {
      const g = document.querySelector('.animate-card-in, [class*="GateCard"], button[class*="rounded"]');
      if (g) g.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  console.log("4. After gate select text:", (await client.eval("document.body.innerText")).substring(0, 200));

  // Test overlay
  console.log("5. Testing window.__setScanState('success')...");
  await client.eval("window.__setScanState('success')");
  await new Promise(r => setTimeout(r, 600));
  const overlayText = await client.eval("document.querySelector('[role=dialog]')?.innerText");
  console.log("Overlay success text:", overlayText?.substring(0, 150));

  // Reset overlay
  await client.eval("window.__setScanState('idle')");
  await new Promise(r => setTimeout(r, 500));

  // Click BottomNav Thống Kê
  console.log("6. Clicking Thống Kê tab...");
  await client.eval(`
    (() => {
      const navBtns = Array.from(document.querySelectorAll('div.fixed.bottom-0 button'));
      if (navBtns[1]) navBtns[1].click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  const statsText = await client.eval("document.body.innerText");
  console.log("After clicking Thống Kê:", statsText.substring(0, 150));

  // Click BottomNav Cài Đặt
  console.log("7. Clicking Cài Đặt tab...");
  await client.eval(`
    (() => {
      const navBtns = Array.from(document.querySelectorAll('div.fixed.bottom-0 button'));
      if (navBtns[2]) navBtns[2].click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  const settingsText = await client.eval("document.body.innerText");
  console.log("After clicking Cài Đặt:", settingsText.substring(0, 150));

  // Click Sync queue
  console.log("8. Clicking Hàng đợi...");
  await client.eval(`
    (() => {
      const syncBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Hàng đợi'));
      if (syncBtn) syncBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  const syncText = await client.eval("document.body.innerText");
  console.log("After clicking Hàng Đợi:", syncText.substring(0, 150));

  client.close();
} finally {
  edge.kill();
  process.exit(0);
}
