import { formatDateTime } from "../../../../domain/deadline";
import { resolveStages, stageProgressPercent, SUBMITTED_HEADLINE } from "../../../../domain/progress";
import type { StageView } from "../../../../domain/progress";
import { getApi } from "../../../../services/api";

interface ResultPageData {
  headline: string;
  submissionId: string;
  submittedAtText: string;
  stages: StageView[];
  percent: number;
}

Page<ResultPageData, WechatMiniprogram.Page.CustomOption>({
  data: {
    headline: SUBMITTED_HEADLINE,
    submissionId: "",
    submittedAtText: "",
    stages: resolveStages("submitted"),
    percent: stageProgressPercent(resolveStages("submitted")),
  },

  async onLoad(query: Record<string, string | undefined>) {
    const submissionId = typeof query.submissionId === "string" ? query.submissionId : "";
    if (submissionId === "") {
      this.setData({ submissionId: "未提供", submittedAtText: "-" });
      return;
    }
    try {
      const submission = await getApi().getSubmission(submissionId);
      const stages = resolveStages(submission.status);
      this.setData({
        submissionId,
        submittedAtText: formatDateTime(submission.submittedAt),
        stages,
        percent: stageProgressPercent(stages),
      });
      console.info("[result] submissionId=" + submissionId + " status=" + submission.status);
    } catch (error) {
      this.setData({ submissionId, submittedAtText: "-" });
      console.warn("[result] load failed " + String(error));
    }
  },

  onBack() {
    wx.reLaunch({ url: "/pages/academy/bootcamp/apply/index" });
  },
});
