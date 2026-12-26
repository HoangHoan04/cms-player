import {
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  ChevronUp,
  Code,
  Film,
  Image,
  Music,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import {
  useDeletePlaylistTarget,
  useMovePlaylistTarget,
} from "../../hooks/use-playlist-target";
import type { MovePlaylistAction } from "../../services";
import type {
  Media,
  ResolvedContent,
  ResolvedPlaylistItem,
} from "../../types/domain";
import { EFileType } from "../../types/enums";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { ActionNote } from "./ActionNote";
import { useAction } from "./useAction";

const MOVES: { action: MovePlaylistAction; label: string; icon: LucideIcon }[] =
  [
    { action: "top", label: "Lên đầu", icon: ChevronsUp },
    { action: "up", label: "Lên một bậc", icon: ChevronUp },
    { action: "down", label: "Xuống một bậc", icon: ChevronDown },
    { action: "bottom", label: "Xuống cuối", icon: ChevronsDown },
  ];

const FILE_ICONS: Partial<Record<string, LucideIcon>> = {
  [EFileType.VIDEO]: Film,
  [EFileType.STREAM]: Film,
  [EFileType.AUDIO]: Music,
  [EFileType.HTML5]: Code,
};

const FOLLOWS_MEDIA: string[] = [
  EFileType.VIDEO,
  EFileType.STREAM,
  EFileType.AUDIO,
];

const shortDay = (date: string) => {
  const d = new Date(date);
  return [d.getDate(), d.getMonth() + 1]
    .map((n) => String(n).padStart(2, "0"))
    .join("/");
};

const mediaName = (media: Media) => {
  if (media.fileName) return media.fileName;
  const last = media.fileUrl?.split(/[?#]/)[0].split("/").pop();
  try {
    return last ? decodeURIComponent(last) : "Tệp chưa có tên";
  } catch {
    return last || "Tệp chưa có tên";
  }
};

type QueueItem = NonNullable<ResolvedContent["queue"]>[number];

export function QueueTab({
  content,
  onRefresh,
}: {
  content: ResolvedContent | null;
  onRefresh?: () => Promise<void>;
}) {
  const { mutateAsync: move } = useMovePlaylistTarget();
  const { mutateAsync: remove } = useDeletePlaylistTarget();
  const { busy, result, run } = useAction();
  const [removing, setRemoving] = useState<QueueItem | null>(null);

  const queue = content?.queue ?? [];
  const { playlist, emergency } = content ?? {};
  const byZone = new Map<string, ResolvedPlaylistItem[]>();
  playlist?.items.forEach((item) =>
    byZone.set(item.zoneId, [...(byZone.get(item.zoneId) ?? []), item]),
  );
  const zoneName = (id: string) =>
    content?.layout?.zonesJson?.find((z) => z.id === id)?.label || `Vùng ${id}`;

  return (
    <div className="settings-body">
      {emergency && (
        <p className="note tone-bad section-title">
          Đang phát thông báo khẩn cấp, lịch thường tạm dừng.
        </p>
      )}
      {!queue.length && !playlist && (
        <p className="lead">
          {content
            ? "Chưa có lịch phát nào áp dụng cho màn hình này."
            : "Đang nhận lịch phát từ máy chủ."}
        </p>
      )}

      {queue.length > 0 && (
        <>
          <h2 className="section-title">Thứ tự ưu tiên</h2>
          <div className="queue">
            {queue.map((q, i) => (
              <div
                key={q.id}
                className={q.isActive ? "queue-item active" : "queue-item"}
              >
                <span className="queue-rank">{i + 1}</span>
                <div className="row-text">
                  <p>
                    {q.playlistName}
                    <span className={q.isActive ? "tag tag-ok" : "tag"}>
                      {q.isActive ? "Đang phát" : "Chờ phát"}
                    </span>
                  </p>
                  <small>
                    {q.timeSlotName}, {shortDay(q.startDate)} đến{" "}
                    {shortDay(q.endDate)}
                  </small>
                </div>
                <div className="queue-actions">
                  {MOVES.map(({ action, label, icon: Icon }) => {
                    const upward = action === "top" || action === "up";
                    const atEdge = upward ? i === 0 : i === queue.length - 1;
                    return (
                      <button
                        key={action}
                        type="button"
                        aria-label={`${label}: ${q.playlistName}`}
                        disabled={busy || atEdge}
                        className="btn btn-square"
                        onClick={() =>
                          void run(
                            async () => {
                              await move({ targetId: q.id, action });
                              await onRefresh?.();
                            },
                            "Đã đổi thứ tự phát",
                            "Không đổi được thứ tự",
                          )
                        }
                      >
                        <Icon className="icon" />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label={`Xoá lịch phát: ${q.playlistName}`}
                    disabled={busy}
                    className="btn btn-square btn-danger"
                    onClick={() => setRemoving(q)}
                  >
                    <Trash2 className="icon" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {playlist && (
        <>
          <h2 className="section-title">
            Đang phát: {playlist.name || "Danh sách chưa có tên"}
          </h2>
          <div className="zone-lists">
            {[...byZone].map(([zoneId, items]) => (
              <section key={zoneId} className="zone-list">
                <h3>{zoneName(zoneId)}</h3>
                <ul>
                  {items.map((item) => (
                    <li key={item.id}>
                      <Thumb media={item.media} />
                      <span>{mediaName(item.media)}</span>
                      <span>
                        {FOLLOWS_MEDIA.includes(item.media.fileType)
                          ? "Theo tệp"
                          : `${item.displayDuration} giây`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      <div className="settings-foot">
        <ActionNote result={result} />
      </div>

      {removing && (
        <ConfirmDialog
          title={`Xoá lịch phát ${removing.playlistName}?`}
          text="Lịch này bị xoá khỏi hệ thống. Nếu lịch đặt cho nhiều màn hình thì các màn hình khác cũng ngừng phát theo."
          confirmText="Xoá lịch phát"
          cancelText="Giữ lại"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const { id } = removing;
            setRemoving(null);
            void run(
              async () => {
                await remove(id);
                await onRefresh?.();
              },
              "Đã xoá lịch phát",
              "Không xoá được lịch phát",
            );
          }}
        />
      )}
    </div>
  );
}

function Thumb({ media }: { media: Media }) {
  if (media.fileType === EFileType.IMAGE)
    return <img src={media.fileUrl} alt="" className="zone-thumb" />;
  const Icon = FILE_ICONS[media.fileType] ?? Image;
  return (
    <span className="zone-thumb">
      <Icon className="icon" />
    </span>
  );
}
