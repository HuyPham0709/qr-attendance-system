import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const USER_DATA = "D:\\QLDA\\qr-attendance-system\\.edge_temp";
const PORT = 9222;

const edgeProcess = spawn(EDGE_PATH, [
  `--remote-debugging-port=${PORT}`,
  '--headless=new',
  '--disable-gpu',
  `--user-data-dir=${USER_DATA}`,
  'about:blank'
]);

edgeProcess.on('error', (err) => {
  console.error("Lỗi khởi động Edge:", err);
  process.exit(1);
});

// Chờ 2s để CDP sẵn sàng
await new Promise(r => setTimeout(r, 2000));

try {
  const versionRes = await fetch(`http://127.0.0.1:${PORT}/json/version`);
  const versionData = await versionRes.json();
  console.log("CDP sẵn sàng:", versionData.Browser);
} catch (e) {
  console.error("Không thể kết nối CDP:", e.message);
} finally {
  edgeProcess.kill();
}
