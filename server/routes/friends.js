/**
 * BUSBUDDY - ROUTES PERTEMANAN, BIO & BANNER (routes/friends.js)
 */
const express = require('express');
const router = express.Router();
const { pool } = require('../db');

let friendsReady = false;
async function ensureFriendsSchema() {
    if (friendsReady) return;
    try {
        await pool.query(`
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS bio VARCHAR(200) DEFAULT '';
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS poin INT DEFAULT 0;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS streak INT DEFAULT 0;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS last_nebeng_date DATE;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS nebeng_poin INT DEFAULT 0;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS nebeng_count INT DEFAULT 0;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS beri_nebeng_poin INT DEFAULT 0;
            ALTER TABLE siswa ADD COLUMN IF NOT EXISTS beri_nebeng_count INT DEFAULT 0;
            CREATE TABLE IF NOT EXISTS friendships (
                id            SERIAL       PRIMARY KEY,
                requester_id  VARCHAR(50)  NOT NULL,
                target_id     VARCHAR(50)  NOT NULL,
                status        VARCHAR(20)  DEFAULT 'pending',
                custom_icon   VARCHAR(16)  DEFAULT '🤝',
                created_at    TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP,
                updated_at    TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships (requester_id);
            CREATE INDEX IF NOT EXISTS idx_friendships_tgt ON friendships (target_id);
            ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
        `);
        friendsReady = true;
    } catch (e) {
        console.error('Error ensuring friends schema:', e.message);
    }
}

