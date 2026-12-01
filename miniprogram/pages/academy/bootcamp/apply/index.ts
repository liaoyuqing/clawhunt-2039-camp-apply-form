import { DRAFT_SAVE_INTERVAL_MS } from "../../../../config/index";
import {
  addPickedFiles,
  answeredCount,
  buildFieldViews,
  completionRatio,
  countdown,
  createAutosave,
  cstDateOnly,
  DRAFT_STORAGE_KEY,
  errorsByQuestionId,
  formatCountdown,
  formatDateTime,
  isExpired,
  normalizeMultiSelection,
  normalizeTextInput,
  parseDevOptions,
  removeFileById,
  restoreDraft,
  serializeDraft,
  setAnswer,
  setFileProgress,
  validateAnswers,
} from "../../../../domain/index";
import type {
  Answers,
  ApplyTemplate,
  AutosaveHandle,
  FieldView,
  FileRef,
  PickedFile,
  SaveReason,
} from "../../../../domain/index";
import { getApi } from "../../../../services/api";

interface ScrollDiag {
  targetId: string;
  targetTop: number;
  fromTop: number;
  scrolled: boolean;
}

interface ApplyPageData {
  loading: boolean;
  loadError: string;
  title: string;
  notice: string;
  deadlineText: string;
  countdownText: string;
  expired: boolean;
  readonly: boolean;
  fields: FieldView[];
  rejects: Record<string, string>;
  errors: Record<string, string>;
  errorFieldId: string;
  errorCount: number;
  answeredText: string;
  completion: number;
  lastSavedText: string;
  draftNote: string;
  draftInfo: string;
  submitting: boolean;
  scrollDiag: ScrollDiag;
}

let template: ApplyTemplate | null = null;
let answers: Answers = {};
let submitted = false;
let autosave: AutosaveHandle | null = null;
const uploadTimers: Record<string, number> = {};

const SAVE_REASON_LABEL: Record<SaveReason, string> = {
  timer: "自动保存",
  hide: "切页保存",
  unload: "离开保存",
  manual: "手动保存",
};

