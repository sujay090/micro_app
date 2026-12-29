import type { EmployeeUser } from "./types";
import { request } from "./client";

export function canSubmitEmi(user: EmployeeUser | null) {
  return user?.role === "employee" && user.permissions.includes("personal_loans.read")
    && (user.permissions.includes("mobile_payments.submit") || user.permissions.includes("collections.record"));
}

export type Loan = {
  id: string;
  memberId: string;
  customerName: string;
  mobileNumber: string;
  branch: string;
  status: "Active" | "Closed";
  due: number;
  payment: number;
  payable: number;
};

export const methods = ["Cash", "UPI", "Bank transfer", "Cheque"] as const;
export type PaymentMode = typeof methods[number];

export type Account = Loan & {
  schedule: { installmentNumber: number; dueDate: string; amount: number; paidAmount: number; status: string }[];
  transactions: { id: string; date: string; amount: number; paymentMethod: PaymentMode; receivedBy: string; reference: string | null }[];
};

export type Submission = {
  id: string;
  accountNo: string;
  customerName: string;
  memberId: string;
  amount: number;
  paymentMethod: PaymentMode;
  reference: string | null;
  submittedAt: string;
  status: "Pending" | "Accepted" | "Rejected";
  rejectionReason: string | null;
  reviewedAt: string | null;
  repaymentId: string | null;
};

export const emiApi = {
  list(search: string, page: number, signal: AbortSignal) {
    return request<{ data: Loan[]; total: number }>(
      `/personal-loan-accounts?status=Active&page=${page}&limit=20&search=${encodeURIComponent(search)}`, { signal },
    );
  },
  account(id: string, signal: AbortSignal) {
    return request<{ account: Account }>(`/personal-loan-accounts/${encodeURIComponent(id)}`, { signal });
  },
  submit(id: string, body: {
    amount: number; paymentMethod: PaymentMode; reference?: string; notes?: string; requestKey: string;
  }) {
    return request<Pick<Submission, "id" | "status">>(`/personal-loan-accounts/${encodeURIComponent(id)}/mobile-payments`, {
      method: "POST", body: JSON.stringify(body),
    });
  },
  mine(search: string, page: number, signal: AbortSignal) {
    return request<{ data: Submission[]; hasMore: boolean }>(
      `/mobile-payments/mine?page=${page}&search=${encodeURIComponent(search)}`, { signal },
    );
  },
};
