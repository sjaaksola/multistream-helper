import { TikTokLiveConnection } from 'tiktok-live-connector';

export function createTikTokReader(username) {
  const connection = new TikTokLiveConnection(username, {});
  // Reuse the room ID during a live session. Rediscover it when the room closes or a poll fails.
  let roomId;
  return async () => {
    try {
      if (!roomId) {
        if (!(await connection.fetchIsLive())) return { live: false, viewers: 0 };
        roomId = await connection.fetchRoomId();
      }
      const { data: room } = await connection.fetchRoomInfo(roomId);
      if (room?.status === 2) return { live: true, viewers: room.user_count };
      roomId = undefined;
      return room?.status === 4 ? { live: false, viewers: 0 } : { live: null, viewers: null };
    } catch (error) {
      roomId = undefined;
      throw error;
    }
  };
}
