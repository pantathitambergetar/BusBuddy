/**
 * ==============================================================================
 * BUSBUDDY - ROUTES SISWA (routes/students.js)
 * GET    /api/students         → Semua siswa
 * GET    /api/students/:nisn   → Siswa berdasarkan NISN
 * POST   /api/students         → Tambah siswa baru
 * PUT    /api/students/:id     → Update data siswa
 * DELETE /api/students/:id     → Hapus siswa
 * ==============================================================================
 */
const express = require('express');
const router = express.Router();
const { pool } = require('../db');

// Helper: konversi row MySQL/PostgreSQL → objek siswa format frontend
// Privasi: jika user offline, koordinat dikembalikan ke SMAN 5 Surabaya (-7.25747, 112.75023)
function rowToStudent(row) {
    const isOnline = (row.status || '').toLowerCase() === 'online';
    return {
        id:             row.id,
        nisn:           row.nisn,
        nama:           row.nama,
        kelas:          row.kelas,
        absen:          row.absen,
        jenisKelamin:   row.jenis_kelamin,
        lat:            isOnline ? parseFloat(row.lat) : -7.25747,
        lng:            isOnline ? parseFloat(row.lng) : 112.75023,
        area:           row.area,
        rutePerjalanan: row.rute_perjalanan,
        noWa:           row.no_wa || '',
        status:         row.status,
        bio:            row.bio || '',
        poin:           parseInt(row.poin, 10) || 0,
        streak:         parseInt(row.streak, 10) || 0,
        nebengPoin:     parseInt(row.nebeng_poin, 10) || 0,
        nebengCount:    parseInt(row.nebeng_count, 10) || 0,
        beriNebengPoin: parseInt(row.beri_nebeng_poin, 10) || 0,
        beriNebengCount: parseInt(row.beri_nebeng_count, 10) || 0,
        updatedAt:      row.updated_at
    };
}

