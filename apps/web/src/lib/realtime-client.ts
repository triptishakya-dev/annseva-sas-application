'use client';

import { useEffect, useRef, useState } from 'react';
import { AVAILABILITY_SOCKET_EVENTS } from '@annaconnect/shared';
import { io, type Socket } from 'socket.io-client';

function resolveSocketUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:4200`;
  }
  return 'http://localhost:4200';
}

function useSocketSubscription(
  joinEvent: string,
  leaveEvent: string,
  roomArg: string | undefined,
  events: readonly string[],
  onMessage: () => void,
): boolean {
  const [connected, setConnected] = useState(false);
  const callbackRef = useRef(onMessage);

  useEffect(() => {
    callbackRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    let socket: Socket | null = null;
    try {
      socket = io(resolveSocketUrl(), {
        withCredentials: true,
        transports: ['websocket', 'polling'],
      });
      socket.on('connect', () => {
        setConnected(true);
        if (roomArg !== undefined) {
          socket?.emit(joinEvent, roomArg);
        } else {
          socket?.emit(joinEvent);
        }
      });
      socket.on('disconnect', () => setConnected(false));
      socket.on('connect_error', () => setConnected(false));
      for (const evt of events) {
        socket.on(evt, () => callbackRef.current());
      }
    } catch {
      return undefined;
    }

    return () => {
      if (socket) {
        if (roomArg !== undefined) {
          socket.emit(leaveEvent, roomArg);
        } else {
          socket.emit(leaveEvent);
        }
        socket.disconnect();
      }
    };
  }, [joinEvent, leaveEvent, roomArg, events]);

  return connected;
}

const DISCOVER_EVENTS = [AVAILABILITY_SOCKET_EVENTS.availabilityUpdated] as const;
const EVENT_ROOM_EVENTS = [
  AVAILABILITY_SOCKET_EVENTS.availabilityUpdated,
  AVAILABILITY_SOCKET_EVENTS.visitorReportAdded,
] as const;

export function useDiscoverRealtime(onAvailabilityChange: () => void): boolean {
  return useSocketSubscription(
    AVAILABILITY_SOCKET_EVENTS.joinDiscover,
    AVAILABILITY_SOCKET_EVENTS.leaveDiscover,
    undefined,
    DISCOVER_EVENTS,
    onAvailabilityChange,
  );
}

export function useEventRealtime(
  eventId: string,
  onEventUpdated: () => void,
): boolean {
  return useSocketSubscription(
    AVAILABILITY_SOCKET_EVENTS.joinEvent,
    AVAILABILITY_SOCKET_EVENTS.leaveEvent,
    eventId,
    EVENT_ROOM_EVENTS,
    onEventUpdated,
  );
}
