import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { preferencesStore, formatCurrency } from './preferencesStore';
import { apiClient } from './api/client';
import { pantryService } from './api/pantryService';
import { tokenStore } from './api/tokenStore';

const MAMA_CHANNEL_ID = 'mama-nudges';
let cachedExpoPushToken: string | null = null;

// Expo Go SDK 53+ warns loudly on top-level `expo-notifications` imports.
// Only load the native module when running in a development build or standalone binary.
const isExpoGo = Boolean(Constants.expoGoConfig);
let notificationsMod: typeof import('expo-notifications') | null = null;
let handlerConfigured = false;

function getNotifications(): typeof import('expo-notifications') | null {
  if (Platform.OS === 'web' || isExpoGo) return null;
  if (!notificationsMod) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      notificationsMod = require('expo-notifications');
    } catch {
      return null;
    }
  }
  if (notificationsMod && !handlerConfigured) {
    handlerConfigured = true;
    try {
      notificationsMod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    } catch {
      // Ignore unsupported environments
    }
  }
  return notificationsMod;
}

interface NudgeMessage {
  title: string;
  body: string;
}

let previewCursor = 0;

function getLocalDeliveryApp(countryId: string): string {
  switch ((countryId || '').toUpperCase()) {
    case 'NG':
      return 'Chowdeck';
    case 'GB':
    case 'UK':
      return 'Deliveroo';
    case 'US':
    case 'CA':
      return 'DoorDash';
    case 'GH':
      return 'Bolt Food';
    case 'KE':
      return 'Glovo';
    case 'ZA':
      return 'Mr D';
    case 'AU':
    case 'EU':
    default:
      return 'Uber Eats';
  }
}

function getCountryCoachNudge(
  countryId: string,
  item1: string,
  budgetLeft: string,
  hasBudgetLeft: boolean
): NudgeMessage {
  switch ((countryId || '').toUpperCase()) {
    case 'NG':
      return {
        title: 'Mama',
        body: hasBudgetLeft
          ? `Cooking with your ${item1} in 12 mins or ordering out tonight? Tap here so we keep your goal & ${budgetLeft} on track.`
          : `Abeg come see the 12-minute plate I picked with your ${item1} — or snap whatever you order tonight.`,
      };
    case 'GB':
    case 'UK':
      return {
        title: 'Mama',
        body: `Cooking with your ${item1} in 14 mins or ordering in tonight? Either way, come keep your streak alive.`,
      };
    case 'US':
    case 'CA':
      return {
        title: 'Mama',
        body: `Cooking with your ${item1} in 12 mins or ordering out tonight? Come see tonight's smart pick for your goal.`,
      };
    case 'GH':
      return {
        title: 'Mama',
        body: `Chale, cooking with your ${item1} or grabbing food outside tonight? Come see what keeps your streak moving.`,
      };
    case 'KE':
      return {
        title: 'Mama',
        body: `Cooking with your ${item1} or ordering tonight? Tap in for 10 seconds to lock in your goal.`,
      };
    case 'ZA':
      return {
        title: 'Mama',
        body: `Cooking with your ${item1} in 15 mins or ordering out tonight? Come check tonight's smart pick.`,
      };
    default:
      return {
        title: 'Mama',
        body: hasBudgetLeft
          ? `Cooking with your ${item1} or ordering out tonight? You've got ${budgetLeft} left this week — come pick smart.`
          : `Cooking fast with ${item1} or ordering delivery tonight? Both count — come log your streak.`,
      };
  }
}

function getPersonalizedContext() {
  const pass = preferencesStore.getKitchenPass();
  const pantry = pantryService
    .getCachedPantry()
    .map((item) => item.name)
    .filter(Boolean);
  const rawName = tokenStore.getUser()?.name?.trim() || '';
  const firstName = rawName ? rawName.split(' ')[0] : '';

  const item1 = (
    pantry[0] || (pass.country === 'NG' || pass.country === 'GH' ? 'plantains' : 'eggs')
  ).toLowerCase();
  const item2 = (pantry[1] || 'rice').toLowerCase();
  const remaining = Math.max(0, (pass.weeklyBudget || 0) - (pass.spentThisWeek || 0));
  const budgetLeft = formatCurrency(remaining, pass.currencySymbol, pass.currencyCode);
  const deliveryApp = getLocalDeliveryApp(pass.country);

  return {
    countryId: pass.country || 'NG',
    firstName,
    item1,
    item2,
    budgetLeft,
    hasBudgetLeft: remaining > 0,
    deliveryApp,
  };
}

/**
 * 7 screenshot-worthy, zero-ad evening hooks — sound like a real text from Mama
 * (curiosity gaps, country-true delivery roasts, and relatable late-evening comedy).
 */
