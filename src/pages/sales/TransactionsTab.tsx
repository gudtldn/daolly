import React, { useState, useEffect, useCallback, useMemo } from "react";
import { ArrowDownCircle, Search, ExternalLink, History, Receipt } from "lucide-react";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { useNavigate } from "react-router";
import { TableVirtuoso } from "react-virtuoso";
import { DateRangePicker } from "@/pages/sales/DateRangePicker";
import { salesApi } from "@/bindings/sales";
import type { PaymentRecord } from "@/types";
import { formatSmartDateTime } from "@/utils/dateUtils";
import {
  BACK_PAYMENT_LABEL,
  DateRange,
  METHOD_KEYS,
  MethodKey,
  PERIODS,
  PresetId,
  currentReceptionLabel,
  getDateRange,
  methodKey,
  PaymentMethodBadge,
} from "@/pages/sales/salesUtils";
import { useUIStore } from "@/stores/uiStore";
import { ErrorDetails } from "@/components/ErrorDetails";
import { errorDetail, errorMessage } from "@/utils/errors";

/** 결제 수단 뱃지. 카드·현금·이체가 아니면(예전 '외상' 기록 등) '기타' */
function MethodBadge({ method }: { method: string | null }) {
  if (methodKey(method) === "other") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-surface-elevated text-on-surface-muted border border-border-default text-xs font-bold whitespace-nowrap">
        기타
      </span>
    );
  }
  return <PaymentMethodBadge method={method ?? ""} />;
}

// ============================================================
// TransactionsTab (입금 내역)
// ============================================================
/**
 * 입금 내역 탭: 기간 중 실제로 받은 돈을 결제 한 건씩 보여 줍니다.
 *
 * 합계는 매출 요약의 '입금된 금액'과 같고, 결제 수단을 누르면 그 수단만 보여서
 * 카드 단말기 정산이나 현금 시재와 맞춰 볼 수 있습니다.
 * (예전에는 기간 중 '접수한' 건의 청구액을 보여 줘서 받은 돈과 맞지 않았음)
 */
