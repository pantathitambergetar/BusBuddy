/**
 * ==============================================================================
 * BUSBUDDY SMAN 5 SURABAYA - API SERVICE JARINGAN & POSTGRESQL (js/services/api.js)
 * ==============================================================================
 */

const ApiService = {
    BASE_URL: (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file:')) 
        ? `${window.location.origin}/api` 
        : 'http://localhost:3000/api',
    isOnline: false,

    // Cek koneksi ke server backend
    async checkServer() {
        try {
            const res = await fetch(`${this.BASE_URL}/health`, {
                method: 'GET',
                signal: AbortSignal.timeout(3000)
            });
            const data = await res.json();
            this.isOnline = data.success === true;
        } catch {
            this.isOnline = false;
        }

        if (this.isOnline) {
            console.log('🟢 BusBuddy API Server terhubung — Mode Database PostgreSQL aktif');
        } else {
            console.warn('🟡 API Server offline — Mode Penyimpanan Mandiri (Lokal)');
        }
        return this.isOnline;
    },

    async _fetch(endpoint, options = {}) {
        const url = `${this.BASE_URL}${endpoint}`;
        const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
        if (typeof window !== 'undefined' && window.App && window.App.currentUser && window.App.currentUser.peran === 'developer') {
            headers['x-admin-role'] = 'developer';
        }
        try {
            const res = await fetch(url, {
                ...options,
                headers
            });
            return await res.json();
        } catch (err) {
            return { success: false, message: err.message };
        }
    },

    // 1. Data Siswa
    async getStudents() {
        if (!this.isOnline) return null;
        const res = await this._fetch('/students');
        if (res.success && res.data) {
            StorageManager.saveCollection(StorageManager.KEYS.STUDENTS, res.data);
            return res.data;
        }
        return null;
    },

    async saveStudent(student) {
        if (!this.isOnline) await this.checkServer();
        if (!this.isOnline) return { success: false, message: 'Server offline' };
        return await this._fetch('/students', {
            method: 'POST',
            body: JSON.stringify(student)
        });
    },

    async deleteStudent(id) {
        if (!this.isOnline) await this.checkServer();
        if (!this.isOnline) return false;
        const res = await this._fetch(`/students/${id}`, { method: 'DELETE' });
        return res && res.success;
    },

    async sendHeartbeat(data = {}) {
        const user = window.App && App.currentUser;
        if (!user || user.peran !== 'siswa' || !this.isOnline) return;
        const targetId = user.id || user.nisn;
        const payload = { ...data };
        if (!payload.lat && window.NavigationModule && NavigationModule.userCoords) {
            payload.lat = NavigationModule.userCoords[0];
            payload.lng = NavigationModule.userCoords[1];
        }
        return await this._fetch(`/students/${targetId}/heartbeat`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    },

    // 2. Data Guru
    async getTeachers() {
        if (!this.isOnline) return null;
        const res = await this._fetch('/teachers');
        if (res.success && res.data) {
            StorageManager.saveCollection(StorageManager.KEYS.TEACHERS, res.data);
            return res.data;
        }
        return null;
    },

    async saveTeacher(teacher) {
        if (!this.isOnline) await this.checkServer();
        if (!this.isOnline) return { success: false, message: 'Server offline' };
        return await this._fetch('/teachers', {
            method: 'POST',
            body: JSON.stringify(teacher)
        });
    },

    async deleteTeacher(id) {
        if (!this.isOnline) await this.checkServer();
        if (!this.isOnline) return false;
        const res = await this._fetch(`/teachers/${id}`, { method: 'DELETE' });
        return res && res.success;
    },

    // 3. Permintaan Tebengan
    async getRequests() {
        if (!this.isOnline) return null;
        const res = await this._fetch('/requests');
        if (res.success && res.data) {
            StorageManager.saveCollection(StorageManager.KEYS.REQUESTS, res.data);
            return res.data;
        }
        return null;
    },

    // 4. Autentikasi Langsung ke PostgreSQL
    async login(identifier, password) {
        if (!this.isOnline) return null;
        return await this._fetch('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ identifier, password })
        });
    },

    // 5. Sinkronisasi Data Realtime (skip teachers saat polling rutin & hapus /requests yang tak terpakai)
    async syncAll(includeTeachers = true) {
        if (!this.isOnline) await this.checkServer();
        if (!this.isOnline) return;
        const [students, teachers] = await Promise.all([
            this.getStudents(),
            includeTeachers ? this.getTeachers() : Promise.resolve(null)
        ]);
        if (window.App) {
            if (students !== null) {
                window.App.studentsData = students;
                StorageManager.saveCollection(StorageManager.KEYS.STUDENTS, students);
            }
            if (teachers !== null) {
                window.App.teachersData = teachers;
                StorageManager.saveCollection(StorageManager.KEYS.TEACHERS, teachers);
            }
        }
        return { students, teachers };
    },

    // 6. Fitur Nebeng via WhatsApp
    async createNebeng(data) {
        return await this._fetch('/nebeng', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateNebengStatus(id, status) {
        return await this._fetch(`/nebeng/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    },
    async getActiveNebeng(wa, nama) {
        const q = wa ? `wa=${encodeURIComponent(wa)}` : `nama=${encodeURIComponent(nama || '')}`;
        return await this._fetch(`/nebeng/active?${q}`);
    },
    async getNebengNotifications(wa, nama) {
        const params = [];
        if (wa) params.push(`wa=${encodeURIComponent(wa)}`);
        if (nama) params.push(`nama=${encodeURIComponent(nama)}`);
        return await this._fetch(`/nebeng/notifications?${params.join('&')}`);
    },
    async sendNearbyPing(id) {
        return await this._fetch(`/nebeng/${id}/nearby`, { method: 'POST' });
    },

    // 7. Fitur Pertemanan, Bio & Ikon Custom
    async getFriends(userId) {
        return await this._fetch(`/friends?userId=${encodeURIComponent(userId)}`);
    },
    async requestFriend(requesterId, targetId) {
        return await this._fetch('/friends/request', { method: 'POST', body: JSON.stringify({ requester_id: requesterId, target_id: targetId }) });
    },
    async respondFriend(friendshipId, userId, status) {
        return await this._fetch(`/friends/${friendshipId}/respond`, { method: 'PUT', body: JSON.stringify({ user_id: userId, status }) });
    },
    async updateFriendIcon(friendshipId, userId, icon) {
        return await this._fetch(`/friends/${friendshipId}/icon`, { method: 'PUT', body: JSON.stringify({ user_id: userId, icon }) });
    },
    async updateBio(userId, bio) {
        return await this._fetch('/friends/bio', { method: 'PUT', body: JSON.stringify({ user_id: userId, bio }) });
    },
    async getLeaderboard() {
        return await this._fetch('/friends/leaderboard');
    },
    async awardPoints(studentId, kategori, jumlah) {
        return await this._fetch('/friends/award-points', {
            method: 'POST',
            body: JSON.stringify({ student_id: studentId, kategori, jumlah })
        });
    }
};

if (typeof window !== 'undefined') {
    window.ApiService = ApiService;
}
