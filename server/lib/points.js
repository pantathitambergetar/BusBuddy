/**
 * BUSBUDDY - KALKULATOR POIN & WEEKDAY STREAK (server/lib/points.js)
 * Tidak nebeng di Sabtu/Minggu tidak memutus streak.
 * Tidak nebeng di Senin-Jumat mengembalikan bonus ke poin dasar (streak = 1).
 */
const BASE_POINTS = 10;

function toJakartaDateStr(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(date);
}

function calculateStreakReward(currentStreak = 0, lastDateStr = null, todayDateStr = toJakartaDateStr()) {
    const prevStreak = parseInt(currentStreak, 10) || 0;
    const lastStr = lastDateStr ? String(lastDateStr).slice(0, 10) : null;

    if (!lastStr) {
        return { newStreak: 1, earned: BASE_POINTS };
    }
    if (lastStr === todayDateStr) {
        const activeStreak = Math.max(1, prevStreak);
        return { newStreak: activeStreak, earned: BASE_POINTS * activeStreak };
    }

    const start = new Date(`${lastStr}T00:00:00Z`);
    const end = new Date(`${todayDateStr}T00:00:00Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
        return { newStreak: 1, earned: BASE_POINTS };
    }

    let missedWeekday = false;
    const cursor = new Date(start.getTime() + 86400000);
    while (cursor < end) {
        const day = cursor.getUTCDay(); // 0=Minggu, 6=Sabtu
        if (day !== 0 && day !== 6) {
            missedWeekday = true;
            break;
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const newStreak = missedWeekday ? 1 : prevStreak + 1;
    return { newStreak, earned: BASE_POINTS * newStreak };
}

module.exports = { BASE_POINTS, toJakartaDateStr, calculateStreakReward };
