import { API_BASE_URL, USE_MOCK } from "../config/index";
import { createHttpApi } from "./http";
import { getMockApi } from "./mock/api";
import type { ApplyApi } from "./types";
import { createWxRequest } from "./wx-request";

let cached: ApplyApi | null = null;

/** 页面唯一取接口的入口：未配置网关时用内置 mock，配置后走真实 HTTP。 */
export function getApi(): ApplyApi {
  if (cached) return cached;
  cached = USE_MOCK ? getMockApi() : createHttpApi(API_BASE_URL, createWxRequest());
  return cached;
}

export function resetApiCache(): void {
  cached = null;
}
