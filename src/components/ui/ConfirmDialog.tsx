import { useEffect } from "react";

/** Hỏi lại trước một việc khó hoàn tác. Nút giữ nguyên được chọn sẵn. */
export function ConfirmDialog({
  title,
  text,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmText: string;
  cancelText: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div className="dialog-back">
      <div role="alertdialog" aria-modal aria-label={title} className="dialog">
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="btn-row btn-row-end">
          <button type="button" autoFocus className="btn" onClick={onCancel}>
            {cancelText}
          </button>
          <button
            type="button"
            className="btn btn-solid-danger"
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
