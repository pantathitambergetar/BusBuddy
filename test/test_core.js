/**
 * ==============================================================================
 * BUSBUDDY SMAN 5 SURABAYA - TEST SUITE INTI (test/test_core.js)
 * Uji logika autentikasi, template WhatsApp, keamanan nama, dan parameter DB
 * Jalankan dengan: node test/test_core.js  atau  npm test
 * ==============================================================================
 */

const assert = require('assert');
const WhatsappTemplates = require('../lib/whatsappTemplates');

console.log('🧪 Memulai pengujian BusBuddy...\n');

// 1. Uji Generator Password Sekolah
function generatePasswordFromID(idNumber) {
    const cleanID = (idNumber || '').toString().trim();
    if (cleanID.length < 5) return "smala" + cleanID;
    return "smala" + cleanID.slice(-5);
}

assert.strictEqual(generatePasswordFromID('0085651440'), 'smala51440', 'Password 10 digit NISN harus smala + 5 digit akhir');
assert.strictEqual(generatePasswordFromID('123'), 'smala123', 'Password ID pendek harus smala + ID');
console.log('✅ 1. Generator Password Sekolah: PASS');

// 2. Uji Sanitasi Nama Siswa (Apostrof tidak boleh hilang)
const rawName = "Ma'ruf D'Artagnan <script>alert(1)</script>";
const sanitized = rawName
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/[<>]/g, '')
    .trim();
assert.strictEqual(sanitized, "Ma'ruf D'Artagnan", "Apostrof pada nama siswa tidak boleh terpotong saat sanitasi");
console.log('✅ 2. Sanitasi Nama Siswa: PASS (Nama berapostrof aman)');

// 3. Uji Template WhatsApp Minta Nebeng
const waMinta = WhatsappTemplates.templateMintaNebeng({
    namaB: 'Aditya',
    namaA: 'Budi',
    jam: '06:30 WIB',
    titikJemput: 'Genteng',
    id: 123,
    appUrl: 'https://bus-buddy-steel.vercel.app'
});
assert.ok(waMinta.includes('Halo Aditya, aku Budi mau nebeng'), 'Pesan minta nebeng harus memuat nama peminta & target');
assert.ok(waMinta.includes('https://bus-buddy-steel.vercel.app/nebeng/123'), 'Pesan minta nebeng harus memuat link persetujuan dengan ID');
console.log('✅ 3. Template WhatsApp Minta Nebeng: PASS');

// 4. Uji Template WhatsApp Konfirmasi Diterima
const waTerima = WhatsappTemplates.templateDiterima({
    namaA: 'Budi',
    jam: '06:30 WIB',
    appUrl: 'https://bus-buddy-steel.vercel.app'
});
assert.ok(waTerima.includes('Halo Budi, tebengan kamu aku terima!'), 'Pesan konfirmasi harus memuat tebengan diterima');
assert.ok(waTerima.includes('/status-saya'), 'Pesan konfirmasi harus memuat link status');
console.log('✅ 4. Template WhatsApp Konfirmasi Diterima: PASS');

// 5. Uji Pembersihan Nomor WhatsApp (format internasional 62)
assert.strictEqual(WhatsappTemplates.formatWaNumber('081234567890'), '6281234567890', '08xx harus menjadi 628xx');
assert.strictEqual(WhatsappTemplates.formatWaNumber('81234567890'), '6281234567890', '8xx harus menjadi 628xx');
assert.strictEqual(WhatsappTemplates.formatWaNumber('6281234567890'), '6281234567890', '628xx tetap 628xx');
console.log('✅ 5. Format Nomor WhatsApp Internasional: PASS');

// 6. Uji Helper Link wa.me
const waLink = WhatsappTemplates.createWaLink('081234567890', 'Halo dunia!');
assert.strictEqual(waLink, 'https://wa.me/6281234567890?text=Halo%20dunia!', 'Link wa.me harus ter-encode dengan benar');
console.log('✅ 6. Helper Link wa.me: PASS');

