export type StageKey = "submitted" | "screening" | "interview" | "admitted" | "rejected";

export type StageState = "done" | "current" | "pending" | "rejected";

export interface StageView {
  key: StageKey;
  label: string;
  state: StageState;
}

export const STAGE_LABELS: readonly { key: StageKey; label: string }[] = [
  { key: "submitted", label: "已提交" },
  { key: "screening", label: "初审中" },
  { key: "interview", label: "待面试" },
  { key: "admitted", label: "已录取" },
  { key: "rejected", label: "未录取" },
];

import type { SubmissionStatus } from "./types";

export type { SubmissionStatus };

/** 提交后固定 5 个阶段；状态机按区间推进，「未录取」是终态分支而不是顺序阶段。 */
export function resolveStages(status: SubmissionStatus): StageView[] {
  const currentIndex = (() => {
    switch (status) {
      case "submitted":
        return 1;
      case "screening":
        return 1;
      case "interview":
        return 2;
      case "admitted":
        return 3;
      case "rejected":
        return 4;
      default:
        return 1;
    }
  })();

  return STAGE_LABELS.map((stage, index) => {
    let state: StageState = "pending";
    if (status === "rejected" && stage.key === "rejected") {
      state = "rejected";
    } else if (status === "admitted" && stage.key === "admitted") {
      state = "done";
    } else if (index === currentIndex) {
      state = "current";
    } else if (index < currentIndex) {
      state = "done";
    }
    return { key: stage.key, label: stage.label, state };
  });
}

export function stageProgressPercent(stages: StageView[]): number {
  if (stages.length === 0) return 0;
  const done = stages.filter((stage) => stage.state === "done" || stage.state === "rejected").length;
  const current = stages.some((stage) => stage.state === "current") ? 1 : 0;
  return Math.round(((done + current * 0.5) / stages.length) * 100);
}

export const SUBMITTED_HEADLINE = "已提交，等待初审";
