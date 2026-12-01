import { REQUEST_TIMEOUT_MS } from "../config/index";
import type { HttpRequest } from "./http";

/** wx.request 适配层：只做传输，不做业务判定，便于用假的 request 函数单测 http 适配器。 */
export function createWxRequest(): HttpRequest {
  return (options) =>
    new Promise((resolve, reject) => {
      wx.request({
        url: options.url,
        method: options.method,
        data: options.data as WechatMiniprogram.IAnyObject,
        header: options.header,
        timeout: REQUEST_TIMEOUT_MS,
        success: (res) => resolve({ statusCode: res.statusCode, data: res.data }),
        fail: (error) => reject(new Error(error.errMsg || "网络请求失败")),
      });
    });
}
