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
    const days = [];
    const pageSize = 500;
    for (let offset = 0; offset < 7; offset++) {
      const date = calendarDay(today - offset * dayMs);
      const prefix = 'online-time-' + date + '-';
      let cursor = prefix;
      let users = 0;
      let totalMinutes = 0;
      while (true) {
        const rows = await db('wh_workspace', 'id=like.' + prefix + '*&id=gt.' +
          encodeURIComponent(cursor) + '&select=id,count:data->count&order=id.asc&limit=' + pageSize);
        for (const row of rows) {
          const count = Number(row.count);
          if (count > 0 && count <= 1440) {
            users++;
            totalMinutes += count;
          }
        }
        if (rows.length < pageSize) break;
        cursor = rows[rows.length - 1].id;
      }
      days.push({date, users, averageMinutes: users ? Math.round(totalMinutes / users * 10) / 10 : null});
    }
    return {days};
  }

  return {heartbeat, summary};
};
