/**
 * ==============================================================================
 * BUSBUDDY SMAN 5 SURABAYA - PANEL ADMINISTRATOR & DEVELOPER (js/admin/admin.js)
 * ==============================================================================
 */

const AdminModule = {
    _esc(val) {
        return window.SecurityUtil ? SecurityUtil.escapeHtml(val) : String(val ?? '');
    },

    // 1. Render Tampilan Panel Developer
    renderDeveloperTools() {
        const container = document.getElementById('developerContainer');
        if (!container) return;

        const totalSiswa = App.studentsData.length;
        const totalGuru = App.teachersData.length;
        const dbBadge = ApiService.isOnline
            ? '<span class="badge-status badge-status-online"><span class="badge-status-dot"></span>PostgreSQL Aktif</span>'
            : '<span class="badge-status badge-status-offline"><span class="badge-status-dot"></span>PostgreSQL Offline</span>';

        const studentOptions = App.studentsData.map(s =>
            `<option value="${this._esc(s.id)}">${this._esc(s.nama)} (${this._esc(s.kelas)} • ${parseInt(s.poin, 10) || 0} Poin)</option>`
        ).join('');

        container.innerHTML = `
            <div class="dev-hero">
                <div class="dev-hero-top">
                    <b>Panel Administrator &amp; Developer</b>
                    ${dbBadge}
                </div>
                <p>Kontrol basis data PostgreSQL, akun pengguna, dan poin BusBuddy.</p>
                <div class="dev-stat-row">
                    <span class="dev-stat-pill">Siswa: ${totalSiswa}</span>
                    <span class="dev-stat-pill">Guru: ${totalGuru}</span>
                </div>
            </div>

            <div class="dev-actions-bar">
                <button type="button" onclick="App.openDevAddUserModal()" class="btn btn-primary btn-block">
                    + Tambah User Baru
                </button>
            </div>

            <form class="dev-points-card" onsubmit="AdminModule.submitManualPoints(event)">
                <div class="dev-section-title">Beri Poin Manual ke Siswa</div>
                <div class="form-group">
                    <label class="form-label" for="devPointStudent">Pilih Siswa</label>
                    <select id="devPointStudent" class="form-select" required>
                        ${studentOptions || '<option value="">Belum ada siswa</option>'}
                    </select>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label" for="devPointKategori">Kategori Poin</label>
                        <select id="devPointKategori" class="form-select">
                            <option value="umum">Umum (Banner)</option>
                            <option value="nebeng">Top Nebeng</option>
                            <option value="driver">Top Driver</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="devPointAmount">Jumlah Poin</label>
                        <input type="number" id="devPointAmount" class="form-input" value="10" min="-10000" max="10000" required />
                    </div>
                </div>
                <div class="time-preset-row">
                    <button type="button" class="chip" onclick="document.getElementById('devPointAmount').value=10">+10</button>
                    <button type="button" class="chip" onclick="document.getElementById('devPointAmount').value=50">+50</button>
                    <button type="button" class="chip" onclick="document.getElementById('devPointAmount').value=100">+100</button>
                    <button type="button" class="chip" onclick="document.getElementById('devPointAmount').value=-10">-10</button>
                </div>
                <button type="submit" id="btnDevAwardPoints" class="btn btn-teal btn-block" ${totalSiswa ? '' : 'disabled'}>
                    Simpan &amp; Kirim Poin
                </button>
            </form>

            <div class="dev-section-title">Daftar Pengguna Terdaftar</div>
            <div class="dev-table-wrap">
                <table class="dev-table">
                    <thead>
                        <tr>
                            <th>Peran</th>
                            <th>Nama</th>
                            <th>NISN / NIP</th>
                            <th style="text-align:center;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="dev-row-system">
                            <td><span class="dev-role-pill role-dev">DEV</span></td>
                            <td>
                                <b>${this._esc(AKUN_DEVELOPER.nama)}</b><br>
                                <span class="dev-sub">${this._esc(AKUN_DEVELOPER.jabatan)}</span>
                            </td>
                            <td class="dev-mono">${this._esc(AKUN_DEVELOPER.username)}</td>
                            <td class="dev-sub" style="text-align:center;">Sistem</td>
                        </tr>
                        ${App.studentsData.map(s => {
                            const isOnline = (s.status || '').toLowerCase() === 'online';
                            const safeId = this._esc(s.id);
                            const safeNama = this._esc(s.nama);
                            return `
                            <tr>
                                <td><span class="dev-role-pill role-siswa">SISWA</span></td>
                                <td>
                                    <b>${safeNama}</b>
                                    <span class="dev-dot ${isOnline ? 'online' : ''}" title="${isOnline ? 'Online' : 'Offline'}"></span><br>
                                    <span class="dev-sub">${this._esc(s.kelas)} • ${parseInt(s.poin, 10) || 0} Poin</span>
                                </td>
                                <td class="dev-mono">${this._esc(s.nisn)}</td>
                                <td style="text-align:center;">
                                    <button type="button" class="dev-delete-btn" onclick="App.devDeleteUser('siswa', '${safeId}', '${safeNama}')" title="Hapus User">
                                        Hapus
                                    </button>
                                </td>
                            </tr>`;
                        }).join('')}
                        ${App.teachersData.map(g => {
                            const safeId = this._esc(g.id);
                            const safeNama = this._esc(g.nama);
                            return `
                            <tr>
                                <td><span class="dev-role-pill role-guru">GURU</span></td>
                                <td>
                                    <b>${safeNama}</b><br>
                                    <span class="dev-sub">${this._esc(g.jabatan)}</span>
                                </td>
                                <td class="dev-mono">${this._esc(g.nip)}</td>
                                <td style="text-align:center;">
                                    <button type="button" class="dev-delete-btn" onclick="App.devDeleteUser('guru', '${safeId}', '${safeNama}')" title="Hapus User">
                                        Hapus
                                    </button>
                                </td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>

            <button type="button" onclick="App.resetFactoryData()" class="btn btn-secondary btn-block dev-reset-btn">
                Reset Semua Data ke Default Pabrik
            </button>
        `;
    },

    async submitManualPoints(e) {
        if (e) e.preventDefault();
        const studentId = document.getElementById('devPointStudent').value;
        const kategori = document.getElementById('devPointKategori').value;
        const jumlah = parseInt(document.getElementById('devPointAmount').value, 10);
        if (!studentId || !jumlah) {
            App.showToast('Pilih siswa dan masukkan jumlah poin selain 0.');
            return;
        }
        const btn = document.getElementById('btnDevAwardPoints');
        if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
        const res = await ApiService.awardPoints(studentId, kategori, jumlah);
        if (btn) { btn.disabled = false; btn.textContent = 'Simpan & Kirim Poin'; }

        if (res && res.success && res.data) {
            await ApiService.syncAll(false);
            if (window.FriendsModule) FriendsModule.loadLeaderboard();
            this.renderDeveloperTools();
            App.renderFriendsList();
            App.showToast(`Poin ${res.data.nama} diperbarui (${jumlah > 0 ? '+' : ''}${jumlah}, Total: ${res.data.poin} Poin).`);
        } else {
            App.showToast((res && res.message) || 'Gagal memperbarui poin.');
        }
    },

    // 2. Modal Tambah Pengguna Baru
    openModal() {
        const modal = document.getElementById('devAddUserModal');
        if (modal) modal.classList.add('active');
    },

    closeModal() {
        const modal = document.getElementById('devAddUserModal');
        if (modal) modal.classList.remove('active');
    },

    async submitAddUser(e) {
        if (e) e.preventDefault();

        const role = document.getElementById('devUserRole').value;
        const nama = SecurityUtil.sanitize(document.getElementById('devUserNama').value.trim());
        const idNumber = SecurityUtil.sanitize(document.getElementById('devUserIDNumber').value.trim());
        const extraInfo = SecurityUtil.sanitize(document.getElementById('devUserExtra').value.trim());

        if (!nama || !idNumber) {
            alert("Harap lengkapi Nama dan Nomor NISN/NIP!");
            return;
        }

        const autoPass = generatePasswordFromID(idNumber);
        const passHash = await SecurityUtil.hashPassword(autoPass);

        if (role === 'siswa') {
            const newStudent = {
                id: "SISWA-" + (App.studentsData.length + 1).toString().padStart(3, '0'),
                nisn: idNumber,
                nama: nama,
                kelas: extraInfo || "X-E 1",
                absen: Math.floor(Math.random() * 30) + 1,
                jenisKelamin: "Laki-laki",
                peran: "siswa",
                passwordHash: passHash,
                lat: -7.2588,
                lng: 112.7430,
                area: "Genteng Surabaya",
                rutePerjalanan: "Genteng -> SMAN 5",
                noWa: "",
                status: "tersedia"
            };
            App.studentsData.push(newStudent);
            StorageManager.saveCollection(StorageManager.KEYS.STUDENTS, App.studentsData);
            ApiService.saveStudent(newStudent);
            App.renderFriendsList();
        } else {
            const newTeacher = {
                id: "GURU-" + (App.teachersData.length + 1).toString().padStart(3, '0'),
                nip: idNumber,
                nama: nama,
                jabatan: extraInfo || "Guru Mata Pelajaran",
                jenisKelamin: "Laki-laki",
                peran: "guru",
                passwordHash: passHash,
                noWa: "",
                area: "Ruang Guru SMAN 5"
            };
            App.teachersData.push(newTeacher);
            StorageManager.saveCollection(StorageManager.KEYS.TEACHERS, App.teachersData);
            ApiService.saveTeacher(newTeacher);
        }

        this.closeModal();
        this.renderDeveloperTools();
        App.showToast(`✅ Pengguna baru ${nama} berhasil ditambahkan! Password: ${autoPass}`);
    },

    // 3. Hapus Pengguna
    devDeleteUser(role, id, nama) {
        if (!confirm(`Konfirmasi: Apakah Anda yakin ingin menghapus data ${nama} (${role.toUpperCase()})?`)) return;

        if (role === 'siswa') {
            App.studentsData = App.studentsData.filter(s => s.id !== id);
            StorageManager.saveCollection(StorageManager.KEYS.STUDENTS, App.studentsData);
            App.renderFriendsList();
            ApiService.deleteStudent(id);
        } else {
            App.teachersData = App.teachersData.filter(g => g.id !== id);
            StorageManager.saveCollection(StorageManager.KEYS.TEACHERS, App.teachersData);
            ApiService.deleteTeacher(id);
        }

        this.renderDeveloperTools();
        App.renderGuruDashboard();
        App.showToast(`🗑️ Data ${nama} berhasil dihapus.`);
    },

    // 4. Reset Pabrik
    resetFactoryData() {
        if (!confirm("⚠️ PERINGATAN: Seluruh data siswa dan guru akan dihapus bersih. Lanjutkan?")) return;
        StorageManager.clearAll();
        App.studentsData = [];
        App.teachersData = [];
        App.requestsData = [];
        App.sosAlerts = [];
        App.currentUser = null;
        App.checkAuthStatus();
        App.renderAll();
        App.showToast("🔄 Seluruh data berhasil direset ke setelan awal.");
    }
};

if (typeof window !== 'undefined') {
    window.AdminModule = AdminModule;
}