let statsColsChecked = false;
async function ensureStudentStatsColumns() {
    if (statsColsChecked) return;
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
        `);
        statsColsChecked = true;
    } catch (e) {
        console.error('Error ensuring student stats columns:', e.message);
    }
}

// GET /api/students — Ambil semua siswa, status dihitung dari selisih waktu updated_at vs NOW()
router.get('/', async (req, res) => {
    await ensureStudentStatsColumns();
    try {
        // Gunakan interval longgar (5 menit) agar toleran terhadap delay network & cold start Vercel
        const sql = `
            SELECT id, nisn, nama, kelas, absen, jenis_kelamin,
                   lat, lng, area, rute_perjalanan, no_wa, bio, poin, streak,
                   nebeng_poin, nebeng_count, beri_nebeng_poin, beri_nebeng_count,
                   CASE 
                       WHEN status = 'offline' THEN 'offline'
                       WHEN updated_at >= NOW() - INTERVAL '5 minutes' THEN 'online'
                       ELSE 'offline'
                   END AS status,
                   updated_at
            FROM siswa 
            ORDER BY absen ASC, created_at DESC
        `;
        const [rows] = await pool.query(sql);
        res.json({ success: true, data: rows.map(rowToStudent) });
    } catch (err) {
        console.error('GET /students error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal mengambil data siswa: ' + err.message });
    }
});

// POST /api/students/import-sheet — Impor 32 siswa kelas XII-1 dari Google Sheets / JSON ke PostgreSQL
router.post('/import-sheet', async (req, res) => {
    const adminKey = req.headers['x-admin-key'] || req.headers['authorization'];
    const expected = process.env.DEV_PASSWORD || 'smaladev2026';
    if (adminKey !== expected && adminKey !== `Bearer ${expected}` && req.headers['x-admin-role'] !== 'developer') {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Memerlukan hak akses Administrator.' });
    }
    try {
        const path = require('path');
        const fs = require('fs');
        const jsonPath = path.join(__dirname, '../students_xii_1.json');
        if (!fs.existsSync(jsonPath)) {
            return res.status(404).json({ success: false, message: 'File students_xii_1.json tidak ditemukan.' });
        }
        const students = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

        for (const s of students) {
            await pool.query(`
                INSERT INTO siswa 
                (id, nisn, nama, kelas, absen, jenis_kelamin, password_hash,
                 lat, lng, area, rute_perjalanan, no_wa, status)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (nisn) DO UPDATE SET 
                    nama = EXCLUDED.nama, kelas = EXCLUDED.kelas, absen = EXCLUDED.absen,
                    lat = EXCLUDED.lat, lng = EXCLUDED.lng, area = EXCLUDED.area, rute_perjalanan = EXCLUDED.rute_perjalanan;
            `, [
                s.id, s.nisn, s.nama, s.kelas, s.absen,
                s.jenisKelamin, s.passwordHash,
                s.lat, s.lng, s.area, s.rutePerjalanan,
                s.noWa || '', s.status || 'tersedia'
            ]);
        }

        res.json({
            success: true,
            message: `Berhasil mengimpor ${students.length} data siswa kelas XII-1 ke database PostgreSQL!`,
            data: students
        });
    } catch (err) {
        console.error('Import sheet error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal mengimpor ke PostgreSQL: ' + err.message });
    }
});

// GET /api/students/:nisn — Ambil satu siswa berdasarkan NISN dengan status realtime
router.get('/:nisn', async (req, res) => {
    try {
        const sql = `
            SELECT id, nisn, nama, kelas, absen, jenis_kelamin,
                   lat, lng, area, rute_perjalanan, no_wa, bio, poin, streak,
                   nebeng_poin, nebeng_count, beri_nebeng_poin, beri_nebeng_count,
                   CASE 
                       WHEN status = 'offline' THEN 'offline'
                       WHEN updated_at >= NOW() - INTERVAL '5 minutes' THEN 'online'
                       ELSE 'offline'
                   END AS status,
                   updated_at
            FROM siswa WHERE nisn = ? OR id = ?
        `;
        const [rows] = await pool.query(sql, [req.params.nisn, req.params.nisn]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
        }
        res.json({ success: true, data: rowToStudent(rows[0]) });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error server.' });
    }
});

// POST /api/students — Tambah siswa baru (dari form daftar atau developer)
router.post('/', async (req, res) => {
    const s = req.body;

    if (!s.nisn || !s.nama || !s.passwordHash) {
        return res.status(400).json({ success: false, message: 'NISN, nama, dan passwordHash wajib diisi.' });
    }

    try {
        // Cek duplikasi NISN
        const [existing] = await pool.query('SELECT id FROM siswa WHERE nisn = ?', [s.nisn]);
        if (existing.length > 0) {
            return res.status(409).json({ success: false, message: `NISN ${s.nisn} sudah terdaftar.` });
        }

        // Pastikan ID siswa unik — gunakan randomUUID untuk menghindari tabrakan
        const crypto = require('crypto');
        let studentId = s.id;
        if (!studentId || studentId.startsWith('SISWA-00')) {
            studentId = `SISWA-${crypto.randomUUID().slice(0, 8)}`;
        }

        const sql = `
            INSERT INTO siswa 
            (id, nisn, nama, kelas, absen, jenis_kelamin, password_hash,
             lat, lng, area, rute_perjalanan, no_wa, status)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        `;
        const vals = [
            studentId, s.nisn, s.nama, s.kelas || 'X-E 1', parseInt(s.absen) || 1,
            s.jenisKelamin || 'Laki-laki', s.passwordHash,
            parseFloat(s.lat) || -7.2588, parseFloat(s.lng) || 112.7430, s.area || 'Genteng Surabaya',
            s.rutePerjalanan || 'Kawasan Pusat -> SMAN 5', s.noWa || '',
            s.status || 'online'
        ];
        await pool.query(sql, vals);
        const created = { ...s, id: studentId, absen: parseInt(s.absen) || 1, lat: parseFloat(s.lat) || -7.2588, lng: parseFloat(s.lng) || 112.7430, status: 'online' };
        res.status(201).json({ success: true, message: 'Siswa berhasil ditambahkan.', data: created });
    } catch (err) {
        console.error('POST /students error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal menyimpan data siswa: ' + err.message });
    }
});

// PUT /api/students/:id — Update data siswa (misal: update koordinat GPS, status online/offline, dll)
router.put('/:id', async (req, res) => {
    const s = req.body;
    const targetId = req.params.id;
    try {
        const sql = `
            UPDATE siswa SET
                nama = COALESCE(?, nama),
                kelas = COALESCE(?, kelas),
                lat = COALESCE(?, lat),
                lng = COALESCE(?, lng),
                area = COALESCE(?, area),
                no_wa = COALESCE(?, no_wa),
                status = COALESCE(?, status),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ? OR nisn = ?
        `;
        const vals = [
            s.nama, s.kelas, s.lat, s.lng, s.area, s.noWa, s.status,
            targetId, targetId
        ];
        const [result] = await pool.query(sql, vals);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
        }
        res.json({ success: true, message: 'Data siswa berhasil diperbarui.' });
    } catch (err) {
        console.error('PUT /students error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal memperbarui data siswa.' });
    }
});

// POST /api/students/:id/heartbeat — Heartbeat sinyal aktif dari browser pengguna yang online
router.post('/:id/heartbeat', async (req, res) => {
    try {
        const { lat, lng } = req.body || {};
        const targetId = req.params.id;
        if (lat && lng) {
            await pool.query(
                "UPDATE siswa SET status = 'online', lat = ?, lng = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR nisn = ?",
                [parseFloat(lat), parseFloat(lng), targetId, targetId]
            );
        } else {
            await pool.query(
                "UPDATE siswa SET status = 'online', updated_at = CURRENT_TIMESTAMP WHERE id = ? OR nisn = ?",
                [targetId, targetId]
            );
        }
        res.json({ success: true, status: 'online' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST /api/students/:id/status — Update status online/offline (bisa dipanggil via sendBeacon saat tab ditutup)
router.post('/:id/status', async (req, res) => {
    const status = req.body && req.body.status ? req.body.status : 'offline';
    const targetId = req.params.id;
    try {
        await pool.query('UPDATE siswa SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR nisn = ?', [status, targetId, targetId]);
        res.json({ success: true, status });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// DELETE /api/students/:id — Hapus siswa (hanya developer/admin)
router.delete('/:id', async (req, res) => {
    const adminKey = req.headers['x-admin-key'] || req.headers['authorization'];
    const expected = process.env.DEV_PASSWORD || 'smaladev2026';
    if (adminKey !== expected && adminKey !== `Bearer ${expected}` && req.headers['x-admin-role'] !== 'developer') {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Memerlukan hak akses Administrator.' });
    }
    try {
        const [result] = await pool.query('DELETE FROM siswa WHERE id = ?', [req.params.id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
        }
        res.json({ success: true, message: 'Siswa berhasil dihapus.' });
    } catch (err) {
        console.error('DELETE /students error:', err.message);
        res.status(500).json({ success: false, message: 'Gagal menghapus siswa.' });
    }
});

module.exports = router;
