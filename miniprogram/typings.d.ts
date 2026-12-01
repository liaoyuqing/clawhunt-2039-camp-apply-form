interface IAppOption {
  globalData: {
    launchedAt: number;
  };
}

declare namespace NodeJS {
  interface ProcessEnv {
    MINIPROGRAM_API_BASE?: string;
  }
}
