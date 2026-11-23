export interface QuickMessageCategory {
  id: string;
  label: string;
  messages: string[];
}

export const QUICK_MESSAGE_CATEGORIES: QuickMessageCategory[] = [
  {
    id: 'casual',
    label: 'Casual',
    messages: [
      'GG!',
      'Nice race!',
      'Well played!',
      'That was close!',
      'Ready for another round?',
      "Let's go again!",
      'Good game, everyone!',
      'Almost got me!',
    ],
  },
  {
    id: 'attitude',
    label: 'Attitude',
    messages: [
      'Fed up winning every time 😎',
      'Too easy.',
      'Catch me if you can.',
      'Try to keep up.',
      'I was just warming up.',
      'The podium knows me by now.',
      "Nobody is catching me today.",
      'That was my warm-up round.',
    ],
  },
  {
    id: 'trolling',
    label: 'Trolling',
    messages: [
      'Did your keyboard disconnect? 😂',
      'Was that a race or a sightseeing tour?',
      'I blinked and it was over.',
      'You nearly had me... nearly.',
      'Need a map to find the finish line?',
      'I left you at the starting line.',
      'Were you typing in slow motion?',
      'Better luck next time!',
    ],
  },
  {
    id: 'frustrated',
    label: 'Frustrated',
    messages: [
      'I was so close!',
      'That one hurt.',
      'I need a rematch right now!',
      'My keyboard betrayed me!',
      'No way, that was close!',
      "I'm not letting that happen again.",
      'That was frustrating!',
      'I almost had that!',
    ],
  },
  {
    id: 'reactions',
    label: 'Reactions',
    messages: ['😂', '😎', '🔥', '💀', '👏', '🏁', 'GG!', 'Wow!'],
  },
  {
    id: 'sportsmanship',
    label: 'Sportsmanship',
    messages: [
      'Great competition!',
      'Respect!',
      'You played well.',
      'That was a good race.',
      'See you in the next race!',
      'Well deserved!',
    ],
  },
];
