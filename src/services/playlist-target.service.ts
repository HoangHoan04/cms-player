import { rootApiService } from "./api.service";
import { API_ENDPOINTS } from "./endpoint";

export type MovePlaylistAction = "up" | "down" | "top" | "bottom";

export const playlistTargetService = {
  movePlaylistTarget(targetId: string, action: MovePlaylistAction) {
    return rootApiService.post(
      API_ENDPOINTS.DEVICE.PLAYLIST_TARGET.MOVE(targetId),
      { action },
    );
  },

  deletePlaylistTarget(targetId: string) {
    return rootApiService.delete(
      API_ENDPOINTS.DEVICE.PLAYLIST_TARGET.DELETE(targetId),
    );
  },
};
