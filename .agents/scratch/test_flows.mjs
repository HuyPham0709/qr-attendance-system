import { spawn } from 'node:child_process';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9230;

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
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    return res.result?.value;
  }
  close() {
    this.ws.close();
  }
}

async function testAdmin() {
  console.log("--- TEST ADMIN ---");
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?http://localhost:5173`, { method: 'PUT' });
  const target = await res.json();
  const client = new CDPClient(target.webSocketDebuggerUrl);
  await client.ready();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await new Promise(r => setTimeout(r, 2000));

  console.log("Initial text:", (await client.eval("document.body.innerText")).substring(0, 100));

  await client.eval(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('organizer@demo.com'));
      if (btn) btn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));

  await client.eval(`
    (() => {
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 3000));

  console.log("After login text:", (await client.eval("document.body.innerText")).substring(0, 200));

  // Find Attendees nav button
  await client.eval(`
    (() => {
      const buttons = Array.from(document.querySelectorAll('button, a'));
      const atten = buttons.find(b => b.textContent.includes('Người tham dự') || b.textContent.includes('Vé'));
      if (atten) atten.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 2000));

  console.log("After attendees click text:", (await client.eval("document.body.innerText")).substring(0, 200));
  client.close();
}

async function testScanner() {
  console.log("\n--- TEST SCANNER ---");
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?http://localhost:5174`, { method: 'PUT' });
  const target = await res.json();
  const client = new CDPClient(target.webSocketDebuggerUrl);
  await client.ready();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await new Promise(r => setTimeout(r, 2000));

  console.log("Scanner Initial text:", (await client.eval("document.body.innerText")).substring(0, 100));

  await client.eval(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('scanner@demo.com'));
      if (btn) btn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 500));

  await client.eval(`
    (() => {
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Bắt Đầu Ca Trực'));
      if (submitBtn) submitBtn.click();
    })()
  `);
  await new Promise(r => setTimeout(r, 3000));

  console.log("After scanner login text:", (await client.eval("document.body.innerText")).substring(0, 200));

  // Check if EventPicker is open
  const isEventPicker = await client.eval("document.body.innerText.includes('Chọn sự kiện') || document.body.innerText.includes('Chọn cổng')");
  console.log("Is EventPicker active?", isEventPicker);

  if (isEventPicker) {
    console.log("Selecting first event...");
    await client.eval(`
      (() => {
        const card = document.querySelector('.animate-card-in, [class*="EventCard"]');
        if (card) card.click();
      })()
    `);
    await new Promise(r => setTimeout(r, 1500));

    console.log("After event select text:", (await client.eval("document.body.innerText")).substring(0, 200));

    console.log("Selecting first gate...");
    await client.eval(`
      (() => {
        const gateCard = document.querySelector('.animate-card-in, [class*="GateCard"], button[class*="rounded"]');
        if (gateCard) gateCard.click();
      })()
    `);
    await new Promise(r => setTimeout(r, 2000));

    console.log("After gate select text:", (await client.eval("document.body.innerText")).substring(0, 200));
  }

  client.close();
}

try {
  await testAdmin();
  await testScanner();
} finally {
  edge.kill();
  process.exit(0);
}