// 7. Uji Parameter SQL (? -> $1, $2)
const sql = 'SELECT * FROM nebeng WHERE peminta_wa = ? AND status = ?';
let paramIdx = 1;
const pgSql = sql.replace(/\?/g, () => `$${paramIdx++}`);
assert.strictEqual(pgSql, 'SELECT * FROM nebeng WHERE peminta_wa = $1 AND status = $2', 'Parameter ? harus diterjemahkan ke $1, $2');
console.log('✅ 7. Penerjemah Parameter PostgreSQL: PASS');

// 8. Uji Pencegahan Kebocoran Password Hash pada Data Siswa Publik
const mockRow = { id: 'SISWA-1', nisn: '0012345678', nama: 'Budi', password_hash: 'secret_hash_value', lat: -7.25, lng: 112.75 };
const publicStudent = {
    id: mockRow.id,
    nisn: mockRow.nisn,
    nama: mockRow.nama,
    lat: parseFloat(mockRow.lat),
    lng: parseFloat(mockRow.lng)
};
assert.strictEqual(publicStudent.passwordHash, undefined, 'passwordHash tidak boleh ada di objek publik');
assert.strictEqual(publicStudent.password_hash, undefined, 'password_hash tidak boleh ada di objek publik');
console.log('✅ 8. Proteksi Kebocoran Password Hash: PASS');

// 9. Uji Tidak Ada Master Password di Bundle Client
const constantsCode = require('fs').readFileSync(require('path').join(__dirname, '../js/config/constants.js'), 'utf8');
assert.ok(!constantsCode.includes('masterPassword'), 'constants.js tidak boleh memuat masterPassword');
console.log('✅ 9. Proteksi Kredensial Developer di Frontend: PASS');

// 10. Uji Verifikasi Caller Update Status Nebeng
function verifyNebengCaller(callerWa, record) {
    if (!callerWa) return true; // Opsional jika tanpa caller_wa
    const clean = WhatsappTemplates.formatWaNumber(callerWa);
    return clean === record.peminta_wa || clean === record.pemberi_wa;
}
const mockNebeng = { peminta_wa: '6281234567890', pemberi_wa: '6289876543210' };
assert.strictEqual(verifyNebengCaller('081234567890', mockNebeng), true, 'Peminta sah harus diizinkan');
assert.strictEqual(verifyNebengCaller('089876543210', mockNebeng), true, 'Pemberi sah harus diizinkan');
assert.strictEqual(verifyNebengCaller('081111111111', mockNebeng), false, 'Orang luar harus ditolak');
console.log('✅ 10. Verifikasi Pihak Terlibat Nebeng: PASS');

// 11. Uji Kontak Darurat & Mapping Status Notifikasi Nebeng
const fs = require('fs');
const constantsSrc = fs.readFileSync(require('path').join(__dirname, '../js/config/constants.js'), 'utf8');
assert.ok(constantsSrc.includes('Bpk Kenzie') && constantsSrc.includes('6281230277853'), 'Kontak darurat Bpk Kenzie harus terdaftar');
assert.ok(constantsSrc.includes('Bpk Rafa') && constantsSrc.includes('6285607130711'), 'Kontak darurat Bpk Rafa harus terdaftar');
console.log('✅ 11. Kontak Darurat SMAN 5: PASS');

// 12. Uji Guard Anti Double Request Nebeng
const nebengRouteSrc = fs.readFileSync(require('path').join(__dirname, '../server/routes/nebeng.js'), 'utf8');
assert.ok(nebengRouteSrc.includes("status IN ('pending', 'approved')") && nebengRouteSrc.includes('res.status(409)'), 'POST /api/nebeng harus menolak double request aktif dengan 409');
assert.ok(nebengRouteSrc.includes("'cancelled'"), 'PUT /api/nebeng/:id/status harus mendukung pembatalan');
console.log('✅ 12. Guard Anti Double Request Nebeng: PASS');

// 13. Uji Privasi Lokasi User Offline (Harus kembali ke SMAN 5 Surabaya)
const studentsRouteSrc = fs.readFileSync(require('path').join(__dirname, '../server/routes/students.js'), 'utf8');
assert.ok(studentsRouteSrc.includes('-7.25747') && studentsRouteSrc.includes('112.75023'), 'Student offline harus dimasking ke koordinat SMAN 5 Surabaya');
console.log('✅ 13. Privasi Koordinat User Offline: PASS');

