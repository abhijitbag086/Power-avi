
const { makeid } = require('./id');
const express = require('express');
const fs = require('fs');
const path = require('path');
const pino = require('pino');

const {
  default: POWER_AVI,
  useMultiFileAuthState,
  delay,
  makeCacheableSignalKeyStore,
  Browsers
} = require('@whiskeysockets/baileys');

const router = express.Router();
const logger = pino({ level: 'silent' });
const TEMP_DIR = path.join(__dirname, 'temp');

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

function removeFile(filePath) {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { recursive: true, force: true });
  }
}

router.get('/', async (req, res) => {
  const id = makeid();
  const num = String(req.query.number || '').replace(/\D/g, '');

  if (num.length < 10 || num.length > 15) {
    return res.status(400).json({
      error: 'Invalid WhatsApp number'
    });
  }

  const sessionDir = path.join(TEMP_DIR, id);
  let socket;

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState(sessionDir);

    socket = POWER_AVI({
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(
          state.keys,
          logger
        )
      },
      printQRInTerminal: false,
      logger,
      browser: Browsers.macOS('Chrome')
    });

    socket.ev.on('creds.update', saveCreds);

    if (!socket.authState.creds.registered) {
      await delay(1500);

      const code = await socket.requestPairingCode(num);

      if (!res.headersSent) {
        res.json({ code });
      }
    } else {
      if (!res.headersSent) {
        res.status(409).json({
          error: 'Session already registered'
        });
      }
      removeFile(sessionDir);
      return;
    }

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect } = update;

      if (connection === 'open') {
        try {
          await delay(5000);

          const credsPath = path.join(sessionDir, 'creds.json');
          const data = fs.readFileSync(credsPath);
          const b64data = Buffer.from(data).toString('base64');

          const sessionMessage = await socket.sendMessage(
            socket.user.id,
            { text: 'POWER-AVI~' + b64data }
          );

          const POWER_AVI_TEXT = `
╭━━〔 ⚠ POWER AVI 〕━━╮
┃
┃ ✅ SESSION CONNECTED
┃
┃ 🤖 BOT : POWER AVI
┃ 👑 OWNER : POWER AVI
┃ ✨ CREATOR : ABHIJIT
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 SESSION DETAILS 〕━━╮
┃ Your WhatsApp session
┃ has been generated.
┃
┃ SESSION_ID:
┃ POWER-AVI~
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 OFFICIAL LINKS 〕━━╮
┃ GitHub:
┃ https://github.com/abhijitbag086/Power-abhi
┃
┃ YouTube:
┃ https://youtube.com/@lucchaderpower
╰━━━━━━━━━━━━━━━━━━╯

⚠ Keep your SESSION_ID private.
⚠ Never share it with anyone.

POWER AVI | Created By Abhijit
`;

          await socket.sendMessage(
            socket.user.id,
            { text: POWER_AVI_TEXT },
            { quoted: sessionMessage }
          );

        } catch (error) {
          console.error('POWER AVI session error:', error.message);
        } finally {
          await delay(1000);
          socket.end(undefined);
          removeFile(sessionDir);
        }
      }

      if (connection === 'close') {
        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        if (statusCode !== 401) {
          console.log('POWER AVI connection closed:', statusCode);
        }
      }
    });

  } catch (error) {
    console.error('POWER AVI pairing error:', error.message);
    removeFile(sessionDir);

    if (!res.headersSent) {
      res.status(500).json({
        error: 'POWER AVI pairing service unavailable'
      });
    }
  }
});

module.exports = router;
