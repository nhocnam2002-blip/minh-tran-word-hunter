'use strict';

const minuteMs = 60_000;
const dayMs = 86_400_000;
const vietnamOffset = 7 * 60 * minuteMs;

function calendarDay(time) {
  return new Date(time + vietnamOffset).toISOString().slice(0, 10);
}

module.exports = function createOnlineTime({db, auth, fail, accountKey, consumeBudget, now = Date.now}) {
  async function heartbeat(event) {
    const user = await auth.requireUser(event, ['student', 'teacher', 'admin']);
    if (!user.sub) fail('A signed-in account is required.', 401);

    const time = now();
    const minute = Math.floor(((time + vietnamOffset) % dayMs) / minuteMs);
    const id = 'online-time-' + calendarDay(time) + '-' + accountKey(user.sub);
    const query = 'id=eq.' + id;

    // Conflict-safe updates also deduplicate overlapping tabs and devices.
    for (let retry = 0; retry < 4; retry++) {
      const [row] = await db('wh_workspace', query + '&select=data');
      const minutes = row?.data?.minutes || [];
      if (minutes.includes(minute)) return {recorded: true};
      const data = {minutes: [...minutes, minute], count: minutes.length + 1};
      if (!row) {
        if ((await db('wh_workspace', '', 'POST', {id, data}, true)).length) return {recorded: true};
      } else {
        const match = query + '&data->>count=eq.' + row.data.count;
        if ((await db('wh_workspace', match, 'PATCH', {data})).length) return {recorded: true};
      }
    }
    fail('Please try recording the next minute.', 409);
  }

  async function summary(event) {
    const admin = await auth.requireUser(event, ['admin']);
    await consumeBudget('online-time-summary:' + admin.sub, 15, 60);
    const today = now();
    const days = Array.from({length:7}, (_, offset) => ({
      date:calendarDay(today - offset * dayMs), users:0, totalMinutes:0, averageMinutes:null
    }));
    const byDate = new Map(days.map(day => [day.date, day]));
    const minutesByAccount = Object.create(null);
    let totalMinutes = 0;
    let firstDate = null;
    let cursor = 'online-time-';
    const pageSize = 1000;
    // One row per account and Vietnam calendar day, including historical usage
    // from accounts that have since been removed.
    for (;;) {
      const rows = await db('wh_workspace', 'id=like.online-time-*&id=gt.' +
        encodeURIComponent(cursor) + '&select=id,count:data->count&order=id.asc&limit=' + pageSize);
      for (const row of rows) {
        const count = Number(row.count);
        const match = /^online-time-(\d{4}-\d{2}-\d{2})-(.+)$/.exec(row.id);
        if (!match || !Number.isInteger(count) || count < 1 || count > 1440) continue;
        const [, date, key] = match;
        if (date > days[0].date) continue;
        if (!firstDate || date < firstDate) firstDate = date;
        totalMinutes += count;
        minutesByAccount[key] = (minutesByAccount[key] || 0) + count;
        const day = byDate.get(date);
        if (day) {
          day.users++;
          day.totalMinutes += count;
        }
      }
      if (rows.length < pageSize) break;
      cursor = rows[rows.length - 1].id;
    }
    for (const day of days) {
      if (day.users) day.averageMinutes = Math.round(day.totalMinutes / day.users * 10) / 10;
    }
    const weekMinutes = days.reduce((sum, day) => sum + day.totalMinutes, 0);
    return {days, totalMinutes, weekMinutes, firstDate, minutesByAccount};
  }

  return {heartbeat, summary};
};
