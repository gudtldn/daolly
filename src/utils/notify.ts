import { toast } from "sonner";
import { errorMessage } from "@/utils/errors";
import { reportError } from "@/utils/logging";

/**
 * 실패를 알림으로 보여줍니다. 제목은 무엇이 안 됐는지, 본문은 어떻게 하면 되는지(오류 문장).
 * 개발자용 원문은 알림에 보여 주지 않고 로그 파일에 남깁니다.
 */
export function toastError(title: string, e: unknown) {
  reportError(title, e);
  toast.error(title, { description: errorMessage(e) });
}
