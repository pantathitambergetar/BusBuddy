/**
 * BUSBUDDY SMAN 5 SURABAYA - FITUR FRIENDS, BANNER & PROFIL (js/friends/friends.js)
 */
const FriendsModule = {
    friendships: [],
    activeProfileId: null,
    leaderboardMode: 'peminta',
    leaderboardData: { topPeminta: [], topPemberi: [] },
    ICONS: ['🤝', '⭐', '🔥', '🚗', '🛵', '🚌', '⚡', '💚', '👑', '🎯'],

    getBannerMeta(poin = 0) {
        const p = parseInt(poin, 10) || 0;
        if (p >= 300) return { tier: 3, title: 'Legenda Smala', cls: 'banner-tier-3' };
        if (p >= 150) return { tier: 2, title: 'Bintang Nebeng', cls: 'banner-tier-2' };
        if (p >= 50) return { tier: 1, title: 'Rekan Jalan', cls: 'banner-tier-1' };
        return { tier: 0, title: 'Pemula', cls: 'banner-tier-0' };
    },

    _myId() {
        return App.currentUser ? (App.currentUser.id || App.currentUser.nisn || '') : '';
    },

    async sync() {
        const myId = this._myId();
        if (!myId || !ApiService.isOnline || (App.currentUser && App.currentUser.peran === 'developer')) return;
        const res = await ApiService.getFriends(myId);
        if (res && res.success) this.friendships = res.data || [];
    },

    getRelation(otherId) {
        const myId = this._myId();
        if (!myId || !otherId || myId === otherId) return null;
        const rec = this.friendships.find(f =>
            (f.requester_id === myId && f.target_id === otherId) ||
            (f.target_id === myId && f.requester_id === otherId)
        );
        if (!rec) return null;
        return { status: rec.status, isRequester: rec.requester_id === myId, record: rec };
    },

    _esc(val) {
        return window.SecurityUtil ? SecurityUtil.escapeHtml(val) : String(val ?? '');
    },

    renderBannerStrip(student) {
        const meta = this.getBannerMeta(student.poin);
        const rel = this.getRelation(student.id);
        const rightTag = rel && rel.status === 'accepted'
            ? `<span class="banner-friend-tag">Teman</span>`
            : `<span class="banner-profile-hint">Lihat Profil</span>`;
        return `<div class="student-banner ${meta.cls}" onclick="event.stopPropagation(); FriendsModule.openProfile('${this._esc(student.id)}')" title="Klik untuk lihat profil & tambah teman">
            <span class="banner-tier-label">${meta.title}</span>
            ${rightTag}
        </div>`;
    },

    openProfile(studentId) {
        const modal = document.getElementById('friendProfileModal');
        const body = document.getElementById('friendProfileBody');
        if (!modal || !body) return;

        const myId = this._myId();
        const isSelf = studentId === myId;
        const student = isSelf
            ? (App.studentsData.find(s => s.id === myId) || App.currentUser)
            : App.studentsData.find(s => s.id === studentId);
        if (!student) return;

        this.activeProfileId = studentId;
        const meta = this.getBannerMeta(student.poin);
        const poin = parseInt(student.poin, 10) || 0;
        const streak = parseInt(student.streak, 10) || 0;
        const rel = isSelf ? null : this.getRelation(student.id);
        const initial = (student.nama || 'S').trim().charAt(0).toUpperCase();

        const safeId = this._esc(student.id);
        const safeNama = this._esc(student.nama);
        const safeKelas = this._esc(student.kelas || 'Siswa SMAN 5');
        const safeInitial = this._esc(initial);
        const safeBio = this._esc(student.bio || '');
        const safeIcon = this._esc(rel && rel.record && rel.record.custom_icon ? rel.record.custom_icon : '🤝');

        let actionHtml = '';
        if (isSelf) {
            actionHtml = `
                <div class="profile-section-label">Deskripsi Profil Kamu</div>
                <textarea id="profileBioInput" class="form-input profile-bio-input" maxlength="200" placeholder="Tulis deskripsi singkat tentang rute atau jadwalmu...">${safeBio}</textarea>
                <button type="button" class="btn btn-primary btn-block" onclick="FriendsModule.saveBio()">Simpan Deskripsi</button>`;
        } else {
            const bioText = safeBio ? safeBio : 'Belum ada deskripsi profil.';
            let friendCtrl = '';
            const recId = rel && rel.record ? (parseInt(rel.record.id, 10) || 0) : 0;
            if (!rel || rel.status === 'rejected') {
                friendCtrl = `<button type="button" class="btn btn-primary btn-block" onclick="FriendsModule.sendRequest('${safeId}')">+ Tambah Teman</button>`;
            } else if (rel.status === 'pending' && rel.isRequester) {
                friendCtrl = `<div class="profile-status-pill">⏳ Menunggu konfirmasi pertemanan</div>`;
            } else if (rel.status === 'pending' && !rel.isRequester) {
                friendCtrl = `<div class="profile-btn-row">
                    <button type="button" class="btn btn-teal" onclick="FriendsModule.respond(${recId}, 'accepted')">✅ Terima Teman</button>
                    <button type="button" class="btn btn-secondary" onclick="FriendsModule.respond(${recId}, 'rejected')">Tolak</button>
                </div>`;
            } else if (rel.status === 'accepted') {
                const iconButtons = this.ICONS.map(ic =>
                    `<button type="button" class="icon-pick-btn ${rel.record.custom_icon === ic ? 'active' : ''}" onclick="FriendsModule.setIcon(${recId}, '${this._esc(ic)}')">${this._esc(ic)}</button>`
                ).join('');
                friendCtrl = `
                    <div class="profile-section-label">Ikon Pertemanan Bersama (${safeIcon})</div>
                    <div class="icon-picker-grid">${iconButtons}</div>`;
            }
            actionHtml = `
                <div class="profile-section-label">Deskripsi Teman</div>
                <div class="profile-bio-box">${bioText}</div>
                ${friendCtrl}`;
        }

        body.innerHTML = `
            <div class="profile-hero ${meta.cls}">
                <button type="button" class="profile-close-x" onclick="FriendsModule.closeProfile()" aria-label="Tutup">&times;</button>
                <div class="profile-avatar">${safeInitial}</div>
                <div class="profile-hero-name">${safeNama} ${rel && rel.status === 'accepted' ? `<span class="friend-icon-pill">${safeIcon}</span>` : ''}</div>
                <div class="profile-hero-sub">${safeKelas} • ${meta.title}</div>
                <div class="profile-stats-row">
                    <span class="profile-stat-chip">⭐ ${poin} Poin</span>
                    <span class="profile-stat-chip">🔥 ${streak} Streak</span>
                </div>
            </div>
            <div class="profile-modal-content">${actionHtml}</div>`;

        modal.classList.add('active');
    },

    closeProfile() {
        const modal = document.getElementById('friendProfileModal');
        if (modal) modal.classList.remove('active');
        this.activeProfileId = null;
    },

    async sendRequest(targetId) {
        const res = await ApiService.requestFriend(this._myId(), targetId);
        if (res && res.success) {
            await this.sync();
            this.openProfile(targetId);
            App.showToast('🤝 Permintaan teman dikirim!');
        } else {
            App.showToast(`⚠️ ${(res && res.message) || 'Gagal mengirim permintaan.'}`);
        }
    },

    async respond(friendshipId, status) {
        const res = await ApiService.respondFriend(friendshipId, this._myId(), status);
        if (res && res.success) {
            await this.sync();
            await NotificationsModule.sync();
            RidesModule.renderFriendsList();
            if (this.activeProfileId) this.openProfile(this.activeProfileId);
            App.showToast(status === 'accepted' ? '🤝 Kalian resmi berteman!' : 'Permintaan teman ditolak.');
        } else {
            App.showToast('⚠️ Gagal memproses permintaan teman.');
        }
    },

    async setIcon(friendshipId, icon) {
        const res = await ApiService.updateFriendIcon(friendshipId, this._myId(), icon);
        if (res && res.success) {
            await this.sync();
            RidesModule.renderFriendsList();
            if (this.activeProfileId) this.openProfile(this.activeProfileId);
            App.showToast(`${icon} Ikon pertemanan diperbarui untuk kalian berdua!`);
        }
    },

    async saveBio() {
        const input = document.getElementById('profileBioInput');
        if (!input) return;
        const res = await ApiService.updateBio(this._myId(), input.value);
        if (res && res.success) {
            if (App.currentUser) App.currentUser.bio = res.data.bio;
            const me = App.studentsData.find(s => s.id === this._myId());
            if (me) me.bio = res.data.bio;
            App.showToast('💾 Deskripsi profil disimpan!');
        } else {
            App.showToast('⚠️ Gagal menyimpan deskripsi.');
        }
    },

    async loadLeaderboard() {
        const container = document.getElementById('leaderboardContainer');
        if (container && !this.leaderboardData.topPeminta.length) {
            container.innerHTML = `<div class="notif-empty">Memuat papan peringkat...</div>`;
        }
        if (ApiService.isOnline) {
            const res = await ApiService.getLeaderboard();
            if (res && res.success && res.data) this.leaderboardData = res.data;
        }
        this.renderLeaderboard();
    },

    switchLeaderboard(mode) {
        this.leaderboardMode = mode === 'pemberi' ? 'pemberi' : 'peminta';
        this.renderLeaderboard();
    },

    renderLeaderboard() {
        const container = document.getElementById('leaderboardContainer');
        if (!container) return;
        const isPemberi = this.leaderboardMode === 'pemberi';
        const rows = isPemberi ? (this.leaderboardData.topPemberi || []) : (this.leaderboardData.topPeminta || []);
        const medals = ['🥇', '🥈', '🥉'];

        const listHtml = rows.length === 0
            ? `<div class="notif-empty">Belum ada data peringkat. Selesaikan nebeng untuk mengumpulkan poin!</div>`
            : rows.map((s, i) => {
                const poin = isPemberi ? (s.beri_nebeng_poin || 0) : (s.nebeng_poin || 0);
                const count = isPemberi ? (s.beri_nebeng_count || 0) : (s.nebeng_count || 0);
                const meta = this.getBannerMeta(s.poin || 0);
                const rankBadge = medals[i] || `#${i + 1}`;
                return `<div class="lb-row ${i < 3 ? `lb-top-${i + 1}` : ''}" onclick="FriendsModule.openProfile('${this._esc(s.id)}')">
                    <div class="lb-rank">${rankBadge}</div>
                    <div class="lb-info">
                        <div class="lb-name">${this._esc(s.nama)}</div>
                        <div class="lb-sub">${this._esc(s.kelas || 'SMAN 5')} • ${meta.title} • ${parseInt(count, 10) || 0}x • 🔥 ${parseInt(s.streak, 10) || 0}</div>
                    </div>
                    <div class="lb-points">${parseInt(poin, 10) || 0}<span>poin</span></div>
                </div>`;
            }).join('');

        container.innerHTML = `
            <div class="lb-switch" role="tablist">
                <button type="button" class="lb-tab ${!isPemberi ? 'active' : ''}" onclick="FriendsModule.switchLeaderboard('peminta')">🙋 Top Nebeng</button>
                <button type="button" class="lb-tab ${isPemberi ? 'active' : ''}" onclick="FriendsModule.switchLeaderboard('pemberi')">🚗 Top Memberi</button>
            </div>
            <div class="lb-hint">${isPemberi ? 'Peringkat siswa paling sering memberi tebengan' : 'Peringkat siswa paling rajin nebeng bareng'} (Sabtu/Minggu tidak memutus streak).</div>
            <div class="cards-list">${listHtml}</div>`;
    }
};

if (typeof window !== 'undefined') {
    window.FriendsModule = FriendsModule;
}
