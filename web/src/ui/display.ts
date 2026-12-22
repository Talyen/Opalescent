// Applies display settings to the page: text size, pace of the cinematics and reduced motion.
import { onSettings, settings, TEXT_SIZES } from '../settings';

/** Every motion rule in the stylesheets, with the condition it was written with. */
function motionRules() {
  const found: { rule: CSSMediaRule; reduce: boolean; written: string }[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (!(rule instanceof CSSMediaRule)) continue;
      const written = rule.media.mediaText;
      if (written.includes('prefers-reduced-motion')) found.push({ rule, reduce: written.includes('reduce)'), written });
      else walk(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  return found;
}

export function bindDisplay(root: HTMLElement) {
  const rules = motionRules();
  const apply = () => {
    root.style.setProperty('--text-scale', String(TEXT_SIZES[settings.textSize]));
    root.style.setProperty('--pace', String(1 / settings.speed));
    for (const { rule, reduce, written } of rules) {
      const media = settings.reduceMotion === null ? written : settings.reduceMotion === reduce ? 'all' : 'not all';
      if (rule.media.mediaText !== media) rule.media.mediaText = media;
    }
  };
  onSettings(apply);
  apply();
}
