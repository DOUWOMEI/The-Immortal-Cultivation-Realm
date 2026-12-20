/* 天气模型（纯函数，无渲染依赖，可在 Node 中单元测试）
 * 因果链（每一步都由上一步决定，没有随机开关）：
 *   太阳高度 → 地表温度（白天升温、夜间降温）
 *   有水面 + 温暖 → 蒸发 → 空气水汽增加
 *   水汽超过该温度下的饱和量 → 凝结成云水
 *   云水超过阈值 → 降雨（夜间降温使饱和量下降，常在夜里下雨）
 *   白天强烈加热 + 厚云 + 降雨 → 雷暴
 *   白天加热 → 风（加热不均产生气压差）；无水的干燥地表 + 强风 → 沙尘暴
 * 单位：温度 °C，水汽与云水为相对量（0–1），风速 m/s，降雨 mm/h。
 */
(function (root) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const TAU_TEMP = 120;        // 地表温度向目标值调整的时间常数，秒
  const K_EVAP = 0.03;         // 蒸发系数
  const CLOUD_RAIN_START = 0.3; // 云水超过此值开始降雨
  const K_RAIN = 0.05;       // 降雨速率系数（每秒的云水转化量）
  const RAIN_TO_MMPH = 3600;   // 把每秒转化量换算为 mm/h 的尺度

  // 饱和水汽量随温度指数增长（约每 10 °C 翻倍），与克劳修斯-克拉佩龙方程的形状一致
  function saturation(T) { return 0.02 * Math.exp(0.07 * T); }

  // 目标地表温度：白天随太阳高度升温，夜间降温；海拔每升高 100 m 降低 0.65 °C
  function targetTemperature(sunElev, altitude) {
    const base = 12 + 22 * Math.max(0, sunElev) - 14 * Math.max(0, -sunElev);
    return base - 0.0065 * altitude;
  }

  function initialState(sunElev = 0, altitude = 0) {
    const T = targetTemperature(sunElev, altitude);
    return { T, q: saturation(T) * 0.5, cloud: 0, rain: 0, wind: 2, thunder: false, sandstorm: false };
  }

  // 推进一步。env: { sunElev (-1..1), water (0..1，附近水面比例), altitude (m) }
  function step(state, env, dt) {
    const s = Object.assign({}, state);
    const sunElev = clamp(env.sunElev, -1, 1);
    const water = clamp(env.water || 0, 0, 1);
    const altitude = env.altitude || 0;

    // 1. 地表温度趋向目标值
    const target = targetTemperature(sunElev, altitude);
    s.T += (target - s.T) * (1 - Math.exp(-dt / TAU_TEMP));

    // 2. 蒸发（需要水面与温度）：相对湿度越低蒸发越快
    const qs = saturation(s.T);
    const rh = clamp(s.q / qs, 0, 1);
    const evap = K_EVAP * water * Math.max(0, s.T) / 30 * (1 - rh);
    s.q += evap * dt;

    // 3. 凝结：超过饱和的水汽变为云水
    const qs2 = saturation(s.T);
    if (s.q > qs2) {
      s.cloud += s.q - qs2;
      s.q = qs2;
    }

    // 4. 降雨：云水超过阈值后按比例落下
    let drop = 0;
    if (s.cloud > CLOUD_RAIN_START) {
      drop = Math.min(s.cloud, K_RAIN * (s.cloud - CLOUD_RAIN_START) * dt);
      s.cloud -= drop;
    }
    s.rain = drop / dt * RAIN_TO_MMPH;
    // 云会自然消散一部分（下沉、混合）
    s.cloud = Math.max(0, s.cloud - 0.00005 * dt);

    // 5. 风：白天加热不均产生气压差；有水面的地方加热被水体缓冲
    s.wind = 2 + 12 * Math.max(0, sunElev) * (1 - 0.6 * water) + (s.thunder ? 6 : 0);

    // 6. 雷暴：白天强加热 + 厚云 + 降雨
    s.thunder = s.rain >= 3 && s.T >= 20 && s.cloud >= 0.05 && sunElev > 0.1;

    // 7. 沙尘暴：干燥地表（几乎无水）+ 强风 + 白天
    s.sandstorm = water < 0.05 && s.wind >= 12 && sunElev > 0;

    return s;
  }

  const api = { saturation, targetTemperature, initialState, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WEATHER = api;
})(typeof window !== 'undefined' ? window : globalThis);