export function TransactionsTab() {
  const navigate = useNavigate();
  const { period, customRange, search } = useUIStore((s) => s.salesPage.transactions);
  const setState = useUIStore((s) => s.setTransactionsState);

  const setPeriod = (p: PresetId) => setState({ period: p });
  const setCustomRange = (r: DateRange | null) => setState({ customRange: r });
  const setSearch = (s: string) => setState({ search: s });

  const [records, setRecords] = useState<PaymentRecord[]>([]);
  const [method, setMethod] = useState<MethodKey | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [isLoading, setIsLoading] = useState(false);

  const activeRange = useMemo(() => customRange ?? getDateRange(period), [customRange, period]);
  const isMultiDay = activeRange.from !== activeRange.to;
  const currentLabel = currentReceptionLabel(activeRange);

  const loadRecords = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      setRecords(await salesApi.listPaymentRecords(activeRange.from, activeRange.to));
    } catch (e) {
      setError(e);
    } finally {
      setIsLoading(false);
    }
  }, [activeRange.from, activeRange.to]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  // 검색 결과 (수단별 합계는 검색 결과 기준)
  const searched = useMemo(
    () =>
      records.filter(
        (r) => !search || r.customerName.includes(search) || (r.description ?? "").includes(search),
      ),
    [records, search],
  );

  const byMethod = useMemo(() => {
    const totals: Record<MethodKey, number> = { card: 0, cash: 0, transfer: 0, other: 0 };
    for (const r of searched) totals[methodKey(r.method)] += r.amount;
    return totals;
  }, [searched]);

  const shown = useMemo(
    () => (method ? searched.filter((r) => methodKey(r.method) === method) : searched),
    [searched, method],
  );
  const total = shown.reduce((sum, r) => sum + r.amount, 0);
  const isNarrowed = Boolean(search) || method !== null;

  const handleGoToCustomer = (r: PaymentRecord) => {
    navigate("/customers", {
      state: {
        focusCustomerId: r.customerId,
        focusWorkItemId: r.workItemId,
        canGoBack: true,
      },
    });
  };

  return (
    <div className="h-full flex flex-col gap-4 min-h-0 relative">
      <LoadingOverlay isLoading={isLoading} />
      {error != null && (
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-danger-50 border border-danger-200 text-danger-700 text-sm dark:bg-danger-950/30 dark:border-danger-900/40 dark:text-danger-400">
          <div>
            <p>입금 내역을 불러오지 못했습니다. {errorMessage(error)}</p>
            <ErrorDetails detail={errorDetail(error)} className="mt-1" />
          </div>
          <button
            onClick={loadRecords}
            className="shrink-0 px-2.5 py-1 text-sm font-medium bg-danger-100 dark:bg-danger-900/40 border border-danger-300 dark:border-danger-700 rounded-lg hover:bg-danger-200 dark:hover:bg-danger-900/60 transition-colors cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      )}

      {/* 컨트롤 바 */}
      <div className="flex items-center justify-between bg-surface-card border border-border-default p-3 rounded-lg shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1 bg-surface-elevated p-1 rounded-md border border-border-default transition-opacity ${customRange ? "opacity-40 pointer-events-none" : ""}`}>
            {PERIODS.map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  period === p.id && !customRange
                    ? "bg-surface-card text-primary-600 border border-border-default shadow-sm dark:text-primary-400 dark:bg-surface-elevated"
                    : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="w-px h-5 bg-border-default mx-1" />
          <DateRangePicker
            value={customRange}
            onApply={(range) => setCustomRange(range)}
            onClear={() => setCustomRange(null)}
          />
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-secondary-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="고객명 / 내용 검색..."
            className="pl-7 pr-3 py-1.5 text-sm border border-border-default rounded-lg bg-surface-card text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-primary-500 transition-colors"
          />
        </div>
      </div>

      {/* 합계와 수단별 금액 (누르면 그 수단만) */}
      <div className="flex items-center gap-6 bg-surface-card border border-border-default border-l-4 border-l-primary-500 px-5 py-3 rounded-lg shadow-sm shrink-0">
        <div>
          <p className="text-sm font-bold text-on-surface-muted">
            받은 돈{isNarrowed && <span className="font-medium"> (보이는 내역만)</span>}
          </p>
          <p className="flex items-baseline gap-1">
            <span data-testid="payments-total" className="text-2xl font-extrabold text-primary-600 dark:text-primary-400 tracking-tight">
              {total.toLocaleString()}
            </span>
            <span className="text-sm font-medium text-on-surface-muted">원 · {shown.length}건</span>
          </p>
        </div>
        <div className="w-px self-stretch bg-border-default" />
        <div className="flex items-center gap-2" role="group" aria-label="결제 수단으로 거르기">
          {METHOD_KEYS.filter((m) => m.key !== "other" || byMethod.other > 0).map((m) => {
            const active = method === m.key;
            return (
              <button
                key={m.key}
                onClick={() => setMethod(active ? null : m.key)}
                aria-pressed={active}
                title={active ? "다시 누르면 전체 보기" : `${m.label}만 보기`}
                className={`flex flex-col items-start px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? "border-primary-500 bg-primary-50 dark:bg-primary-900/30"
                    : "border-border-default hover:bg-surface-elevated"
                }`}
              >
                <span className={`text-xs font-bold ${active ? "text-primary-700 dark:text-primary-300" : "text-on-surface-muted"}`}>
                  {m.label}
                </span>
                <span className="text-sm font-bold text-on-surface whitespace-nowrap">{byMethod[m.key].toLocaleString()}원</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 입금 내역 표 */}
      <div className="flex-1 bg-surface-card border border-border-default rounded-lg shadow-sm flex flex-col overflow-hidden min-h-0">
        <div className="px-4 py-3 bg-surface-elevated border-b border-border-default shrink-0 flex items-center gap-2">
          <ArrowDownCircle className="w-4 h-4 text-on-surface-muted" />
          <h3 className="text-sm font-bold text-on-surface">받은 돈 내역</h3>
          <span className="text-xs text-on-surface-muted">돈을 받은 날 기준 · 결제 한 건이 한 줄</span>
        </div>

        <div className="flex-1 font-sans">
          {shown.length === 0 ? (
            <p className="px-4 py-10 text-center text-on-surface-muted text-sm">
              {records.length === 0 ? "이 기간에 받은 돈이 없습니다." : "조건에 맞는 내역이 없습니다."}
            </p>
          ) : (
            <TableVirtuoso
              data={shown}
              fixedHeaderContent={() => (
                <tr className="bg-surface-elevated border-b border-border-default">
                  {isMultiDay && (
                    <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted w-24 text-center border-r border-border-default/50">날짜</th>
                  )}
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted w-20 text-center border-r border-border-default/50">시간</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted w-28">고객명</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted">접수 내용</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted text-center w-36">구분</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted text-center w-20">수단</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted text-right w-28">받은 금액</th>
                  <th className="px-4 py-2.5 text-sm font-semibold text-on-surface-muted w-12"></th>
                </tr>
              )}
              itemContent={(_index, r) => {
                const { date, time, isToday } = formatSmartDateTime(r.paidAt);
                return (
                  <>
                    {isMultiDay && (
                      <td className={`px-4 py-3 text-sm text-center border-r border-border-default/50 ${isToday ? "text-primary-600 font-bold dark:text-primary-400" : "text-on-surface-muted"}`}>
                        {date}
                      </td>
                    )}
                    <td className="px-4 py-3 font-mono text-sm text-on-surface-muted text-center border-r border-border-default/50">{time}</td>
                    <td className="px-4 py-3 font-semibold text-on-surface">{r.customerName}</td>
                    <td className="px-4 py-3 text-on-surface max-w-[220px] truncate">{r.description ?? "-"}</td>
                    <td className="px-4 py-3 text-center">
                      {r.isBackPayment ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-400 text-xs font-bold whitespace-nowrap">
                          <History className="w-3 h-3" /> {BACK_PAYMENT_LABEL}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 text-xs font-bold whitespace-nowrap">
                          <Receipt className="w-3 h-3" /> {currentLabel}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <MethodBadge method={r.method} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-on-surface whitespace-nowrap">{r.amount.toLocaleString()}원</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => handleGoToCustomer(r)}
                        title="고객 관리에서 보기"
                        aria-label="고객 관리에서 보기"
                        className="p-1.5 rounded-md text-on-surface-muted bg-surface-elevated border border-border-default hover:bg-primary-600 hover:text-white dark:hover:bg-primary-500 hover:border-primary-600 transition-all cursor-pointer shadow-sm"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </td>
                  </>
                );
              }}
              components={{
                Table: (props) => <table {...props} className="w-full text-sm text-left" />,
                TableBody: React.forwardRef((props, ref) => <tbody {...props} ref={ref} className="divide-y divide-border-default" />),
                TableRow: (props) => <tr {...props} className="hover:bg-surface-elevated/50 transition-colors group" />,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
