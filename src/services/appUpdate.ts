/**
 * 应用内「新版本提示」（★ 2026-12-08，用户要求）
 *
 * 做法：启动后读腾讯云开发数据库里的 `app_version` 表，表里的 build 比本机大就弹窗。
 * 不做静默安装（安卓 / iOS 都不允许）：
 *   · 安卓：点「立即更新」→ 用系统浏览器打开安装包下载地址，下载完由系统安装器接手
 *   · iOS ：点「立即更新」→ 跳 TestFlight / App Store 页面
 *
 * ── 云端表结构（集合名 app_version，权限：所有用户可读、仅管理员可写）──
 *   每个平台一条记录，发新版时只改这条记录：
 *     platform : 'android' | 'ios'
 *     build    : 数字。安卓 = build.gradle 的 versionCode；iOS = Xcode 的 Build 号
 *     version  : 展示用版本号，如 '4.43'
 *     notes    : 更新说明（中文，可换行）
 *     notesEn  : 更新说明（英文，可空 → 回退到 notes）
 *     url      : 下载地址（必须 https）
 *     force    : true = 强制更新（弹窗没有「稍后」）
 *
 * 判定只看 build（整数），不比较 version 字符串 —— '4.9' 和 '4.10' 这种字符串比较会出错。
 */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { db } from './cloudbase';
import { ensureSignIn } from './toneCommunity';

export interface UpdateInfo {
  platform: 'android' | 'ios';
  build: number;
  version: string;
  notes: string;
  notesEn: string;
  url: string;
  force: boolean;
}

const COLLECTION = 'app_version';
const SKIP_KEY = 'bfx_update_skip_build';
/** 仅浏览器预览用：写入一条模拟记录来看弹窗（原生包里不读这个键） */
const MOCK_KEY = 'bfx_update_mock';

function normalize(doc: any, platform: 'android' | 'ios'): UpdateInfo | null {
  if (!doc) return null;
  const build = Number(doc.build);
  const url = typeof doc.url === 'string' ? doc.url.trim() : '';
  if (!Number.isFinite(build) || build <= 0) return null;
  if (!/^https:\/\//i.test(url)) return null;          // 只认 https，防止被写进奇怪的协议
  return {
    platform,
    build,
    version: String(doc.version ?? ''),
    notes: String(doc.notes ?? ''),
    notesEn: String(doc.notesEn ?? ''),
    url,
    force: doc.force === true,
  };
}

/**
 * 有新版本就返回它，否则返回 null。任何失败（没网 / 表不存在 / 权限）都静默返回 null ——
 * 更新检测绝不能影响正常使用。
 */
export async function checkAppUpdate(): Promise<UpdateInfo | null> {
  try {
    const p = Capacitor.getPlatform();
    if (p !== 'android' && p !== 'ios') {
      const raw = localStorage.getItem(MOCK_KEY);
      if (!raw) return null;
      const mock = JSON.parse(raw);
      return normalize(mock, mock.platform === 'ios' ? 'ios' : 'android');
    }
    const info = await App.getInfo();
    const current = Number(info.build);
    if (!Number.isFinite(current)) return null;

    await ensureSignIn();
    const res = await db.collection(COLLECTION).where({ platform: p }).limit(1).get();
    const latest = normalize(res.data?.[0], p);
    if (!latest || latest.build <= current) return null;
    if (!latest.force && Number(localStorage.getItem(SKIP_KEY)) === latest.build) return null;
    return latest;
  } catch {
    return null;
  }
}

/** 用户点了「稍后」：这个版本不再提示，出了更新的版本才再弹 */
export function skipUpdate(info: UpdateInfo): void {
  try { localStorage.setItem(SKIP_KEY, String(info.build)); } catch { /* 存不了就下次再弹 */ }
}

/** 打开下载 / 商店页面（交给系统浏览器，与项目里其它外链同一写法） */
export function openUpdate(info: UpdateInfo): void {
  window.open(info.url, '_system');
}