function buildEveningNudges(): NudgeMessage[] {
  const ctx = getPersonalizedContext();
  const who = ctx.firstName ? `${ctx.firstName}, ` : '';

  return [
    {
      title: 'Mama',
      body: `I already picked what you're eating tonight — whether you cook or order. Just come look.`,
    },
    getCountryCoachNudge(ctx.countryId, ctx.item1, ctx.budgetLeft, ctx.hasBudgetLeft),
    {
      title: 'Mama',
      body: `Closing the fridge and reopening it won't spawn new food. Tap here.`,
    },
    {
      title: 'Mama',
      body: `Wait... you can actually make something crazy with that ${ctx.item1} in 12 mins right now.`,
    },
    {
      title: 'Mama',
      body: ctx.hasBudgetLeft
        ? `${who}you've got ${ctx.budgetLeft} left this week — let's pick a quick home plate or a smart order tonight.`
        : `Cooking fast or ordering out tonight? Snap your plate in 3 seconds to keep your streak.`,
    },
    {
      title: 'Mama',
      body: `Your stomach is making noises and you're still deciding. Come see tonight's plate.`,
    },
    {
      title: 'Mama',
      body: `${ctx.item1} & ${ctx.item2} at home, or ordering out? Come lock in tonight's goal ring.`,
    },
  ];
}

function buildLunchNudges(): NudgeMessage[] {
  return [
    {
      title: 'Mama',
      body: `It's 12:37. Coffee is not lunch.`,
    },
    {
      title: 'Mama',
      body: `Buying lunch outside or cooking quick? Snap your plate in 3 seconds so today's goal ring moves.`,
    },
    {
      title: 'Mama',
      body: `Undecided on lunch? Roll the dice in Mama Dish and decide in 5 seconds.`,
    },
  ];
}

/**
 * Escalating Duolingo-style comeback arc if the user ghosts the app.
 * Automatically pushed forward every single time the user opens Mama Dish!
 */
function buildComebackArc(): { hoursFromNow: number; msg: NudgeMessage }[] {
  const ctx = getPersonalizedContext();
  return [
    {
      hoursFromNow: 48,
      msg: {
        title: 'Mama',
        body: `Your weekly Streak Shield is holding the line — come log one home meal or smart order today!`,
      },
    },
    {
      hoursFromNow: 96,
      msg: {
        title: 'Your fridge',
        body: `Day 4. The ${ctx.item1} asked if we're cooking tonight or snapping takeout.`,
      },
    },
    {
      hoursFromNow: 168,
      msg: {
        title: 'Mama',
        body: `New week, fresh scorecard. Come pick 1 quick plate or smart order for your goal today.`,
      },
    },
  ];
}

async function ensureAndroidChannel(): Promise<void> {
  const N = getNotifications();
  if (!N || Platform.OS !== 'android') return;
  try {
    await N.setNotificationChannelAsync(MAMA_CHANNEL_ID, {
      name: 'Mama Kitchen Nudges',
      importance: N.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: '#58673A',
      sound: 'default',
    });
  } catch {
    // Non-fatal on older Android
  }
}

function getNextWallClockDate(daysFromToday: number, hour: number, minute: number): Date {
  const target = new Date();
  target.setDate(target.getDate() + daysFromToday);
  target.setHours(hour, minute, 0, 0);
  return target;
}

