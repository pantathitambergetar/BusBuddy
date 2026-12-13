/**
 * ==============================================================================
 * BUSBUDDY - ROUTES PERSETUJUAN NEBENG VIA WHATSAPP (routes/nebeng.js)
 * POST /api/nebeng           → Buat permintaan nebeng baru (status: pending)
 * GET  /api/nebeng/:id       → Ambil detail permintaan nebeng untuk persetujuan
 * PUT  /api/nebeng/:id/status → Update status (approved, rejected, finished)
 * GET  /api/nebeng/active    → Ambil nebeng aktif user (peminta / pemberi)
 * ==============================================================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const WhatsappTemplates = require('../../lib/whatsappTemplates');
const { calculateStreakReward, toJakartaDateStr } = require('../lib/points');

// Helper memastikan tabel nebeng ada di database PostgreSQL (dieksekusi maksimal 1x per instance)
let nebengTableChecked = false;
async function ensureNebengTableExists() {
    if (nebengTableChecked) return;
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS nebeng (
                id              SERIAL          PRIMARY KEY,
                peminta_nama    VARCHAR(100)    NOT NULL,
                peminta_wa      VARCHAR(25)     NOT NULL,
                pemberi_nama    VARCHAR(100)    NOT NULL,
                pemberi_wa      VARCHAR(25)     NOT NULL,
                titik_jemput    VARCHAR(255)    DEFAULT 'Kawasan SMAN 5 Surabaya',
                jam_berangkat   VARCHAR(50)     DEFAULT '06:30 WIB',
                status          VARCHAR(20)     DEFAULT 'pending',
                created_at      TIMESTAMPTZ     DEFAULT CURRENT_TIMESTAMP,
                updated_at      TIMESTAMPTZ     DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_nebeng_peminta_wa ON nebeng (peminta_wa);
            CREATE INDEX IF NOT EXISTS idx_nebeng_pemberi_wa ON nebeng (pemberi_wa);
            CREATE INDEX IF NOT EXISTS idx_nebeng_status ON nebeng (status);
            ALTER TABLE nebeng ADD COLUMN IF NOT EXISTS nearby_ping_at TIMESTAMPTZ;
            ALTER TABLE nebeng ADD COLUMN IF NOT EXISTS jenis VARCHAR(10) DEFAULT 'minta';
            ALTER TABLE nebeng ENABLE ROW LEVEL SECURITY;
        `);
        nebengTableChecked = true;
    } catch (e) {
        console.error('Error creating nebeng table:', e.message);
    }
}

// 1. POST /api/nebeng — Buat permintaan nebeng baru (status: pending)
router.post('/', async (req, res) => {
    await ensureNebengTableExists();
    const { peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, jenis } = req.body || {};

    if (!peminta_nama || !peminta_wa || !pemberi_nama || !pemberi_wa) {
        return res.status(400).json({
            success: false,
            message: 'Nama dan nomor WhatsApp peminta serta pemberi wajib diisi.'
        });
    }

    const cleanPemintaWa = WhatsappTemplates.formatWaNumber(peminta_wa);
    const cleanPemberiWa = WhatsappTemplates.formatWaNumber(pemberi_wa);
    const safeTitik = (titik_jemput || 'Kawasan SMAN 5 Surabaya').trim();
    const safeJam = (jam_berangkat || '06:30 WIB').trim();
    const safeJenis = jenis === 'ajak' ? 'ajak' : 'minta';

    try {
        // Cegah double minta nebeng jika peminta masih punya nebeng pending/approved
        const [activeRows] = await pool.query(
            `SELECT id, peminta_nama, pemberi_nama, status FROM nebeng WHERE status IN ('pending', 'approved') AND (peminta_wa = ? OR peminta_nama ILIKE ?) LIMIT 1`,
            [cleanPemintaWa, peminta_nama.trim()]
        );
        if (activeRows && activeRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: `Kamu masih memiliki permintaan nebeng aktif dengan ${activeRows[0].pemberi_nama}.`,
                data: activeRows[0]
            });
        }

        const sql = `
            INSERT INTO nebeng 
            (peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, jenis, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
            RETURNING id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, jenis, status, created_at
        `;
        const [rows] = await pool.query(sql, [
            peminta_nama.trim(),
            cleanPemintaWa,
            pemberi_nama.trim(),
            cleanPemberiWa,
            safeTitik,
            safeJam,
            safeJenis
        ]);

        const created = (rows && rows.length > 0) ? rows[0] : null;
        res.status(201).json({
            success: true,
            message: 'Permintaan nebeng berhasil dibuat.',
            data: created
        });
    } catch (err) {
        console.error('POST /api/nebeng error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal membuat permintaan nebeng: ' + err.message });
    }
});

// 2. GET /api/nebeng/active — Ambil nebeng aktif user (pending / approved)
router.get('/active', async (req, res) => {
    await ensureNebengTableExists();
    const wa = WhatsappTemplates.formatWaNumber(req.query.wa || '');
    const nama = (req.query.nama || '').trim();

    if (!wa && !nama) {
        return res.status(400).json({ success: false, message: 'Parameter wa atau nama diperlukan.' });
    }

    try {
        let sql = `
            SELECT id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, jenis, status, created_at, updated_at
            FROM nebeng
            WHERE status IN ('pending', 'approved')
        `;
        const params = [];
        if (wa && nama) {
            sql += ` AND (peminta_wa = ? OR pemberi_wa = ? OR peminta_nama ILIKE ? OR pemberi_nama ILIKE ?)`;
            params.push(wa, wa, nama, nama);
        } else if (wa) {
            sql += ` AND (peminta_wa = ? OR pemberi_wa = ?)`;
            params.push(wa, wa);
        } else {
            sql += ` AND (peminta_nama ILIKE ? OR pemberi_nama ILIKE ?)`;
            params.push(nama, nama);
        }
        sql += ` ORDER BY id DESC LIMIT 1`;

        const [rows] = await pool.query(sql, params);
        res.json({
            success: true,
            data: (rows && rows.length > 0) ? rows[0] : null
        });
    } catch (err) {
        console.error('GET /api/nebeng/active error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal mengecek nebeng aktif: ' + err.message });
    }
});

// 2b. GET /api/nebeng/notifications — Riwayat ajakan nebeng terbaru untuk notifikasi
router.get('/notifications', async (req, res) => {
    await ensureNebengTableExists();
    const wa = WhatsappTemplates.formatWaNumber(req.query.wa || '');
    const nama = (req.query.nama || '').trim();

    if (!wa && !nama) {
        return res.status(400).json({ success: false, message: 'Parameter wa atau nama diperlukan.' });
    }

    try {
        let sql = `
            SELECT id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, status, nearby_ping_at, created_at, updated_at
            FROM nebeng
            WHERE 1=1
        `;
        const params = [];
        if (wa && nama) {
            sql += ` AND (peminta_wa = ? OR pemberi_wa = ? OR peminta_nama ILIKE ? OR pemberi_nama ILIKE ?)`;
            params.push(wa, wa, nama, nama);
        } else if (wa) {
            sql += ` AND (peminta_wa = ? OR pemberi_wa = ?)`;
            params.push(wa, wa);
        } else {
            sql += ` AND (peminta_nama ILIKE ? OR pemberi_nama ILIKE ?)`;
            params.push(nama, nama);
        }
        sql += ` ORDER BY updated_at DESC, id DESC LIMIT 15`;

        const [rows] = await pool.query(sql, params);
        res.json({ success: true, data: rows || [] });
    } catch (err) {
        console.error('GET /api/nebeng/notifications error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal memuat notifikasi nebeng.' });
    }
});

// 2c. POST /api/nebeng/:id/nearby — Teman pemberi mengabari sudah di dekat titik jemput
router.post('/:id/nearby', async (req, res) => {
    await ensureNebengTableExists();
    const id = parseInt(req.params.id, 10);
    if (!id) {
        return res.status(400).json({ success: false, message: 'ID nebeng tidak valid.' });
    }

    try {
        const sql = `
            UPDATE nebeng
            SET nearby_ping_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND status = 'approved'
            RETURNING id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, status, nearby_ping_at, updated_at
        `;
        const [rows] = await pool.query(sql, [id]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Nebeng aktif tidak ditemukan.' });
        }
        res.json({ success: true, message: 'Notifikasi sudah dekat dikirim.', data: rows[0] });
    } catch (err) {
        console.error('POST /api/nebeng/:id/nearby error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal mengirim notifikasi dekat.' });
    }
});

// 3. GET /api/nebeng/:id — Detail nebeng untuk halaman persetujuan /nebeng/:id
router.get('/:id', async (req, res) => {
    await ensureNebengTableExists();
    const id = parseInt(req.params.id, 10);
    if (!id) {
        return res.status(400).json({ success: false, message: 'ID nebeng tidak valid.' });
    }

    try {
        const sql = `
            SELECT id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, status, created_at, updated_at
            FROM nebeng
            WHERE id = ?
        `;
        const [rows] = await pool.query(sql, [id]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Data nebeng tidak ditemukan.' });
        }
        res.json({ success: true, data: rows[0] });
    } catch (err) {
        console.error('GET /api/nebeng/:id error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal mengambil detail nebeng: ' + err.message });
    }
});

// 4. PUT /api/nebeng/:id/status — Update status (approved, rejected, finished)
//    Verifikasi: caller_wa harus cocok dengan peminta_wa atau pemberi_wa
router.put('/:id/status', async (req, res) => {
    await ensureNebengTableExists();
    const id = parseInt(req.params.id, 10);
    const { status, caller_wa } = req.body || {};

    const validStatuses = ['pending', 'approved', 'rejected', 'finished', 'cancelled'];
    if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({
            success: false,
            message: `Status tidak valid. Harus salah satu dari: ${validStatuses.join(', ')}`
        });
    }

    try {
        // Verifikasi caller adalah pihak yang terlibat
        const [existing] = await pool.query('SELECT peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, status FROM nebeng WHERE id = ?', [id]);
        if (!existing || existing.length === 0) {
            return res.status(404).json({ success: false, message: 'Data nebeng tidak ditemukan.' });
        }
        if (caller_wa) {
            const cleanCaller = WhatsappTemplates.formatWaNumber(caller_wa);
            if (cleanCaller !== existing[0].peminta_wa && cleanCaller !== existing[0].pemberi_wa) {
                return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pihak dalam nebeng ini.' });
            }
        }

        const wasFinished = (existing[0].status || '').toLowerCase() === 'finished';
        const sql = `
            UPDATE nebeng
            SET status = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            RETURNING id, peminta_nama, peminta_wa, pemberi_nama, pemberi_wa, titik_jemput, jam_berangkat, status, updated_at
        `;
        const [rows] = await pool.query(sql, [status, id]);

        let pointsAwarded = null;
        if (status === 'finished' && !wasFinished) {
            const todayStr = toJakartaDateStr();
            const award = async (wa, nama, roleColPoin, roleColCount) => {
                const [uRows] = await pool.query(
                    'SELECT id, streak, last_nebeng_date FROM siswa WHERE no_wa = ? OR nama ILIKE ? LIMIT 1',
                    [wa, nama]
                );
                if (!uRows || uRows.length === 0) return null;
                const u = uRows[0];
                const { newStreak, earned } = calculateStreakReward(u.streak, u.last_nebeng_date, todayStr);
                await pool.query(
                    `UPDATE siswa SET poin = COALESCE(poin,0) + ?, streak = ?, last_nebeng_date = ?,
                     ${roleColPoin} = COALESCE(${roleColPoin},0) + ?, ${roleColCount} = COALESCE(${roleColCount},0) + 1
                     WHERE id = ?`,
                    [earned, newStreak, todayStr, earned, u.id]
                );
                return { earned, streak: newStreak };
            };
            const pemintaRes = await award(existing[0].peminta_wa, existing[0].peminta_nama, 'nebeng_poin', 'nebeng_count');
            const pemberiRes = await award(existing[0].pemberi_wa, existing[0].pemberi_nama, 'beri_nebeng_poin', 'beri_nebeng_count');
            pointsAwarded = { peminta: pemintaRes, pemberi: pemberiRes };
        }

        res.json({
            success: true,
            message: `Status nebeng berhasil diubah menjadi '${status}'.`,
            data: rows[0],
            pointsAwarded
        });
    } catch (err) {
        console.error('PUT /api/nebeng/:id/status error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal memperbarui status nebeng: ' + err.message });
    }
});

module.exports = router;
