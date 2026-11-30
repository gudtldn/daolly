import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { databaseApi } from "@/bindings";
import type { DataCounts } from "@/types";
import { ErrorNotice } from "@/components/ErrorDetails";

/** 이 문구를 그대로 입력해야 삭제 버튼이 켜집니다. (서버도 같은 문구를 확인함) */
export const CLEAR_ALL_CONFIRM = "전체 삭제";

interface Props {
  open: boolean;
  onClose: () => void;
  /** 확인 문구를 넘겨 실제 삭제를 요청합니다. */
  onConfirm: (confirm: string) => Promise<void>;
}

/**
 * 전체 데이터 삭제 확인 창.
 * 거의 쓰지 않지만 되돌리기 어려운 작업이라, 지울 양을 숫자로 보여 주고
 * '전체 삭제'를 직접 입력해야만 실행합니다. Enter로는 실행되지 않습니다.
 */
export function ClearAllDataDialog({ open, onClose, onConfirm }: Props) {
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const [text, setText] = useState("");
  // 한글 조합 중에는 글자가 완성되지 않았으므로 비교하지 않음
  const [composing, setComposing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText("");
    setError(null);
    setPending(false);
    setCounts(null);
    databaseApi.getDataCounts().then(setCounts).catch(setError);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, pending, onClose]);

  if (!open) return null;

  const matches = !composing && text.trim() === CLEAR_ALL_CONFIRM;

  const handleConfirm = async () => {
    if (!matches || pending) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm(text);
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-all-title"
        className="bg-surface-card rounded-xl shadow-xl w-[460px] p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-danger-500" />
          <h3 id="clear-all-title" className="text-lg font-bold text-on-surface">
            전체 데이터 삭제
          </h3>
        </div>

        <div className="bg-danger-50 dark:bg-danger-950 border border-danger-200 dark:border-danger-800 rounded-lg px-4 py-3 text-sm text-danger-700 dark:text-danger-300 space-y-1.5">
          <p className="font-bold">아래 데이터가 모두 지워집니다.</p>
          {counts ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5" aria-label="지울 데이터">
              <li>고객 {counts.customers.toLocaleString()}명</li>
              <li>접수 {counts.workItems.toLocaleString()}건</li>
              <li>결제 {counts.payments.toLocaleString()}건</li>
              <li>단가표 품목 {counts.priceItems.toLocaleString()}개</li>
            </ul>
          ) : (
            <p>고객 정보, 접수·결제 기록, 단가표</p>
          )}
        </div>

        <p className="text-sm text-on-surface-muted">
          지우기 전에 자동으로 백업하고, 끝나면 프로그램이 다시 시작됩니다. 되살리려면 환경 설정 &gt; 데이터
          관리의 백업 목록에서 '초기화 전' 백업을 복원하세요.
        </p>

        <div>
          <label htmlFor="clear-all-confirm" className="block text-sm font-medium text-on-surface mb-1.5">
            계속하려면 <strong className="text-danger-600 dark:text-danger-400">{CLEAR_ALL_CONFIRM}</strong>를
            입력하세요
          </label>
          <input
            id="clear-all-confirm"
            ref={inputRef}
            type="text"
            value={text}
            disabled={pending}
            autoComplete="off"
            placeholder={CLEAR_ALL_CONFIRM}
            onChange={(e) => setText(e.target.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => {
              setComposing(false);
              setText(e.currentTarget.value);
            }}
            className="w-full px-3 py-2 border border-border-default rounded-lg text-sm bg-surface-card text-on-surface placeholder:text-on-surface-muted/50 focus:outline-none focus:border-danger-500 focus:ring-1 focus:ring-danger-500"
          />
        </div>

        {error != null && <ErrorNotice error={error} className="text-sm text-danger-600 dark:text-danger-400" />}

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={pending}
            className="px-4 py-2 text-sm text-on-surface-muted border border-border-default rounded-lg hover:bg-surface-elevated transition-colors cursor-pointer disabled:opacity-50"
          >
            취소
          </button>
          <button
            onClick={handleConfirm}
            disabled={!matches || pending}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg bg-danger-600 hover:bg-danger-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {pending ? "삭제 중..." : "모든 데이터 삭제"}
          </button>
        </div>
      </div>
    </div>
  );
}
