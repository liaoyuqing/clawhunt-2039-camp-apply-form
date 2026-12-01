/**
 * 小程序侧配置：真实网关地址在构建时通过发布流水线注入（不入库、不写死域名）。
 * 留空表示使用内置 mock，页面所有交互链路（校验/草稿/提交）与真实接口一致。
 */
export const API_BASE_URL = "";

export const USE_MOCK = API_BASE_URL === "";

/** mock 网络延迟，模拟真实请求的 loading 态。 */
export const MOCK_LATENCY_MS = 120;

/** 草稿自动保存间隔：需求要求每 30 秒。 */
export const DRAFT_SAVE_INTERVAL_MS = 30000;

export const REQUEST_TIMEOUT_MS = 15000;
