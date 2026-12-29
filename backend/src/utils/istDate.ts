const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the YYYY-MM-DD calendar date in IST (Asia/Kolkata, UTC+05:30),
 * preventing early-morning Indian shifts from being recorded on the previous UTC day.
 */
export function getIstDateString(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const safeTime = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  const istDate = new Date(safeTime + IST_OFFSET_MS);
  return istDate.toISOString().split('T')[0];
}

/**
 * Evaluates employee check-in punctuality in IST against shift_start_time + grace_period_minutes.
 */
export function evaluatePunctuality(
  checkInIso: string,
  shiftStartHHMM = '09:00',
  gracePeriodMinutes = 15
): {
  punctualityStatus: 'ON_TIME' | 'LATE';
  lateMinutes: number;
  shiftStartTime: string;
  gracePeriodMinutes: number;
} {
  const parsed = new Date(checkInIso);
  const safeTime = Number.isNaN(parsed.getTime()) ? Date.now() : parsed.getTime();
  const ist = new Date(safeTime + IST_OFFSET_MS);

  const checkInMinutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const [shiftH, shiftM] = shiftStartHHMM.split(':').map((n) => parseInt(n, 10));
  const shiftStartMinutes = (Number.isNaN(shiftH) ? 9 : shiftH) * 60 + (Number.isNaN(shiftM) ? 0 : shiftM);
  const deadlineMinutes = shiftStartMinutes + gracePeriodMinutes;

  if (checkInMinutes <= deadlineMinutes) {
    return {
      punctualityStatus: 'ON_TIME',
      lateMinutes: 0,
      shiftStartTime: shiftStartHHMM,
      gracePeriodMinutes,
    };
  }

  return {
    punctualityStatus: 'LATE',
    lateMinutes: checkInMinutes - deadlineMinutes,
    shiftStartTime: shiftStartHHMM,
    gracePeriodMinutes,
  };
}
