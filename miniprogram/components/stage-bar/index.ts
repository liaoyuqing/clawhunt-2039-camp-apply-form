import type { StageView } from "../../domain/progress";

Component({
  properties: {
    stages: {
      type: Array,
      value: [] as StageView[],
    },
    percent: {
      type: Number,
      value: 0,
    },
  },
  data: {
    currentLabel: "",
  },
  observers: {
    "stages, percent"(stages: StageView[]) {
      const current = (stages ?? []).find((stage) => stage.state === "current");
      const rejected = (stages ?? []).find((stage) => stage.state === "rejected");
      this.setData({
        currentLabel: rejected ? rejected.label : current ? current.label : "已提交",
      });
    },
  },
});