function describeRestore(reason: string, restored: number, coerced: number, dropped: number): string {
  if (reason === "restored") {
    if (coerced > 0 || dropped > 0) {
      return "已恢复草稿：可用 " + restored + " 项，兼容转换 " + coerced + " 项，丢弃 " + dropped + " 项";
    }
    return "已恢复上次草稿（" + restored + " 项）";
  }
  if (reason === "empty") return "未发现本地草稿";
  if (reason === "malformed") return "本地草稿已损坏，已按空表单展示";
  if (reason === "schema_unsupported") return "草稿版本不兼容，已按空表单展示";
  if (reason === "template_mismatch") return "草稿属于其它表单，已忽略";
  return "";
}
Page<ApplyPageData, WechatMiniprogram.Page.CustomOption>({
  data: {
    loading: true,
    loadError: "",
    title: "",
    notice: "",
    deadlineText: "",
    countdownText: "",
    expired: false,
    readonly: false,
    fields: [],
    rejects: {},
    errors: {},
    errorFieldId: "",
    errorCount: 0,
    answeredText: "0/0",
    completion: 0,
    lastSavedText: "",
    draftNote: "",
    draftInfo: "",
    submitting: false,
    scrollDiag: { targetId: "", targetTop: -1, fromTop: -1, scrolled: false },
  },

  async onLoad(query: Record<string, string | undefined>) {
    submitted = false;
    // 联调入口（README 有说明）：所有 dev.* 只触达正式链路，不绕过渲染、校验与草稿逻辑。
    const dev = parseDevOptions(query);
    if (dev.reset) {
      wx.removeStorageSync(DRAFT_STORAGE_KEY);
      console.info("[dev] draft storage cleared");
    }
    const scenario = dev.scenario !== "" ? dev.scenario : typeof query.scenario === "string" ? query.scenario : "default";
    await this.loadTemplate(scenario);
    if (dev.fill !== "" && !this.data.readonly) {
      this.applyDevFill(dev.fill);
      this.persistDraft("manual");
    }
    if (dev.files === "oversize") {
      this.handlePickedFiles("q_plan", [{ name: "商业计划书-完整版.pdf", size: 25 * 1024 * 1024 }]);
    }
    if (dev.submit) {
      console.info("[dev] submit scheduled");
      setTimeout(() => {
        console.info("[dev] submit fired");
        void this.onSubmit();
      }, 600);
    }
    if (dev.scroll > 0) {
      setTimeout(() => {
        wx.pageScrollTo({ scrollTop: dev.scroll, duration: 0 });
      }, 900);
    }
    autosave = createAutosave({
      intervalMs: DRAFT_SAVE_INTERVAL_MS,
      now: () => Date.now(),
      save: (reason) => this.persistDraft(reason),
    });
    autosave.start();
  },

  onShow() {
    if (autosave) autosave.start();
  },

  onHide() {
    if (autosave) autosave.flush("hide");
  },

  onUnload() {
    Object.keys(uploadTimers).forEach((key) => clearInterval(uploadTimers[key]));
    if (autosave) {
      autosave.flush("unload");
      autosave.stop();
      autosave = null;
    }
  },

  async loadTemplate(scenario: string) {
    this.setData({ loading: true, loadError: "" });
    try {
      const loaded = await getApi().getTemplate({ scenario });
      template = loaded;
      const raw = wx.getStorageSync(DRAFT_STORAGE_KEY) as unknown;
      const restored = restoreDraft(typeof raw === "string" ? raw : null, loaded);
      answers = restored.answers;
      const now = Date.now();
      const expired = isExpired(loaded.deadline, now);
      this.setData({
        loading: false,
        title: loaded.title,
        notice: loaded.notice,
        deadlineText: formatDateTime(loaded.deadline),
        countdownText: formatCountdown(countdown(loaded.deadline, now)),
        expired,
        readonly: expired,
        draftInfo: describeRestore(
          restored.reason,
          restored.restoredIds.length,
          restored.coercedIds.length,
          restored.droppedIds.length,
        ),
        lastSavedText: restored.savedAt ? formatDateTime(restored.savedAt) : "",
      });
      this.refreshFields();
      console.info(
        "[page] state expired=" + String(expired) +
          " readonly=" + String(expired) +
          " fields=" + String(loaded.questions.length) +
          " deadline=" + loaded.deadline,
      );
      console.info(
        "[draft] restore reason=" + restored.reason +
          " restored=" + restored.restoredIds.length +
          " coerced=" + restored.coercedIds.length +
          " dropped=" + restored.droppedIds.length,
      );
    } catch (error) {
      this.setData({ loading: false, loadError: "表单加载失败，请稍后重试。" });
      console.error("[template] load failed " + String(error));
    }
  },

  refreshFields() {
    if (!template) return;
    const fields = buildFieldViews(template, answers, this.data.errors, this.data.readonly);
    this.setData({
      fields,
      completion: completionRatio(template, answers),
      answeredText: answeredCount(template, answers) + "/" + template.questions.length,
    });
  },

  clearError(questionId: string) {
    if (!this.data.errors[questionId]) return;
    const nextErrors = { ...this.data.errors };
    delete nextErrors[questionId];
    const remaining = Object.keys(nextErrors).length;
    this.setData({
      errors: nextErrors,
      errorCount: remaining,
      errorFieldId: remaining === 0 ? "" : this.data.errorFieldId,
    });
  },

  onFieldChange(event: WechatMiniprogram.CustomEvent<{ id: string; value: string }>) {
    if (!template || this.data.readonly) return;
    const question = template.questions.find((item) => item.id === event.detail.id);
    if (!question) return;
    answers = setAnswer(answers, question.id, normalizeTextInput(question, event.detail.value ?? ""));
    this.clearError(question.id);
    if (autosave) autosave.markDirty();
    this.refreshFields();
  },

  onSelectLimit(event: WechatMiniprogram.CustomEvent<{ id: string; maxSelect: number }>) {
    wx.showToast({ title: "最多选择 " + event.detail.maxSelect + " 项", icon: "none" });
  },

  onRemoveFile(event: WechatMiniprogram.CustomEvent<{ id: string; fileId: string }>) {
    if (!template || this.data.readonly) return;
    const questionId = event.detail.id;
    const current = (answers[questionId] as FileRef[]) ?? [];
    answers = setAnswer(answers, questionId, removeFileById(current, event.detail.fileId));
    if (autosave) autosave.markDirty();
    this.refreshFields();
  },

  onPickFile(event: WechatMiniprogram.CustomEvent<{ id: string }>) {
    if (!template || this.data.readonly) return;
    const questionId = event.detail.id;
    const question = template.questions.find((item) => item.id === questionId);
    const rule = question?.attachment;
    if (!rule) return;
    const current = (answers[questionId] as FileRef[]) ?? [];
    const remaining = Math.max(0, rule.maxCount - current.length);
    if (remaining === 0) {
      wx.showToast({ title: "最多上传 " + rule.maxCount + " 个文件", icon: "none" });
      return;
    }
    wx.chooseMessageFile({
      count: remaining,
      type: "file",
      extension: rule.accept,
      success: (result) => {
        const picked: PickedFile[] = result.tempFiles.map((file) => ({
          name: file.name,
          size: file.size,
          path: file.path,
        }));
        this.handlePickedFiles(questionId, picked);
      },
      fail: (error) => {
        if (error.errMsg.indexOf("cancel") === -1) {
          wx.showToast({ title: "选择文件失败", icon: "none" });
        }
      },
    });
  },

  /** 选文件后的唯一入口：真实选择器与联调注入都走这里，保证校验链路一致。 */
  handlePickedFiles(questionId: string, picked: PickedFile[]) {
    if (!template) return;
    const question = template.questions.find((item) => item.id === questionId);
    if (!question) return;
    const current = (answers[questionId] as FileRef[]) ?? [];
    const result = addPickedFiles(question, current, picked, { idSeed: questionId });
    if (result.rejected.length > 0) {
      const first = result.rejected[0];
      const nextRejects = { ...this.data.rejects };
      nextRejects[questionId] = first.message + "，已取消上传";
      this.setData({ rejects: nextRejects });
      wx.showToast({ title: first.message, icon: "none", duration: 2500 });
      console.info(
        "[AC3] file-rejected code=" + first.code +
          " size=" + String(picked[0]?.size ?? 0) +
          " message=" + first.message +
          " attached=" + String(current.length),
      );
      return;
    }
    const nextRejects = { ...this.data.rejects };
    delete nextRejects[questionId];
    answers = setAnswer(answers, questionId, result.files);
    this.setData({ rejects: nextRejects });
    this.clearError(questionId);
    if (autosave) autosave.markDirty();
    this.refreshFields();
    result.files.slice(current.length).forEach((file) => this.startMockUpload(questionId, file.id));
  },

  startMockUpload(questionId: string, fileId: string) {
    let progress = 0;
    const timer = setInterval(() => {
      progress += 20;
      const current = (answers[questionId] as FileRef[]) ?? [];
      answers = setAnswer(answers, questionId, setFileProgress(current, fileId, progress));
      this.refreshFields();
      if (progress >= 100) {
        clearInterval(timer);
        delete uploadTimers[fileId];
      }
    }, 120);
    uploadTimers[fileId] = timer as unknown as number;
  },

  persistDraft(reason: SaveReason) {
    if (!template || this.data.readonly || submitted) return;
    const savedAt = new Date().toISOString();
    wx.setStorageSync(DRAFT_STORAGE_KEY, serializeDraft(template, answers, savedAt));
    this.setData({
      lastSavedText: formatDateTime(savedAt),
      draftNote: "草稿已保存（" + SAVE_REASON_LABEL[reason] + "）",
    });
    console.info(
      "[draft] saved reason=" + reason +
        " answered=" + String(answeredCount(template, answers)) +
        "/" + String(template.questions.length) +
        " savedAt=" + savedAt,
    );
    getApi()
      .putDraft({
        templateId: template.templateId,
        templateVersion: template.version,
        savedAt,
        answers: answers as Record<string, unknown>,
      })
      .catch((error: unknown) => {
        console.warn("[draft] PUT /draft failed " + String(error));
      });
  },

  scrollToField(questionId: string) {
    const query = wx.createSelectorQuery();
    query.select("#q-" + questionId).boundingClientRect();
    query.selectViewport().scrollOffset();
    query.exec((res) => {
      const rect = (res[0] ?? null) as WechatMiniprogram.BoundingClientRectCallbackResult | null;
      const offset = (res[1] ?? null) as WechatMiniprogram.ScrollOffsetCallbackResult | null;
      if (!rect || !offset) {
        console.warn("[AC1] anchor not found " + questionId);
        return;
      }
      const target = Math.max(0, Math.round(rect.top + offset.scrollTop - 24));
      const diag: ScrollDiag = {
        targetId: questionId,
        targetTop: target,
        fromTop: Math.round(offset.scrollTop),
        scrolled: true,
      };
      this.setData({ scrollDiag: diag });
      console.info("[AC1] scroll-first-error " + JSON.stringify(diag));
      wx.pageScrollTo({ scrollTop: target, duration: 200 });
    });
  },

  async onSubmit() {
    if (!template || this.data.readonly || this.data.submitting) return;
    const result = validateAnswers(template, answers);
    if (!result.ok) {
      this.setData({
        errors: errorsByQuestionId(result.errors),
        errorFieldId: result.firstErrorId ?? "",
        errorCount: result.errors.length,
      });
      this.refreshFields();
      wx.showToast({ title: "请先完成必填项", icon: "none" });
      console.info(
        "[AC1] validate failed errors=" + String(result.errors.length) + " first=" + String(result.firstErrorId),
      );
      if (result.firstErrorId) this.scrollToField(result.firstErrorId);
      return;
    }
    this.setData({ submitting: true, errors: {}, errorFieldId: "", errorCount: 0 });
    this.refreshFields();
    const savedAt = new Date().toISOString();
    try {
      const submission = await getApi().submit({
        templateId: template.templateId,
        templateVersion: template.version,
        savedAt,
        answers: answers as Record<string, unknown>,
      });
      submitted = true;
      wx.removeStorageSync(DRAFT_STORAGE_KEY);
      if (autosave) {
        autosave.stop();
        autosave = null;
      }
      console.info("[submit] ok submissionId=" + submission.submissionId);
      wx.redirectTo({
        url: "/pages/academy/bootcamp/result/index?submissionId=" + submission.submissionId,
      });
    } catch (error) {
      this.setData({ submitting: false });
      wx.showToast({ title: "提交失败，请稍后重试", icon: "none" });
      console.error("[submit] failed " + String(error));
    }
  },

  /** 联调入口（README 有说明）：只往同一份 answers 写值，渲染与校验完全走正式链路。 */
  applyDevFill(kind: string) {
    if (!template) return;
    const preset: Record<string, string | string[]> = {
      q_name: "林一舟",
      q_org: "青禾空间服务（演示）",
      q_intro:
        "主营园区空间运营与企业服务，希望对接产业资本与渠道资源，把场地优势转成产业连接能力，年内完成资源图谱梳理。",
      q_track: "industry",
      q_resources: ["capital", "channel", "policy"],
      q_budget: "120",
      q_start_date: cstDateOnly(Date.now(), 30),
    };
    Object.keys(preset).forEach((questionId) => {
      if (kind === "partial" && (questionId === "q_resources" || questionId === "q_plan")) return;
      const question = template?.questions.find((item) => item.id === questionId);
      if (!question) return;
      const raw = preset[questionId];
      const value = Array.isArray(raw) ? normalizeMultiSelection(question, raw) : normalizeTextInput(question, raw);
      answers = setAnswer(answers, questionId, value);
    });
    if (kind === "full") {
      this.handlePickedFiles("q_plan", [{ name: "商业计划书-演示.pdf", size: 1887436 }]);
    }
    this.refreshFields();
  },

  /** 只读诊断快照，供自动化取证读取（不改变任何页面状态）。 */
  getDiag() {
    if (!template) return { ready: false };
    return {
      ready: true,
      expired: this.data.expired,
      readonly: this.data.readonly,
      deadlineText: this.data.deadlineText,
      countdownText: this.data.countdownText,
      draftInfo: this.data.draftInfo,
      answeredText: this.data.answeredText,
      errorCount: this.data.errorCount,
      errorFieldId: this.data.errorFieldId,
      scrollDiag: this.data.scrollDiag,
      rejects: this.data.rejects,
      fields: this.data.fields.map((field: FieldView) => ({
        id: field.id,
        type: field.type,
        text: field.text,
        selections: field.selections,
        files: field.files.map((file) => ({ name: file.name, sizeText: file.sizeText, status: file.status })),
        error: field.error,
      })),
    };
  },
});
