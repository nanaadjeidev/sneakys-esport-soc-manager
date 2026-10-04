/**
 * Demo walkthrough step model.
 *
 * Steps are completed by user actions rather than by counting events, so the
 * walkthrough stays in sync when people explore out of order: performing any
 * step's action jumps the walkthrough past that step, and actions belonging to
 * steps already passed are ignored.
 */

export type DemoAction =
  | 'trial-started'
  | 'adjust-opened'
  | 'auto-assigned'
  | 'assignments-saved'
  | 'match-started'
  | 'rating-opened'
  | 'rating-closed'
  | 'winner-selected'
  | 'attendance-opened'
  | 'attendance-answered'
  | 'next-round'
  | 'trial-finished'
  | 'teams-saved';

export type DemoPage = 'pretrial' | 'organise';

export interface WalkthroughStep {
  id: string;
  page: DemoPage;
  /** data-demo attribute of the element to spotlight */
  target: string;
  title: string;
  desc: string;
  hint?: string;
  /** Only show the hint on mobile viewports */
  hintMobileOnly?: boolean;
  /** Action that completes this step. Steps without one advance with the Next button. */
  completesOn?: DemoAction;
  /** Clicking the target element performs the step's action */
  clickTarget?: boolean;
  /** Keep the page interactive while this step is shown */
  allowInteraction?: boolean;
  /** Step to return to if the target disappears, e.g. a modal closed without saving */
  recoverTo?: string;
}

export const DEMO_ACTION_EVENT = 'demo-action';

export function emitDemoAction(action: DemoAction): void {
  window.dispatchEvent(new CustomEvent<DemoAction>(DEMO_ACTION_EVENT, { detail: action }));
}

