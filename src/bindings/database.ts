import { invoke } from "./invoke";
import type {
  BackupInfo,
  BackupOutcome,
  BackupSettings,
  DataCounts,
  StartupNotice,
  StartupStatus,
} from "@/types";

export const databaseApi = {
  getDbPath(): Promise<string> {
    return invoke("get_db_path");
  },

  openDbFolder(): Promise<void> {
    return invoke("open_db_folder");
  },

  listBackups(): Promise<BackupInfo[]> {
    return invoke("list_backups");
  },

  /** 지금 백업 (추가 백업 폴더가 지정되어 있으면 복사까지) */
  backup(): Promise<BackupOutcome> {
    return invoke("backup_db");
  },

  /** 검증 → 현재 데이터 백업 → 앱 재시작하면서 복원 */
  restore(filename: string): Promise<void> {
    return invoke("restore_db", { filename });
  },

  getBackupSettings(): Promise<BackupSettings> {
    return invoke("get_backup_settings");
  },

  /** 추가 백업 폴더 지정(path) 또는 해제(null). 지정하면 바로 백업을 하나 복사해 봅니다. */
  setBackupMirrorDir(path: string | null): Promise<BackupOutcome | null> {
    return invoke("set_backup_mirror_dir", { path });
  },

  /** 기동 결과 (DB를 열지 못했으면 failed) */
  getStartupStatus(): Promise<StartupStatus> {
    return invoke("get_startup_status");
  },

  openLogFolder(): Promise<void> {
    return invoke("open_log_folder");
  },

  /** 오류 로그와 사용 기록을 zip 파일 하나로 저장 (개발자에게 보내기 위함) */
  exportUsageLogs(path: string): Promise<void> {
    return invoke("export_usage_logs", { path });
  },

  /** 기동 중 발생한 알림(복원 결과 등). 한 번 가져가면 비워집니다. */
  takeStartupNotices(): Promise<StartupNotice[]> {
    return invoke("take_startup_notices");
  },

  /** 전체 삭제 확인 창에 보여 줄 데이터 수 (삭제·취소한 기록은 빼고) */
  getDataCounts(): Promise<DataCounts> {
    return invoke("get_data_counts");
  },

  /** 모든 데이터를 지우고 다시 시작합니다. `confirm`이 '전체 삭제'가 아니면 서버가 거부합니다. */
  clearAllData(confirm: string): Promise<void> {
    return invoke("clear_all_data", { confirm });
  },
};
