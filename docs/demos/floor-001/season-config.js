/**
 * Floor 001 seasonal event switch (single source of truth).
 * Automatically activates for the Christmas week in JST (+09:00) and reverts
 * cleanly to the original Emerald Plains / Town of Beginnings with zero extra
 * downloads once the event window ends.
 *
 * Manual URL overrides:
 * - ?season=christmas -> force Christmas Market ON (any date)
 * - ?season=normal | default | off | none -> force original Floor 1 ON (any date)
 */
export const CHRISTMAS_EVENT = {
  enabled: true,
  // 2026-12-22 00:00 JST .. 2026-12-27 23:59:59 JST (auto-reverts 2026-12-28 00:00 JST)
  startMs: Date.parse('2026-12-22T00:00:00+09:00'),
  endMs: Date.parse('2026-12-28T00:00:00+09:00'),
};

const DISABLE_VALUES = new Set(['normal', 'default', 'off', 'none']);

export function isChristmasActive(search = location.search, nowMs = Date.now(), config = CHRISTMAS_EVENT) {
  const param = new URLSearchParams(search).get('season')?.toLowerCase();
  if (param === 'christmas') return true;
  if (param && DISABLE_VALUES.has(param)) return false;
  return Boolean(config.enabled) && nowMs >= config.startMs && nowMs < config.endMs;
}
