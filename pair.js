
const express = require('express');
const fs = require('fs');
const pino = require('pino');

const {
    default: makeWASocket,
    useMultiFileAuthState,
    delay,
    makeCacheableSignalKeyStore,
    Browsers
} = require('@whiskeysockets/baileys');

const router = express.Router();

const SESSION_DIR = './auth_info';
let sock = null;
let pairing = false;

router.get('/', async (req, res) => {
    try {
        let num = String(req.query.number || '').replace(/[^0-9]/g, '');

        if (!num || num.length < 10 || num.length > 15) {
            return res.status(400).send({
                error: 'Valid phone number with country code required'
            });
        }

        if (pairing) {
            return res.status(409).send({
                error: 'Pairing already in progress'
            });
        }

        pairing = true;

        const { state, saveCreds } =
            await useMultiFileAuthState(SESSION_DIR);

        sock = makeWASocket({
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    pino({ level: 'silent' })
                )
            },
            printQRInTerminal: false,
            logger: pino({ level: 'silent' }),
            browser: Browsers.macOS('Chrome')
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection } = update;

            if (connection === 'open') {
                pairing = false;
                console.log('⚠️ POWER AVI CONNECTED');
            }

            if (connection === 'close') {
                pairing = false;
                console.log('POWER AVI connection closed');
            }
        });

        if (!sock.authState.creds.registered) {
            await delay(2000);

            const code = await sock.requestPairingCode(num);

            return res.send({
                status: 'success',
                bot: 'POWER AVI',
                owner: 'Power Avi',
                code: code
            });
        }

        pairing = false;

        return res.send({
            status: 'success',
            message: 'POWER AVI is already paired'
        });

    } catch (err) {
        pairing = false;
        console.log('POWER AVI PAIR ERROR:', err.message);

        return res.status(500).send({
            error: 'Pairing failed. Please try again.'
        });
    }
});

module.exports = router;
