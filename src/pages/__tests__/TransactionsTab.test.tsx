import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VirtuosoMockContext } from "react-virtuoso";
import { renderWithRouter } from "@/test/test-utils";
import { TransactionsTab } from "@/pages/sales/TransactionsTab";
import { useUIStore } from "@/stores/uiStore";
import { salesApi } from "@/bindings/sales";
import type { PaymentRecord } from "@/types";

vi.mock("@/bindings/sales", () => ({
  salesApi: { listPaymentRecords: vi.fn() },
}));

const today = new Date();
const at = (h: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h).toISOString();

// 분석 때의 예: C가 5천원을 맡기며 카드, B가 지난주 맡긴 8천원짜리를 찾아가며 현금,
// 예전 버전에 '외상'으로 잘못 기록된 2천원 (A처럼 돈을 안 받은 접수는 목록에 없음)
const records: PaymentRecord[] = [
  { paymentId: 1, workItemId: 10, customerId: 1, customerName: "이고객", description: "와이셔츠", amount: 5000, method: "card", paidAt: at(10), isBackPayment: false },
  { paymentId: 2, workItemId: 11, customerId: 2, customerName: "김고객", description: "바지 외 1가지", amount: 8000, method: "cash", paidAt: at(14), isBackPayment: true },
  { paymentId: 3, workItemId: 12, customerId: 3, customerName: "박고객", description: "코트", amount: 2000, method: "credit", paidAt: at(16), isBackPayment: false },
];

function renderTab() {
  return renderWithRouter(
    <VirtuosoMockContext.Provider value={{ viewportHeight: 1000, itemHeight: 40 }}>
      <TransactionsTab />
    </VirtuosoMockContext.Provider>,
  );
}

const total = () => screen.getByTestId("payments-total").textContent;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(salesApi.listPaymentRecords).mockResolvedValue(records);
  useUIStore.setState((s) => ({
    salesPage: { ...s.salesPage, transactions: { period: "today", customRange: null, search: "" } },
  }));
});

describe("TransactionsTab (입금 내역)", () => {
  it("받은 돈을 결제 한 건씩 보여 주고 합계는 받은 금액의 합", async () => {
    renderTab();
    expect(await screen.findByText("김고객")).toBeInTheDocument();
    expect(total()).toBe("15,000");
    expect(screen.getByText("지난 접수 잔금")).toBeInTheDocument();
    expect(screen.getAllByText("오늘 접수")).toHaveLength(2);
    // 카드·현금·이체가 아닌 예전 기록은 '기타'
    const filters = screen.getByRole("group", { name: "결제 수단으로 거르기" });
    expect(within(filters).getByRole("button", { name: /기타/ })).toHaveTextContent("2,000원");
  });

  it("결제 수단을 누르면 그 수단만 보이고 합계도 그 수단만 센다", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText("김고객");

    const card = screen.getByRole("button", { name: /^카드/ });
    expect(card).toHaveTextContent("5,000원");
    await user.click(card);
    expect(card).toHaveAttribute("aria-pressed", "true");
    expect(total()).toBe("5,000");
    expect(screen.queryByText("김고객")).not.toBeInTheDocument();
    expect(screen.getByText("(보이는 내역만)")).toBeInTheDocument();

    await user.click(card);
    expect(total()).toBe("15,000");
  });

  it("검색하면 합계와 수단별 금액이 검색 결과 기준", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText("김고객");

    await user.type(screen.getByPlaceholderText(/검색/), "바지");
    expect(total()).toBe("8,000");
    expect(screen.getByRole("button", { name: /^현금/ })).toHaveTextContent("8,000원");
    expect(screen.getByRole("button", { name: /^카드/ })).toHaveTextContent("0원");
  });

  it("받은 돈이 없으면 안내를 보여 준다", async () => {
    vi.mocked(salesApi.listPaymentRecords).mockResolvedValue([]);
    renderTab();
    expect(await screen.findByText("이 기간에 받은 돈이 없습니다.")).toBeInTheDocument();
    expect(total()).toBe("0");
  });
});
