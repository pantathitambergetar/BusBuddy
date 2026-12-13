/**
 * BUSBUDDY SMAN 5 SURABAYA - FITUR TEBENGAN SISWA (js/rides/rides.js)
 */
const RidesModule = {
    activeNebeng: null, pendingWaLink: null, finishedWaLink: null,

    _isWaitingLocked() {
        const st = (this.activeNebeng && this.activeNebeng.status || '').toLowerCase();
        return !!(this.activeNebeng && (st === 'pending' || st === 'approved') && App.currentUser && App.currentUser.nama === this.activeNebeng.peminta_nama);
    },

    async syncActiveNebeng() {
        if (!App.currentUser || !ApiService.isOnline) return;
        const res = await ApiService.getActiveNebeng(App.currentUser.noWa || '', App.currentUser.nama || '');
        if (res && res.success) { this.activeNebeng = res.data || null; this.renderFriendsList(); }
    },

    clearActiveNebeng() {
        this.activeNebeng = null; this.pendingWaLink = null; this.finishedWaLink = null;
        this.renderUserRideStatus();
    },

    // 1. Render Status Perjalanan Pengguna Aktif & Status Nebeng Realtime
    renderUserRideStatus() {
        const container = document.getElementById('userRideStatusContainer');
        if (!container || !App.currentUser || App.currentUser.peran === 'developer') {
            if (container) container.innerHTML = '';
            return;
        }

        let nebengHtml = '';
        if (this.finishedWaLink) {
            nebengHtml = `<div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:10px; margin-top:8px;">
                <b style="color:#15803d; font-size:12px;">🏁 Nebeng Selesai!</b>
                <a href="${this.finishedWaLink}" target="_blank" class="btn btn-wa" style="display:block; text-align:center; padding:8px; margin-top:6px; font-weight:700; border-radius:6px; text-decoration:none;">💬 Kirim Pesan Selesai via WhatsApp</a>
                <button onclick="RidesModule.clearActiveNebeng()" class="btn btn-secondary" style="width:100%; margin-top:6px; font-size:10px; padding:4px;">Tutup</button>
            </div>`;
        } else if (this.activeNebeng) {
            const st = (this.activeNebeng.status || 'pending').toLowerCase();
            const isPeminta = App.currentUser.nama === this.activeNebeng.peminta_nama;
            const targetNama = isPeminta ? this.activeNebeng.pemberi_nama : this.activeNebeng.peminta_nama;

            if (st === 'pending') {
                const linkWa = this.pendingWaLink || (window.WhatsappTemplates ? WhatsappTemplates.createWaLink(
                    this.activeNebeng.pemberi_wa,
                    WhatsappTemplates.templateMintaNebeng({ namaB: this.activeNebeng.pemberi_nama, namaA: this.activeNebeng.peminta_nama, jam: this.activeNebeng.jam_berangkat, titikJemput: this.activeNebeng.titik_jemput, id: this.activeNebeng.id })
                ) : '#');

                const cancelLabel = (this.activeNebeng.jenis || 'minta') === 'ajak' ? 'Batalkan Ajakan' : 'Batalkan Permintaan';
                const cancelBtn = `<button onclick="RidesModule.cancelNebeng(${this.activeNebeng.id})" class="btn btn-secondary" style="width:100%; margin-top:6px; font-size:11px; padding:6px;">${cancelLabel}</button>`;
                nebengHtml = isPeminta ? `<div style="background:#fef3c7; border:1px solid #fde68a; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#92400e;">⏳ Menunggu Konfirmasi</b>
                    <p style="color:#78350f; font-size:11px; margin:4px 0 8px 0;">Menunggu konfirmasi dari <b>${targetNama}</b> (${this.activeNebeng.titik_jemput} • ${this.activeNebeng.jam_berangkat}).</p>
                    <a href="${linkWa}" target="_blank" class="btn btn-wa" style="display:block; text-align:center; padding:8px; font-weight:700; border-radius:6px; text-decoration:none;">📲 Kirim / Buka WhatsApp</a>
                    ${cancelBtn}
                </div>` : `<div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#1e3a8a;">📩 Permintaan Nebeng Masuk!</b>
                    <p style="color:#475569; font-size:11px; margin:4px 0 8px 0;"><b>${targetNama}</b> ingin nebeng jam ${this.activeNebeng.jam_berangkat}.</p>
                    <a href="/nebeng/${this.activeNebeng.id}" class="btn btn-primary" style="display:block; text-align:center; padding:7px; font-size:11px; text-decoration:none;">👉 Buka Halaman Persetujuan</a>
                </div>`;
            } else if (st === 'approved') {
                const nearbyBtn = !isPeminta
                    ? `<button onclick="RidesModule.notifyNearby(${this.activeNebeng.id})" class="btn btn-primary" style="width:100%; margin-bottom:6px; padding:7px; font-weight:700;">📍 Kabari: Sudah di Dekatmu</button>`
                    : '';
                nebengHtml = `<div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#15803d;">🚗 Nebeng Sedang Berjalan</b>
                    <p style="color:#166534; font-size:11px; margin:4px 0 8px 0;">${isPeminta ? `Kamu dapat tebengan dari <b>${targetNama}</b>! Berangkat jam ${this.activeNebeng.jam_berangkat}` : `Memberi tebengan ke <b>${targetNama}</b> (Jam ${this.activeNebeng.jam_berangkat})`}</p>
                    ${nearbyBtn}
                    <button onclick="App.finishNebeng(${this.activeNebeng.id})" class="btn" style="background:#f59e0b; color:white; border:none; width:100%; padding:8px; font-weight:700; border-radius:6px; cursor:pointer;">🏁 Akhiri Nebeng / Sudah Sampai</button>
                </div>`;
            } else if (st === 'rejected') {
                nebengHtml = `<div style="background:#fee2e2; border:1px solid #fecaca; border-radius:8px; padding:10px; margin-top:8px; font-size:12px; color:#991b1b;">
                    <b>❌ Maaf, permintaan ditolak</b>
                    <button onclick="RidesModule.clearActiveNebeng()" class="btn btn-secondary" style="width:100%; margin-top:6px; font-size:10px; padding:4px;">Tutup</button>
                </div>`;
            }
        }

        container.innerHTML = nebengHtml ? `<div style="margin-bottom:10px;">${nebengHtml}</div>` : '';
    },

    // 2. Render Daftar Teman Sekitar (atau Halaman Menunggu Konfirmasi jika sedang ada ajakan aktif)
    renderFriendsList() {
        const container = document.getElementById('cardsContainer');
        if (!container) return;
        this.renderUserRideStatus();

        const currentId = App.currentUser ? App.currentUser.id : null;
        const currentNisn = App.currentUser ? App.currentUser.nisn : null;
        const filterBox = document.querySelector('#tabTeman .filter-box');
        const recBox = document.getElementById('smartRecommendationContainer');

        if (this._isWaitingLocked()) {
            this._lastCardsHtml = '';
            if (filterBox) filterBox.style.display = 'none';
            if (recBox) recBox.style.display = 'none';
            const targetNama = this.activeNebeng.pemberi_nama;
            const target = App.studentsData.find(s => s.nama === targetNama || (this.activeNebeng.pemberi_wa && s.noWa === this.activeNebeng.pemberi_wa));
            const targetOnline = target && (target.status || '').toLowerCase() === 'online';
            const tLat = targetOnline ? target.lat : SEKOLAH_DATA.lat;
            const tLng = targetOnline ? target.lng : SEKOLAH_DATA.lng;
            MapManager.renderFriends(targetOnline ? [target] : []);
            if (MapView.map) {
                if (targetOnline && NavigationModule.userCoords) MapView.map.fitBounds([NavigationModule.userCoords, [tLat, tLng]], { padding: [50, 50], maxZoom: 16 });
                else MapView.map.setView([tLat, tLng], 15);
            }
            if (document.querySelector('.main-wrapper.view-list-only') && App.setMobileView) App.setMobileView('split');
            container.innerHTML = `<div style="background:var(--cream-light); border:1px solid var(--cream-border); border-radius:12px; padding:16px; text-align:center; font-size:12px;">
                <div style="font-size:26px; margin-bottom:6px;">🔒</div>
                <b style="color:var(--navy); font-size:13px;">Menunggu Konfirmasi ${targetNama}</b>
                <p style="color:var(--text-secondary); margin:6px 0 10px 0; line-height:1.45;">Ajakan nebeng lain dikunci sementara agar tidak terjadi penumpukan. ${targetOnline ? `Lihat pin lokasi <b>${targetNama}</b> di peta.` : `<b>${targetNama}</b> sedang offline (peta diarahkan ke SMAN 5 Surabaya).`}</p>
                <button onclick="MapView.map && MapView.map.setView([${tLat}, ${tLng}], 16)" class="btn btn-primary" style="width:100%;">📍 Fokus ke Pin ${targetOnline ? targetNama : 'SMAN 5'}</button>
            </div>`;
            return;
        }

        if (filterBox) filterBox.style.display = '';
        if (recBox) recBox.style.display = '';

        const allOthers = App.studentsData.filter(s => {
            if (currentId && s.id === currentId) return false;
            if (currentNisn && s.nisn === currentNisn) return false;
            if (App.filterJarakKm !== null && NavigationModule.userCoords) {
                if ((s.status || '').toLowerCase() !== 'online') return false;
                const dist = NavigationModule.getDistanceKm(NavigationModule.userCoords[0], NavigationModule.userCoords[1], s.lat, s.lng);
                if (dist > App.filterJarakKm) return false;
            }
            return true;
        });

        const forMap = App.studentsData.filter(s => {
            if (currentId && s.id === currentId) return false;
            if (currentNisn && s.nisn === currentNisn) return false;
            return (s.status || '').toLowerCase() === 'online';
        });
        MapManager.renderFriends(forMap);

        if (App.studentsData.length === 0 || (App.studentsData.length === 1 && currentId)) {
            this._lastCardsHtml = '';
            container.innerHTML = `<div style="text-align:center; padding:24px; color:#64748b; font-size:12px;"><b>Belum Ada Teman Terdaftar</b></div>`;
            return;
        }

        if (allOthers.length === 0) {
            this._lastCardsHtml = '';
            container.innerHTML = `<div style="text-align:center; padding:24px; color:#64748b; font-size:12px;"><b>Tidak ada teman di radius ini</b></div>`;
            return;
        }

        const nextHtml = allOthers.map(s => this.buildCard(s)).join('');
        if (this._lastCardsHtml !== nextHtml) {
            this._lastCardsHtml = nextHtml;
            container.innerHTML = nextHtml;
        }
    },

    buildCard(student) {
        const isOnline = (student.status || '').toLowerCase() === 'online';
        let jarakBadge = '';
        if (isOnline && NavigationModule.userCoords) {
            const km = NavigationModule.getDistanceKm(NavigationModule.userCoords[0], NavigationModule.userCoords[1], student.lat, student.lng);
            jarakBadge = `<span style="background:#eff6ff; border:1px solid #bfdbfe; padding:2px 8px; border-radius:99px; font-weight:600; font-size:11px; color:#1d4ed8;">📍 ${km.toFixed(1)} km</span>`;
        }

        const stBadge = isOnline 
            ? '<span style="background:#dcfce7; color:#15803d; font-size:11px; font-weight:700; padding:2px 8px; border-radius:99px;">🟢 Online</span>'
            : '<span style="background:#f1f5f9; color:#475569; font-size:11px; font-weight:700; padding:2px 8px; border-radius:99px;">⚪ Offline</span>';

        const focusLat = isOnline ? student.lat : SEKOLAH_DATA.lat;
        const focusLng = isOnline ? student.lng : SEKOLAH_DATA.lng;
        const rel = window.FriendsModule ? FriendsModule.getRelation(student.id) : null;
        const friendIcon = rel && rel.status === 'accepted'
            ? ` <span class="friend-icon-pill" title="Ikon Pertemanan">${rel.record.custom_icon || '🤝'}</span>` : '';
        const bannerHtml = window.FriendsModule ? FriendsModule.renderBannerStrip(student) : '';

        return `
            <div class="student-card" onclick="MapView.map && MapView.map.setView([${focusLat}, ${focusLng}], 16)">
                ${bannerHtml}
                <div class="student-header">
                    <div class="student-name">${student.nama}${friendIcon}</div>
                    <div class="student-meta-row">
                        ${stBadge}
                        ${jarakBadge}
                    </div>
                </div>
                <div class="student-actions" onclick="event.stopPropagation()">
                    <button class="btn btn-primary" onclick="App.offerRideTo('${student.id}')">🚗 Ajak Berangkat</button>
                    <button class="btn btn-teal" onclick="App.requestRide('${student.id}')">🙋 Minta Nebeng</button>
                </div>
            </div>
        `;
    },

    // 3. Minta Nebeng / Ajak Berangkat (Simpan di Database status=pending & siapkan link WhatsApp)
    async requestRide(studentId, isAjak = false) {
        if (this._isWaitingLocked()) {
            this._lastCardsHtml = '';
            App.showToast(`⏳ Kamu masih menunggu konfirmasi dari ${this.activeNebeng.pemberi_nama}!`);
            this.renderFriendsList();
            return;
        }
        const student = App.studentsData.find(s => s.id === studentId);
        if (!student) return;

        if (App.currentUser && (student.id === App.currentUser.id || student.nisn === App.currentUser.nisn)) {
            App.showToast("⚠️ Anda tidak bisa memilih diri sendiri!");
            return;
        }

        if (!student.noWa) {
            App.showToast(`⚠️ ${student.nama} belum mencantumkan nomor WhatsApp.`);
            return;
        }

        const pemintaNama = App.currentUser ? App.currentUser.nama : 'Teman SMAN 5';
        const pemintaWa = App.currentUser ? (App.currentUser.noWa || '6281234567890') : '6281234567890';
        const titikJemput = (App.currentUser && App.currentUser.area) ? App.currentUser.area : (student.area || 'Kawasan SMAN 5');
        const jam = '06:30 WIB';

        const jenis = isAjak ? 'ajak' : 'minta';
        let nebengRecord = null;
        try {
            const res = await ApiService.createNebeng({
                peminta_nama: pemintaNama, peminta_wa: pemintaWa,
                pemberi_nama: student.nama, pemberi_wa: student.noWa,
                titik_jemput: titikJemput, jam_berangkat: jam, jenis: jenis
            });
            if (res && res.success && res.data) {
                nebengRecord = res.data;
            } else if (res && !res.success && res.data) {
                this.activeNebeng = res.data;
                App.showToast(`⏳ ${res.message}`);
                this.renderFriendsList();
                return;
            }
        } catch (e) {
            console.warn('createNebeng API error:', e);
        }

        if (!nebengRecord) {
            nebengRecord = {
                id: Date.now().toString().slice(-6),
                peminta_nama: pemintaNama, peminta_wa: pemintaWa,
                pemberi_nama: student.nama, pemberi_wa: student.noWa,
                titik_jemput: titikJemput, jam_berangkat: jam, jenis: jenis, status: 'pending'
            };
        }

        this.activeNebeng = nebengRecord;

        const text = window.WhatsappTemplates 
            ? (isAjak ? WhatsappTemplates.templateAjakNebeng({ namaB: student.nama, namaA: pemintaNama, jam: jam, titikJemput: titikJemput, id: nebengRecord.id })
                      : WhatsappTemplates.templateMintaNebeng({ namaB: student.nama, namaA: pemintaNama, jam: jam, titikJemput: titikJemput, id: nebengRecord.id }))
            : `Halo ${student.nama}, aku ${pemintaNama} mau nebeng sama kamu besok jam ${jam} dari ${titikJemput}. Mau terima? Klik link ini buat jawab ya: https://bus-buddy-steel.vercel.app/nebeng/${nebengRecord.id}`;

        this.pendingWaLink = window.WhatsappTemplates 
            ? WhatsappTemplates.createWaLink(student.noWa, text) 
            : `https://wa.me/${student.noWa}?text=${encodeURIComponent(text)}`;

        try { window.open(this.pendingWaLink, '_blank'); } catch {}
        this.renderFriendsList();
        App.showToast(`📱 Menunggu konfirmasi dari ${student.nama}...`);
    },

    // 4. Ajak Berangkat (Kirim Link Persetujuan via WhatsApp)
    offerRideTo(studentId) {
        return this.requestRide(studentId, true);
    },

    // 5. Kabari Teman Sudah Dekat, Batalkan & Akhiri Nebeng
    async cancelNebeng(nebengId) {
        const res = await ApiService.updateNebengStatus(nebengId, 'cancelled');
        if (res && res.success) {
            this.clearActiveNebeng();
            this.renderFriendsList();
            App.showToast("Permintaan nebeng dibatalkan.");
        } else {
            App.showToast("⚠️ Gagal membatalkan permintaan.");
        }
    },

    async notifyNearby(nebengId) {
        const res = await ApiService.sendNearbyPing(nebengId);
        if (res && res.success) {
            App.showToast("📍 Kabar 'Sudah di dekatmu' terkirim ke teman!");
        } else {
            App.showToast("⚠️ Gagal mengirim kabar dekat.");
        }
    },

    async finishNebeng(nebengId) {
        if (!this.activeNebeng) return;
        const isPeminta = App.currentUser && App.currentUser.nama === this.activeNebeng.peminta_nama;
        const targetWa = isPeminta ? this.activeNebeng.pemberi_wa : this.activeNebeng.peminta_wa;

        const res = await ApiService.updateNebengStatus(nebengId, 'finished');
        if (res && res.success) {
            const sender = App.currentUser ? App.currentUser.nama : 'Teman SMAN 5';
            const text = window.WhatsappTemplates 
                ? WhatsappTemplates.templateAkhiriNebeng({ namaPengirim: sender })
                : `Halo, nebeng kita sudah selesai. Terima kasih sudah nebeng bareng! - ${sender}`;

            this.finishedWaLink = window.WhatsappTemplates ? WhatsappTemplates.createWaLink(targetWa, text) : `https://wa.me/${targetWa}`;
            this.activeNebeng = null;
            window.open(this.finishedWaLink, '_blank');
            this.renderUserRideStatus();
            if (ApiService.isOnline) await ApiService.syncAll(false);
            const reward = res.pointsAwarded && (isPeminta ? res.pointsAwarded.peminta : res.pointsAwarded.pemberi);
            const ptsMsg = reward ? ` (+${reward.earned} Poin, Streak 🔥${reward.streak})` : '';
            App.showToast(`🏁 Nebeng selesai!${ptsMsg}`);
        } else {
            App.showToast("Gagal mengakhiri nebeng.");
        }
    },

    // 6. Rekomendasi Terdekat
    searchNearestRide() {
        const container = document.getElementById('smartRecommendationContainer');
        if (!container || !NavigationModule.userCoords) {
            App.showToast("📍 Aktifkan GPS untuk melihat rekomendasi terdekat!");
            return;
        }
        const currentId = App.currentUser ? App.currentUser.id : null;
        const candidates = App.studentsData
            .filter(s => (s.status || '').toLowerCase() === 'online' && (currentId ? s.id !== currentId : true))
            .map(s => ({ ...s, _dist: NavigationModule.getDistanceKm(NavigationModule.userCoords[0], NavigationModule.userCoords[1], s.lat, s.lng) }))
            .sort((a, b) => a._dist - b._dist).slice(0, 3);
        if (candidates.length === 0) {
            App.showToast("Belum ada teman online di sekitar.");
            return;
        }

        let html = `<div style="font-size:11px; font-weight:700; color:#92400e; background:#fef3c7; padding:4px 8px; border-radius:6px; margin-bottom:6px;">🎯 Rekomendasi Terdekat</div>`;
        candidates.forEach((s, i) => {
            html += `<div style="background:white; border:1px solid #fde68a; border-left:3px solid #f59e0b; border-radius:6px; padding:6px 8px; margin-bottom:6px; font-size:11px;">
                <div style="display:flex; justify-content:space-between;"><b>#${i+1} ${s.nama}</b><span style="color:#92400e; font-weight:700;">📍 ${s._dist.toFixed(1)} km</span></div>
                <div style="margin-top:4px; display:flex; gap:4px;">
                    <button class="btn btn-primary" style="font-size:10px; padding:3px 6px;" onclick="App.offerRideTo('${s.id}')">🚗 Ajak</button>
                    <button class="btn btn-primary" style="background:#0284c7;" onclick="App.requestRide('${s.id}')">🙋 Minta Nebeng</button>
                </div>
            </div>`;
        });
        container.innerHTML = html;
        App.showToast(`🎯 Ditemukan ${candidates.length} teman terdekat!`);
    }
};

if (typeof window !== 'undefined') {
    window.RidesModule = RidesModule;
}