// GET /api/friends?userId=...
router.get('/', async (req, res) => {
    await ensureFriendsSchema();
    const userId = (req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ success: false, message: 'userId wajib diisi.' });
    try {
        const [rows] = await pool.query(
            `SELECT id, requester_id, target_id, status, custom_icon, created_at, updated_at
             FROM friendships WHERE requester_id = ? OR target_id = ? ORDER BY updated_at DESC, id DESC`,
            [userId, userId]
        );
        res.json({ success: true, data: rows || [] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST /api/friends/request
router.post('/request', async (req, res) => {
    await ensureFriendsSchema();
    const { requester_id, target_id } = req.body || {};
    if (!requester_id || !target_id || requester_id === target_id) {
        return res.status(400).json({ success: false, message: 'Permintaan teman tidak valid.' });
    }
    try {
        const [existing] = await pool.query(
            `SELECT id, status FROM friendships
             WHERE (requester_id = ? AND target_id = ?) OR (requester_id = ? AND target_id = ?)
             ORDER BY id DESC LIMIT 1`,
            [requester_id, target_id, target_id, requester_id]
        );
        if (existing && existing.length > 0) {
            if (existing[0].status === 'accepted') {
                return res.status(409).json({ success: false, message: 'Kalian sudah berteman.' });
            }
            if (existing[0].status === 'pending') {
                return res.status(409).json({ success: false, message: 'Permintaan teman masih menunggu konfirmasi.' });
            }
            const [reopened] = await pool.query(
                `UPDATE friendships SET requester_id = ?, target_id = ?, status = 'pending', updated_at = CURRENT_TIMESTAMP
                 WHERE id = ? RETURNING *`,
                [requester_id, target_id, existing[0].id]
            );
            return res.status(201).json({ success: true, data: reopened[0] });
        }
        const [rows] = await pool.query(
            `INSERT INTO friendships (requester_id, target_id, status, custom_icon)
             VALUES (?, ?, 'pending', '🤝') RETURNING *`,
            [requester_id, target_id]
        );
        res.status(201).json({ success: true, data: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT /api/friends/bio
router.put('/bio', async (req, res) => {
    await ensureFriendsSchema();
    const { user_id, bio } = req.body || {};
    if (!user_id) return res.status(400).json({ success: false, message: 'user_id wajib diisi.' });
    const safeBio = String(bio || '').replace(/[<>]/g, '').trim().slice(0, 200);
    try {
        await pool.query('UPDATE siswa SET bio = ? WHERE id = ? OR nisn = ?', [safeBio, user_id, user_id]);
        res.json({ success: true, data: { bio: safeBio } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT /api/friends/:id/respond
router.put('/:id/respond', async (req, res) => {
    await ensureFriendsSchema();
    const id = parseInt(req.params.id, 10);
    const { user_id, status } = req.body || {};
    if (!id || !user_id || !['accepted', 'rejected'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Parameter respons tidak valid.' });
    }
    try {
        const [rows] = await pool.query(
            `UPDATE friendships SET status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND target_id = ? RETURNING *`,
            [status, id, user_id]
        );
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Permintaan teman tidak ditemukan.' });
        }
        res.json({ success: true, data: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT /api/friends/:id/icon
router.put('/:id/icon', async (req, res) => {
    await ensureFriendsSchema();
    const id = parseInt(req.params.id, 10);
    const { user_id, icon } = req.body || {};
    const safeIcon = String(icon || '').replace(/[<>]/g, '').trim().slice(0, 8);
    if (!id || !user_id || !safeIcon) {
        return res.status(400).json({ success: false, message: 'Ikon tidak valid.' });
    }
    try {
        const [rows] = await pool.query(
            `UPDATE friendships SET custom_icon = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND status = 'accepted' AND (requester_id = ? OR target_id = ?) RETURNING *`,
            [safeIcon, id, user_id, user_id]
        );
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Pertemanan tidak ditemukan.' });
        }
        res.json({ success: true, data: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET /api/friends/leaderboard — 2 leaderboard terpisah (Top Nebeng & Top Memberi Nebeng)
router.get('/leaderboard', async (req, res) => {
    await ensureFriendsSchema();
    try {
        const cols = 'id, nama, kelas, COALESCE(poin,0) AS poin, COALESCE(streak,0) AS streak, COALESCE(nebeng_poin,0) AS nebeng_poin, COALESCE(nebeng_count,0) AS nebeng_count, COALESCE(beri_nebeng_poin,0) AS beri_nebeng_poin, COALESCE(beri_nebeng_count,0) AS beri_nebeng_count';
        const [topPeminta] = await pool.query(
            `SELECT ${cols} FROM siswa ORDER BY COALESCE(nebeng_poin,0) DESC, COALESCE(nebeng_count,0) DESC, nama ASC LIMIT 15`
        );
        const [topPemberi] = await pool.query(
            `SELECT ${cols} FROM siswa ORDER BY COALESCE(beri_nebeng_poin,0) DESC, COALESCE(beri_nebeng_count,0) DESC, nama ASC LIMIT 15`
        );
        res.json({ success: true, data: { topPeminta: topPeminta || [], topPemberi: topPemberi || [] } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST /api/friends/award-points — Developer memberi/mengurangi poin siswa secara manual
router.post('/award-points', async (req, res) => {
    const adminKey = req.headers['x-admin-key'] || req.headers['authorization'];
    const expected = process.env.DEV_PASSWORD || 'smaladev2026';
    if (adminKey !== expected && adminKey !== `Bearer ${expected}` && req.headers['x-admin-role'] !== 'developer') {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Khusus Developer.' });
    }

    await ensureFriendsSchema();
    const { student_id, kategori, jumlah } = req.body || {};
    const delta = parseInt(jumlah, 10);
    if (!student_id || !delta || Math.abs(delta) > 10000) {
        return res.status(400).json({ success: false, message: 'student_id dan jumlah poin (non-nol, maks 10000) wajib valid.' });
    }

    const extraCol = kategori === 'nebeng' ? 'nebeng_poin' : (kategori === 'driver' ? 'beri_nebeng_poin' : null);
    try {
        const sql = extraCol
            ? `UPDATE siswa SET poin = GREATEST(0, COALESCE(poin,0) + ?), ${extraCol} = GREATEST(0, COALESCE(${extraCol},0) + ?) WHERE id = ? OR nisn = ? RETURNING id, nama, poin, nebeng_poin, beri_nebeng_poin`
            : `UPDATE siswa SET poin = GREATEST(0, COALESCE(poin,0) + ?) WHERE id = ? OR nisn = ? RETURNING id, nama, poin, nebeng_poin, beri_nebeng_poin`;
        const params = extraCol ? [delta, delta, student_id, student_id] : [delta, student_id, student_id];
        const [rows] = await pool.query(sql, params);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
        }
        res.json({ success: true, data: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