export const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'metrics',
    page: 'pretrial',
    target: 'demo-metrics',
    title: 'Trial metrics',
    desc: "Here's where you configure what gets scored in your trial. Each metric can be weighted by importance: Communication matters more than raw mechanics for most societies. Role-specific metrics like Space Creation (Tanks) or Healing Output (Supports) only appear when that role is being rated.",
    hint: 'Desktop is strongly recommended for the full demo flow. The walkthrough will adapt as much as it can, but some interactions work better with a mouse.',
    hintMobileOnly: true,
  },
  {
    id: 'discord',
    page: 'pretrial',
    target: 'demo-discord',
    title: 'Discord integration',
    desc: "Connect voice channels here and the platform automatically creates lobby voice rooms, moves players between staging and match channels, and posts round announcements, all with one click. Since this is a pretend trial, we'll skip the Discord setup.",
    hint: 'Discord integration is optional. Trials work fully without it.',
  },
  {
    id: 'seeding',
    page: 'pretrial',
    target: 'demo-seeding',
    title: 'Initial seeding',
    desc: 'Give each player a starting rating from 1-10 before the trial begins. This makes the first round of matches fairer, before the system has had enough data to calibrate the skill level of each player in the lobby.',
    hint: 'You can skip seeding and let everyone start equal, or carry over ratings from a previous trial.',
  },
  {
    id: 'start',
    page: 'pretrial',
    target: 'demo-start',
    title: 'Start the trial',
    desc: "When you're ready, click Start Trials to open the organiser. This locks signups and begins the session.",
    completesOn: 'trial-started',
    clickTarget: true,
  },
  {
    id: 'adjust',
    page: 'organise',
    target: 'demo-adjust',
    title: 'Open team management',
    desc: 'Players are in the pool but not yet assigned to teams. Click the Adjust button to open the team management panel.',
    completesOn: 'adjust-opened',
    clickTarget: true,
  },
  {
    id: 'auto-assign',
    page: 'organise',
    target: 'demo-auto-assign',
    title: 'Auto assign teams',
    desc: 'Click Auto Assign to let the system balance players by role and seeding. It will distribute players fairly across both teams.',
    hint: 'You can also drag players between slots manually to fine-tune the assignments.',
    completesOn: 'auto-assigned',
    clickTarget: true,
    allowInteraction: true,
    recoverTo: 'adjust',
  },
  {
    id: 'modal-save',
    page: 'organise',
    target: 'demo-modal-save',
    title: 'Save your assignments',
    desc: 'Happy with the teams? Click Save to apply the assignments and close the panel.',
    completesOn: 'assignments-saved',
    clickTarget: true,
    allowInteraction: true,
    recoverTo: 'adjust',
  },
  {
    id: 'start-match',
    page: 'organise',
    target: 'demo-start-match',
    title: 'Start the match',
    desc: 'Click Start Match to begin the first game. The status changes to In Progress and the Win buttons become available on each team.',
    completesOn: 'match-started',
    clickTarget: true,
  },
  {
    id: 'rate',
    page: 'organise',
    target: 'demo-rate',
    title: 'Open the rating panel',
    desc: "While the match is live, click Rate on either team to open the live rating panel for that team's players.",
    hint: 'Multiple committee members can each claim a team and rate simultaneously, splitting the workload.',
    completesOn: 'rating-opened',
    clickTarget: true,
  },
  {
    id: 'rate-panel',
    page: 'organise',
    target: 'demo-rate-panel',
    title: 'Score your players',
    desc: "Use the sliders to score each player on your metrics. Try clicking 'Select character played' on a player row: once you pick a hero, role-specific metrics (like Space Creation for Tanks or Healing Output for Supports) appear automatically. Close the panel when you're done.",
    completesOn: 'rating-closed',
    allowInteraction: true,
    recoverTo: 'rate',
  },
  {
    id: 'winner',
    page: 'organise',
    target: 'demo-lobby',
    title: 'Select a winner',
    desc: "When the match finishes, click Win on the team that won. This completes the match and locks in each player's rating for the round.",
    completesOn: 'winner-selected',
    allowInteraction: true,
  },
  {
    id: 'attendance',
    page: 'organise',
    target: 'demo-unassigned',
    title: 'Attendance',
    desc: "If a player didn't show up, right-click their name in the player pool to mark them as not present. They'll be excluded from auto-assign and recommendations.",
    hint: 'On desktop you can right-click; on mobile use the three-dot actions button on the player card.',
    completesOn: 'attendance-opened',
    allowInteraction: true,
  },
  {
    id: 'attendance-confirm',
    page: 'organise',
    target: 'demo-dialog',
    title: 'Confirm absence',
    desc: 'A confirmation appears before marking someone absent. Confirm or cancel, the choice is yours. Players not present stay visible but are flagged and can be re-included at any time.',
    completesOn: 'attendance-answered',
    allowInteraction: true,
  },
  {
    id: 'history',
    page: 'organise',
    target: 'demo-lobby',
    title: 'Player history',
    desc: "Click the blue info button on any player card in the lobby to open their full trial profile: every round's scores, the heroes they played, their running rating, and space for committee notes.",
    allowInteraction: true,
  },
  {
    id: 'next-round',
    page: 'organise',
    target: 'demo-next-round',
    title: 'Next Round',
    desc: "Once all matches are complete, click Next Round. Each player's trial rating updates from this round's scores, and the system creates new, fairer matchups for the next round.",
    completesOn: 'next-round',
  },
  {
    id: 'round-controls',
    page: 'organise',
    target: 'demo-round-controls',
    title: 'Later rounds',
    desc: 'Player ratings have been updated from the previous round, so stronger performers are matched against each other. Play as many rounds as you like, then click Finish Trial to generate team recommendations.',
    completesOn: 'trial-finished',
    allowInteraction: true,
  },
  {
    id: 'final-teams',
    page: 'organise',
    target: 'demo-final-teams',
    title: 'Team recommendations',
    desc: 'The system has generated balanced team recommendations based on all round data, reshuffling players across the original matchups to create the fairest possible competitive teams.',
  },
  {
    id: 'final-adjust',
    page: 'organise',
    target: 'demo-final-teams',
    title: 'Adjust the lineup',
    desc: 'Drag players between teams to fine-tune the lineup. Average ratings update in real time as you move players. Toggle the sub checkbox on a player card to mark them as a substitute.',
    allowInteraction: true,
  },
  {
    id: 'save',
    page: 'organise',
    target: 'demo-save',
    title: 'Save your teams',
    desc: "When you're happy with the lineup, click Save Teams to officially set these as your university's competitive teams.",
    completesOn: 'teams-saved',
    clickTarget: true,
  },
];

export function stepIndexById(steps: WalkthroughStep[], id: string): number {
  return steps.findIndex(s => s.id === id);
}

/**
 * Where the walkthrough should be after an action. The first step at or after
 * the current one that this action completes is passed; actions that only
 * belong to earlier steps leave the walkthrough where it is.
 */
export function resolveStepAfterAction(steps: WalkthroughStep[], current: number, action: DemoAction): number {
  for (let i = Math.max(current, 0); i < steps.length; i++) {
    if (steps[i].completesOn === action) return i + 1;
  }
  return current;
}

/** Action performed by clicking an element, if it is a walkthrough click target. */
export function actionForClick(steps: WalkthroughStep[], element: Element): DemoAction | null {
  for (const step of steps) {
    if (step.clickTarget && step.completesOn && element.closest(`[data-demo="${step.target}"]`)) {
      return step.completesOn;
    }
  }
  return null;
}

/**
 * Keep the walkthrough on the page the user is viewing. Arriving on a page
 * whose steps the walkthrough is not on (a reload, or navigating back) restarts
 * at that page's first step, since the page itself starts fresh.
 */
export function resolveStepForPage(steps: WalkthroughStep[], current: number, page: DemoPage): number {
  if (steps[current]?.page === page) return current;
  const first = steps.findIndex(s => s.page === page);
  return first === -1 ? current : first;
}

/** A step can be skipped unless that would move the walkthrough onto another page. */
export function canSkipStep(steps: WalkthroughStep[], current: number): boolean {
  const step = steps[current];
  if (!step) return false;
  const next = steps[current + 1];
  return !next || next.page === step.page;
}
