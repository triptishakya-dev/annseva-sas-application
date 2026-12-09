import type { Server as HttpServer } from 'node:http';
import {
  AVAILABILITY_SOCKET_EVENTS,
  type VisitorReportRecord,
} from '@annaconnect/shared';
import { Server } from 'socket.io';
import { z } from 'zod';

const uuidSchema = z.string().uuid();

export type AvailabilityBroadcastPayload = {
  eventId: string;
  availability: 'AVAILABLE' | 'LIMITED' | 'FINISHED' | 'COMPLETED';
  remainingServings: number;
  availabilityUpdatedAt: string;
};

export type VisitorReportBroadcastPayload = {
  eventId: string;
  report: VisitorReportRecord;
};

export interface RealtimeHub {
  emitAvailabilityUpdated(payload: AvailabilityBroadcastPayload): void;
  emitVisitorReportAdded(payload: VisitorReportBroadcastPayload): void;
  close(): Promise<void>;
}

/** No-op realtime hub used in unit/Supertest harnesses without a live socket server. */
export function createNoopRealtimeHub(): RealtimeHub {
  return {
    emitAvailabilityUpdated() {},
    emitVisitorReportAdded() {},
    async close() {},
  };
}

/** Attach Socket.IO server to the API HTTP listener for live event availability rooms. */
export function createSocketIoRealtimeHub(
  httpServer: HttpServer,
  options: { origin: string },
): RealtimeHub {
  const io = new Server(httpServer, {
    cors: {
      origin: options.origin,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on(AVAILABILITY_SOCKET_EVENTS.joinDiscover, () => {
      void socket.join('discover');
    });
    socket.on(AVAILABILITY_SOCKET_EVENTS.leaveDiscover, () => {
      void socket.leave('discover');
    });
    socket.on(AVAILABILITY_SOCKET_EVENTS.joinEvent, (rawEventId: unknown) => {
      const parsed = uuidSchema.safeParse(rawEventId);
      if (parsed.success) {
        void socket.join(`event:${parsed.data}`);
      }
    });
    socket.on(AVAILABILITY_SOCKET_EVENTS.leaveEvent, (rawEventId: unknown) => {
      const parsed = uuidSchema.safeParse(rawEventId);
      if (parsed.success) {
        void socket.leave(`event:${parsed.data}`);
      }
    });
  });

  return {
    emitAvailabilityUpdated(payload) {
      io.to('discover')
        .to(`event:${payload.eventId}`)
        .emit(AVAILABILITY_SOCKET_EVENTS.availabilityUpdated, payload);
    },
    emitVisitorReportAdded(payload) {
      io.to(`event:${payload.eventId}`).emit(
        AVAILABILITY_SOCKET_EVENTS.visitorReportAdded,
        payload,
      );
    },
    async close() {
      await io.close();
    },
  };
}
