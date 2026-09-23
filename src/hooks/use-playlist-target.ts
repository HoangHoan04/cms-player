import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  playlistTargetService,
  type MovePlaylistAction,
} from "../services";

export function useMovePlaylistTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      targetId,
      action,
    }: {
      targetId: string;
      action: MovePlaylistAction;
    }) => playlistTargetService.movePlaylistTarget(targetId, action),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["playlist-target"],
      });
    },
  });
}

export function useDeletePlaylistTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (targetId: string) =>
      playlistTargetService.deletePlaylistTarget(targetId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["playlist-target"],
      });
    },
  });
}