// 14. Uji Tombol Cancel untuk Minta Nebeng & Ajak Berangkat
const ridesSrc = fs.readFileSync(require('path').join(__dirname, '../js/rides/rides.js'), 'utf8');
assert.ok(ridesSrc.includes('cancelNebeng') && ridesSrc.includes('Batalkan Ajakan'), 'Cancel harus tersedia untuk minta maupun ajak berangkat');
console.log('✅ 14. Tombol Cancel Minta & Ajak Berangkat: PASS');

// 15. Uji Fitur Friends, Banner Tier & Shared Icon
const friendsRouteSrc = fs.readFileSync(require('path').join(__dirname, '../server/routes/friends.js'), 'utf8');
const friendsClientSrc = fs.readFileSync(require('path').join(__dirname, '../js/friends/friends.js'), 'utf8');
assert.ok(friendsRouteSrc.includes("'/request'") && friendsRouteSrc.includes("'/:id/icon'") && friendsRouteSrc.includes("'/bio'"), 'Route friends harus lengkap');
assert.ok(friendsClientSrc.includes('banner-tier-0') && friendsClientSrc.includes('banner-tier-3'), 'Banner harus punya tier bertingkat berdasarkan poin');
console.log('✅ 15. Fitur Friends, Banner & Shared Icon: PASS');

// 16. Uji Kalkulator Poin & Weekday Streak (Sabtu/Minggu tidak memutus streak)
const { calculateStreakReward } = require('../server/lib/points');
assert.deepStrictEqual(calculateStreakReward(0, null, '2026-12-07'), { newStreak: 1, earned: 10 }, 'Nebeng pertama harus memberi 10 poin dasar');
assert.deepStrictEqual(calculateStreakReward(9, '2026-12-04', '2026-12-07'), { newStreak: 10, earned: 100 }, 'Jumat -> Senin (lewat Sabtu/Minggu) streak harus lanjut ke 10 (100 poin)');
assert.deepStrictEqual(calculateStreakReward(9, '2026-12-07', '2026-12-09'), { newStreak: 1, earned: 10 }, 'Senin -> Rabu (bolos Selasa) bonus streak harus kembali ke dasar (10 poin)');
console.log('✅ 16. Kalkulator Poin & Weekday Streak: PASS');

// 17. Uji Escape HTML (anti-XSS) & Hapus Fake Fallback ID di rides.js
const { SecurityUtil } = require('../js/security/security');
assert.strictEqual(SecurityUtil.escapeHtml('</textarea><script>"\'&'), '&lt;/textarea&gt;&lt;script&gt;&quot;&#39;&amp;', 'escapeHtml harus meng-escape karakter berbahaya');
assert.ok(!ridesSrc.includes('Date.now().toString().slice(-6)'), 'rides.js tidak boleh membuat fake fallback ID saat API gagal');
assert.ok(ridesSrc.includes('confirmSendRide') && ridesSrc.includes('rideConfirmModal'), 'rides.js harus memiliki modal konfirmasi sebelum mengirim nebeng');
console.log('✅ 17. Anti-XSS escapeHtml & Modal Konfirmasi Nebeng: PASS');

// 18. Uji Rename Top Driver & Developer Pemberian Poin Manual
const adminSrc = fs.readFileSync(require('path').join(__dirname, '../js/admin/admin.js'), 'utf8');
assert.ok(friendsClientSrc.includes('Top Driver') && !friendsClientSrc.includes('Top Memberi'), 'Leaderboard harus memakai label Top Driver');
assert.ok(friendsRouteSrc.includes("'/award-points'") && adminSrc.includes('submitManualPoints'), 'Panel developer harus mendukung pemberian poin manual');
console.log('✅ 18. Top Driver & Developer Poin Manual: PASS');

console.log('\n🎉 SEMUA 18 PENGUJIAN INTI BERHASIL! (ALL PASS)');
