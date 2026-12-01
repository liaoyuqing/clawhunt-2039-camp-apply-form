import type { FieldView } from "../../domain/view-model";

type QFProperties = {
  field: { type: ObjectConstructor; value: FieldView };
  disabled: { type: BooleanConstructor; value: boolean };
  reject: { type: StringConstructor; value: string };
};

type QFMethods = {
  emitChange: (questionId: string, value: string | string[]) => void;
  onTextChange: (event: WechatMiniprogram.CustomEvent<{ value: string }>) => void;
  onSingleChange: (event: WechatMiniprogram.CustomEvent<{ value: string }>) => void;
  onMultiChange: (event: WechatMiniprogram.CustomEvent<{ value: string[] }>) => void;
  onDateChange: (event: WechatMiniprogram.PickerChange) => void;
  onPickFile: () => void;
  onRemoveFile: (event: WechatMiniprogram.TouchEvent) => void;
};

Component<Record<string, never>, QFProperties, QFMethods, []>({
  properties: {
    field: {
      type: Object,
      value: {} as FieldView,
    },
    disabled: {
      type: Boolean,
      value: false,
    },
    reject: {
      type: String,
      value: "",
    },
  },
  methods: {
    emitChange(questionId: string, value: string | string[]) {
      this.triggerEvent("change", { id: questionId, value });
    },
    onTextChange(event) {
      this.emitChange(this.data.field.id, event.detail.value);
    },
    onSingleChange(event) {
      this.emitChange(this.data.field.id, event.detail.value);
    },
    onMultiChange(event) {
      const next = event.detail.value ?? [];
      const maxSelect = this.data.field.maxSelect;
      if (maxSelect > 0 && next.length > maxSelect) {
        this.triggerEvent("limit", { id: this.data.field.id, maxSelect });
        return;
      }
      this.emitChange(this.data.field.id, next);
    },
    onDateChange(event) {
      this.emitChange(this.data.field.id, String(event.detail.value));
    },
    onPickFile() {
      this.triggerEvent("pick", { id: this.data.field.id });
    },
    onRemoveFile(event) {
      const fileId = String(event.currentTarget.dataset.fileId ?? "");
      this.triggerEvent("remove", { id: this.data.field.id, fileId });
    },
  },
});
