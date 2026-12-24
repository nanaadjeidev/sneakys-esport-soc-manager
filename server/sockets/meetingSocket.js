import logger from '../utils/logger.js';

export function setupMeetingSocket(io, pool, discordTrialBot = null) {
  const meetingsNsp = io.of('/meetings');

  // Relay voice-triggered attendance changes to any committee members viewing that meeting
  if (discordTrialBot?.voicePresence?.onMeetingAttendance) {
    discordTrialBot.voicePresence.onMeetingAttendance(({ meetingId, appUserId, attendance }) => {
      meetingsNsp.to(`meeting:${meetingId}`).emit('attendance-update', {
        userId: appUserId,
        attendance,
      });
    });
  }

  meetingsNsp.use((socket, next) => {
    const session = socket.request.session;
    if (!session?.userId) return next(new Error('Not authenticated'));
    next();
  });

  meetingsNsp.on('connection', (socket) => {
    const userId = socket.request.session.userId;
    let currentMeetingId = null;

    socket.on('join-meeting', async ({ meetingId, uniId }, callback) => {
      try {
        const r = await pool.query(
          `SELECT EXISTS (
             SELECT 1 FROM usercommitteerole ucr
             JOIN committeerole cr ON ucr.role_id = cr.role_id
             WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
           ) AS is_member`,
          [userId, uniId]
        );
        if (!r.rows[0].is_member) return callback?.({ error: 'Not a committee member' });

        if (currentMeetingId) socket.leave(`meeting:${currentMeetingId}`);
        currentMeetingId = meetingId;
        socket.join(`meeting:${meetingId}`);

        callback?.({ success: true });
      } catch (error) {
        logger.error('socket.meeting.join_failed', { event: 'socket.meeting.join_failed', error: error.message });
        callback?.({ error: 'Failed to join meeting room' });
      }
    });

    socket.on('disconnect', () => {
      if (currentMeetingId) socket.leave(`meeting:${currentMeetingId}`);
    });
  });
}
