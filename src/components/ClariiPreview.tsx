import { useEffect, useRef, useState } from "react";

const PREVIEW_PATH = "/clarii-preview/index.html";

/**
 * 손 3D와 사진 네 방향을 보는 대화상자. 3D 파일이 약 4MB라서 열 때만 불러온다.
 * 이미 열린 상태에서 음이 바뀌면 같은 iframe에 메시지를 보내 운지만 바꾼다.
 */
export function ClariiPreview({ fingeringId }: { fingeringId: string }) {
  const [open, setOpen] = useState(false);
  const [initialId, setInitialId] = useState(fingeringId);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const sendFingering = () => {
    frameRef.current?.contentWindow?.postMessage({ f: fingeringId }, window.location.origin);
  };

  useEffect(() => {
    if (open) sendFingering();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingeringId, open]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const show = () => {
    setInitialId(fingeringId);
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="shrink-0 rounded-full border border-bodyline bg-white px-3 py-1 text-[12px] font-bold text-sub"
      >
        3D·사진 보기
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="손 3D와 사진 미리보기"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="flex w-full max-w-[720px] flex-col rounded-t-card bg-white p-2 shadow-sm sm:rounded-card">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-[13px] font-bold">손 3D와 사진</span>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-[12px] font-bold text-sub">
                닫기
              </button>
            </div>
            <iframe
              ref={frameRef}
              title="클라리 미니 손 3D와 사진 미리보기"
              src={`${PREVIEW_PATH}?f=${encodeURIComponent(initialId)}`}
              onLoad={sendFingering}
              className="h-[min(78vh,640px)] w-full rounded-card border-0"
            />
          </div>
        </div>
      )}
    </>
  );
}
