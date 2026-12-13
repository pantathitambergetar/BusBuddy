/**
 * ==============================================================================
 * BUSBUDDY SMAN 5 SURABAYA - PENGATUR UTAMA APLIKASI (js/main/app.js)
 * ==============================================================================
 */

const App = {
    currentUser: null,
    activeTab: 'tabTeman',
    filterPeran: 'all',
    filterJarakKm: null,
    studentsData: [],
    teachersData: [],
    requestsData: [],
    sosAlerts: [],

    // 1. Inisialisasi Aplikasi Saat Halaman Dibuka
    async init() {
        // Muat data dari penyimpanan lokal
        this.currentUser = StorageManager.loadSession();
        this.studentsData = StorageManager.loadCollection(StorageManager.KEYS.STUDENTS);
        this.teachersData = StorageManager.loadCollection(StorageManager.KEYS.TEACHERS);
        this.requestsData = StorageManager.loadCollection(StorageManager.KEYS.REQUESTS);
        this.sosAlerts = StorageManager.loadCollection(StorageManager.KEYS.SOS);

        this.setupEventListeners();
        this.setupMobileSheet();
        AuthModule.generateNewCaptcha();
        this.checkRememberMe();
        this.checkAuthStatus();

        // Inisialisasi Peta & Status GPS
        MapManager.init();
        if (this.currentUser) {
            const uLat = parseFloat(this.currentUser.lat) || SEKOLAH_DATA.lat;
            const uLng = parseFloat(this.currentUser.lng) || SEKOLAH_DATA.lng;
            NavigationModule.setUserLocation(uLat, uLng, `Lokasi Anda (${this.currentUser.nama})`);
            NavigationModule.startGPS();
        } else {
            NavigationModule.stopGPS();
        }

        // Sinkronisasi data dari PostgreSQL jika server online
        const online = await ApiService.checkServer();
        if (online) {
            if (this.currentUser && this.currentUser.peran === 'siswa') {
                const c = NavigationModule.userCoords;
                const hbId = this.currentUser.id || this.currentUser.nisn;
                await ApiService._fetch(`/students/${hbId}/heartbeat`, {
                    method: 'POST',
                    body: JSON.stringify(c ? { lat: c[0], lng: c[1] } : {})
                });
            }
            await ApiService.syncAll();
            await FriendsModule.sync();
            await RidesModule.syncActiveNebeng();
            await NotificationsModule.sync();
            console.log("📊 Data berhasil disinkronkan dari database.");
        }

        // Heartbeat sinyal aktif setiap 15 detik selama window aktif
        setInterval(async () => {
            if (this.currentUser && this.currentUser.peran === 'siswa' && ApiService.isOnline && !document.hidden) {
                const c = NavigationModule.userCoords;
                await ApiService.sendHeartbeat(c ? { lat: c[0], lng: c[1] } : {});
            }
        }, 15000);

        // Visibility Change: Sinkronisasi saat tab kembali aktif
        document.addEventListener('visibilitychange', async () => {
            if (!this.currentUser || this.currentUser.peran !== 'siswa' || !ApiService.isOnline) return;
            if (!document.hidden) {
                const c = NavigationModule.userCoords;
                await ApiService.sendHeartbeat(c ? { lat: c[0], lng: c[1] } : {});
                await ApiService.syncAll();
                this.renderAll();
            }
        });

        // Tangani saat tab/browser ditutup agar status menjadi offline
        window.addEventListener('beforeunload', () => {
            if (this.currentUser && this.currentUser.peran === 'siswa' && ApiService.isOnline) {
                const targetId = this.currentUser.id || this.currentUser.nisn;
                fetch(`${ApiService.BASE_URL}/students/${targetId}/status`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'offline' }), keepalive: true
                }).catch(() => {});
            }
        });

        // Polling sinkronisasi realtime posisi teman & status setiap 8 detik
        setInterval(async () => {
            if (ApiService.isOnline && this.currentUser && !document.hidden) {
                await ApiService.syncAll(false);
                await FriendsModule.sync();
                await RidesModule.syncActiveNebeng();
                await NotificationsModule.sync();
                this.renderFriendsList();
            }
        }, 8000);

        // Render seluruh tampilan
        this.renderAll();
        console.log("🚌 BusBuddy SMAN 5 Surabaya siap digunakan.");
    },

    // 2. Render Seluruh Komponen Layar
    renderAll() {
        this.renderFriendsList();
        if (RidesModule.renderAllUsersList) RidesModule.renderAllUsersList();
        this.renderTransportList();
        this.renderGuruDashboard();
        this.renderDeveloperTools();
        this.renderEmergencyContacts();
    },

    // 3. Status Login & Header Profil
    checkAuthStatus() {
        const gatekeeper = document.getElementById('authGatekeeper');
        if (!gatekeeper) return;

        if (!this.currentUser) {
            gatekeeper.style.display = 'flex';
        } else {
            gatekeeper.style.display = 'none';
            this.renderUserBadge();
            this.updateRoleVisibility();
        }
    },

    renderUserBadge() {
        const badge = document.getElementById('userRoleBadge');
        if (!badge || !this.currentUser) return;

        let roleLabel = 'Siswa SMAN 5';
        if (this.currentUser.peran === 'guru') roleLabel = 'Guru SMAN 5';
        else if (this.currentUser.peran === 'developer') roleLabel = 'Developer';

        const dotBg = ApiService.isOnline ? '#10b981' : '#94a3b8';
        badge.title = `${this.currentUser.nama} (${roleLabel})`;
        badge.innerHTML = `<span class="dot" style="background-color:${dotBg}"></span>`;
    },

    updateRoleVisibility() {
        if (!this.currentUser) return;
        const role = this.currentUser.peran;
        const btnGuru = document.getElementById('tabBtnGuru');
        const btnDev = document.getElementById('tabBtnDeveloper');
        if (btnGuru) btnGuru.style.display = (role === 'guru' || role === 'developer') ? 'flex' : 'none';
        if (btnDev) btnDev.style.display = (role === 'developer') ? 'flex' : 'none';
    },

    checkRememberMe() {
        const rememberedID = StorageManager.getRememberedID();
        const inputID = document.getElementById('loginIdentifier');
        const checkbox = document.getElementById('rememberMeCheckbox');
        if (rememberedID && inputID) {
            inputID.value = rememberedID;
            AuthModule.onLoginIdentifierChange(rememberedID);
            if (checkbox) checkbox.checked = true;
        }
    },

    // 4. Notifikasi Toast Mengambang
    showToast(message) {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = 'toast';
        const iconSpan = document.createElement('span');
        iconSpan.textContent = '💬';
        const msgSpan = document.createElement('span');
        msgSpan.textContent = String(message ?? '');
        toast.append(iconSpan, msgSpan);
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    },

    // 5. Event Listeners untuk Tab Sidebar & Filter
    setupEventListeners() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                const target = document.getElementById(btn.dataset.tab);
                if (target) target.classList.add('active');
                if (ApiService.isOnline) {
                    await ApiService.syncAll(btn.dataset.tab === 'tabGuru' || btn.dataset.tab === 'tabDeveloper');
                }
                if (btn.dataset.tab === 'tabLeaderboard' && window.FriendsModule) {
                    FriendsModule.loadLeaderboard();
                }
                this.renderAll();
            });
        });

        document.querySelectorAll('[data-filter-distance]').forEach(chip => {
            chip.addEventListener('click', () => {
                document.querySelectorAll('[data-filter-distance]').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const val = chip.dataset.filterDistance;
                this.filterJarakKm = val === 'all' ? null : parseFloat(val);
                this.renderFriendsList();
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeDevAddUserModal();
                this.closeSOSModal();
                FriendsModule.closeProfile();
                RidesModule.closeConfirmModal();
                NotificationsModule.togglePanel(false);
            }
        });

        // Easter egg: ketuk 2x ikon BusBuddy -> melaju ke kanan keluar layar lalu kembali
        document.querySelectorAll('.brand-logo-img, .auth-logo-img').forEach(logo => {
            let lastTap = 0;
            const triggerBus = () => {
                if (logo.classList.contains('bus-zooming')) return;
                logo.classList.add('bus-zooming');
                logo.addEventListener('animationend', () => logo.classList.remove('bus-zooming'), { once: true });
            };
            logo.addEventListener('dblclick', triggerBus);
            logo.addEventListener('touchend', (e) => {
                const now = Date.now();
                if (now - lastTap < 320) {
                    e.preventDefault();
                    triggerBus();
                    lastTap = 0;
                } else {
                    lastTap = now;
                }
            });
        });
    },

    onUserLocationFound(lat, lng) {
        this.renderFriendsList();
    },

    // 6. Delegator Metode (Kompatibilitas Penuh OnClick HTML)
    switchAuthTab(tab) { AuthModule.switchAuthTab(tab); },
    onRegRoleChange(role) { AuthModule.onRegRoleChange(role); },
    onLoginIdentifierChange(val) { AuthModule.onLoginIdentifierChange(val); },
    onRegIdentifierChange(val) { AuthModule.onRegIdentifierChange(val); },
    generateNewCaptcha() { AuthModule.generateNewCaptcha(); },
    handleUnifiedLogin(e) { AuthModule.handleLogin(e); },
    handleUnifiedRegistration(e) { AuthModule.handleRegistration(e); },
    logout() { AuthModule.logout(); },

    renderFriendsList() { RidesModule.renderFriendsList(); },
    renderUserRideStatus() { RidesModule.renderUserRideStatus(); },
    searchNearestRide() { RidesModule.searchNearestRide(); },
    requestRide(id) { RidesModule.requestRide(id); },
    offerRideTo(id) { RidesModule.offerRideTo(id); },
    finishNebeng(id) { RidesModule.finishNebeng(id); },

    renderDeveloperTools() { AdminModule.renderDeveloperTools(); },
    openDevAddUserModal() { AdminModule.openModal(); },
    closeDevAddUserModal() { AdminModule.closeModal(); },
    submitDevAddUser(e) { AdminModule.submitAddUser(e); },
    devDeleteUser(role, id, nama) { AdminModule.devDeleteUser(role, id, nama); },
    resetFactoryData() { AdminModule.resetFactoryData(); },

    renderGuruDashboard() { DashboardModule.renderGuruDashboard(); },
    renderTransportList() { DashboardModule.renderTransportList(); },

    triggerSOSModal() { EmergencyModule.triggerModal(); },
    closeSOSModal() { EmergencyModule.closeModal(); },
    sendSosWhatsApp(num) { EmergencyModule.sendWhatsApp(num); },
    copyLocationLink() { EmergencyModule.copyLink(); },
    renderEmergencyContacts() { EmergencyModule.renderContacts(); },

    // 7. Pengatur Tampilan Khusus Layar HP (Mobile View Switcher & Bottom Sheet)
    sheetState: 'half',

    setSheetState(state) {
        const wrap = document.querySelector('.main-wrapper');
        const sidebar = wrap && wrap.querySelector('.sidebar');
        const fabs = wrap && wrap.querySelector('.floating-controls');
        if (!wrap) return;
        this.sheetState = state;
        if (sidebar) { sidebar.style.transition = ''; sidebar.style.height = ''; sidebar.style.maxHeight = ''; }
        if (fabs) { fabs.style.transition = ''; fabs.style.bottom = ''; fabs.style.top = ''; fabs.style.transform = ''; fabs.style.opacity = ''; }
        wrap.classList.remove('sheet-collapsed', 'sheet-full');
        if (state === 'collapsed') wrap.classList.add('sheet-collapsed');
        else if (state === 'full') wrap.classList.add('sheet-full');
        if (window.RidesModule) {
            RidesModule.isMobileExpanded = (state === 'full');
            RidesModule.renderFriendsList();
        }
        if (window.MapView && MapView.map) setTimeout(() => MapView.map.invalidateSize(), 360);
    },

    setupMobileSheet() {
        const handle = document.querySelector('.mobile-sheet-handle');
        const wrap = document.querySelector('.main-wrapper');
        const sidebar = wrap && wrap.querySelector('.sidebar');
        const fabs = wrap && wrap.querySelector('.floating-controls');
        if (!handle || !wrap || !sidebar) return;

        let startY = 0;
        let startH = 0;
        let lastDy = 0;
        let skipClick = false;

        handle.addEventListener('touchstart', (e) => {
            startY = e.touches[0].clientY;
            startH = sidebar.getBoundingClientRect().height;
            lastDy = 0;
            sidebar.style.transition = 'none';
            if (fabs) fabs.style.transition = 'none';
        }, { passive: true });

        handle.addEventListener('touchmove', (e) => {
            lastDy = e.touches[0].clientY - startY;
            const wrapH = wrap.clientHeight || 1;
            const maxH = wrapH * 0.95;
            const nextH = Math.max(36, Math.min(maxH, startH - lastDy));
            sidebar.style.height = `${nextH}px`;
            sidebar.style.maxHeight = `${nextH}px`;

            if (fabs) {
                const maxBottom = Math.max(48, wrapH - fabs.offsetHeight - 10);
                fabs.style.bottom = `${Math.min(maxBottom, nextH + 12)}px`;
                const slideRatio = Math.max(0, Math.min(1, (nextH - wrapH * 0.55) / (wrapH * 0.3)));
                fabs.style.transform = `translateX(${slideRatio * 84}px)`;
                fabs.style.opacity = String(1 - slideRatio);
            }

            if (window.RidesModule) {
                const wantExpanded = nextH > wrapH * 0.56;
                if (RidesModule.isMobileExpanded !== wantExpanded) {
                    RidesModule.isMobileExpanded = wantExpanded;
                    RidesModule.renderFriendsList();
                }
            }
        }, { passive: true });

        handle.addEventListener('touchend', () => {
            if (Math.abs(lastDy) >= 30) {
                skipClick = true;
                if (lastDy < -30) {
                    this.setSheetState(this.sheetState === 'collapsed' ? 'half' : 'full');
                } else {
                    this.setSheetState(this.sheetState === 'full' ? 'half' : 'collapsed');
                }
            } else {
                this.setSheetState(this.sheetState);
            }
        });

        handle.addEventListener('click', () => {
            if (skipClick) { skipClick = false; return; }
            const next = this.sheetState === 'half' ? 'full' : (this.sheetState === 'full' ? 'collapsed' : 'half');
            this.setSheetState(next);
        });
    },

    setMobileView(mode) {
        const wrap = document.querySelector('.main-wrapper');
        if (!wrap) return;
        wrap.classList.remove('view-split', 'view-list-only', 'view-map-only', 'sheet-collapsed', 'sheet-full');
        this.sheetState = 'half';
        document.querySelectorAll('.mobile-view-btn').forEach(b => b.classList.remove('active'));
        if (mode === 'list') {
            wrap.classList.add('view-list-only');
            const b = document.getElementById('btnViewList');
            if (b) b.classList.add('active');
            if (window.RidesModule) { RidesModule.isMobileExpanded = true; RidesModule.renderFriendsList(); }
        } else if (mode === 'map') {
            wrap.classList.add('view-map-only');
            const b = document.getElementById('btnViewMap');
            if (b) b.classList.add('active');
        } else {
            wrap.classList.add('view-split');
            const b = document.getElementById('btnViewSplit');
            if (b) b.classList.add('active');
            if (window.RidesModule) { RidesModule.isMobileExpanded = false; RidesModule.renderFriendsList(); }
        }
        if (window.MapView && MapView.map) {
            setTimeout(() => MapView.map.invalidateSize(), 150);
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

if (typeof window !== 'undefined') {
    window.App = App;
}
