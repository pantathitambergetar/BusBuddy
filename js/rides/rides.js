/**
 * BUSBUDDY SMAN 5 SURABAYA - FITUR TEBENGAN SISWA (js/rides/rides.js)
 */
const RidesModule = {
    activeNebeng: null, pendingWaLink: null, finishedWaLink: null,

    _esc(val) {
        return window.SecurityUtil ? SecurityUtil.escapeHtml(val) : String(val ?? '');
    },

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
                const safeTarget = this._esc(targetNama);
                const safeTitik = this._esc(this.activeNebeng.titik_jemput);
                const safeJam = this._esc(this.activeNebeng.jam_berangkat);
                const safeLink = this._esc(linkWa);
                nebengHtml = isPeminta ? `<div style="background:#fef3c7; border:1px solid #fde68a; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#92400e;">⏳ Menunggu Konfirmasi</b>
                    <p style="color:#78350f; font-size:11px; margin:4px 0 8px 0;">Menunggu konfirmasi dari <b>${safeTarget}</b> (${safeTitik} • ${safeJam}).</p>
                    <a href="${safeLink}" target="_blank" class="btn btn-wa" style="display:block; text-align:center; padding:8px; font-weight:700; border-radius:6px; text-decoration:none;">📲 Kirim / Buka WhatsApp</a>
                    ${cancelBtn}
                </div>` : `<div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#1e3a8a;">📩 Permintaan Nebeng Masuk!</b>
                    <p style="color:#475569; font-size:11px; margin:4px 0 8px 0;"><b>${safeTarget}</b> ingin nebeng jam ${safeJam}.</p>
                    <a href="/nebeng/${parseInt(this.activeNebeng.id, 10) || 0}" class="btn btn-primary" style="display:block; text-align:center; padding:7px; font-size:11px; text-decoration:none;">👉 Buka Halaman Persetujuan</a>
                </div>`;
            } else if (st === 'approved') {
                const safeTarget = this._esc(targetNama);
                const safeJam = this._esc(this.activeNebeng.jam_berangkat);
                const nearbyBtn = !isPeminta
                    ? `<button onclick="RidesModule.notifyNearby(${parseInt(this.activeNebeng.id, 10) || 0})" class="btn btn-primary" style="width:100%; margin-bottom:6px; padding:7px; font-weight:700;">📍 Kabari: Sudah di Dekatmu</button>`
                    : '';
                nebengHtml = `<div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:10px; margin-top:8px; font-size:12px;">
                    <b style="color:#15803d;">🚗 Nebeng Sedang Berjalan</b>
                    <p style="color:#166534; font-size:11px; margin:4px 0 8px 0;">${isPeminta ? `Kamu dapat tebengan dari <b>${safeTarget}</b>! Berangkat jam ${safeJam}` : `Memberi tebengan ke <b>${safeTarget}</b> (Jam ${safeJam})`}</p>
                    ${nearbyBtn}
                    <button onclick="App.finishNebeng(${parseInt(this.activeNebeng.id, 10) || 0})" class="btn" style="background:#f59e0b; color:#182A4A; border:none; width:100%; padding:8px; font-weight:800; border-radius:6px; cursor:pointer;">🏁 Akhiri Nebeng / Sudah Sampai</button>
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
            const safeTargetNama = this._esc(targetNama);
            container.innerHTML = `<div style="background:var(--cream-light); border:1px solid var(--cream-border); border-radius:12px; padding:16px; text-align:center; font-size:12px;">
                <div style="font-size:26px; margin-bottom:6px;">🔒</div>
                <b style="color:var(--navy); font-size:13px;">Menunggu Konfirmasi ${safeTargetNama}</b>
                <p style="color:var(--text-secondary); margin:6px 0 10px 0; line-height:1.45;">Ajakan nebeng lain dikunci sementara agar tidak terjadi penumpukan. ${targetOnline ? `Lihat pin lokasi <b>${safeTargetNama}</b> di peta.` : `<b>${safeTargetNama}</b> sedang offline (peta diarahkan ke SMAN 5 Surabaya).`}</p>
                <button onclick="MapView.map && MapView.map.setView([${Number(tLat) || SEKOLAH_DATA.lat}, ${Number(tLng) || SEKOLAH_DATA.lng}], 16)" class="btn btn-primary" style="width:100%;">📍 Fokus ke Pin ${targetOnline ? safeTargetNama : 'SMAN 5'}</button>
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
        const safeIcon = this._esc(rel && rel.record && rel.record.custom_icon ? rel.record.custom_icon : '🤝');
        const friendIcon = rel && rel.status === 'accepted'
            ? ` <span class="friend-icon-pill" title="Ikon Pertemanan">${safeIcon}</span>` : '';
        const bannerHtml = window.FriendsModule ? FriendsModule.renderBannerStrip(student) : '';
        const safeId = this._esc(student.id);
        const safeNama = this._esc(student.nama);

        return `
            <div class="student-card" onclick="MapView.map && MapView.map.setView([${Number(focusLat) || SEKOLAH_DATA.lat}, ${Number(focusLng) || SEKOLAH_DATA.lng}], 16)">
                ${bannerHtml}
                <div class="student-header">
                    <div class="student-name">${safeNama}${friendIcon}</div>
                    <div class="student-meta-row">
                        ${stBadge}
                        ${jarakBadge}
                    </div>
                </div>
                <div class="student-actions" onclick="event.stopPropagation()">
                    <button class="btn btn-primary" onclick="App.offerRideTo('${safeId}')">🚗 Ajak Berangkat</button>
                    <button class="btn btn-teal" onclick="App.requestRide('${safeId}')">🙋 Minta Nebeng</button>
                </div>
            </div>
        `;
    },

    // 3. Minta Nebeng / Ajak Berangkat -> Buka Modal Konfirmasi (edit jam & titik jemput)
    pendingDraft: null,

    requestRide(studentId, isAjak = false) {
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

        const modal = document.getElementById('rideConfirmModal');
        const body = document.getElementById('rideConfirmBody');
        if (!modal || !body) return;

        this.pendingDraft = { student, isAjak };
        const isOnline = (student.status || '').toLowerCase() === 'online';
        const defaultTitik = (App.currentUser && App.currentUser.area) ? App.currentUser.area : (student.area || 'Kawasan SMAN 5');
        const offlineNote = isOnline ? '' : `<div class="ride-confirm-warn">⚠️ Teman sedang offline — balasan WhatsApp mungkin lebih lama.</div>`;
        const title = isAjak ? '🚗 Konfirmasi Ajak Berangkat' : '🙋 Konfirmasi Minta Nebeng';

        body.innerHTML = `
            <div class="modal-header">
                <div class="modal-title">${title}</div>
                <button type="button" class="modal-close" onclick="RidesModule.closeConfirmModal()" aria-label="Tutup dialog">&times;</button>
            </div>
            <form class="modal-body" onsubmit="RidesModule.confirmSendRide(event)">
                <div class="ride-confirm-target">
                    <b>${this._esc(student.nama)}</b>
                    <span class="badge-mini ${isOnline ? 'online' : 'offline'}">${isOnline ? 'Online' : 'Offline'}</span>
                </div>
                ${offlineNote}
                <div class="form-group">
                    <label class="form-label" for="confirmRideJam">Jam Berangkat</label>
                    <div class="time-preset-row">
                        <button type="button" class="chip" onclick="document.getElementById('confirmRideJam').value='06:15 WIB'">06:15</button>
                        <button type="button" class="chip" onclick="document.getElementById('confirmRideJam').value='06:30 WIB'">06:30</button>
                        <button type="button" class="chip" onclick="document.getElementById('confirmRideJam').value='15:00 WIB'">15:00</button>
                    </div>
                    <input type="text" id="confirmRideJam" class="form-input" value="06:30 WIB" maxlength="30" required />
                </div>
                <div class="form-group">
                    <label class="form-label" for="confirmRideTitik">Titik Jemput</label>
                    <input type="text" id="confirmRideTitik" class="form-input" value="${this._esc(defaultTitik)}" maxlength="120" required />
                </div>
                <div class="modal-actions-row">
                    <button type="button" class="btn btn-secondary" onclick="RidesModule.closeConfirmModal()">Batal</button>
                    <button type="submit" id="btnConfirmSendRide" class="btn btn-primary">Kirim via WhatsApp</button>
                </div>
            </form>`;
        modal.classList.add('active');
    },

    closeConfirmModal() {
        const modal = document.getElementById('rideConfirmModal');
        if (modal) modal.classList.remove('active');
        this.pendingDraft = null;
    },

    async confirmSendRide(event) {
        if (event) event.preventDefault();
        if (!this.pendingDraft) return;
        const { student, isAjak } = this.pendingDraft;
        const jam = (document.getElementById('confirmRideJam').value || '').trim() || '06:30 WIB';
        const titikJemput = (document.getElementById('confirmRideTitik').value || '').trim() || 'Kawasan SMAN 5';
        const btn = document.getElementById('btnConfirmSendRide');
        if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }

        const pemintaNama = App.currentUser ? App.currentUser.nama : 'Teman SMAN 5';
        const pemintaWa = App.currentUser ? (App.currentUser.noWa || '6281234567890') : '6281234567890';
        const jenis = isAjak ? 'ajak' : 'minta';

        let res = null;
        try {
            res = await ApiService.createNebeng({
                peminta_nama: pemintaNama, peminta_wa: pemintaWa,
                pemberi_nama: student.nama, pemberi_wa: student.noWa,
                titik_jemput: titikJemput, jam_berangkat: jam, jenis
            });
        } catch (e) {
            console.warn('createNebeng API error:', e);
        }

        if (btn) { btn.disabled = false; btn.textContent = 'Kirim via WhatsApp'; }

        if (!res || !res.success || !res.data) {
            if (res && res.data) {
                this.activeNebeng = res.data;
                this.closeConfirmModal();
                this.renderFriendsList();
                App.showToast(`⏳ ${res.message || 'Masih ada permintaan aktif.'}`);
                return;
            }
            App.showToast(`⚠️ ${(res && res.message) || 'Gagal menghubungi server. Coba lagi.'}`);
            return;
        }

        const nebengRecord = res.data;
        this.activeNebeng = nebengRecord;
        const text = window.WhatsappTemplates
            ? (isAjak ? WhatsappTemplates.templateAjakNebeng({ namaB: student.nama, namaA: pemintaNama, jam, titikJemput, id: nebengRecord.id })
                      : WhatsappTemplates.templateMintaNebeng({ namaB: student.nama, namaA: pemintaNama, jam, titikJemput, id: nebengRecord.id }))
            : `Halo ${student.nama}, aku ${pemintaNama} mau nebeng jam ${jam} dari ${titikJemput}. https://bus-buddy-steel.vercel.app/nebeng/${nebengRecord.id}`;

        this.pendingWaLink = window.WhatsappTemplates
            ? WhatsappTemplates.createWaLink(student.noWa, text)
            : `https://wa.me/${student.noWa}?text=${encodeURIComponent(text)}`;

        this.closeConfirmModal();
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
            const safeId = this._esc(s.id);
            html += `<div style="background:white; border:1px solid #fde68a; border-left:3px solid #f59e0b; border-radius:6px; padding:6px 8px; margin-bottom:6px; font-size:11px;">
                <div style="display:flex; justify-content:space-between;"><b>#${i+1} ${this._esc(s.nama)}</b><span style="color:#92400e; font-weight:700;">📍 ${s._dist.toFixed(1)} km</span></div>
                <div style="margin-top:4px; display:flex; gap:4px;">
                    <button class="btn btn-primary" style="font-size:10px; padding:4px 8px; min-height:28px;" onclick="App.offerRideTo('${safeId}')">🚗 Ajak</button>
                    <button class="btn btn-teal" style="font-size:10px; padding:4px 8px; min-height:28px;" onclick="App.requestRide('${safeId}')">🙋 Minta Nebeng</button>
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
