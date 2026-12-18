const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const QRCode = require('qrcode');

process.env.SMTP_HOST = 'smtp.test.local';
process.env.MAIL_FROM = 'Test <sender@example.test>';
const createTransport = nodemailer.createTransport;
const messages = [];
// Compose the real MIME with the installed Nodemailer, but never contact SMTP.
const stream = createTransport({ streamTransport: true, buffer: true });
nodemailer.createTransport = () => ({ sendMail: async message => {
  messages.push(message);
  return stream.sendMail(message);
} });
const { sendTicketQrEmail } = require('./email.service');

test('ticket MIME keeps one related PNG and a fresh matching CID for every resend', async () => {
  const qrDataUrl = await QRCode.toDataURL('QR-MIME-TEST-ONLY');
  const params = { event: { name: '<Event>', startAt: new Date('2026-10-06T05:00:00Z') },
    attendee: { _id: 'same-ticket', fullName: '<Guest>', email: 'recipient@example.test' }, qrDataUrl };
  for (let i = 0; i < 2; i++) await sendTicketQrEmail(params);
  assert.notEqual(messages[0].attachments[0].cid, messages[1].attachments[0].cid);
  const expectedImage = Buffer.from(qrDataUrl.split(',')[1], 'base64');
  for (const message of messages) {
    const mime = (await stream.sendMail(message)).message.toString();
    const cid = message.attachments[0].cid;
    assert.equal(message.attachments.length, 1);
    assert.match(cid, /^qr-[a-f0-9-]+@example\.test$/);
    assert.ok(message.html.includes(`src="cid:${cid}"`));
    assert.ok(mime.includes(`Content-ID: <${cid}>`));
    assert.ok(mime.replace(/\r\n[ \t]+/g, ' ').toLowerCase().includes(`x-attachment-id: ${cid}`));
    assert.match(mime, /Content-Type: multipart\/related; type="text\/html"/);
    assert.doesNotMatch(mime, /Content-Type: multipart\/mixed/);
    assert.equal((mime.match(/Content-Type: image\/png/g) || []).length, 1);
    assert.match(mime, /Content-Disposition: inline; filename=ma-qr-checkin\.png/);
    assert.deepEqual(message.attachments[0].content, expectedImage);
    assert.match(message.html, /&lt;Event&gt;/);
    assert.match(message.html, /&lt;Guest&gt;/);
    assert.match(message.html, /12:00:00/);
    assert.doesNotMatch(message.html, /src="(?:data:|https?:)/);
  }
});
