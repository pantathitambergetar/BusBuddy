/**
 * BUSBUDDY SMAN 5 SURABAYA - NOTIFIKASI NEBENG (js/notifications/notifications.js)
 */
const NotificationsModule = {
    items: [],
    isOpen: false,
    isFirstLoad: true,
    READ_KEY: 'bb_notif_read_keys',

    _getReadSet() {
        try { return new Set(JSON.parse(localStorage.getItem(this.READ_KEY) || '[]')); }
        catch { return new Set(); }
    },

    _saveReadSet(set) {
        try { localStorage.setItem(this.READ_KEY, JSON.stringify([...set].slice(-80))); } catch {}
    },

    _formatTime(iso) {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        } catch { return ''; }
    },

    buildItems(rows = [], user = App.currentUser, students = App.studentsData, userCoords = NavigationModule.userCoords) {
        if (!user) return [];
        const myNama = (user.nama || '').toLowerCase();
        const myWa = window.WhatsappTemplates ? WhatsappTemplates.formatWaNumber(user.noWa || '') : '';
        const list = [];

        rows.forEach(r => {
            const isPeminta = (r.peminta_nama || '').toLowerCase() === myNama || (myWa && r.peminta_wa === myWa);
            const partner = isPeminta ? r.pemberi_nama : r.peminta_nama;
            const st = (r.status || '').toLowerCase();
            const waktu = this._formatTime(r.updated_at || r.created_at);

            if (st === 'approved' && r.nearby_ping_at && isPeminta) {
                list.push({
                    key: `nearby-${r.id}-${r.nearby_ping_at}`,
                    icon: '📍',
                    tone: 'nearby',
                    title: `${partner} sudah di dekatmu!`,
                    desc: `Segera bersiap di titik jemput (${r.titik_jemput || 'lokasi jemput'}).`,
                    time: this._formatTime(r.nearby_ping_at)
                });
            }

            if (st === 'approved' && isPeminta) {
                list.push({
                    key: `approved-${r.id}`,
                    icon: '✅',
                    tone: 'approved',
                    title: `Ajakan nebeng diterima ${partner}`,
                    desc: `Berangkat jam ${r.jam_berangkat || '06:30 WIB'} dari ${r.titik_jemput || 'titik jemput'}.`,
                    time: waktu
                });
            } else if (st === 'rejected' && isPeminta) {
                list.push({
                    key: `rejected-${r.id}`,
                    icon: '❌',
                    tone: 'rejected',
                    title: `Ajakan nebeng ke ${partner} ditolak`,
                    desc: 'Coba ajak teman lain yang searah di sekitar kamu.',
                    time: waktu
                });
            } else if (st === 'pending' && !isPeminta) {
                list.push({
                    key: `pending-${r.id}`,
                    icon: '📩',
                    tone: 'pending',
                    title: `${partner} minta nebeng`,
                    desc: `Jam ${r.jam_berangkat || '06:30 WIB'} • Klik untuk konfirmasi.`,
                    href: `/nebeng/${r.id}`,
                    time: waktu
                });
            } else if (st === 'finished') {
                list.push({
                    key: `finished-${r.id}`,
                    icon: '🏁',
                    tone: 'finished',
                    title: `Nebeng bersama ${partner} selesai`,
                    desc: 'Terima kasih sudah berbagi perjalanan aman.',
                    time: waktu
                });
            }
        });

        // Permintaan teman masuk (Friends)
        const myId = user.id || user.nisn || '';
        const fRows = (window.FriendsModule && FriendsModule.friendships) || [];
        fRows.forEach(f => {
            if (f.status === 'pending' && f.target_id === myId) {
                const reqUser = (students || []).find(s => s.id === f.requester_id);
                const reqName = reqUser ? reqUser.nama : f.requester_id;
                list.unshift({
                    key: `friend-req-${f.id}`,
                    icon: '👋',
                    tone: 'pending',
                    title: `${reqName} ingin berteman`,
                    desc: 'Terima untuk membuka ikon pertemanan bersama.',
                    friendId: f.id,
                    time: this._formatTime(f.updated_at || f.created_at)
                });
            }
        });

        // Deteksi otomatis jarak GPS <= 300m untuk nebeng yang sedang approved
        const active = window.RidesModule && RidesModule.activeNebeng;
        if (active && (active.status || '').toLowerCase() === 'approved' && userCoords) {
            const isPeminta = (active.peminta_nama || '').toLowerCase() === myNama;
            const partnerNama = isPeminta ? active.pemberi_nama : active.peminta_nama;
            const partnerObj = (students || []).find(s => (s.nama || '').toLowerCase() === (partnerNama || '').toLowerCase());
            if (partnerObj && partnerObj.lat && partnerObj.lng) {
                const distKm = NavigationModule.getDistanceKm(userCoords[0], userCoords[1], partnerObj.lat, partnerObj.lng);
                if (distKm <= 0.3) {
                    const meters = Math.max(10, Math.round(distKm * 1000));
                    list.unshift({
                        key: `gps-near-${active.id}`,
                        icon: '🛵',
                        tone: 'nearby',
                        title: `${partnerNama} berada di dekatmu (~${meters} m)`,
                        desc: 'Posisi GPS teman terdeteksi sangat dekat denganmu.',
                        time: 'Sekarang'
                    });
                }
            }
        }

        return list;
    },

    async sync() {
        if (!window.App || !App.currentUser || !ApiService.isOnline) return;
        const res = await ApiService.getNebengNotifications(App.currentUser.noWa || '', App.currentUser.nama || '');
        if (!res || !res.success) return;

        const prevKeys = new Set(this.items.map(i => i.key));
        this.items = this.buildItems(res.data || []);

        const readSet = this._getReadSet();
        if (!this.isFirstLoad) {
            const newest = this.items.find(i => !prevKeys.has(i.key) && !readSet.has(i.key));
            if (newest && App.showToast) App.showToast(`${newest.icon} ${newest.title}`);
        }
        this.isFirstLoad = false;
        this.render();
    },

    render() {
        const badge = document.getElementById('notifBadge');
        const listEl = document.getElementById('notifList');
        if (!badge || !listEl) return;

        const readSet = this._getReadSet();
        const unread = this.items.filter(i => !readSet.has(i.key)).length;
        badge.textContent = unread > 9 ? '9+' : String(unread);
        badge.style.display = unread > 0 ? 'inline-flex' : 'none';

        if (this.items.length === 0) {
            listEl.innerHTML = `<div class="notif-empty">Belum ada notifikasi ajakan nebeng.</div>`;
            return;
        }

        const esc = v => (window.SecurityUtil ? SecurityUtil.escapeHtml(v) : String(v ?? ''));
        listEl.innerHTML = this.items.map(item => {
            const isUnread = !readSet.has(item.key);
            const tag = item.href ? 'a' : 'div';
            const safeHref = item.href && /^\/[a-zA-Z0-9/_-]*$/.test(item.href) ? esc(item.href) : '';
            const hrefAttr = safeHref ? `href="${safeHref}"` : '';
            const safeKey = esc(item.key);
            const safeFid = parseInt(item.friendId, 10) || 0;
            const actions = safeFid ? `<div class="notif-friend-actions" onclick="event.stopPropagation()">
                <button type="button" class="btn btn-teal notif-mini-btn" onclick="FriendsModule.respond(${safeFid}, 'accepted')">Terima</button>
                <button type="button" class="btn btn-secondary notif-mini-btn" onclick="FriendsModule.respond(${safeFid}, 'rejected')">Tolak</button>
            </div>` : '';
            return `<${tag} ${hrefAttr} class="notif-item tone-${esc(item.tone)} ${isUnread ? 'unread' : ''}" onclick="NotificationsModule.markOneRead('${safeKey}')">
                <span class="notif-item-icon">${esc(item.icon)}</span>
                <div class="notif-item-body">
                    <div class="notif-item-title">${esc(item.title)}</div>
                    <div class="notif-item-desc">${esc(item.desc)}</div>
                    ${actions}
                    ${item.time ? `<div class="notif-item-time">${esc(item.time)}</div>` : ''}
                </div>
            </${tag}>`;
        }).join('');
    },

    togglePanel(forceState) {
        const overlay = document.getElementById('notifOverlay');
        const btn = document.getElementById('notifBtn');
        if (!overlay || !btn) return;
        this.isOpen = typeof forceState === 'boolean' ? forceState : !this.isOpen;
        overlay.classList.toggle('open', this.isOpen);
        btn.setAttribute('aria-expanded', String(this.isOpen));
        if (this.isOpen) this.render();
    },

    markOneRead(key) {
        const readSet = this._getReadSet();
        readSet.add(key);
        this._saveReadSet(readSet);
        this.render();
    },

    markAllRead() {
        const readSet = this._getReadSet();
        this.items.forEach(i => readSet.add(i.key));
        this._saveReadSet(readSet);
        this.render();
    }
};

if (typeof window !== 'undefined') {
    window.NotificationsModule = NotificationsModule;
}
