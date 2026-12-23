// The curio or event an achievement opens, as a picture and a name.
import type { OPENINGS } from '../achievements';
import { DEEPS } from '../deeps';
import { rewardById } from '../rewards';
import { eventArt, EVENTS, offerArt } from './screens/event';

export function openingFace({ opens }: Pick<(typeof OPENINGS)[number], 'opens'>) {
  if ('deep' in opens) return { name: DEEPS[opens.deep].name, art: DEEPS[opens.deep].art, kind: 'Road' };
  return 'curio' in opens
    ? { name: rewardById(opens.curio).title, art: offerArt(opens.curio), kind: 'Curio' }
    : { name: EVENTS[opens.event].heading, art: eventArt(opens.event), kind: 'Event' };
}