export const notificationService = {
  /** Check OS notification permission without prompting */
  async hasPermission(): Promise<boolean> {
    const N = getNotifications();
    if (!N) return false;
    try {
      const { status } = await N.getPermissionsAsync();
      return status === 'granted';
    } catch {
      return false;
    }
  },

  /** Request OS permission, persist preference, and schedule 7 days of personalized Mama nudges */
  async enableNotifications(): Promise<'granted' | 'denied'> {
    const N = getNotifications();
    if (!N) return 'denied';
    try {
      await ensureAndroidChannel();
      const { status: existing } = await N.getPermissionsAsync();
      let finalStatus = existing;
      if (existing !== 'granted') {
        const req = await N.requestPermissionsAsync();
        finalStatus = req.status;
      }

      if (finalStatus !== 'granted') {
        preferencesStore.setNotificationsEnabled(false);
        return 'denied';
      }

      preferencesStore.setNotificationsEnabled(true);
      await this.syncSchedule();
      this.registerRemotePushToken().catch(() => {});
      return 'granted';
    } catch (err) {
      if (__DEV__) console.warn('[notificationService] Enable error:', err);
      return 'denied';
    }
  },

  /** Register Expo remote push token with Mama backend so server-driven nudges can reach this device */
  async registerRemotePushToken(): Promise<string | null> {
    const N = getNotifications();
    if (!N || !Constants.isDevice) return null;
    try {
      await ensureAndroidChannel();
      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
      if (!projectId) return null;

      const tokenResp = await N.getExpoPushTokenAsync({ projectId });
      const expoPushToken = tokenResp?.data;
      if (!expoPushToken) return null;

      cachedExpoPushToken = expoPushToken;
      const pass = preferencesStore.getKitchenPass();
      await apiClient('/api/push/register', {
        method: 'POST',
        body: JSON.stringify({
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          expoPushToken,
          country: pass.country || 'NG',
        }),
      });
      return expoPushToken;
    } catch {
      return null;
    }
  },

  /** Turn off all Mama nudges cleanly */
  async disableNotifications(): Promise<void> {
    preferencesStore.setNotificationsEnabled(false);
    if (cachedExpoPushToken) {
      const tok = cachedExpoPushToken;
      cachedExpoPushToken = null;
      apiClient('/api/push/unregister', {
        method: 'POST',
        body: JSON.stringify({ expoPushToken: tok }),
      }).catch(() => {});
    }
    const N = getNotifications();
    if (!N) return;
    try {
      await N.cancelAllScheduledNotificationsAsync();
    } catch {
      // Ignore
    }
  },

  /** Quietly refresh the 7-day rolling schedule + reset the comeback arc whenever user opens the app */
  async syncScheduleIfEnabled(): Promise<void> {
    if (!getNotifications()) return;
    const pass = preferencesStore.getKitchenPass();
    if (!pass.notificationsEnabled) return;
    const permitted = await this.hasPermission();
    if (!permitted) return;
    await this.syncSchedule();
    this.registerRemotePushToken().catch(() => {});
  },

  /**
   * Cancels old scheduled nudges and schedules:
   * - 7 unique evening hooks (7:17 PM / 7:47 PM — odd human minutes, never repeating!)
   * - 3 light lunch texts (Mon / Wed / Fri at 12:37 PM)
   * - Escalating Day 2 -> Day 4 -> Day 7 comeback drama (resets every time user opens app!)
   */
  async syncSchedule(): Promise<void> {
    const N = getNotifications();
    if (!N) return;
    try {
      await ensureAndroidChannel();
      await N.cancelAllScheduledNotificationsAsync();

      const now = Date.now();
      const eveningPool = buildEveningNudges();
      const lunchPool = buildLunchNudges();
      const dayOffsetSeed = new Date().getDay();

      // 1. Next 7 unique evening dinner texts
      for (let d = 0; d < 7; d++) {
        const msg = eveningPool[(dayOffsetSeed + d) % eveningPool.length];
        const minute = d % 2 === 0 ? 17 : 47;
        const fireDate = getNextWallClockDate(d, 19, minute);
        if (fireDate.getTime() <= now + 60_000) continue;

        await N.scheduleNotificationAsync({
          content: {
            title: msg.title,
            body: msg.body,
            sound: 'default',
            data: { kind: 'evening_nudge' },
          },
          trigger: {
            type: N.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            channelId: MAMA_CHANNEL_ID,
          },
        });
      }

      // 2. Light midday lunch texts on Mon / Wed / Fri
      let lunchIdx = 0;
      for (let d = 0; d < 7; d++) {
        const fireDate = getNextWallClockDate(d, 12, 37);
        const dow = fireDate.getDay();
        if (![1, 3, 5].includes(dow)) continue;
        if (fireDate.getTime() <= now + 60_000) continue;

        const msg = lunchPool[lunchIdx % lunchPool.length];
        lunchIdx += 1;

        await N.scheduleNotificationAsync({
          content: {
            title: msg.title,
            body: msg.body,
            sound: 'default',
            data: { kind: 'lunch_nudge' },
          },
          trigger: {
            type: N.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            channelId: MAMA_CHANNEL_ID,
          },
        });
      }

      // 3. Escalating comeback arc (48h -> Day 4 -> Day 7) — pushed forward on every app open!
      const comebackArc = buildComebackArc();
      for (const beat of comebackArc) {
        const fireDate = new Date(now + beat.hoursFromNow * 60 * 60 * 1000);
        await N.scheduleNotificationAsync({
          content: {
            title: beat.msg.title,
            body: beat.msg.body,
            sound: 'default',
            data: { kind: `comeback_${beat.hoursFromNow}h` },
          },
          trigger: {
            type: N.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            channelId: MAMA_CHANNEL_ID,
          },
        });
      }
    } catch (err) {
      if (__DEV__) console.warn('[notificationService] Schedule error:', err);
    }
  },

  /** Fires a real personalized Mama text in 5 seconds, rotating through different bangers each tap */
  async sendTestNudge(): Promise<'scheduled' | 'denied'> {
    const N = getNotifications();
    if (!N) return 'denied';
    const permitted = await this.hasPermission();
    if (!permitted) {
      const req = await this.enableNotifications();
      if (req !== 'granted') return 'denied';
    }

    try {
      await ensureAndroidChannel();
      const pool = [...buildEveningNudges(), ...buildLunchNudges(), ...buildComebackArc().map((b) => b.msg)];
      const pick = pool[previewCursor % pool.length];
      previewCursor += 1;

      await N.scheduleNotificationAsync({
        content: {
          title: pick.title,
          body: pick.body,
          sound: 'default',
          data: { kind: 'test_nudge' },
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 5,
          repeats: false,
          channelId: MAMA_CHANNEL_ID,
        },
      });
      return 'scheduled';
    } catch (err) {
      if (__DEV__) console.warn('[notificationService] Test nudge error:', err);
      return 'denied';
    }
  },
};
