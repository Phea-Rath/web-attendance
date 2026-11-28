import type { ConfirmationResult } from "firebase/auth";

export type OtpFlowMode = "signin" | "signup" | "reset";

export interface PendingOtpState {
  confirmation: ConfirmationResult;
  mode: OtpFlowMode;
  phone: string;
  name?: string;
  password?: string;
}

let pendingOtpState: PendingOtpState | null = null;

export function setPendingOtpState(state: PendingOtpState | null) {
  pendingOtpState = state;
}

export function getPendingOtpState(): PendingOtpState | null {
  return pendingOtpState;
}
