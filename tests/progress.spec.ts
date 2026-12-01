import { describe, expect, it } from "vitest";
import { resolveStages, STAGE_LABELS, stageProgressPercent, SUBMITTED_HEADLINE } from "../miniprogram/domain/progress";

describe("resolveStages", () => {
  it("固定 5 个阶段且顺序与文案符合需求", () => {
    expect(STAGE_LABELS.map((stage) => stage.label)).toEqual(["已提交", "初审中", "待面试", "已录取", "未录取"]);
    expect(resolveStages("submitted").length).toBe(5);
  });

  it("提交后停在初审中，后续阶段待处理", () => {
    const stages = resolveStages("submitted");
    expect(stages.map((stage) => stage.state)).toEqual(["done", "current", "pending", "pending", "pending"]);
    expect(stageProgressPercent(stages)).toBe(30);
  });

  it("按状态推进到面试与录取", () => {
    expect(resolveStages("interview").map((stage) => stage.state)).toEqual(["done", "done", "current", "pending", "pending"]);
    expect(resolveStages("admitted").map((stage) => stage.state)).toEqual(["done", "done", "done", "done", "pending"]);
    expect(stageProgressPercent(resolveStages("admitted"))).toBe(80);
  });

  it("未录取走终态分支", () => {
    const stages = resolveStages("rejected");
    expect(stages[4].state).toBe("rejected");
    expect(stages[0].state).toBe("done");
  });

  it("结果页主标题与需求文案一致", () => {
    expect(SUBMITTED_HEADLINE).toBe("已提交，等待初审");
  });
});
