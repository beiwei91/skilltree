import type { Config } from "../models";
// 只定义应用偏好，业务数据由用户创建或通过文件导入。
export const defaults: Omit<Config, "id" | "created" | "updated" | "version"> =
  {
    name: "学习者",
    goal: "",
    profile: "",
    budget: 60,
    week: [1, 2, 3, 4, 5],
    overrides: {},
    slot: "",
    zone: "Asia/Shanghai",
    dark: false,
    game: false,
    motion: true,
    pause: false,
    pet: true,
    categories: "",
    phases: "",
    backup: 0,
    notify: false,
    endpoint: "",
    model: "",
    temperature: 0.3,
  };
