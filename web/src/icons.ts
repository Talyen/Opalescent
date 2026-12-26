import lock from '@phosphor-icons/core/assets/fill/lock-simple-fill.svg?raw';
import bell from '@phosphor-icons/core/assets/fill/bell-ringing-fill.svg?raw';
import flower from '@phosphor-icons/core/assets/fill/flower-fill.svg?raw';
import axe from '@phosphor-icons/core/assets/fill/axe-fill.svg?raw';
import handHeart from '@phosphor-icons/core/assets/fill/hand-heart-fill.svg?raw';
import wine from '@phosphor-icons/core/assets/fill/wine-fill.svg?raw';
import arrowUpSvg from '@phosphor-icons/core/assets/fill/arrow-fat-up-fill.svg?raw';
import delaySvg from '@phosphor-icons/core/assets/fill/arrow-fat-right-fill.svg?raw';
import checkSvg from '@phosphor-icons/core/assets/fill/check-fat-fill.svg?raw';
import brainSvg from '@phosphor-icons/core/assets/fill/brain-fill.svg?raw';
import crosshairSvg from '@phosphor-icons/core/assets/fill/crosshair-fill.svg?raw';
import crownSvg from '@phosphor-icons/core/assets/fill/crown-fill.svg?raw';
import firstAid from '@phosphor-icons/core/assets/fill/first-aid-kit-fill.svg?raw';
import flameSvg from '@phosphor-icons/core/assets/fill/flame-fill.svg?raw';
import medalSvg from '@phosphor-icons/core/assets/fill/medal-fill.svg?raw';
import hourglassSvg from '@phosphor-icons/core/assets/fill/hourglass-fill.svg?raw';
import lightningSvg from '@phosphor-icons/core/assets/fill/lightning-fill.svg?raw';
import listNumbersSvg from '@phosphor-icons/core/assets/fill/list-numbers-fill.svg?raw';
import shieldSvg from '@phosphor-icons/core/assets/fill/shield-fill.svg?raw';
import skullSvg from '@phosphor-icons/core/assets/fill/skull-fill.svg?raw';
import sparkleSvg from '@phosphor-icons/core/assets/fill/sparkle-fill.svg?raw';
import speakerHighSvg from '@phosphor-icons/core/assets/fill/speaker-high-fill.svg?raw';
import speakerSlashSvg from '@phosphor-icons/core/assets/fill/speaker-slash-fill.svg?raw';
import swordSvg from '@phosphor-icons/core/assets/fill/sword-fill.svg?raw';
import xSvg from '@phosphor-icons/core/assets/fill/x-fill.svg?raw';
import campfireSvg from '@phosphor-icons/core/assets/fill/campfire-fill.svg?raw';
import bowlFoodSvg from '@phosphor-icons/core/assets/fill/bowl-food-fill.svg?raw';
import gearSvg from '@phosphor-icons/core/assets/fill/gear-six-fill.svg?raw';
import bookSvg from '@phosphor-icons/core/assets/fill/book-open-text-fill.svg?raw';
import doorSvg from '@phosphor-icons/core/assets/fill/door-open-fill.svg?raw';
import cactusSvg from '@phosphor-icons/core/assets/fill/cactus-fill.svg?raw';
import dropSvg from '@phosphor-icons/core/assets/fill/drop-fill.svg?raw';
import flaskSvg from '@phosphor-icons/core/assets/fill/flask-fill.svg?raw';
import hammerSvg from '@phosphor-icons/core/assets/fill/hammer-fill.svg?raw';
import shieldChevronSvg from '@phosphor-icons/core/assets/fill/shield-chevron-fill.svg?raw';
import snowflakeSvg from '@phosphor-icons/core/assets/fill/snowflake-fill.svg?raw';
import spiralSvg from '@phosphor-icons/core/assets/fill/spiral-fill.svg?raw';
import fireSvg from '@phosphor-icons/core/assets/fill/fire-fill.svg?raw';
import moonSvg from '@phosphor-icons/core/assets/fill/moon-fill.svg?raw';
import leafSvg from '@phosphor-icons/core/assets/fill/leaf-fill.svg?raw';
import knifeSvg from '@phosphor-icons/core/assets/fill/knife-fill.svg?raw';
import boneSvg from '@phosphor-icons/core/assets/fill/bone-fill.svg?raw';
import sunHorizonSvg from '@phosphor-icons/core/assets/fill/sun-horizon-fill.svg?raw';
import flagBannerSvg from '@phosphor-icons/core/assets/fill/flag-banner-fill.svg?raw';
import eyeSvg from '@phosphor-icons/core/assets/fill/eye-fill.svg?raw';
import handGrabbingSvg from '@phosphor-icons/core/assets/fill/hand-grabbing-fill.svg?raw';
import gemSvg from '@phosphor-icons/core/assets/fill/sketch-logo-fill.svg?raw';
import crestSvg from '@phosphor-icons/core/assets/fill/shield-star-fill.svg?raw';
import dotSvg from '@phosphor-icons/core/assets/fill/dot-fill.svg?raw';

/** A cast bar of metal, drawn here because the icon set has none. */
const ingotSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M80 66h96a8 8 0 0 1 7 4l22 38H51l22-38a8 8 0 0 1 7-4ZM45 122h166l27 64a8 8 0 0 1-7 11H25a8 8 0 0 1-7-11Z"/></svg>';

const RAW_ICONS = {
  lock, axe, handHeart, wine, bell, flower,
  arrowUp: arrowUpSvg,
  brain: brainSvg,
  check: checkSvg,
  delay: delaySvg,
  crosshair: crosshairSvg,
  crown: crownSvg,
  firstAid,
  flame: flameSvg,
  medal: medalSvg,
  hourglass: hourglassSvg,
  listOrdered: listNumbersSvg,
  shield: shieldSvg,
  skull: skullSvg,
  sparkles: sparkleSvg,
  swords: swordSvg,
  volume2: speakerHighSvg,
  volumeX: speakerSlashSvg,
  x: xSvg,
  campfire: campfireSvg,
  bowlFood: bowlFoodSvg,
  gear: gearSvg,
  book: bookSvg,
  door: doorSvg,
  zap: lightningSvg,
  cactus: cactusSvg,
  drop: dropSvg,
  flask: flaskSvg,
  hammer: hammerSvg,
  shieldChevron: shieldChevronSvg,
  fire: fireSvg,
  moon: moonSvg,
  leaf: leafSvg,
  knife: knifeSvg,
  bone: boneSvg,
  sunHorizon: sunHorizonSvg,
  snowflake: snowflakeSvg,
  spiral: spiralSvg,
  flagBanner: flagBannerSvg,
  eye: eyeSvg,
  handGrabbing: handGrabbingSvg,
  gem: gemSvg,
  crest: crestSvg,
  ingot: ingotSvg,
  dot: dotSvg
} as const;

export type IconName = keyof typeof RAW_ICONS;

export function iconSvg(
  name: IconName,
  opts: { size?: number; color?: string; className?: string } = {}
): string {
  const size = opts.size ?? 16;
  const color = opts.color ?? 'currentColor';
  const cls = opts.className ? ` class="${opts.className}"` : '';
  return RAW_ICONS[name]
    .replace('fill="currentColor"', `fill="${color}"`)
    .replace('<svg ', `<svg${cls} width="${size}" height="${size}" `);
}
