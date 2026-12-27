'use strict';

module.exports = function createStudentModeStats({db, auth, consumeBudget}) {
  async function completedIds(userId, prefix, idField, filters, requireAllRooms=false) {
    const owner = 'data->>userId=eq.' + encodeURIComponent(userId);
    const select = 'id,activityId:data->>' + idField + (requireAllRooms ? ',index:data->index,count:data->count' : '');
    const pageSize = 250;
    const completed = new Set();
    let cursor = prefix;

    while (true) {
      const query = 'id=like.' + prefix + '*&id=gt.' + encodeURIComponent(cursor) +
        '&' + owner + filters + '&select=' + select + '&order=id.asc&limit=' + pageSize;
      const rows = await db('wh_workspace', query);
      for (const row of rows) {
        if (row.activityId && (!requireAllRooms || (row.count>0 && row.index>=row.count))) completed.add(row.activityId);
      }
      if (rows.length < pageSize) return completed;
      cursor = rows[rows.length - 1].id;
    }
  }

  return async function studentModeStats(event) {
    const user = await auth.requireUser(event, ['student']);
    await consumeBudget('student-mode-stats:' + user.sub, 15, 60);
    const complete = '&data->>completed=eq.true&data->>removedAt=is.null';
    const reading = '&data->>removedAt=is.null&data->>submittedAt=gt.0';
    const [scanSolo, scanLive, studio, escape, decision, decoder] = await Promise.all([
      completedIds(user.sub, 'scan-progress-', 'levelId', complete),
      completedIds(user.sub, 'scan-player-', 'levelId', complete),
      completedIds(user.sub, 'reading-attempt-', 'testId', reading + '&data->>mode=eq.studio'),
      // Escape Room records all rooms unlocked when the finish reason is completed.
      completedIds(user.sub, 'reading-attempt-', 'testId', reading + '&data->>mode=eq.escape', true),
      completedIds(user.sub, 'decision-attempt-', 'gameId', complete),
      completedIds(user.sub, 'decoder-attempt-', 'resourceId', complete)
    ]);
    return {modes:{
      scanning:new Set([...scanSolo,...scanLive]).size,
      studio:studio.size, escape:escape.size, decision:decision.size, decoder:decoder.size
    }};
  };
};
