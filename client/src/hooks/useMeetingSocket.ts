import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import type { MeetingInvitee } from '../services/committeeService';

type AttendanceUpdateHandler = (userId: number, attendance: MeetingInvitee['attendance']) => void;

export function useMeetingSocket(
  meetingId: number | null,
  uniId: number,
  onAttendanceUpdate: AttendanceUpdateHandler
) {
  // Keep handler ref stable so the effect doesn't re-run on every parent render
  const handlerRef = useRef<AttendanceUpdateHandler>(onAttendanceUpdate);
  handlerRef.current = onAttendanceUpdate;

  useEffect(() => {
    if (!meetingId) return;

    const socket: Socket = io('/meetings', { withCredentials: true });

    socket.emit('join-meeting', { meetingId, uniId });

    socket.on('attendance-update', ({ userId, attendance }: { userId: number; attendance: MeetingInvitee['attendance'] }) => {
      handlerRef.current(userId, attendance);
    });

    return () => {
      socket.disconnect();
    };
  }, [meetingId, uniId]);
}
